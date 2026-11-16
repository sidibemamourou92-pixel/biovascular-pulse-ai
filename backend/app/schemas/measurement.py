from __future__ import annotations

import uuid
from datetime import date, datetime

from app.models.enums import (
    MeasurementContext,
    MetricType,
    ProcessingMode,
    QualityClass,
    SessionStatus,
    SignalSource,
    ValueStatus,
)
from app.schemas.common import ApiModel


class MetricValueOut(ApiModel):
    metric_type: MetricType
    value: float | None
    unit: str
    value_status: ValueStatus
    signal_source: SignalSource
    confidence: float | None
    algorithm: str


class SignalQualityOut(ApiModel):
    window_start_s: float | None
    window_end_s: float | None
    motion_score: float | None
    lighting_score: float | None
    face_visibility_score: float | None
    snr_db: float | None
    stability_score: float | None
    overall_confidence: float | None
    quality_class: QualityClass


class SessionSummaryOut(ApiModel):
    id: uuid.UUID
    context: MeasurementContext
    status: SessionStatus
    processing_mode: ProcessingMode
    algorithm: str
    algorithm_version: str
    started_at: datetime
    ended_at: datetime | None
    duration_seconds: float | None
    failure_reason: str | None
    heart_rate: MetricValueOut | None
    quality_class: QualityClass | None


class SessionDetailOut(SessionSummaryOut):
    mean_frame_rate: float | None
    measurements: list[MetricValueOut]
    quality: SignalQualityOut | None
    quality_windows: list[SignalQualityOut]


class SessionListOut(ApiModel):
    items: list[SessionSummaryOut]
    total: int
    limit: int
    offset: int


class DailyMetricPoint(ApiModel):
    date: date
    mean: float
    min: float
    max: float
    sessions: int


class MeasurementSummaryOut(ApiModel):
    range_start: datetime
    range_end: datetime
    total_sessions: int
    completed_sessions: int
    failed_sessions: int
    total_duration_seconds: float
    latest_session: SessionDetailOut | None
    heart_rate_daily: list[DailyMetricPoint]


class DeletedCountOut(ApiModel):
    deleted: int
