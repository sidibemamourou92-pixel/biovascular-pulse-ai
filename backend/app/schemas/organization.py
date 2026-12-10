from __future__ import annotations

import uuid
from datetime import datetime
from enum import IntEnum
from typing import Literal

from pydantic import ConfigDict, EmailStr, Field

from app.models.enums import OrganizationType, OrgMemberRole, OrgMemberStatus
from app.schemas.common import ApiModel


class OrganizationOut(ApiModel):
    id: uuid.UUID
    name: str
    slug: str
    type: OrganizationType
    data_region: str
    created_at: datetime
    my_role: OrgMemberRole
    member_count: int
    department_count: int
    # Features of the organisation's current plan.
    plan_name: str | None = None
    pdf_reports: bool = False
    api_access: bool = False


class MemberOut(ApiModel):
    id: uuid.UUID
    user_id: uuid.UUID
    full_name: str
    email: str
    role: OrgMemberRole
    status: OrgMemberStatus
    department: str | None
    joined_at: datetime


# --- management -----------------------------------------------------------------


class _StrictIn(ApiModel):
    model_config = ConfigDict(**ApiModel.model_config, extra="forbid")


class DepartmentIn(_StrictIn):
    name: str = Field(min_length=1, max_length=200)


class DepartmentOut(ApiModel):
    id: uuid.UUID
    name: str
    member_count: int


class InvitationCreate(_StrictIn):
    email: EmailStr
    role: OrgMemberRole = OrgMemberRole.MEMBER
    department_id: uuid.UUID | None = None
    send_email: bool = True


class InvitationOut(ApiModel):
    id: uuid.UUID
    email: str
    role: OrgMemberRole
    department: str | None
    expires_at: datetime
    created_at: datetime


class InvitationCreatedOut(InvitationOut):
    # Shown once; only a hash of the token is stored.
    url: str
    emailed: bool


class MemberUpdate(_StrictIn):
    role: OrgMemberRole | None = None
    department_id: uuid.UUID | None = None
    clear_department: bool = False


# --- joining (invitee) --------------------------------------------------------------


class JoinTokenIn(_StrictIn):
    token: str = Field(min_length=20, max_length=200)


class JoinViewOut(ApiModel):
    status: Literal["pending", "accepted", "expired", "revoked"]
    organization_name: str
    role: OrgMemberRole
    # Masked, so a forwarded link reveals little; the full address must match the account.
    email_hint: str
    expires_at: datetime | None


class JoinAcceptOut(ApiModel):
    organization_id: uuid.UUID
    organization_name: str


# --- contribution consent --------------------------------------------------------------


class ContributionIn(_StrictIn):
    contribute: bool


class ContributionOut(ApiModel):
    contributing: bool
    since: datetime | None
    # Statistics use saved measurements; without consent to save them there is nothing to count.
    history_enabled: bool
    statements: list[str]


# --- anonymised statistics ----------------------------------------------------------------


class Distribution(ApiModel):
    """Distribution of per-person medians: each contributor counts once."""

    median: float
    p25: float
    p75: float
    contributors_band: str


class GroupStatistics(ApiModel):
    label: str
    # Null when the group is too small to report without risk of identifying someone.
    contributors_band: str | None
    suppressed: bool
    heart_rate_bpm: Distribution | None
    rmssd_ms: Distribution | None
    breathing_per_min: Distribution | None


class WeeklyPoint(ApiModel):
    week_start: str  # ISO date (Monday)
    suppressed: bool
    median: float | None
    p25: float | None
    p75: float | None
    contributors_band: str | None


class StatisticsDays(IntEnum):
    """Allowed reporting windows. Fixed windows limit differencing between overlapping periods."""

    D30 = 30
    D90 = 90
    D365 = 365


class StatisticsOut(ApiModel):
    organization_name: str
    days: int
    minimum_group_size: int
    active_members: int
    # Counts are reported in bands, and only from the minimum group size, so that
    # changes in them do not reveal when a particular person starts or stops taking part.
    contributors_band: str | None
    sessions_band: str | None
    overall: GroupStatistics
    departments: list[GroupStatistics]
    weekly_heart_rate: list[WeeklyPoint]
    notes: list[str]


# --- API keys ----------------------------------------------------------------------------

ApiScope = Literal["statistics:read"]


class ApiKeyCreate(_StrictIn):
    name: str = Field(min_length=1, max_length=120)
    scopes: list[ApiScope] = Field(default_factory=lambda: ["statistics:read"], min_length=1)
    expires_in_days: int | None = Field(default=None, ge=1, le=730)


class ApiKeyOut(ApiModel):
    id: uuid.UUID
    name: str
    prefix: str
    scopes: list[str]
    created_at: datetime
    last_used_at: datetime | None
    expires_at: datetime | None
    revoked_at: datetime | None


class ApiKeyCreatedOut(ApiKeyOut):
    # The full key is returned once and never stored.
    key: str
