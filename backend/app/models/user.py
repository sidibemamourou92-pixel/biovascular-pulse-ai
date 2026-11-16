from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, str_enum
from app.models.enums import AuthTokenPurpose, UserRole

if TYPE_CHECKING:
    from app.models.organization import OrganizationMember
    from app.models.professional import ProfessionalProfile


class User(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "users"

    # Stored lower-cased; uniqueness is enforced on the normalised value.
    email: Mapped[str] = mapped_column(sa.String(320), unique=True, index=True)
    # Nullable to allow accounts managed by an external identity provider.
    hashed_password: Mapped[str | None] = mapped_column(sa.String(255))
    full_name: Mapped[str] = mapped_column(sa.String(200))
    role: Mapped[UserRole] = mapped_column(str_enum(UserRole, "user_role"), index=True)
    is_active: Mapped[bool] = mapped_column(sa.Boolean, default=True, server_default=sa.true())
    email_verified_at: Mapped[datetime | None]
    auth_provider: Mapped[str] = mapped_column(sa.String(32), default="local", server_default="local")
    external_auth_id: Mapped[str | None] = mapped_column(sa.String(255))
    locale: Mapped[str] = mapped_column(sa.String(16), default="en", server_default="en")
    timezone: Mapped[str] = mapped_column(sa.String(64), default="UTC", server_default="UTC")
    last_login_at: Mapped[datetime | None]
    # Optional per-user override of the measurement retention period (days).
    measurement_retention_days: Mapped[int | None]

    sessions: Mapped[list[UserSession]] = relationship(
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )
    memberships: Mapped[list[OrganizationMember]] = relationship(
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )
    professional_profile: Mapped[ProfessionalProfile | None] = relationship(
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True, uselist=False
    )

    __table_args__ = (sa.UniqueConstraint("auth_provider", "external_auth_id", name="uq_users_provider_external_id"),)

    @property
    def is_email_verified(self) -> bool:
        return self.email_verified_at is not None


class UserSession(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """A refresh-token backed login session (one per device/browser)."""

    __tablename__ = "user_sessions"

    user_id: Mapped[uuid.UUID] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"), index=True)
    refresh_token_hash: Mapped[str] = mapped_column(sa.String(64), unique=True)
    previous_refresh_token_hash: Mapped[str | None] = mapped_column(sa.String(64), index=True)
    rotated_at: Mapped[datetime | None]
    user_agent: Mapped[str | None] = mapped_column(sa.String(255))
    # Truncated (anonymised) client IP — never the full address.
    ip_address: Mapped[str | None] = mapped_column(sa.String(64))
    last_used_at: Mapped[datetime | None]
    expires_at: Mapped[datetime]
    revoked_at: Mapped[datetime | None]

    user: Mapped[User] = relationship(back_populates="sessions")


class AuthToken(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Single-use token for email verification and password reset.

    Only a SHA-256 hash of the token is stored.
    """

    __tablename__ = "auth_tokens"

    user_id: Mapped[uuid.UUID] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"), index=True)
    purpose: Mapped[AuthTokenPurpose] = mapped_column(str_enum(AuthTokenPurpose, "auth_token_purpose"))
    token_hash: Mapped[str] = mapped_column(sa.String(64), unique=True)
    expires_at: Mapped[datetime]
    consumed_at: Mapped[datetime | None]
