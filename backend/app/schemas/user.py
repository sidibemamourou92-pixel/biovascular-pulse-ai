from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal
from zoneinfo import available_timezones

from pydantic import Field, field_validator

from app.models.enums import OrganizationType, OrgMemberRole, UserRole, VerificationStatus
from app.schemas.common import ApiModel

Environment = Literal["PERSONAL", "PROFESSIONAL", "RESEARCH", "ENTERPRISE", "ADMIN"]

ROLE_ENVIRONMENTS: dict[UserRole, list[Environment]] = {
    UserRole.PERSONAL_USER: ["PERSONAL"],
    UserRole.PROFESSIONAL: ["PERSONAL", "PROFESSIONAL"],
    UserRole.RESEARCHER: ["PERSONAL", "RESEARCH"],
    UserRole.ENTERPRISE_ADMIN: ["PERSONAL", "ENTERPRISE"],
    UserRole.ENTERPRISE_MEMBER: ["PERSONAL", "ENTERPRISE"],
    UserRole.SUPER_ADMIN: ["PERSONAL", "ADMIN"],
}

SUPPORTED_LOCALES = ("en", "fr", "es", "de", "pt", "it", "nl", "ar", "zh", "ja")


class MembershipOut(ApiModel):
    organization_id: uuid.UUID
    organization_name: str
    organization_type: OrganizationType
    role: OrgMemberRole


class ProfessionalProfileOut(ApiModel):
    profession: str | None
    practice_name: str | None
    verification_status: VerificationStatus


class UserOut(ApiModel):
    id: uuid.UUID
    email: str
    full_name: str
    role: UserRole
    email_verified: bool
    locale: str
    timezone: str
    created_at: datetime
    environments: list[Environment]
    memberships: list[MembershipOut]
    professional_profile: ProfessionalProfileOut | None = None


class UserUpdate(ApiModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=200)
    locale: str | None = None
    timezone: str | None = None

    @field_validator("locale")
    @classmethod
    def _locale(cls, v: str | None) -> str | None:
        if v is not None and v not in SUPPORTED_LOCALES:
            raise ValueError(f"Unsupported locale. Supported: {', '.join(SUPPORTED_LOCALES)}")
        return v

    @field_validator("timezone")
    @classmethod
    def _timezone(cls, v: str | None) -> str | None:
        if v is not None and v not in available_timezones():
            raise ValueError("Unknown IANA timezone")
        return v


class DeleteAccountRequest(ApiModel):
    password: str = Field(min_length=1, max_length=128)
