"""Payment-provider adapters.

The billing service talks to a provider through ``PaymentProvider`` and only ever
sees provider-neutral types (``ProviderSubscription``, ``ProviderInvoice``). The
Stripe adapter uses Stripe's REST API directly over HTTPS (no SDK):

* Checkout Sessions (``mode=subscription``) for purchases and the Billing Portal for
  changes, cancellation, payment methods and invoices — card data never reaches us;
* webhooks verified with the endpoint's signing secret (HMAC-SHA256 over
  ``"{timestamp}.{payload}"``, with a timestamp tolerance against replays);
* subscription state is always re-read from the API when an event arrives, because
  Stripe does not guarantee event order.

Secrets come from the environment (``STRIPE_SECRET_KEY``, ``STRIPE_WEBHOOK_SECRET``)
and are never logged or sent to the browser.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, Literal, Protocol

from app.core.errors import AppError
from app.models.enums import BillingInterval, PaymentStatus, SubscriptionStatus

logger = logging.getLogger("app.billing")

OwnerType = Literal["user", "organization"]


class PaymentProviderError(AppError):
    status_code = 502
    code = "payment_provider_error"


class WebhookVerificationError(AppError):
    status_code = 400
    code = "invalid_webhook_signature"


@dataclass(frozen=True)
class CheckoutRequest:
    owner_type: OwnerType
    owner_id: uuid.UUID
    plan_code: str
    interval: BillingInterval
    price_id: str
    seats: int
    customer_id: str | None
    customer_email: str | None
    success_url: str
    cancel_url: str


@dataclass(frozen=True)
class ProviderSubscription:
    id: str
    customer_id: str | None
    status: SubscriptionStatus
    plan_code: str | None  # None when the price is not one of ours
    interval: BillingInterval | None
    quantity: int
    current_period_start: datetime | None
    current_period_end: datetime | None
    cancel_at_period_end: bool
    owner_type: str | None
    owner_id: str | None


@dataclass(frozen=True)
class ProviderInvoice:
    id: str
    subscription_id: str | None
    customer_id: str | None
    amount_cents: int
    currency: str
    status: PaymentStatus
    description: str | None
    occurred_at: datetime
    invoice_url: str | None


@dataclass(frozen=True)
class ProviderEvent:
    id: str
    type: str
    # Provider subscription to (re)synchronise, if the event concerns one.
    subscription_id: str | None = None
    invoice: ProviderInvoice | None = None


class PaymentProvider(Protocol):
    name: str

    def price_id(self, plan_code: str, interval: BillingInterval) -> str | None: ...

    def configured_prices(self) -> list[tuple[str, BillingInterval]]: ...

    def create_checkout(self, request: CheckoutRequest) -> str: ...

    def create_portal(self, customer_id: str, return_url: str) -> str: ...

    def retrieve_subscription(self, subscription_id: str) -> ProviderSubscription: ...

    def parse_event(self, payload: bytes, signature_header: str | None) -> ProviderEvent: ...


# --- Stripe --------------------------------------------------------------------------------

# (status, body) for a request; injectable so tests never touch the network.
HttpCall = Callable[[str, str, dict[str, str], bytes | None], tuple[int, bytes]]

_STRIPE_STATUS = {
    "active": SubscriptionStatus.ACTIVE,
    "trialing": SubscriptionStatus.TRIALING,
    "past_due": SubscriptionStatus.PAST_DUE,
    "unpaid": SubscriptionStatus.PAST_DUE,
    "incomplete": SubscriptionStatus.INCOMPLETE,
    "incomplete_expired": SubscriptionStatus.CANCELED,
    "canceled": SubscriptionStatus.CANCELED,
    "paused": SubscriptionStatus.CANCELED,
}
_STRIPE_INTERVAL = {"month": BillingInterval.MONTH, "year": BillingInterval.YEAR}
_SUBSCRIPTION_EVENTS = (
    "customer.subscription.created",
    "customer.subscription.updated",
    "customer.subscription.deleted",
    "customer.subscription.paused",
    "customer.subscription.resumed",
)


def _urllib_call(method: str, url: str, headers: dict[str, str], body: bytes | None) -> tuple[int, bytes]:
    if urllib.parse.urlsplit(url).scheme not in ("https", "http"):  # http only for local mocks; settings enforce https
        raise PaymentProviderError("Invalid payment provider address.")
    request = urllib.request.Request(url, data=body, headers=headers, method=method)  # noqa: S310 - scheme checked
    try:
        with urllib.request.urlopen(request, timeout=20) as response:  # noqa: S310 - scheme checked
            return response.status, response.read()
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read()
    except (urllib.error.URLError, TimeoutError) as exc:
        logger.warning("Payment provider unreachable: %s", type(exc).__name__)
        raise PaymentProviderError("The payment provider could not be reached. Please try again.") from exc


def _ts(value: Any) -> datetime | None:
    return datetime.fromtimestamp(int(value), UTC) if value else None


def _id(value: Any) -> str | None:
    """Stripe fields may be an id or an expanded object."""
    if isinstance(value, dict):
        return value.get("id")
    return value if isinstance(value, str) else None


def _flatten(prefix: str, value: Any, out: list[tuple[str, str]]) -> None:
    if isinstance(value, dict):
        for key, inner in value.items():
            _flatten(f"{prefix}[{key}]" if prefix else key, inner, out)
    elif isinstance(value, list):
        for index, inner in enumerate(value):
            _flatten(f"{prefix}[{index}]", inner, out)
    elif value is not None:
        out.append((prefix, str(value).lower() if isinstance(value, bool) else str(value)))


class StripeProvider:
    name = "stripe"

    def __init__(
        self,
        *,
        secret_key: str,
        webhook_secret: str,
        prices: dict[str, str],
        api_base: str = "https://api.stripe.com",
        tolerance_seconds: int = 300,
        http: HttpCall | None = None,
        clock: Callable[[], float] = time.time,
    ) -> None:
        self._secret_key = secret_key
        self._webhook_secret = webhook_secret.encode()
        self._prices = dict(prices)
        self._api_base = api_base.rstrip("/")
        self._tolerance = tolerance_seconds
        self._http = http or _urllib_call
        self._clock = clock

    # -- prices -----------------------------------------------------------------------------

    def price_id(self, plan_code: str, interval: BillingInterval) -> str | None:
        return self._prices.get(f"{plan_code}:{interval.value}")

    def configured_prices(self) -> list[tuple[str, BillingInterval]]:
        result = []
        for key in self._prices:
            code, _, interval = key.partition(":")
            if interval in (BillingInterval.MONTH.value, BillingInterval.YEAR.value):
                result.append((code, BillingInterval(interval)))
        return result

    def _plan_for_price(self, price_id: str | None) -> str | None:
        for key, value in self._prices.items():
            if value == price_id:
                return key.partition(":")[0]
        return None

    # -- API --------------------------------------------------------------------------------

    def _request(self, method: str, path: str, form: dict[str, Any] | None = None) -> dict[str, Any]:
        headers = {"Authorization": f"Bearer {self._secret_key}", "Accept": "application/json"}
        body = None
        if form is not None:
            pairs: list[tuple[str, str]] = []
            _flatten("", form, pairs)
            body = urllib.parse.urlencode(pairs).encode()
            headers["Content-Type"] = "application/x-www-form-urlencoded"
            headers["Idempotency-Key"] = str(uuid.uuid4())
        status, raw = self._http(method, f"{self._api_base}{path}", headers, body)
        try:
            data = json.loads(raw or b"{}")
        except ValueError:
            data = {}
        if status >= 400:
            error = data.get("error") or {}
            logger.warning("Stripe %s %s failed: %s %s", method, path, status, error.get("type"))
            raise PaymentProviderError("The payment provider rejected the request. Please try again later.")
        return data

    def create_checkout(self, request: CheckoutRequest) -> str:
        metadata = {
            "bvp_owner_type": request.owner_type,
            "bvp_owner_id": str(request.owner_id),
            "bvp_plan": request.plan_code,
        }
        form: dict[str, Any] = {
            "mode": "subscription",
            "success_url": request.success_url,
            "cancel_url": request.cancel_url,
            "client_reference_id": f"{request.owner_type}:{request.owner_id}",
            "line_items": [{"price": request.price_id, "quantity": request.seats}],
            "metadata": metadata,
            "subscription_data": {"metadata": metadata},
        }
        if request.customer_id:
            form["customer"] = request.customer_id
        elif request.customer_email:
            form["customer_email"] = request.customer_email
        session = self._request("POST", "/v1/checkout/sessions", form)
        url = session.get("url")
        if not isinstance(url, str) or not url.startswith("https://"):
            raise PaymentProviderError("The payment provider returned no checkout page.")
        return url

    def create_portal(self, customer_id: str, return_url: str) -> str:
        session = self._request(
            "POST", "/v1/billing_portal/sessions", {"customer": customer_id, "return_url": return_url}
        )
        url = session.get("url")
        if not isinstance(url, str) or not url.startswith("https://"):
            raise PaymentProviderError("The payment provider returned no billing page.")
        return url

    def retrieve_subscription(self, subscription_id: str) -> ProviderSubscription:
        quoted = urllib.parse.quote(subscription_id, safe="")
        return self._subscription(self._request("GET", f"/v1/subscriptions/{quoted}"))

    def _subscription(self, obj: dict[str, Any]) -> ProviderSubscription:
        items = ((obj.get("items") or {}).get("data")) or [{}]
        item = items[0] or {}
        price = item.get("price") or {}
        metadata = obj.get("metadata") or {}
        return ProviderSubscription(
            id=str(obj["id"]),
            customer_id=_id(obj.get("customer")),
            status=_STRIPE_STATUS.get(str(obj.get("status")), SubscriptionStatus.CANCELED),
            plan_code=self._plan_for_price(price.get("id")),
            interval=_STRIPE_INTERVAL.get(str((price.get("recurring") or {}).get("interval"))),
            quantity=max(1, int(item.get("quantity") or 1)),
            # Older API versions put the period on the subscription, newer ones on the item.
            current_period_start=_ts(obj.get("current_period_start") or item.get("current_period_start")),
            current_period_end=_ts(obj.get("current_period_end") or item.get("current_period_end")),
            cancel_at_period_end=bool(obj.get("cancel_at_period_end") or obj.get("cancel_at")),
            owner_type=metadata.get("bvp_owner_type"),
            owner_id=metadata.get("bvp_owner_id"),
        )

    # -- webhooks ---------------------------------------------------------------------------

    def _verify(self, payload: bytes, signature_header: str | None) -> None:
        if not signature_header:
            raise WebhookVerificationError("Missing signature.")
        parts = [p.split("=", 1) for p in signature_header.split(",") if "=" in p]
        timestamps = [v for k, v in parts if k.strip() == "t"]
        signatures = [v.strip() for k, v in parts if k.strip() == "v1"]
        if not timestamps or not signatures or not timestamps[0].strip().isdigit():
            raise WebhookVerificationError("Malformed signature.")
        timestamp = int(timestamps[0])
        if abs(self._clock() - timestamp) > self._tolerance:
            raise WebhookVerificationError("Signature timestamp outside the tolerance window.")
        expected = hmac.new(self._webhook_secret, f"{timestamp}.".encode() + payload, hashlib.sha256).hexdigest()
        if not any(hmac.compare_digest(expected, s) for s in signatures):
            raise WebhookVerificationError("Signature mismatch.")

    def parse_event(self, payload: bytes, signature_header: str | None) -> ProviderEvent:
        self._verify(payload, signature_header)
        try:
            event = json.loads(payload)
            event_id, event_type = str(event["id"]), str(event["type"])
            obj = event["data"]["object"]
        except (ValueError, KeyError, TypeError) as exc:
            raise WebhookVerificationError("Malformed event.") from exc

        if event_type in _SUBSCRIPTION_EVENTS:
            return ProviderEvent(event_id, event_type, subscription_id=_id(obj.get("id")))
        if event_type == "checkout.session.completed":
            return ProviderEvent(event_id, event_type, subscription_id=_id(obj.get("subscription")))
        if event_type in ("invoice.paid", "invoice.payment_failed"):
            parent = ((obj.get("parent") or {}).get("subscription_details")) or {}
            subscription_id = _id(obj.get("subscription")) or _id(parent.get("subscription"))
            paid = event_type == "invoice.paid"
            lines = ((obj.get("lines") or {}).get("data")) or [{}]
            invoice = ProviderInvoice(
                id=str(obj["id"]),
                subscription_id=subscription_id,
                customer_id=_id(obj.get("customer")),
                amount_cents=int(obj.get("amount_paid" if paid else "amount_due") or 0),
                currency=str(obj.get("currency") or "usd").upper()[:3],
                status=PaymentStatus.SUCCEEDED if paid else PaymentStatus.FAILED,
                description=(lines[0] or {}).get("description")
                or (f"Invoice {obj['number']}" if obj.get("number") else None),
                occurred_at=_ts((obj.get("status_transitions") or {}).get("paid_at") or obj.get("created"))
                or datetime.now(UTC),
                invoice_url=obj.get("hosted_invoice_url"),
            )
            return ProviderEvent(event_id, event_type, subscription_id=subscription_id, invoice=invoice)
        return ProviderEvent(event_id, event_type)


def sign_stripe_payload(payload: bytes, secret: str, timestamp: int | None = None) -> str:
    """Build a ``Stripe-Signature`` header (used by tests and local end-to-end checks)."""
    t = int(time.time()) if timestamp is None else timestamp
    digest = hmac.new(secret.encode(), f"{t}.".encode() + payload, hashlib.sha256).hexdigest()
    return f"t={t},v1={digest}"
