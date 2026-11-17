"""Provider-agnostic subscription & billing models.

Payment-provider identifiers are opaque strings so that Stripe, Paddle or any
other provider can be plugged in behind ``app.services.billing`` without schema
changes. No provider secrets are ever stored here.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, str_enum
from app.models.enums import BillingInterval, PaymentStatus, PlanAudience, SubscriptionStatus


class SubscriptionPlan(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "subscription_plans"

    code: Mapped[str] = mapped_column(sa.String(32), unique=True)
    name: Mapped[str] = mapped_column(sa.String(80))
    description: Mapped[str] = mapped_column(sa.String(500))
    audience: Mapped[PlanAudience] = mapped_column(str_enum(PlanAudience, "plan_audience"))
    # NULL price = "contact sales" / custom pricing.
    price_monthly_cents: Mapped[int | None]
    price_yearly_cents: Mapped[int | None]
    currency: Mapped[str] = mapped_column(sa.String(3), default="USD", server_default="USD")
    features: Mapped[list[str]] = mapped_column(default=list, server_default=sa.text("'[]'"))
    # Machine-readable limits enforced by the application, e.g.
    # {"sessions_per_month": 10, "history_days": 30, "pdf_reports": false}
    limits: Mapped[dict[str, Any]] = mapped_column(default=dict, server_default=sa.text("'{}'"))
    is_public: Mapped[bool] = mapped_column(sa.Boolean, default=True, server_default=sa.true())
    is_active: Mapped[bool] = mapped_column(sa.Boolean, default=True, server_default=sa.true())
    sort_order: Mapped[int] = mapped_column(default=0, server_default="0")


class Subscription(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "subscriptions"

    plan_id: Mapped[uuid.UUID] = mapped_column(sa.ForeignKey("subscription_plans.id", ondelete="RESTRICT"))
    user_id: Mapped[uuid.UUID | None] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"), index=True)
    organization_id: Mapped[uuid.UUID | None] = mapped_column(
        sa.ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    status: Mapped[SubscriptionStatus] = mapped_column(str_enum(SubscriptionStatus, "subscription_status"))
    billing_interval: Mapped[BillingInterval] = mapped_column(
        str_enum(BillingInterval, "billing_interval"), default=BillingInterval.NONE
    )
    current_period_start: Mapped[datetime | None]
    current_period_end: Mapped[datetime | None]
    cancel_at_period_end: Mapped[bool] = mapped_column(sa.Boolean, default=False, server_default=sa.false())
    seats: Mapped[int] = mapped_column(default=1, server_default="1")
    provider: Mapped[str] = mapped_column(sa.String(32), default="none", server_default="none")
    provider_customer_id: Mapped[str | None] = mapped_column(sa.String(255))
    provider_subscription_id: Mapped[str | None] = mapped_column(sa.String(255), unique=True)

    plan: Mapped[SubscriptionPlan] = relationship(lazy="joined")

    __table_args__ = (
        sa.CheckConstraint(
            "(user_id IS NOT NULL) <> (organization_id IS NOT NULL)",
            name="exactly_one_subscriber",
        ),
    )


class PaymentTransaction(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "payment_transactions"

    subscription_id: Mapped[uuid.UUID | None] = mapped_column(
        sa.ForeignKey("subscriptions.id", ondelete="SET NULL"), index=True
    )
    user_id: Mapped[uuid.UUID | None] = mapped_column(sa.ForeignKey("users.id", ondelete="SET NULL"), index=True)
    organization_id: Mapped[uuid.UUID | None] = mapped_column(
        sa.ForeignKey("organizations.id", ondelete="SET NULL"), index=True
    )
    amount_cents: Mapped[int]
    currency: Mapped[str] = mapped_column(sa.String(3))
    status: Mapped[PaymentStatus] = mapped_column(str_enum(PaymentStatus, "payment_status"))
    provider: Mapped[str] = mapped_column(sa.String(32))
    provider_payment_id: Mapped[str | None] = mapped_column(sa.String(255), unique=True)
    # Idempotency key for webhook processing.
    provider_event_id: Mapped[str | None] = mapped_column(sa.String(255), unique=True)
    description: Mapped[str | None] = mapped_column(sa.String(255))
    # Provider-hosted invoice page, shown only to the subscriber.
    invoice_url: Mapped[str | None] = mapped_column(sa.String(1000))
    occurred_at: Mapped[datetime]


class BillingEvent(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Every verified provider webhook event, once: the unique event id makes processing idempotent."""

    __tablename__ = "billing_events"

    provider: Mapped[str] = mapped_column(sa.String(32))
    event_id: Mapped[str] = mapped_column(sa.String(255))
    event_type: Mapped[str] = mapped_column(sa.String(100))
    # What processing did: "applied", "ignored: <reason>", …
    outcome: Mapped[str] = mapped_column(sa.String(255))

    __table_args__ = (sa.UniqueConstraint("provider", "event_id", name="uq_billing_events_provider_event"),)
