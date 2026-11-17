from __future__ import annotations

import uuid
from datetime import UTC, date, datetime, timedelta
from typing import Annotated, Literal

from pydantic import ConfigDict, Field, field_validator, model_validator

from app.models.enums import (
    ConsentType,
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


# --- Saving a browser-processed session -------------------------------------

AlgorithmName = Literal["GREEN", "CHROM", "POS", "ICA"]
WindowStatus = Literal["valid", "flat", "motion", "band_edge", "low_snr"]
FailureReasonName = Literal[
    "insufficient_duration", "no_signal", "excessive_motion", "low_signal_quality", "unstable_estimate"
]
Finite = Annotated[float, Field(allow_inf_nan=False)]
MAX_SESSION_SECONDS = 600
MAX_QUALITY_WINDOWS = 600
CLOCK_SKEW = timedelta(minutes=5)
MAX_SAVE_DELAY = timedelta(hours=24)


class StrictIn(ApiModel):
    # Unknown fields are rejected, so nothing beyond these derived values (such as images, frames or a
    # client-chosen value status) can be submitted.
    model_config = ConfigDict(**ApiModel.model_config, extra="forbid")


class QualityWindowIn(StrictIn):
    start_s: Finite = Field(ge=0, le=MAX_SESSION_SECONDS)
    end_s: Finite = Field(ge=0, le=MAX_SESSION_SECONDS)
    status: WindowStatus
    snr_db: Finite | None = Field(default=None, ge=-100, le=100)
    heart_rate_bpm: Finite | None = Field(default=None, ge=30, le=260)
    motion_fraction: Finite = Field(ge=0, le=1)

    @model_validator(mode="after")
    def _order(self) -> QualityWindowIn:
        if self.end_s <= self.start_s:
            raise ValueError("Window end must be after its start.")
        return self


class HeartRateResultIn(StrictIn):
    """Result of the in-browser heart-rate module. A value is only accepted with status "ok"."""

    status: Literal["ok", "failed"]
    heart_rate_bpm: Finite | None = Field(default=None, ge=40, le=240)
    failure_reason: FailureReasonName | None = None
    confidence: Finite = Field(ge=0, le=1)
    snr_db: Finite | None = Field(default=None, ge=-100, le=100)
    coverage: Finite = Field(ge=0, le=1)
    stability: Finite | None = Field(default=None, ge=0, le=1)
    peak_heart_rate_bpm: Finite | None = Field(default=None, ge=30, le=260)
    peak_agreement: bool | None = None
    beats: int = Field(ge=0, le=2000)

    @model_validator(mode="after")
    def _status_matches_value(self) -> HeartRateResultIn:
        if self.status == "ok" and (self.heart_rate_bpm is None or self.failure_reason is not None):
            raise ValueError("A successful estimate needs a value and no failure reason.")
        if self.status == "failed" and (self.heart_rate_bpm is not None or self.failure_reason is None):
            raise ValueError("A failed estimate must carry a failure reason and no value.")
        return self


PrvFailureName = Literal[
    "heart_rate_unavailable",
    "frame_rate_too_low",
    "insufficient_duration",
    "timing_noise_too_high",
    "too_many_artifacts",
    "too_few_beats",
]
RespirationFailureName = Literal[
    "heart_rate_unavailable",
    "insufficient_duration",
    "too_few_beats",
    "no_respiratory_modulation",
    "modulations_disagree",
]


class PrvResultIn(StrictIn):
    """Camera pulse-rate variability from the browser (EXPERIMENTAL). Indices only with status "ok"."""

    status: Literal["ok", "failed"]
    failure_reason: PrvFailureName | None = None
    mean_ibi_ms: Finite | None = Field(default=None, ge=250, le=1500)
    sdnn_ms: Finite | None = Field(default=None, ge=0, le=500)
    rmssd_ms: Finite | None = Field(default=None, ge=0, le=500)
    pnn50_pct: Finite | None = Field(default=None, ge=0, le=100)
    timing_noise_ms: Finite | None = Field(default=None, ge=0, le=10_000)
    rmssd_noise_floor_ms: Finite | None = Field(default=None, ge=0, le=100_000)
    beats: int = Field(ge=0, le=2000)
    intervals_accepted: int = Field(ge=0, le=2000)
    intervals_total: int = Field(ge=0, le=2000)
    artifact_fraction: Finite = Field(ge=0, le=1)

    @model_validator(mode="after")
    def _status_matches_values(self) -> PrvResultIn:
        indices = (self.mean_ibi_ms, self.rmssd_ms, self.pnn50_pct)
        if self.status == "ok" and (any(v is None for v in indices) or self.failure_reason is not None):
            raise ValueError("Accepted PRV needs mean IBI, RMSSD and pNN50 and no failure reason.")
        if self.status == "failed" and (
            any(v is not None for v in (*indices, self.sdnn_ms)) or self.failure_reason is None
        ):
            raise ValueError("Failed PRV must carry a failure reason and no indices.")
        if self.intervals_accepted > self.intervals_total:
            raise ValueError("More accepted than total intervals.")
        return self


class RespirationResultIn(StrictIn):
    """Breathing rate from respiratory modulation of the pulse (EXPERIMENTAL)."""

    status: Literal["ok", "failed"]
    failure_reason: RespirationFailureName | None = None
    rate_per_min: Finite | None = Field(default=None, ge=4, le=60)
    am_rate_per_min: Finite | None = Field(default=None, ge=0, le=120)
    fm_rate_per_min: Finite | None = Field(default=None, ge=0, le=120)

    @model_validator(mode="after")
    def _status_matches_value(self) -> RespirationResultIn:
        if self.status == "ok" and (self.rate_per_min is None or self.failure_reason is not None):
            raise ValueError("An accepted breathing rate needs a value and no failure reason.")
        if self.status == "failed" and (self.rate_per_min is not None or self.failure_reason is None):
            raise ValueError("A failed breathing rate must carry a failure reason and no value.")
        return self


class AnalysisParametersIn(StrictIn):
    fs: Finite = Field(ge=10, le=240)
    band_hz: tuple[Finite, Finite]
    window_s: Finite = Field(ge=2, le=60)
    step_s: Finite = Field(gt=0, le=60)
    min_window_snr_db: Finite = Field(ge=-20, le=40)

    @field_validator("band_hz")
    @classmethod
    def _band(cls, value: tuple[float, float]) -> tuple[float, float]:
        if not 0 < value[0] < value[1] <= 10:
            raise ValueError("Invalid pass band.")
        return value


class MeasurementCreate(StrictIn):
    """A session processed in the browser. Only derived values — there is no field for video or images.

    ``consent`` records the user's explicit consent to store derived measurements; it is required when no
    active storage consent exists.
    """

    consent: bool = False
    # Measuring a participant (professional accounts): requires the participant's active consent.
    participant_id: uuid.UUID | None = None
    started_at: datetime
    ended_at: datetime
    duration_seconds: Finite = Field(gt=0, le=MAX_SESSION_SECONDS)
    mean_frame_rate: Finite | None = Field(default=None, gt=0, le=240)
    algorithm: AlgorithmName
    algorithm_version: str = Field(pattern=r"^\d{1,3}\.\d{1,3}\.\d{1,3}$")
    heart_rate: HeartRateResultIn
    prv: PrvResultIn | None = None
    respiration: RespirationResultIn | None = None
    quality_windows: list[QualityWindowIn] = Field(default_factory=list, max_length=MAX_QUALITY_WINDOWS)
    parameters: AnalysisParametersIn

    @model_validator(mode="after")
    def _timing(self) -> MeasurementCreate:
        if self.started_at.tzinfo is None or self.ended_at.tzinfo is None:
            raise ValueError("Timestamps must include a time zone.")
        now = datetime.now(UTC)
        if self.ended_at < self.started_at:
            raise ValueError("`ended_at` must not be before `started_at`.")
        if self.ended_at > now + CLOCK_SKEW:
            raise ValueError("`ended_at` is in the future.")
        if self.started_at < now - MAX_SAVE_DELAY:
            raise ValueError("Sessions can only be saved within 24 hours of recording.")
        if self.duration_seconds > (self.ended_at - self.started_at).total_seconds() + 2:
            raise ValueError("`duration_seconds` exceeds the recorded time span.")
        if self.heart_rate.status == "failed" and (
            (self.prv and self.prv.status == "ok") or (self.respiration and self.respiration.status == "ok")
        ):
            raise ValueError("PRV and breathing rate require an accepted heart-rate estimate.")
        return self


class ConsentOut(ApiModel):
    id: uuid.UUID
    consent_type: ConsentType
    policy_version: str
    granted_at: datetime
    withdrawn_at: datetime | None
    active: bool
    # For consents given to an organisation (contribution to its anonymised statistics).
    organization_id: uuid.UUID | None = None
    organization_name: str | None = None


class ConsentWithdrawOut(ApiModel):
    consents: list[ConsentOut]
    deleted_sessions: int
