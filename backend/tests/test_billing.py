"""Billing: plans, checkout, Stripe webhooks, seats and API access by plan, contracts.

The Stripe adapter is exercised against an in-memory fake of the Stripe REST API;
webhooks are signed exactly as Stripe signs them. No network is used.
"""

from __future__ import annotations

import json
import time
import urllib.parse
import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select

from app.models.billing import BillingEvent, PaymentTransaction, Subscription, SubscriptionPlan
from app.models.enums import BillingInterval, SubscriptionStatus
from app.models.misc import AuditLog
from app.models.user import User
from app.services import billing
from app.services.payment_provider import (
    PaymentProviderError,
    StripeProvider,
    WebhookVerificationError,
    sign_stripe_payload,
)
from tests.conftest import bearer, register

WEBHOOK_SECRET = "whsec_test_secret_for_unit_tests"
PRICES = {
    "PERSONAL:MONTH": "price_personal_m",
    "PERSONAL:YEAR": "price_personal_y",
    "PREMIUM:MONTH": "price_premium_m",
    "PROFESSIONAL:MONTH": "price_pro_m",
    "TEAM:MONTH": "price_team_m",
    "TEAM:YEAR": "price_team_y",
}


class FakeStripe:
    """Just enough of the Stripe REST API for the adapter."""

    def __init__(self) -> None:
        self.calls: list[tuple[str, str, dict[str, list[str]]]] = []
        self.subscriptions: dict[str, dict] = {}
        self.fail = False

    def __call__(self, method: str, url: str, headers: dict[str, str], body: bytes | None) -> tuple[int, bytes]:
        assert headers["Authorization"] == "Bearer sk_test_unit"
        path = urllib.parse.urlparse(url).path
        form = urllib.parse.parse_qs(body.decode()) if body else {}
        self.calls.append((method, path, form))
        if self.fail:
            return 402, json.dumps({"error": {"type": "card_error", "message": "secret detail"}}).encode()
        if method == "POST" and path == "/v1/checkout/sessions":
            return 200, json.dumps({"id": "cs_1", "url": "https://checkout.stripe.test/c/cs_1"}).encode()
        if method == "POST" and path == "/v1/billing_portal/sessions":
            return 200, json.dumps({"id": "bps_1", "url": "https://billing.stripe.test/p/bps_1"}).encode()
        if method == "GET" and path.startswith("/v1/subscriptions/"):
            sub = self.subscriptions.get(path.rsplit("/", 1)[1])
            if sub is None:
                return 404, json.dumps({"error": {"type": "invalid_request_error"}}).encode()
            return 200, json.dumps(sub).encode()
        return 404, b"{}"

    def put_subscription(
        self,
        sub_id: str,
        *,
        price: str,
        owner_type: str,
        owner_id: str,
        status: str = "active",
        quantity: int = 1,
        interval: str = "month",
        customer: str = "cus_1",
        period_on_item: bool = False,
    ) -> dict:
        start = int(time.time()) - 60
        end = start + 30 * 86400
        item = {"price": {"id": price, "recurring": {"interval": interval}}, "quantity": quantity}
        sub = {
            "id": sub_id,
            "object": "subscription",
            "customer": customer,
            "status": status,
            "cancel_at_period_end": False,
            "items": {"data": [item]},
            "metadata": {"bvp_owner_type": owner_type, "bvp_owner_id": owner_id},
        }
        period = {"current_period_start": start, "current_period_end": end}
        (item if period_on_item else sub).update(period)
        self.subscriptions[sub_id] = sub
        return sub


@pytest.fixture
def stripe():
    fake = FakeStripe()
    billing._provider_override = StripeProvider(
        secret_key="sk_test_unit",
        webhook_secret=WEBHOOK_SECRET,
        prices=PRICES,
        api_base="https://api.stripe.test",
        http=fake,
    )
    yield fake
    billing._provider_override = None


def send_event(client, event_type: str, obj: dict, *, event_id: str | None = None, secret: str = WEBHOOK_SECRET):
    payload = json.dumps(
        {"id": event_id or f"evt_{uuid.uuid4().hex}", "type": event_type, "data": {"object": obj}}
    ).encode()
    return client.post(
        "/api/v1/billing/webhooks/stripe",
        content=payload,
        headers={"Stripe-Signature": sign_stripe_payload(payload, secret), "Content-Type": "application/json"},
    )


def _org(client, db, email="admin@acme.example.com"):
    body = register(client, email, account_type="ENTERPRISE", organization_name="Acme")
    return bearer(body), body["user"]["memberships"][0]["organization_id"]


# --- provider adapter -----------------------------------------------------------------------


def test_webhook_signature_verification():
    provider = StripeProvider(secret_key="sk_test_unit", webhook_secret=WEBHOOK_SECRET, prices={}, http=FakeStripe())
    payload = json.dumps({"id": "evt_1", "type": "ping", "data": {"object": {}}}).encode()
    assert provider.parse_event(payload, sign_stripe_payload(payload, WEBHOOK_SECRET)).type == "ping"
    for header in (
        None,
        "",
        "garbage",
        sign_stripe_payload(payload, "whsec_other"),
        sign_stripe_payload(payload, WEBHOOK_SECRET, timestamp=int(time.time()) - 3600),
        sign_stripe_payload(payload + b" ", WEBHOOK_SECRET),
    ):
        with pytest.raises(WebhookVerificationError):
            provider.parse_event(payload, header)


def test_checkout_request_shape_and_errors(stripe):
    provider = billing.get_payment_provider()
    from app.services.payment_provider import CheckoutRequest

    url = provider.create_checkout(
        CheckoutRequest(
            owner_type="organization",
            owner_id=uuid.UUID(int=7),
            plan_code="TEAM",
            interval=BillingInterval.YEAR,
            price_id="price_team_y",
            seats=12,
            customer_id=None,
            customer_email="admin@example.com",
            success_url="https://app.example/ok",
            cancel_url="https://app.example/no",
        )
    )
    assert url == "https://checkout.stripe.test/c/cs_1"
    _, path, form = stripe.calls[-1]
    assert path == "/v1/checkout/sessions"
    assert form["mode"] == ["subscription"]
    assert form["line_items[0][price]"] == ["price_team_y"]
    assert form["line_items[0][quantity]"] == ["12"]
    assert form["subscription_data[metadata][bvp_owner_type]"] == ["organization"]
    assert form["subscription_data[metadata][bvp_owner_id]"] == [str(uuid.UUID(int=7))]
    assert form["customer_email"] == ["admin@example.com"]
    stripe.fail = True
    with pytest.raises(PaymentProviderError) as exc:
        provider.create_portal("cus_1", "https://app.example/back")
    assert "secret detail" not in exc.value.message


# --- plans ---------------------------------------------------------------------------------------


def test_plans_are_purchasable_only_with_a_configured_provider(client, stripe):
    plans = {p["code"]: p for p in client.get("/api/v1/plans").json()}
    assert plans["PERSONAL"]["purchasable"] == ["MONTH", "YEAR"]
    assert plans["PREMIUM"]["purchasable"] == ["MONTH"]
    assert plans["TEAM"]["purchasable"] == ["MONTH", "YEAR"]
    assert plans["TEAM"]["limits"]["seat_based"] is True
    assert plans["FREE"]["purchasable"] == []  # free
    assert plans["ENTERPRISE"]["purchasable"] == []  # quote only
    billing._provider_override = None
    assert all(p["purchasable"] == [] for p in client.get("/api/v1/plans").json())


def test_without_provider_checkout_and_webhooks_are_unavailable(client):
    auth = bearer(register(client, "solo@example.com"))
    response = client.post(
        "/api/v1/billing/checkout", headers=auth, json={"plan_code": "PERSONAL", "interval": "MONTH"}
    )
    assert response.status_code == 409 and response.json()["error"]["code"] == "billing_not_configured"
    me = client.get("/api/v1/subscriptions/me", headers=auth).json()
    assert me["billing_enabled"] is False and me["managed_by"] == "free" and me["plan"]["code"] == "FREE"
    assert client.post("/api/v1/billing/webhooks/stripe", content=b"{}").status_code == 404


# --- personal purchase --------------------------------------------------------------------------------


def test_personal_purchase_lifecycle(client, db, stripe):
    body = register(client, "ada@example.com")
    auth = bearer(body)
    user_id = body["user"]["id"]

    rejected = [
        ({"plan_code": "TEAM", "interval": "MONTH"}, 422),
        ({"plan_code": "PROFESSIONAL", "interval": "MONTH"}, 422),
        ({"plan_code": "PREMIUM", "interval": "YEAR"}, 409),  # no yearly price configured
        ({"plan_code": "ENTERPRISE", "interval": "MONTH"}, 409),
        ({"plan_code": "NOPE", "interval": "MONTH"}, 404),
        ({"plan_code": "PERSONAL", "interval": "WEEK"}, 422),
    ]
    for payload, code in rejected:
        assert client.post("/api/v1/billing/checkout", headers=auth, json=payload).status_code == code, payload

    started = client.post("/api/v1/billing/checkout", headers=auth, json={"plan_code": "PERSONAL", "interval": "MONTH"})
    assert started.status_code == 200 and started.json()["url"].startswith("https://checkout.stripe.test/")
    form = stripe.calls[-1][2]
    assert form["success_url"] == ["http://localhost:5173/app/settings?tab=subscription&checkout=success"]
    # Nothing changes until the provider confirms.
    assert client.get("/api/v1/subscriptions/me", headers=auth).json()["plan"]["code"] == "FREE"

    stripe.put_subscription("sub_p1", price="price_personal_m", owner_type="user", owner_id=user_id, customer="cus_ada")
    response = send_event(client, "checkout.session.completed", {"id": "cs_1", "subscription": "sub_p1"})
    assert response.status_code == 200 and response.json()["outcome"].startswith("applied: PERSONAL ACTIVE")
    me = client.get("/api/v1/subscriptions/me", headers=auth).json()
    assert me["plan"]["code"] == "PERSONAL" and me["managed_by"] == "provider" and me["can_manage_billing"] is True
    assert me["billing_interval"] == "MONTH" and me["current_period_end"] is not None

    again = client.post("/api/v1/billing/checkout", headers=auth, json={"plan_code": "PREMIUM", "interval": "MONTH"})
    assert again.status_code == 409 and again.json()["error"]["code"] == "already_subscribed"
    portal = client.post("/api/v1/billing/portal", headers=auth, json={})
    assert portal.json()["url"] == "https://billing.stripe.test/p/bps_1"
    assert stripe.calls[-1][2]["customer"] == ["cus_ada"]

    # The provider cancels it: the free plan applies again.
    stripe.subscriptions["sub_p1"]["status"] = "canceled"
    send_event(client, "customer.subscription.deleted", {"id": "sub_p1"})
    assert client.get("/api/v1/subscriptions/me", headers=auth).json()["plan"]["code"] == "FREE"
    actions = {a.action for a in db.scalars(select(AuditLog)).all()}
    assert {"billing.checkout_started", "billing.portal_opened", "billing.subscription_synced"} <= actions


def test_enterprise_accounts_cannot_buy_personal_plans(client, stripe):
    auth, _ = _org(client, None)
    response = client.post(
        "/api/v1/billing/checkout", headers=auth, json={"plan_code": "PERSONAL", "interval": "MONTH"}
    )
    assert response.status_code == 403 and response.json()["error"]["code"] == "plan_managed_by_organization"


# --- webhooks --------------------------------------------------------------------------------------------


def test_webhooks_are_verified_idempotent_and_reread_state(client, db, stripe):
    body = register(client, "ada@example.com")
    stripe.put_subscription("sub_x", price="price_premium_m", owner_type="user", owner_id=body["user"]["id"])

    bad = send_event(client, "customer.subscription.updated", {"id": "sub_x"}, secret="whsec_wrong")
    assert bad.status_code == 400 and bad.json()["error"]["code"] == "invalid_webhook_signature"
    assert db.scalar(select(Subscription).where(Subscription.provider_subscription_id == "sub_x")) is None

    first = send_event(client, "customer.subscription.updated", {"id": "sub_x"}, event_id="evt_same")
    second = send_event(client, "customer.subscription.updated", {"id": "sub_x"}, event_id="evt_same")
    assert first.json()["outcome"].startswith("applied") and second.json()["outcome"] == "duplicate"
    assert len(db.scalars(select(BillingEvent).where(BillingEvent.event_id == "evt_same")).all()) == 1

    # A late "updated" event after cancellation: the current state is read from the API, not the event.
    stripe.subscriptions["sub_x"]["status"] = "canceled"
    send_event(client, "customer.subscription.updated", {"id": "sub_x", "status": "active"})
    sub = db.scalar(select(Subscription).where(Subscription.provider_subscription_id == "sub_x"))
    assert sub.status == SubscriptionStatus.CANCELED

    # Prices that are not ours change nothing; unrelated events are recorded and ignored.
    stripe.put_subscription("sub_other", price="price_unknown", owner_type="user", owner_id=body["user"]["id"])
    unknown = send_event(client, "customer.subscription.created", {"id": "sub_other"})
    assert unknown.json()["outcome"] == "ignored: price not configured for any plan"
    assert send_event(client, "charge.refunded", {"id": "ch_1"}).json()["outcome"] == "ignored: event type not used"


def test_newer_api_versions_with_period_on_items(client, db, stripe):
    body = register(client, "ada@example.com")
    stripe.put_subscription(
        "sub_new", price="price_personal_m", owner_type="user", owner_id=body["user"]["id"], period_on_item=True
    )
    send_event(client, "customer.subscription.created", {"id": "sub_new"})
    sub = db.scalar(select(Subscription).where(Subscription.provider_subscription_id == "sub_new"))
    assert sub.current_period_end is not None and sub.current_period_end > datetime.now(UTC)


# --- organisations: seats and API access follow the plan ------------------------------------------------------


def test_team_plan_seats_api_access_and_payments(client, db, stripe):
    auth, org_id = _org(client, db)
    status = client.get(f"/api/v1/billing/organizations/{org_id}", headers=auth).json()
    assert status["subscription"]["plan"]["code"] == "FREE"
    assert status["seat_limit"] == 10 and status["api_access"] is False and status["seats_used"] == 1
    denied = client.post(f"/api/v1/organizations/{org_id}/api-keys", headers=auth, json={"name": "BI"})
    assert denied.status_code == 403 and denied.json()["error"]["code"] == "plan_upgrade_required"

    too_few = client.post(
        "/api/v1/billing/checkout",
        headers=auth,
        json={"plan_code": "TEAM", "interval": "MONTH", "organization_id": org_id, "seats": 3},
    )
    assert too_few.status_code == 422 and too_few.json()["error"]["code"] == "invalid_seats"
    started = client.post(
        "/api/v1/billing/checkout",
        headers=auth,
        json={"plan_code": "TEAM", "interval": "MONTH", "organization_id": org_id, "seats": 12},
    )
    assert started.status_code == 200
    form = stripe.calls[-1][2]
    assert form["line_items[0][quantity]"] == ["12"]
    assert form["success_url"][0].endswith(f"/app/organization?org={org_id}&tab=plan&checkout=success")

    stripe.put_subscription(
        "sub_team", price="price_team_m", owner_type="organization", owner_id=org_id, quantity=12, customer="cus_org"
    )
    send_event(client, "customer.subscription.created", {"id": "sub_team"})
    status = client.get(f"/api/v1/billing/organizations/{org_id}", headers=auth).json()
    assert status["subscription"]["plan"]["code"] == "TEAM"
    assert status["seat_limit"] == 12 and status["api_access"] is True and status["pdf_reports"] is True
    key = client.post(f"/api/v1/organizations/{org_id}/api-keys", headers=auth, json={"name": "BI"}).json()["key"]
    assert client.get("/api/v1/org-api/statistics", headers={"X-API-Key": key}).status_code == 200

    # An invoice is recorded once per invoice and visible to the organisation's administrators only.
    invoice = {
        "id": "in_1",
        "customer": "cus_org",
        "parent": {"subscription_details": {"subscription": "sub_team"}},
        "amount_paid": 7200,
        "currency": "usd",
        "number": "A-0001",
        "hosted_invoice_url": "https://invoice.stripe.test/i/in_1",
        "status_transitions": {"paid_at": int(time.time())},
        "lines": {"data": [{"description": "12 × Team (monthly)"}]},
    }
    send_event(client, "invoice.paid", invoice)
    send_event(client, "invoice.paid", invoice)  # a second delivery with a new event id
    payments = client.get("/api/v1/billing/payments", headers=auth, params={"organization_id": org_id}).json()
    assert len(payments) == 1
    assert payments[0]["amount_cents"] == 7200 and payments[0]["currency"] == "USD"
    assert payments[0]["status"] == "SUCCEEDED" and payments[0]["invoice_url"].startswith("https://")
    outsider = bearer(register(client, "other@example.com"))
    assert (
        client.get("/api/v1/billing/payments", headers=outsider, params={"organization_id": org_id}).status_code == 404
    )
    assert client.get("/api/v1/billing/payments", headers=outsider).json() == []

    # Seats go down at the provider: invitations beyond them are refused; members are not removed.
    stripe.subscriptions["sub_team"]["items"]["data"][0]["quantity"] = 1
    send_event(client, "customer.subscription.updated", {"id": "sub_team"})
    full = client.post(f"/api/v1/organizations/{org_id}/invitations", headers=auth, json={"email": "x@example.com"})
    assert full.status_code == 403 and full.json()["error"]["code"] == "seat_limit_reached"

    # Cancelled: back to the free plan; existing keys stop working.
    stripe.subscriptions["sub_team"]["status"] = "canceled"
    send_event(client, "customer.subscription.deleted", {"id": "sub_team"})
    refused = client.get("/api/v1/org-api/statistics", headers={"X-API-Key": key})
    assert refused.status_code == 403 and refused.json()["error"]["code"] == "plan_upgrade_required"
    assert client.get(f"/api/v1/billing/organizations/{org_id}", headers=auth).json()["seat_limit"] == 10


def test_failed_payment_is_recorded(client, db, stripe):
    auth, org_id = _org(client, db)
    stripe.put_subscription("sub_t", price="price_team_m", owner_type="organization", owner_id=org_id, quantity=5)
    stripe.subscriptions["sub_t"]["status"] = "past_due"
    send_event(
        client,
        "invoice.payment_failed",
        {"id": "in_f", "subscription": "sub_t", "amount_due": 3000, "currency": "eur", "created": int(time.time())},
    )
    payment = db.scalar(select(PaymentTransaction).where(PaymentTransaction.provider_payment_id == "in_f"))
    assert payment.status.value == "FAILED" and payment.amount_cents == 3000
    status = client.get(f"/api/v1/billing/organizations/{org_id}", headers=auth).json()
    # Past due still counts as live while the provider retries the payment.
    assert status["subscription"]["status"] == "PAST_DUE" and status["subscription"]["plan"]["code"] == "TEAM"


def test_organization_checkout_requires_admin_and_enough_seats(client, db, stripe):
    auth, org_id = _org(client, db)
    for i in range(5):
        client.post(f"/api/v1/organizations/{org_id}/invitations", headers=auth, json={"email": f"p{i}@example.com"})
    # 1 member + 5 pending invitations: at least 6 seats.
    small = client.post(
        "/api/v1/billing/checkout",
        headers=auth,
        json={"plan_code": "TEAM", "interval": "MONTH", "organization_id": org_id, "seats": 5},
    )
    assert small.status_code == 422 and "6" in small.json()["error"]["message"]
    member = bearer(register(client, "member@example.com"))
    other = client.post(
        "/api/v1/billing/checkout",
        headers=member,
        json={"plan_code": "TEAM", "interval": "MONTH", "organization_id": org_id, "seats": 10},
    )
    assert other.status_code == 404
    assert client.get(f"/api/v1/billing/organizations/{org_id}", headers=member).status_code == 404


# --- contracts ------------------------------------------------------------------------------------------------------


def test_manual_contract_and_its_end_date(client, db):
    auth, org_id = _org(client, db)
    admin = db.scalar(select(User).where(User.email == "admin@acme.example.com"))
    billing.assign_manual_subscription(
        db, admin, uuid.UUID(org_id), plan_code="ENTERPRISE", seats=50, current_period_end=None, request=None
    )
    status = client.get(f"/api/v1/billing/organizations/{org_id}", headers=auth).json()
    assert status["subscription"]["plan"]["code"] == "ENTERPRISE" and status["subscription"]["managed_by"] == "manual"
    assert status["seat_limit"] == 50 and status["api_access"] is True

    contract = db.scalar(
        select(Subscription).where(Subscription.organization_id == uuid.UUID(org_id), Subscription.provider == "manual")
    )
    contract.current_period_end = datetime.now(UTC) - timedelta(minutes=1)
    db.flush()
    assert (
        client.get(f"/api/v1/billing/organizations/{org_id}", headers=auth).json()["subscription"]["plan"]["code"]
        == "FREE"
    )

    with pytest.raises(Exception, match="organisation plan"):
        billing.assign_manual_subscription(
            db, admin, uuid.UUID(org_id), plan_code="PERSONAL", seats=1, current_period_end=None, request=None
        )


def test_team_plan_is_in_the_catalogue(db):
    team = db.scalar(select(SubscriptionPlan).where(SubscriptionPlan.code == "TEAM"))
    assert team.limits["seat_based"] is True and team.limits["min_seats"] == 5 and team.limits["api_access"] is True
    free = db.scalar(select(SubscriptionPlan).where(SubscriptionPlan.code == "FREE"))
    assert free.limits["seats"] == 10 and free.limits["api_access"] is False
