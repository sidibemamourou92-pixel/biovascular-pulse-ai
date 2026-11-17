"""Platform administration (SUPER_ADMIN). Account, organisation and billing metadata only:
no measurement data, and nothing that shows who contributes to an organisation's statistics."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import ConfigDict, Field

from app.models.enums import ContactTopic, OrganizationType, UserRole
from app.schemas.billing import PlanOut
from app.schemas.common import ApiModel


class _StrictIn(ApiModel):
    model_config = ConfigDict(**ApiModel.model_config, extra="forbid")


class BillingStatusOut(ApiModel):
    provider: str
    enabled: bool
    webhook_secret_set: bool
    prices_configured: list[str]
    last_event_at: datetime | None
    events_30d: int
    ignored_events_30d: int


class RevenueOut(ApiModel):
    currency: str
    succeeded_cents: int
    failed_count: int


class AdminOverviewOut(ApiModel):
    users_total: int
    users_by_role: dict[str, int]
    users_unverified: int
    users_suspended: int
    organizations_total: int
    organizations_suspended: int
    paid_subscriptions_by_plan: dict[str, int]
    contracts: int
    payments_30d: list[RevenueOut]
    # Platform-wide count only; no per-person data.
    sessions_saved_30d: int
    reports_generated_30d: int
    open_contact_requests: int
    billing: BillingStatusOut


class AdminUserOut(ApiModel):
    id: uuid.UUID
    email: str
    full_name: str
    role: UserRole
    email_verified: bool
    is_active: bool
    created_at: datetime
    last_login_at: datetime | None
    plan: str | None
    organizations: list[str]


class AdminUserList(ApiModel):
    items: list[AdminUserOut]
    total: int


class SuspendIn(_StrictIn):
    reason: str = Field(min_length=3, max_length=500)


class AdminOrganizationOut(ApiModel):
    id: uuid.UUID
    name: str
    slug: str
    type: OrganizationType
    is_active: bool
    created_at: datetime
    member_count: int
    plan: str | None
    managed_by: str | None
    seats: int | None
    seat_limit: int | None
    current_period_end: datetime | None


class AdminOrganizationList(ApiModel):
    items: list[AdminOrganizationOut]
    total: int


class ContractIn(_StrictIn):
    plan_code: Literal["TEAM", "ENTERPRISE"]
    seats: int = Field(ge=1, le=100000)
    current_period_end: datetime | None = None


class AdminPlanOut(PlanOut):
    is_public: bool
    is_active: bool
    # Which intervals have a provider price configured (the identifiers themselves are not needed here).
    provider_prices: list[str]


class AuditEntryOut(ApiModel):
    id: uuid.UUID
    created_at: datetime
    action: str
    actor_email: str | None
    actor_hidden: bool
    organization: str | None
    resource_type: str | None
    resource_id: str | None
    ip_address: str | None
    details: dict[str, Any]


class AuditList(ApiModel):
    items: list[AuditEntryOut]
    total: int


class ContactRequestOut(ApiModel):
    id: uuid.UUID
    created_at: datetime
    name: str
    email: str
    organization: str | None
    topic: ContactTopic
    message: str
    handled_at: datetime | None
