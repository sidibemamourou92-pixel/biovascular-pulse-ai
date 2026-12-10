"""Professional workspace: participants and their consent (PROFESSIONAL_ACCESS)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Literal

from pydantic import ConfigDict, EmailStr, Field, field_validator

from app.models.enums import ParticipantStatus
from app.schemas.common import ApiModel


class _StrictIn(ApiModel):
    model_config = ConfigDict(**ApiModel.model_config, extra="forbid")


class ParticipantCreate(_StrictIn):
    # Pseudonymous code shown everywhere in the workspace; generated when omitted.
    pseudonymous_code: str | None = Field(default=None, pattern=r"^[A-Za-z0-9_-]{2,32}$")
    display_name: str | None = Field(default=None, max_length=120)
    contact_email: EmailStr | None = None
    birth_year: int | None = Field(default=None, ge=1900, le=datetime.now(UTC).year)
    notes: str | None = Field(default=None, max_length=2000)
    send_invitation_email: bool = False


class ParticipantUpdate(_StrictIn):
    display_name: str | None = Field(default=None, max_length=120)
    contact_email: EmailStr | None = None
    birth_year: int | None = Field(default=None, ge=1900, le=datetime.now(UTC).year)
    notes: str | None = Field(default=None, max_length=2000)


class ParticipantConsentOut(ApiModel):
    active: bool
    granted_at: datetime | None
    withdrawn_at: datetime | None
    policy_version: str | None


class ParticipantOut(ApiModel):
    id: uuid.UUID
    pseudonymous_code: str
    display_name: str | None
    contact_email: str | None
    birth_year: int | None
    notes: str | None
    status: ParticipantStatus
    consent: ParticipantConsentOut | None
    # Only counted while consent is active; otherwise null (no access to the data).
    session_count: int | None
    last_session_at: datetime | None
    invitation_expires_at: datetime | None
    # A consent link exists that can still be used to give consent.
    invitation_pending: bool
    created_at: datetime


class InvitationOut(ApiModel):
    # The link is shown once; only a hash of its token is stored.
    url: str
    expires_at: datetime
    emailed: bool


class ParticipantCreatedOut(ApiModel):
    participant: ParticipantOut
    invitation: InvitationOut


class InvitationCreate(_StrictIn):
    send_email: bool = False


# --- public consent page ------------------------------------------------------

ConsentLinkStatus = Literal["pending", "active", "withdrawn", "expired", "revoked"]


class ConsentTokenIn(_StrictIn):
    token: str = Field(min_length=20, max_length=200)


class ConsentAcceptIn(ConsentTokenIn):
    confirm: bool

    @field_validator("confirm")
    @classmethod
    def _confirmed(cls, value: bool) -> bool:
        if value is not True:
            raise ValueError("Consent must be confirmed explicitly.")
        return value


class ConsentViewOut(ApiModel):
    status: ConsentLinkStatus
    participant_code: str
    professional_name: str
    practice_name: str | None
    profession: str | None
    statements: list[str]
    policy_version: str
    granted_at: datetime | None
    withdrawn_at: datetime | None
    expires_at: datetime | None


class ConsentWithdrawOut(ApiModel):
    status: ConsentLinkStatus
    deleted_sessions: int
