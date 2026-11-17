"""Plans, subscriptions and payments.

Purchases go through the configured payment provider's hosted checkout; the
subscription only changes when the provider confirms it through a signed webhook,
never because the browser says so. Every verified event is recorded once
(``billing_events``), which makes webhook processing idempotent. Organisation
plans are bought by the organisation's administrators and decide its seats and
API access (see ``app.services.plans``).
"""

from __future__ import annotations

import logging
import uuid
from datetime import UTC, datetime

from fastapi import Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationFailedError
from app.models.billing import BillingEvent, PaymentTransaction, Subscription, SubscriptionPlan
from app.models.enums import BillingInterval, OrgMemberStatus, PlanAudience, SubscriptionStatus, UserRole
from app.models.organization import Organization, OrganizationMember
from app.models.user import User
from app.schemas.billing import (
    CheckoutIn,
    OrganizationBillingOut,
    PaymentOut,
    PlanOut,
    RedirectOut,
    SubscriptionOut,
)
from app.services import organizations, plans
from app.services.audit import AuditAction, record_audit
from app.services.payment_provider import (
    CheckoutRequest,
    PaymentProvider,
    ProviderEvent,
    ProviderSubscription,
    StripeProvider,
)

logger = logging.getLogger("app.billing")

# Replaced in tests and local end-to-end runs; None means "build from settings".
_provider_override: PaymentProvider | None = None
ENTERPRISE_ROLES = (UserRole.ENTERPRISE_ADMIN, UserRole.ENTERPRISE_MEMBER)


def get_payment_provider() -> PaymentProvider | None:
    """The configured provider, or None when self-service billing is disabled."""
    if _provider_override is not None:
        return _provider_override
    settings = get_settings()
    if settings.payment_provider != "stripe" or not settings.stripe_secret_key or not settings.stripe_webhook_secret:
        return None
    return StripeProvider(
        secret_key=settings.stripe_secret_key.get_secret_value(),
        webhook_secret=settings.stripe_webhook_secret.get_secret_value(),
        prices=settings.stripe_prices,
        api_base=settings.stripe_api_base,
        tolerance_seconds=settings.stripe_webhook_tolerance_seconds,
    )


# --- plans and current subscription --------------------------------------------------------


def _purchasable(plan: SubscriptionPlan, provider: PaymentProvider | None) -> list[BillingInterval]:
    if provider is None:
        return []
    priced = {BillingInterval.MONTH: plan.price_monthly_cents, BillingInterval.YEAR: plan.price_yearly_cents}
    return [i for i, cents in priced.items() if cents and provider.price_id(plan.code, i)]


def plan_out(plan: SubscriptionPlan, provider: PaymentProvider | None) -> PlanOut:
    out = PlanOut.model_validate(plan)
    out.purchasable = _purchasable(plan, provider)
    return out


def list_public_plans(db: Session) -> list[PlanOut]:
    provider = get_payment_provider()
    rows = db.scalars(
        select(SubscriptionPlan)
        .where(SubscriptionPlan.is_public.is_(True), SubscriptionPlan.is_active.is_(True))
        .order_by(SubscriptionPlan.sort_order)
    ).all()
    return [plan_out(p, provider) for p in rows]


def _managed_by(subscription: Subscription) -> str:
    if subscription.provider == plans.MANUAL_PROVIDER:
        return "manual"
    if subscription.provider != "none" and subscription.provider_subscription_id:
        return "provider"
    return "free"


def _customer_id(db: Session, *, user_id: uuid.UUID | None, organization_id: uuid.UUID | None) -> str | None:
    owner = Subscription.user_id == user_id if user_id else Subscription.organization_id == organization_id
    return db.scalar(
        select(Subscription.provider_customer_id)
        .where(owner, Subscription.provider_customer_id.is_not(None))
        .order_by(Subscription.created_at.desc())
    )


def subscription_out(db: Session, subscription: Subscription, scope: str) -> SubscriptionOut:
    provider = get_payment_provider()
    customer = _customer_id(db, user_id=subscription.user_id, organization_id=subscription.organization_id)
    return SubscriptionOut(
        id=subscription.id,
        status=subscription.status,
        billing_interval=subscription.billing_interval,
        current_period_start=subscription.current_period_start,
        current_period_end=subscription.current_period_end,
        cancel_at_period_end=subscription.cancel_at_period_end,
        seats=subscription.seats,
        provider=subscription.provider,
        scope=scope,
        plan=plan_out(subscription.plan, provider),
        billing_enabled=provider is not None,
        managed_by=_managed_by(subscription),  # type: ignore[arg-type]
        can_manage_billing=provider is not None and customer is not None,
    )


def _user_organization_ids(db: Session, user: User) -> list[uuid.UUID]:
    return list(
        db.scalars(
            select(OrganizationMember.organization_id)
            .join(Organization, Organization.id == OrganizationMember.organization_id)
            .where(
                OrganizationMember.user_id == user.id,
                OrganizationMember.status == OrgMemberStatus.ACTIVE,
                Organization.is_active.is_(True),
            )
            .order_by(OrganizationMember.created_at)
        ).all()
    )


def current_for_user(db: Session, user: User) -> tuple[Subscription | None, str]:
    """Enterprise accounts are covered by their organisation's plan; everyone else by their own."""
    if user.role in ENTERPRISE_ROLES:
        for org_id in _user_organization_ids(db, user):
            subscription = plans.current_subscription(db, organization_id=org_id)
            if subscription is not None:
                return subscription, "ORGANIZATION"
    return plans.current_subscription(db, user_id=user.id), "USER"


def get_current_subscription(db: Session, user: User) -> SubscriptionOut:
    subscription, scope = current_for_user(db, user)
    if subscription is None:
        raise NotFoundError("No active subscription.", code="no_subscription")
    return subscription_out(db, subscription, scope)


def user_has(db: Session, user: User, feature: str) -> bool:
    subscription, _ = current_for_user(db, user)
    return subscription is not None and subscription.plan.limits.get(feature) is True


# --- organisation billing -----------------------------------------------------------------------


def organization_billing(db: Session, user: User, organization_id: uuid.UUID) -> OrganizationBillingOut:
    organizations.require_org_admin(db, user.id, organization_id)
    subscription = plans.current_subscription(db, organization_id=organization_id)
    if subscription is None:
        raise NotFoundError("No active subscription.", code="no_subscription")
    return OrganizationBillingOut(
        subscription=subscription_out(db, subscription, "ORGANIZATION"),
        seats_used=organizations._active_member_count(db, organization_id),
        pending_invitations=len(organizations._pending_invitations(db, organization_id)),
        seat_limit=plans.organization_seat_limit(db, organization_id),
        api_access=plans.organization_has(db, organization_id, "api_access"),
        pdf_reports=plans.organization_has(db, organization_id, "pdf_reports"),
    )


# --- checkout and billing portal ------------------------------------------------------------------


def _require_provider() -> PaymentProvider:
    provider = get_payment_provider()
    if provider is None:
        raise ConflictError("Online payments are not enabled on this server.", code="billing_not_configured")
    return provider


def _live_provider_subscription(
    db: Session, *, user_id: uuid.UUID | None, organization_id: uuid.UUID | None
) -> Subscription | None:
    current = (
        plans.current_subscription(db, user_id=user_id)
        if user_id
        else plans.current_subscription(db, organization_id=organization_id)
    )
    return current if current is not None and _managed_by(current) != "free" else None


def start_checkout(db: Session, user: User, data: CheckoutIn, *, request: Request | None) -> RedirectOut:
    provider = _require_provider()
    plan = db.scalar(
        select(SubscriptionPlan).where(SubscriptionPlan.code == data.plan_code, SubscriptionPlan.is_active.is_(True))
    )
    if plan is None:
        raise NotFoundError("Unknown plan.", code="unknown_plan")
    interval = BillingInterval(data.interval)
    price_id = provider.price_id(plan.code, interval)
    if interval not in _purchasable(plan, provider) or price_id is None:
        raise ConflictError("This plan cannot be bought online. Contact us for a quote.", code="plan_not_purchasable")
    frontend = get_settings().frontend_url.rstrip("/")

    if data.organization_id is not None:
        organizations.require_org_admin(db, user.id, data.organization_id)
        if plan.audience != PlanAudience.ENTERPRISE:
            raise ValidationFailedError("This plan is not for organisations.", code="plan_not_for_organizations")
        limits = plan.limits
        used = organizations._active_member_count(db, data.organization_id) + len(
            organizations._pending_invitations(db, data.organization_id)
        )
        minimum = max(int(limits.get("min_seats") or 1), used)
        maximum = int(limits.get("max_seats") or 10000)
        seats = data.seats or minimum
        if not limits.get("seat_based"):
            seats = 1
        elif seats < minimum or seats > maximum:
            raise ValidationFailedError(
                f"Choose between {minimum} and {maximum} seats (members and pending invitations need one each).",
                code="invalid_seats",
            )
        owner_type, owner_id = "organization", data.organization_id
        user_id, org_id = None, data.organization_id
        query = f"org={data.organization_id}&tab=plan"
        success, cancel = (
            f"{frontend}/app/organization?{query}&checkout=success",
            f"{frontend}/app/organization?{query}&checkout=cancelled",
        )
    else:
        if user.role in ENTERPRISE_ROLES or user.role == UserRole.SUPER_ADMIN:
            raise ForbiddenError("Your plan is managed by your organisation.", code="plan_managed_by_organization")
        allowed = {PlanAudience.PERSONAL}
        if user.role in (UserRole.PROFESSIONAL, UserRole.RESEARCHER):
            allowed.add(PlanAudience.PROFESSIONAL)
        if plan.audience not in allowed:
            raise ValidationFailedError("This plan is not available for your account type.", code="plan_not_allowed")
        seats = 1
        owner_type, owner_id = "user", user.id
        user_id, org_id = user.id, None
        success = f"{frontend}/app/settings?tab=subscription&checkout=success"
        cancel = f"{frontend}/app/settings?tab=subscription&checkout=cancelled"

    if _live_provider_subscription(db, user_id=user_id, organization_id=org_id) is not None:
        raise ConflictError(
            "There is already a paid subscription. Change or cancel it from the billing page.",
            code="already_subscribed",
        )
    url = provider.create_checkout(
        CheckoutRequest(
            owner_type=owner_type,  # type: ignore[arg-type]
            owner_id=owner_id,
            plan_code=plan.code,
            interval=interval,
            price_id=price_id,
            seats=seats,
            customer_id=_customer_id(db, user_id=user_id, organization_id=org_id),
            customer_email=user.email,
            success_url=success,
            cancel_url=cancel,
        )
    )
    record_audit(
        db,
        AuditAction.BILLING_CHECKOUT_STARTED,
        request=request,
        actor_user_id=user.id,
        organization_id=org_id,
        resource_type="subscription_plan",
        resource_id=plan.id,
        details={"plan": plan.code, "interval": interval.value, "seats": seats},
    )
    return RedirectOut(url=url)


def open_portal(db: Session, user: User, organization_id: uuid.UUID | None, *, request: Request | None) -> RedirectOut:
    provider = _require_provider()
    frontend = get_settings().frontend_url.rstrip("/")
    if organization_id is not None:
        organizations.require_org_admin(db, user.id, organization_id)
        customer = _customer_id(db, user_id=None, organization_id=organization_id)
        return_url = f"{frontend}/app/organization?org={organization_id}&tab=plan"
    else:
        customer = _customer_id(db, user_id=user.id, organization_id=None)
        return_url = f"{frontend}/app/settings?tab=subscription"
    if customer is None:
        raise ConflictError("There is no billing account yet.", code="no_billing_account")
    url = provider.create_portal(customer, return_url)
    record_audit(
        db,
        AuditAction.BILLING_PORTAL_OPENED,
        request=request,
        actor_user_id=user.id,
        organization_id=organization_id,
    )
    return RedirectOut(url=url)


def list_payments(db: Session, user: User, organization_id: uuid.UUID | None) -> list[PaymentOut]:
    if organization_id is not None:
        organizations.require_org_admin(db, user.id, organization_id)
        owner = PaymentTransaction.organization_id == organization_id
    else:
        owner = PaymentTransaction.user_id == user.id
    rows = db.scalars(select(PaymentTransaction).where(owner).order_by(PaymentTransaction.occurred_at.desc())).all()
    return [PaymentOut.model_validate(p) for p in rows]


# --- webhooks -------------------------------------------------------------------------------------


def _owner_for(db: Session, ps: ProviderSubscription) -> tuple[uuid.UUID | None, uuid.UUID | None] | None:
    try:
        owner_id = uuid.UUID(ps.owner_id) if ps.owner_id else None
    except ValueError:
        owner_id = None
    if ps.owner_type == "organization" and owner_id and db.get(Organization, owner_id) is not None:
        return None, owner_id
    if ps.owner_type == "user" and owner_id and db.get(User, owner_id) is not None:
        return owner_id, None
    if ps.customer_id:  # a subscription created from the provider's side for a known customer
        known = db.scalar(
            select(Subscription)
            .where(Subscription.provider_customer_id == ps.customer_id)
            .order_by(Subscription.created_at.desc())
        )
        if known is not None:
            return known.user_id, known.organization_id
    return None


def _apply_subscription(db: Session, provider: PaymentProvider, ps: ProviderSubscription) -> str:
    plan = db.scalar(select(SubscriptionPlan).where(SubscriptionPlan.code == ps.plan_code)) if ps.plan_code else None
    if plan is None:
        return "ignored: price not configured for any plan"
    subscription = db.scalar(
        select(Subscription).where(
            Subscription.provider == provider.name, Subscription.provider_subscription_id == ps.id
        )
    )
    if subscription is None:
        owner = _owner_for(db, ps)
        if owner is None:
            return "ignored: unknown subscriber"
        subscription = Subscription(
            user_id=owner[0],
            organization_id=owner[1],
            provider=provider.name,
            provider_subscription_id=ps.id,
            plan_id=plan.id,
            status=ps.status,
        )
        db.add(subscription)
    subscription.plan_id = plan.id
    subscription.plan = plan
    subscription.status = ps.status
    subscription.billing_interval = ps.interval or BillingInterval.MONTH
    subscription.current_period_start = ps.current_period_start
    subscription.current_period_end = ps.current_period_end
    subscription.cancel_at_period_end = ps.cancel_at_period_end
    subscription.seats = ps.quantity if plan.limits.get("seat_based") else 1
    if ps.customer_id:
        subscription.provider_customer_id = ps.customer_id
    db.flush()
    record_audit(
        db,
        AuditAction.BILLING_SUBSCRIPTION_SYNCED,
        organization_id=subscription.organization_id,
        resource_type="subscription",
        resource_id=subscription.id,
        details={"plan": plan.code, "status": ps.status.value, "seats": subscription.seats},
    )
    return f"applied: {plan.code} {ps.status.value}"


def _sync(db: Session, provider: PaymentProvider, subscription_id: str) -> str:
    # Re-read the current state: events can arrive late or out of order.
    return _apply_subscription(db, provider, provider.retrieve_subscription(subscription_id))


def _apply_event(db: Session, provider: PaymentProvider, event: ProviderEvent) -> str:
    if event.invoice is not None:
        invoice = event.invoice
        subscription = (
            db.scalar(
                select(Subscription).where(
                    Subscription.provider == provider.name,
                    Subscription.provider_subscription_id == invoice.subscription_id,
                )
            )
            if invoice.subscription_id
            else None
        )
        synced = False
        if subscription is None and invoice.subscription_id:
            _sync(db, provider, invoice.subscription_id)
            synced = True
            subscription = db.scalar(
                select(Subscription).where(
                    Subscription.provider == provider.name,
                    Subscription.provider_subscription_id == invoice.subscription_id,
                )
            )
        if subscription is None:
            return "ignored: invoice for an unknown subscription"
        payment = db.scalar(select(PaymentTransaction).where(PaymentTransaction.provider_payment_id == invoice.id))
        if payment is None:
            payment = PaymentTransaction(provider=provider.name, provider_payment_id=invoice.id)
            db.add(payment)
        payment.subscription_id = subscription.id
        payment.user_id = subscription.user_id
        payment.organization_id = subscription.organization_id
        payment.amount_cents = invoice.amount_cents
        payment.currency = invoice.currency
        payment.status = invoice.status
        payment.description = (invoice.description or "")[:255] or None
        payment.invoice_url = invoice.invoice_url if (invoice.invoice_url or "").startswith("https://") else None
        payment.occurred_at = invoice.occurred_at
        payment.provider_event_id = event.id
        if invoice.subscription_id and not synced:
            _sync(db, provider, invoice.subscription_id)  # e.g. a failed payment moves it to PAST_DUE
        return f"applied: payment {invoice.status.value}"
    if event.subscription_id:
        return _sync(db, provider, event.subscription_id)
    return "ignored: event type not used"


def handle_webhook(db: Session, payload: bytes, signature_header: str | None) -> str:
    provider = get_payment_provider()
    if provider is None:
        raise NotFoundError()
    event = provider.parse_event(payload, signature_header)
    if db.scalar(
        select(BillingEvent.id).where(BillingEvent.provider == provider.name, BillingEvent.event_id == event.id)
    ):
        return "duplicate"
    outcome = _apply_event(db, provider, event)
    db.add(BillingEvent(provider=provider.name, event_id=event.id, event_type=event.type, outcome=outcome[:255]))
    db.flush()
    logger.info("Billing event %s (%s): %s", event.id, event.type, outcome)
    return outcome


# --- contracts (platform administration) ------------------------------------------------------------


def assign_manual_subscription(
    db: Session,
    admin: User,
    organization_id: uuid.UUID,
    *,
    plan_code: str,
    seats: int,
    current_period_end: datetime | None,
    request: Request | None,
) -> Subscription:
    """Assign a contract plan to an organisation (invoiced outside the platform)."""
    if db.get(Organization, organization_id) is None:
        raise NotFoundError("Organization not found.")
    plan = db.scalar(select(SubscriptionPlan).where(SubscriptionPlan.code == plan_code))
    if plan is None or plan.audience != PlanAudience.ENTERPRISE:
        raise ValidationFailedError("Choose an organisation plan.", code="plan_not_for_organizations")
    current = plans.current_subscription(db, organization_id=organization_id)
    if current is not None and _managed_by(current) == "provider":
        raise ConflictError(
            "This organisation pays online; its plan is managed through the payment provider.",
            code="managed_by_provider",
        )
    now = datetime.now(UTC)
    if current_period_end is not None and current_period_end <= now:
        raise ValidationFailedError("The end date must be in the future.", code="invalid_period")
    for previous in db.scalars(
        select(Subscription).where(
            Subscription.organization_id == organization_id,
            Subscription.provider == plans.MANUAL_PROVIDER,
            Subscription.status.in_(plans.LIVE_STATUSES),
        )
    ):
        previous.status = SubscriptionStatus.CANCELED
        previous.current_period_end = min(previous.current_period_end or now, now)
    subscription = Subscription(
        organization_id=organization_id,
        plan_id=plan.id,
        status=SubscriptionStatus.ACTIVE,
        billing_interval=BillingInterval.NONE,
        current_period_start=now,
        current_period_end=current_period_end,
        seats=seats if plan.limits.get("seat_based") else 1,
        provider=plans.MANUAL_PROVIDER,
    )
    db.add(subscription)
    db.flush()
    record_audit(
        db,
        AuditAction.ADMIN_SUBSCRIPTION_ASSIGNED,
        request=request,
        actor_user_id=admin.id,
        organization_id=organization_id,
        resource_type="subscription",
        resource_id=subscription.id,
        details={"plan": plan.code, "seats": subscription.seats, "until": str(current_period_end or "")},
    )
    return subscription


def end_manual_subscription(db: Session, admin: User, organization_id: uuid.UUID, *, request: Request | None) -> int:
    now = datetime.now(UTC)
    ended = 0
    for subscription in db.scalars(
        select(Subscription).where(
            Subscription.organization_id == organization_id,
            Subscription.provider == plans.MANUAL_PROVIDER,
            Subscription.status.in_(plans.LIVE_STATUSES),
        )
    ):
        subscription.status = SubscriptionStatus.CANCELED
        subscription.current_period_end = now
        ended += 1
    if ended:
        record_audit(
            db,
            AuditAction.ADMIN_SUBSCRIPTION_ENDED,
            request=request,
            actor_user_id=admin.id,
            organization_id=organization_id,
            resource_type="organization",
            resource_id=organization_id,
        )
    return ended
