from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING, Any

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, str_enum
from app.db.types import EncryptedString
from app.models.enums import ConsentType, ParticipantStatus, VerificationStatus

if TYPE_CHECKING:
    from app.models.user import User


class ProfessionalProfile(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "professional_profiles"

    user_id: Mapped[uuid.UUID] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    profession: Mapped[str | None] = mapped_column(sa.String(120))
    practice_name: Mapped[str | None] = mapped_column(sa.String(200))
    license_number: Mapped[str | None] = mapped_column(EncryptedString())
    license_country: Mapped[str | None] = mapped_column(sa.String(2))
    verification_status: Mapped[VerificationStatus] = mapped_column(
        str_enum(VerificationStatus, "verification_status"), default=VerificationStatus.PENDING
    )

    user: Mapped[User] = relationship(back_populates="professional_profile")


class Participant(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """A person measured within a professional, research or enterprise context.

    Data minimisation: participants are identified by a pseudonymous code.
    Direct identifiers are optional and encrypted at rest. Access is governed
    by consent_records — a professional may only see participants who granted
    PROFESSIONAL_ACCESS consent that has not been withdrawn.
    """

    __tablename__ = "participants"

    # Exactly one owning scope: an individual professional/researcher or an
    # organisation (tenant).
    owner_user_id: Mapped[uuid.UUID | None] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"), index=True)
    organization_id: Mapped[uuid.UUID | None] = mapped_column(
        sa.ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    # Set when the participant has their own account (after accepting an invitation).
    linked_user_id: Mapped[uuid.UUID | None] = mapped_column(sa.ForeignKey("users.id", ondelete="SET NULL"), index=True)
    pseudonymous_code: Mapped[str] = mapped_column(sa.String(64))
    display_name: Mapped[str | None] = mapped_column(EncryptedString())
    contact_email: Mapped[str | None] = mapped_column(EncryptedString())
    birth_year: Mapped[int | None] = mapped_column(sa.SmallInteger)
    notes: Mapped[str | None] = mapped_column(EncryptedString())
    status: Mapped[ParticipantStatus] = mapped_column(
        str_enum(ParticipantStatus, "participant_status"), default=ParticipantStatus.INVITED
    )

    __table_args__ = (
        sa.CheckConstraint(
            "(owner_user_id IS NOT NULL) <> (organization_id IS NOT NULL)",
            name="exactly_one_owner_scope",
        ),
        sa.UniqueConstraint("owner_user_id", "pseudonymous_code", name="uq_participants_owner_code"),
        sa.UniqueConstraint("organization_id", "pseudonymous_code", name="uq_participants_org_code"),
    )


class ConsentRecord(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Auditable consent grant. Withdrawal sets ``withdrawn_at``; records are
    never updated otherwise so they remain evidence of what was agreed."""

    __tablename__ = "consent_records"

    consent_type: Mapped[ConsentType] = mapped_column(str_enum(ConsentType, "consent_type"), index=True)
    # The data subject: either a platform user or a participant.
    user_id: Mapped[uuid.UUID | None] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"), index=True)
    participant_id: Mapped[uuid.UUID | None] = mapped_column(
        sa.ForeignKey("participants.id", ondelete="CASCADE"), index=True
    )
    # The recipient of the grant, when applicable.
    granted_to_user_id: Mapped[uuid.UUID | None] = mapped_column(
        sa.ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    organization_id: Mapped[uuid.UUID | None] = mapped_column(
        sa.ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    policy_version: Mapped[str] = mapped_column(sa.String(32))
    scope: Mapped[dict[str, Any]] = mapped_column(default=dict, server_default=sa.text("'{}'"))
    granted_at: Mapped[datetime] = mapped_column(sa.DateTime(timezone=True), server_default=sa.func.now())
    withdrawn_at: Mapped[datetime | None]

    __table_args__ = (
        sa.CheckConstraint(
            "(user_id IS NOT NULL) OR (participant_id IS NOT NULL)",
            name="has_data_subject",
        ),
    )

    @property
    def is_active(self) -> bool:
        return self.withdrawn_at is None


class ParticipantInvitation(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Invitation for a participant to grant (and later withdraw) PROFESSIONAL_ACCESS consent.

    Only a SHA-256 hash of the link token is stored. The token can accept the
    invitation until ``expires_at``; after acceptance it remains the
    participant's private link to review or withdraw their consent, until it is
    revoked (a newer invitation replaces it) or the consent is withdrawn.
    """

    __tablename__ = "participant_invitations"

    participant_id: Mapped[uuid.UUID] = mapped_column(sa.ForeignKey("participants.id", ondelete="CASCADE"), index=True)
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(sa.ForeignKey("users.id", ondelete="SET NULL"))
    token_hash: Mapped[str] = mapped_column(sa.String(64), unique=True)
    expires_at: Mapped[datetime]
    accepted_at: Mapped[datetime | None]
    revoked_at: Mapped[datetime | None]
