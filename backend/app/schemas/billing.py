from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import ConfigDict, Field

from app.models.enums import BillingInterval, PaymentStatus, PlanAudience, SubscriptionStatus
from app.schemas.common import ApiModel


class PlanOut(ApiModel):
    id: uuid.UUID
    code: str
    name: str
    description: str
    audience: PlanAudience
    price_monthly_cents: int | None
    price_yearly_cents: int | None
    currency: str
    features: list[str]
    limits: dict[str, Any]
    # Intervals that can be bought online right now (a provider is configured with a price for them).
    purchasable: list[BillingInterval] = Field(default_factory=list)


class SubscriptionOut(ApiModel):
    id: uuid.UUID
    status: SubscriptionStatus
    billing_interval: BillingInterval
    current_period_start: datetime | None
    current_period_end: datetime | None
    cancel_at_period_end: bool
    seats: int
    provider: str
    scope: str  # "USER" | "ORGANIZATION"
    plan: PlanOut
    # Whether self-service plan changes are available (requires a configured payment provider).
    billing_enabled: bool
    # "provider": bought online; "manual": assigned by a platform administrator (contract); "free".
    managed_by: Literal["provider", "manual", "free"] = "free"
    # The provider's billing page can be opened (payment method, invoices, cancellation).
    can_manage_billing: bool = False


class _StrictIn(ApiModel):
    model_config = ConfigDict(**ApiModel.model_config, extra="forbid")


class CheckoutIn(_StrictIn):
    plan_code: str = Field(min_length=1, max_length=32)
    interval: Literal["MONTH", "YEAR"]
    # Buy for an organisation (its administrators only); omitted for a personal plan.
    organization_id: uuid.UUID | None = None
    seats: int | None = Field(default=None, ge=1, le=10000)


class PortalIn(_StrictIn):
    organization_id: uuid.UUID | None = None


class RedirectOut(ApiModel):
    url: str


class PaymentOut(ApiModel):
    id: uuid.UUID
    amount_cents: int
    currency: str
    status: PaymentStatus
    description: str | None
    invoice_url: str | None
    occurred_at: datetime


class OrganizationBillingOut(ApiModel):
    subscription: SubscriptionOut
    seats_used: int
    pending_invitations: int
    # None: no limit.
    seat_limit: int | None
    api_access: bool
    pdf_reports: bool
