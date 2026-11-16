"""Reports, audit log and contact requests."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, str_enum
from app.models.enums import ContactTopic, ReportFormat, ReportStatus, ReportType


class GeneratedReport(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "generated_reports"

    report_type: Mapped[ReportType] = mapped_column(str_enum(ReportType, "report_type"))
    format: Mapped[ReportFormat] = mapped_column(str_enum(ReportFormat, "report_format"))
    status: Mapped[ReportStatus] = mapped_column(str_enum(ReportStatus, "report_status"))
    requested_by_id: Mapped[uuid.UUID | None] = mapped_column(sa.ForeignKey("users.id", ondelete="SET NULL"))
    # Data subject / scope of the report.
    user_id: Mapped[uuid.UUID | None] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"), index=True)
    participant_id: Mapped[uuid.UUID | None] = mapped_column(
        sa.ForeignKey("participants.id", ondelete="CASCADE"), index=True
    )
    organization_id: Mapped[uuid.UUID | None] = mapped_column(
        sa.ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    session_id: Mapped[uuid.UUID | None] = mapped_column(
        sa.ForeignKey("measurement_sessions.id", ondelete="CASCADE"), index=True
    )
    storage_key: Mapped[str | None] = mapped_column(sa.String(512))
    file_size_bytes: Mapped[int | None]
    checksum_sha256: Mapped[str | None] = mapped_column(sa.String(64))
    parameters: Mapped[dict[str, Any]] = mapped_column(default=dict, server_default=sa.text("'{}'"))
    expires_at: Mapped[datetime | None]


class AuditLog(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Append-only security audit trail. Rows survive user deletion
    (actor reference is nulled) so that security events remain traceable."""

    __tablename__ = "audit_logs"

    action: Mapped[str] = mapped_column(sa.String(64), index=True)
    actor_user_id: Mapped[uuid.UUID | None] = mapped_column(sa.ForeignKey("users.id", ondelete="SET NULL"), index=True)
    organization_id: Mapped[uuid.UUID | None] = mapped_column(
        sa.ForeignKey("organizations.id", ondelete="SET NULL"), index=True
    )
    resource_type: Mapped[str | None] = mapped_column(sa.String(64))
    resource_id: Mapped[str | None] = mapped_column(sa.String(64))
    ip_address: Mapped[str | None] = mapped_column(sa.String(64))
    user_agent: Mapped[str | None] = mapped_column(sa.String(255))
    request_id: Mapped[str | None] = mapped_column(sa.String(64))
    details: Mapped[dict[str, Any]] = mapped_column(default=dict, server_default=sa.text("'{}'"))

    __table_args__ = (sa.Index("ix_audit_logs_created_at", "created_at"),)


class ContactRequest(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "contact_requests"

    name: Mapped[str] = mapped_column(sa.String(200))
    email: Mapped[str] = mapped_column(sa.String(320))
    organization: Mapped[str | None] = mapped_column(sa.String(200))
    topic: Mapped[ContactTopic] = mapped_column(str_enum(ContactTopic, "contact_topic"))
    message: Mapped[str] = mapped_column(sa.Text)
    handled_at: Mapped[datetime | None]
