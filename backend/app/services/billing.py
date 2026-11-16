"""Subscription look-ups and the payment-provider abstraction.

No payment provider is configured yet. ``PaymentProvider`` defines the
contract a provider adapter (Stripe, Paddle, …) must implement; webhook
handling will verify signatures with provider secrets read from the
environment and use ``PaymentTransaction.provider_event_id`` for idempotency.
"""

from __future__ import annotations

from typing import Protocol

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import NotFoundError
from app.models.billing import Subscription, SubscriptionPlan
from app.models.enums import OrgMemberStatus, SubscriptionStatus, UserRole
from app.models.organization import OrganizationMember
from app.models.user import User
from app.schemas.billing import PlanOut, SubscriptionOut


class PaymentProvider(Protocol):
    name: str

    def create_checkout_session(self, *, subscription: Subscription, plan: SubscriptionPlan, interval: str) -> str:
        """Return a URL to the provider-hosted checkout page."""
        ...

    def verify_webhook(self, *, payload: bytes, signature_header: str) -> dict:
        """Verify the signature and return the parsed event, or raise."""
        ...


def get_payment_provider() -> PaymentProvider | None:
    """Return the configured provider, or None when billing is disabled."""
    return None


def list_public_plans(db: Session) -> list[PlanOut]:
    plans = db.scalars(
        select(SubscriptionPlan)
        .where(SubscriptionPlan.is_public.is_(True), SubscriptionPlan.is_active.is_(True))
        .order_by(SubscriptionPlan.sort_order)
    ).all()
    return [PlanOut.model_validate(p) for p in plans]


_LIVE_STATUSES = (SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING, SubscriptionStatus.PAST_DUE)


def get_current_subscription(db: Session, user: User) -> SubscriptionOut:
    subscription: Subscription | None = None
    scope = "USER"
    if user.role in (UserRole.ENTERPRISE_ADMIN, UserRole.ENTERPRISE_MEMBER):
        org_ids = db.scalars(
            select(OrganizationMember.organization_id).where(
                OrganizationMember.user_id == user.id, OrganizationMember.status == OrgMemberStatus.ACTIVE
            )
        ).all()
        if org_ids:
            subscription = db.scalar(
                select(Subscription)
                .where(Subscription.organization_id.in_(org_ids), Subscription.status.in_(_LIVE_STATUSES))
                .order_by(Subscription.created_at.desc())
            )
            scope = "ORGANIZATION"
    if subscription is None:
        subscription = db.scalar(
            select(Subscription)
            .where(Subscription.user_id == user.id, Subscription.status.in_(_LIVE_STATUSES))
            .order_by(Subscription.created_at.desc())
        )
        scope = "USER"
    if subscription is None:
        raise NotFoundError("No active subscription.", code="no_subscription")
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
        plan=PlanOut.model_validate(subscription.plan),
        billing_enabled=get_payment_provider() is not None,
    )
