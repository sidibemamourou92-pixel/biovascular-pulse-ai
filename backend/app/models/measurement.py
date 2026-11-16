"""Measurement sessions and derived physiological values.

Raw webcam footage is never stored. A session holds only derived values and
signal-quality metadata. When quality is insufficient the session is marked
FAILED with a reason and no physiological values are recorded (or values are
recorded with status UNAVAILABLE and a NULL value) — values are never invented.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, str_enum
from app.models.enums import (
    MeasurementContext,
    MetricType,
    ProcessingMode,
    QualityClass,
    SessionStatus,
    SignalSource,
    ValueStatus,
)


class MeasurementSession(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "measurement_sessions"

    context: Mapped[MeasurementContext] = mapped_column(str_enum(MeasurementContext, "measurement_context"))
    # Data subject — a platform user (personal context) or a participant.
    user_id: Mapped[uuid.UUID | None] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"))
    participant_id: Mapped[uuid.UUID | None] = mapped_column(sa.ForeignKey("participants.id", ondelete="CASCADE"))
    organization_id: Mapped[uuid.UUID | None] = mapped_column(sa.ForeignKey("organizations.id", ondelete="CASCADE"))
    conducted_by_id: Mapped[uuid.UUID | None] = mapped_column(sa.ForeignKey("users.id", ondelete="SET NULL"))

    status: Mapped[SessionStatus] = mapped_column(str_enum(SessionStatus, "session_status"))
    processing_mode: Mapped[ProcessingMode] = mapped_column(str_enum(ProcessingMode, "processing_mode"))
    algorithm: Mapped[str] = mapped_column(sa.String(32))
    algorithm_version: Mapped[str] = mapped_column(sa.String(32))
    started_at: Mapped[datetime]
    ended_at: Mapped[datetime | None]
    duration_seconds: Mapped[float | None]
    mean_frame_rate: Mapped[float | None]
    failure_reason: Mapped[str | None] = mapped_column(sa.String(255))
    # Non-identifying technical context only (browser family, resolution).
    device_info: Mapped[dict[str, Any]] = mapped_column(default=dict, server_default=sa.text("'{}'"))
    parameters: Mapped[dict[str, Any]] = mapped_column(default=dict, server_default=sa.text("'{}'"))

    measurements: Mapped[list[PhysiologicalMeasurement]] = relationship(
        back_populates="session", cascade="all, delete-orphan", passive_deletes=True
    )
    quality_records: Mapped[list[SignalQualityRecord]] = relationship(
        back_populates="session", cascade="all, delete-orphan", passive_deletes=True
    )

    __table_args__ = (
        sa.CheckConstraint(
            "(user_id IS NOT NULL) OR (participant_id IS NOT NULL)",
            name="has_data_subject",
        ),
        sa.Index("ix_measurement_sessions_user_started", "user_id", "started_at"),
        sa.Index("ix_measurement_sessions_participant_started", "participant_id", "started_at"),
        sa.Index("ix_measurement_sessions_org_started", "organization_id", "started_at"),
    )


class PhysiologicalMeasurement(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "physiological_measurements"

    session_id: Mapped[uuid.UUID] = mapped_column(
        sa.ForeignKey("measurement_sessions.id", ondelete="CASCADE"), index=True
    )
    metric_type: Mapped[MetricType] = mapped_column(str_enum(MetricType, "metric_type"))
    value: Mapped[float | None]
    unit: Mapped[str] = mapped_column(sa.String(16))
    value_status: Mapped[ValueStatus] = mapped_column(str_enum(ValueStatus, "value_status"))
    signal_source: Mapped[SignalSource] = mapped_column(str_enum(SignalSource, "signal_source"))
    # 0..1 confidence produced by the signal-quality module.
    confidence: Mapped[float | None]
    algorithm: Mapped[str] = mapped_column(sa.String(32))
    details: Mapped[dict[str, Any]] = mapped_column(default=dict, server_default=sa.text("'{}'"))

    session: Mapped[MeasurementSession] = relationship(back_populates="measurements")

    __table_args__ = (
        # An UNAVAILABLE value must be NULL; any other status must carry a value.
        sa.CheckConstraint(
            "(value_status = 'UNAVAILABLE' AND value IS NULL) OR (value_status <> 'UNAVAILABLE' AND value IS NOT NULL)",
            name="value_matches_status",
        ),
        sa.CheckConstraint("confidence IS NULL OR (confidence >= 0 AND confidence <= 1)", name="confidence_range"),
        sa.UniqueConstraint("session_id", "metric_type", name="uq_measurements_session_metric"),
    )


class SignalQualityRecord(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Signal quality for a whole session (window bounds NULL) or a time window."""

    __tablename__ = "signal_quality_records"

    session_id: Mapped[uuid.UUID] = mapped_column(
        sa.ForeignKey("measurement_sessions.id", ondelete="CASCADE"), index=True
    )
    window_start_s: Mapped[float | None]
    window_end_s: Mapped[float | None]
    motion_score: Mapped[float | None]
    lighting_score: Mapped[float | None]
    face_visibility_score: Mapped[float | None]
    snr_db: Mapped[float | None]
    stability_score: Mapped[float | None]
    overall_confidence: Mapped[float | None]
    quality_class: Mapped[QualityClass] = mapped_column(str_enum(QualityClass, "quality_class"))
    details: Mapped[dict[str, Any]] = mapped_column(default=dict, server_default=sa.text("'{}'"))

    session: Mapped[MeasurementSession] = relationship(back_populates="quality_records")
