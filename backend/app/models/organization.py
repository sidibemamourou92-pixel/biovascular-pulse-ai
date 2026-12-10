from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING, Any

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, str_enum
from app.db.types import EncryptedString
from app.models.enums import OrganizationType, OrgMemberRole, OrgMemberStatus

if TYPE_CHECKING:
    from app.models.user import User


class Organization(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Tenant boundary. Every organisation-scoped row carries organization_id."""

    __tablename__ = "organizations"

    name: Mapped[str] = mapped_column(sa.String(200))
    slug: Mapped[str] = mapped_column(sa.String(120), unique=True, index=True)
    type: Mapped[OrganizationType] = mapped_column(str_enum(OrganizationType, "organization_type"))
    is_active: Mapped[bool] = mapped_column(sa.Boolean, default=True, server_default=sa.true())
    # Preferred data-residency region (e.g. "eu", "us"). Used for routing data
    # to regional storage once multi-region deployment is enabled.
    data_region: Mapped[str] = mapped_column(sa.String(16), default="eu", server_default="eu")
    settings: Mapped[dict[str, Any]] = mapped_column(default=dict, server_default=sa.text("'{}'"))

    members: Mapped[list[OrganizationMember]] = relationship(
        back_populates="organization", cascade="all, delete-orphan", passive_deletes=True
    )
    departments: Mapped[list[Department]] = relationship(
        back_populates="organization", cascade="all, delete-orphan", passive_deletes=True
    )


class Department(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "departments"

    organization_id: Mapped[uuid.UUID] = mapped_column(
        sa.ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(sa.String(200))

    organization: Mapped[Organization] = relationship(back_populates="departments")

    __table_args__ = (sa.UniqueConstraint("organization_id", "name", name="uq_departments_org_name"),)


class OrganizationMember(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "organization_members"

    organization_id: Mapped[uuid.UUID] = mapped_column(
        sa.ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"), index=True)
    role: Mapped[OrgMemberRole] = mapped_column(str_enum(OrgMemberRole, "org_member_role"))
    status: Mapped[OrgMemberStatus] = mapped_column(
        str_enum(OrgMemberStatus, "org_member_status"), default=OrgMemberStatus.ACTIVE
    )
    department_id: Mapped[uuid.UUID | None] = mapped_column(
        sa.ForeignKey("departments.id", ondelete="SET NULL"), index=True
    )

    organization: Mapped[Organization] = relationship(back_populates="members")
    user: Mapped[User] = relationship(back_populates="memberships")

    __table_args__ = (sa.UniqueConstraint("organization_id", "user_id", name="uq_org_members_org_user"),)


class ApiKey(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Organisation API key. Only the prefix (for lookup) and a SHA-256 hash of
    the full key are stored; the plaintext key is shown once at creation."""

    __tablename__ = "api_keys"

    organization_id: Mapped[uuid.UUID] = mapped_column(
        sa.ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(sa.ForeignKey("users.id", ondelete="SET NULL"))
    name: Mapped[str] = mapped_column(sa.String(120))
    prefix: Mapped[str] = mapped_column(sa.String(16), unique=True)
    key_hash: Mapped[str] = mapped_column(sa.String(64), unique=True)
    scopes: Mapped[list[str]] = mapped_column(default=list, server_default=sa.text("'[]'"))
    last_used_at: Mapped[datetime | None]
    expires_at: Mapped[datetime | None]
    revoked_at: Mapped[datetime | None]


class OrganizationInvitation(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Invitation to join an organisation.

    The invitee's email is encrypted at rest; only a SHA-256 hash of the link
    token is stored. Accepting requires an account whose verified email matches.
    """

    __tablename__ = "organization_invitations"

    organization_id: Mapped[uuid.UUID] = mapped_column(
        sa.ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    email: Mapped[str] = mapped_column(EncryptedString())
    role: Mapped[OrgMemberRole] = mapped_column(str_enum(OrgMemberRole, "org_member_role"))
    department_id: Mapped[uuid.UUID | None] = mapped_column(sa.ForeignKey("departments.id", ondelete="SET NULL"))
    invited_by_id: Mapped[uuid.UUID | None] = mapped_column(sa.ForeignKey("users.id", ondelete="SET NULL"))
    token_hash: Mapped[str] = mapped_column(sa.String(64), unique=True)
    expires_at: Mapped[datetime]
    accepted_at: Mapped[datetime | None]
    revoked_at: Mapped[datetime | None]
