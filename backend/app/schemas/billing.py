from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from app.models.enums import BillingInterval, PlanAudience, SubscriptionStatus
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
    # Whether self-service plan changes are available (requires a configured
    # payment provider).
    billing_enabled: bool
