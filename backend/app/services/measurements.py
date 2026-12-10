"""Create, read and delete a user's own measurement history.

All queries are scoped to the data subject (``user_id``). Organisation and
professional access paths will be added with their own consent checks; they
must never reuse these helpers without that scoping.
"""

from __future__ import annotations

import uuid
from collections import defaultdict
from datetime import UTC, datetime
from statistics import mean
from zoneinfo import ZoneInfo

from fastapi import Request
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import ForbiddenError, NotFoundError, ValidationFailedError
from app.models.enums import (
    ConsentType,
    MeasurementContext,
    MetricType,
    ProcessingMode,
    QualityClass,
    SessionStatus,
    SignalSource,
    UserRole,
    ValueStatus,
)
from app.models.measurement import MeasurementSession, PhysiologicalMeasurement, SignalQualityRecord
from app.models.user import User
from app.schemas.measurement import (
    DailyMetricPoint,
    MeasurementCreate,
    MeasurementSummaryOut,
    MetricValueOut,
    QualityWindowIn,
    SessionDetailOut,
    SessionSummaryOut,
    SignalQualityOut,
)
from app.services import consents, participants

MAX_SUMMARY_SESSIONS = 5000

# Server-side policy (mirrors app.signal.heart_rate): the client cannot choose
# how a value is labelled.
MIN_CONFIDENCE = 0.5
GOOD_WINDOW_SNR_DB = 6.0
# Accepted camera heart-rate values are ESTIMATED; MEASURED is reserved until
# the engine is validated against a reference device.
ACCEPTED_VALUE_STATUS = ValueStatus.ESTIMATED
# Pulse-rate variability and breathing rate are modules under validation.
EXPERIMENTAL_VALUE_STATUS = ValueStatus.EXPERIMENTAL


def _experimental(
    metric: MetricType, value: float | None, unit: str, algorithm: str, details: dict, digits: int = 1
) -> PhysiologicalMeasurement:
    return PhysiologicalMeasurement(
        metric_type=metric,
        value=round(value, digits) if value is not None else None,
        unit=unit,
        value_status=EXPERIMENTAL_VALUE_STATUS if value is not None else ValueStatus.UNAVAILABLE,
        signal_source=SignalSource.CAMERA_RPPG,
        confidence=None,
        algorithm=algorithm,
        details=details,
    )


def _overall_quality(session: MeasurementSession):
    return next((q for q in session.quality_records if q.window_start_s is None), None)


def _heart_rate(session: MeasurementSession) -> MetricValueOut | None:
    hr = next((m for m in session.measurements if m.metric_type == MetricType.HEART_RATE), None)
    return MetricValueOut.model_validate(hr) if hr else None


def to_summary(session: MeasurementSession) -> SessionSummaryOut:
    quality = _overall_quality(session)
    return SessionSummaryOut(
        id=session.id,
        context=session.context,
        status=session.status,
        processing_mode=session.processing_mode,
        algorithm=session.algorithm,
        algorithm_version=session.algorithm_version,
        started_at=session.started_at,
        ended_at=session.ended_at,
        duration_seconds=session.duration_seconds,
        failure_reason=session.failure_reason,
        heart_rate=_heart_rate(session),
        quality_class=quality.quality_class if quality else None,
    )


def to_detail(session: MeasurementSession) -> SessionDetailOut:
    quality = _overall_quality(session)
    windows = sorted(
        (q for q in session.quality_records if q.window_start_s is not None), key=lambda q: q.window_start_s or 0
    )
    return SessionDetailOut(
        **to_summary(session).model_dump(),
        mean_frame_rate=session.mean_frame_rate,
        measurements=[MetricValueOut.model_validate(m) for m in session.measurements],
        quality=SignalQualityOut.model_validate(quality) if quality else None,
        quality_windows=[SignalQualityOut.model_validate(q) for q in windows],
    )


def _scoped(user_id: uuid.UUID, start: datetime | None, end: datetime | None):
    stmt = select(MeasurementSession).where(MeasurementSession.user_id == user_id)
    if start is not None:
        stmt = stmt.where(MeasurementSession.started_at >= start)
    if end is not None:
        stmt = stmt.where(MeasurementSession.started_at < end)
    return stmt


def list_sessions(
    db: Session, user_id: uuid.UUID, *, start: datetime | None, end: datetime | None, limit: int, offset: int
) -> tuple[list[SessionSummaryOut], int]:
    base = _scoped(user_id, start, end)
    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    rows = db.scalars(
        base.options(selectinload(MeasurementSession.measurements), selectinload(MeasurementSession.quality_records))
        .order_by(MeasurementSession.started_at.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    return [to_summary(s) for s in rows], total


def get_session(db: Session, user_id: uuid.UUID, session_id: uuid.UUID) -> SessionDetailOut:
    session = db.scalar(
        _scoped(user_id, None, None)
        .where(MeasurementSession.id == session_id)
        .options(selectinload(MeasurementSession.measurements), selectinload(MeasurementSession.quality_records))
    )
    if session is None:
        # 404 rather than 403: never confirm that another user's session exists.
        raise NotFoundError("Measurement session not found.")
    return to_detail(session)


def summarize(db: Session, user_id: uuid.UUID, *, start: datetime, end: datetime, tz: str) -> MeasurementSummaryOut:
    sessions = db.scalars(
        _scoped(user_id, start, end)
        .options(selectinload(MeasurementSession.measurements), selectinload(MeasurementSession.quality_records))
        .order_by(MeasurementSession.started_at.desc())
        .limit(MAX_SUMMARY_SESSIONS)
    ).all()

    zone = ZoneInfo(tz)
    daily: dict = defaultdict(list)
    for s in sessions:
        if s.status != SessionStatus.COMPLETED:
            continue
        hr = next(
            (
                m
                for m in s.measurements
                if m.metric_type == MetricType.HEART_RATE
                and m.value_status != ValueStatus.UNAVAILABLE
                and m.value is not None
            ),
            None,
        )
        if hr is not None:
            daily[s.started_at.astimezone(zone).date()].append(hr.value)

    return MeasurementSummaryOut(
        range_start=start,
        range_end=end,
        total_sessions=len(sessions),
        completed_sessions=sum(1 for s in sessions if s.status == SessionStatus.COMPLETED),
        failed_sessions=sum(1 for s in sessions if s.status == SessionStatus.FAILED),
        total_duration_seconds=round(
            sum(s.duration_seconds or 0 for s in sessions if s.status == SessionStatus.COMPLETED), 1
        ),
        latest_session=to_detail(sessions[0]) if sessions else None,
        heart_rate_daily=[
            DailyMetricPoint(
                date=day,
                mean=round(sum(values) / len(values), 1),
                min=round(min(values), 1),
                max=round(max(values), 1),
                sessions=len(values),
            )
            for day, values in sorted(daily.items())
        ],
    )


def delete_session(db: Session, user_id: uuid.UUID, session_id: uuid.UUID) -> None:
    session = db.scalar(_scoped(user_id, None, None).where(MeasurementSession.id == session_id))
    if session is None:
        raise NotFoundError("Measurement session not found.")
    db.delete(session)


def delete_all_sessions(db: Session, user_id: uuid.UUID) -> int:
    """Delete the user's entire measurement history. Child rows (values,
    quality records, session reports) are removed by ON DELETE CASCADE."""
    result = db.execute(delete(MeasurementSession).where(MeasurementSession.user_id == user_id))
    return result.rowcount or 0


def session_quality_class(status: str, confidence: float, failure_reason: str | None) -> QualityClass:
    if status == "failed":
        no_signal = failure_reason in ("no_signal", "insufficient_duration")
        return QualityClass.UNUSABLE if no_signal else QualityClass.POOR
    if confidence >= 0.9:
        return QualityClass.EXCELLENT
    if confidence >= 0.75:
        return QualityClass.GOOD
    return QualityClass.FAIR


def window_quality_class(w: QualityWindowIn) -> QualityClass:
    if w.status == "flat":
        return QualityClass.UNUSABLE
    if w.status != "valid":
        return QualityClass.POOR
    return QualityClass.GOOD if (w.snr_db or 0) >= GOOD_WINDOW_SNR_DB else QualityClass.FAIR


def sessions_this_month(db: Session, user_id: uuid.UUID) -> int:
    """Sessions saved this month by the user — their own and those conducted for participants."""
    now = datetime.now(UTC)
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    stmt = select(MeasurementSession).where(
        (MeasurementSession.user_id == user_id) | (MeasurementSession.conducted_by_id == user_id),
        MeasurementSession.started_at >= month_start,
    )
    return db.scalar(select(func.count()).select_from(stmt.subquery())) or 0


def create_session(
    db: Session, user: User, data: MeasurementCreate, *, monthly_limit: int | None, request: Request | None
) -> SessionDetailOut:
    participant = None
    if data.participant_id is not None:
        # A session for a participant: the legal basis is the participant's own active
        # PROFESSIONAL_ACCESS consent granted to this professional, not the professional's consent.
        if user.role != UserRole.PROFESSIONAL:
            raise ForbiddenError("Only professional accounts can measure participants.", code="not_a_professional")
        participant = participants.participant_for_measurement(db, user, data.participant_id)
    elif consents.active_consent(db, user.id, ConsentType.CLOUD_MEASUREMENT_STORAGE) is None:
        if not data.consent:
            raise ForbiddenError(
                "Your consent is required before derived measurements can be stored.", code="consent_required"
            )
        consents.grant(db, user.id, ConsentType.CLOUD_MEASUREMENT_STORAGE, request=request, source="measurement_save")

    if monthly_limit is not None and sessions_this_month(db, user.id) >= monthly_limit:
        raise ForbiddenError(f"Your plan allows {monthly_limit} saved sessions per month.", code="plan_limit_reached")

    hr = data.heart_rate
    if hr.status == "ok" and hr.confidence < MIN_CONFIDENCE:
        raise ValidationFailedError(
            "A heart-rate value below the minimum confidence cannot be stored.", code="confidence_too_low"
        )
    if any(w.end_s > data.duration_seconds + 1 for w in data.quality_windows):
        raise ValidationFailedError("Quality windows extend beyond the session.", code="invalid_windows")

    ok = hr.status == "ok"
    quality = session_quality_class(hr.status, hr.confidence, hr.failure_reason)
    session = MeasurementSession(
        context=MeasurementContext.PROFESSIONAL if participant else MeasurementContext.PERSONAL,
        user_id=None if participant else user.id,
        participant_id=participant.id if participant else None,
        conducted_by_id=user.id,
        status=SessionStatus.COMPLETED if ok else SessionStatus.FAILED,
        processing_mode=ProcessingMode.BROWSER,
        algorithm=data.algorithm,
        algorithm_version=data.algorithm_version,
        started_at=data.started_at,
        ended_at=data.ended_at,
        duration_seconds=round(data.duration_seconds, 2),
        mean_frame_rate=round(data.mean_frame_rate, 2) if data.mean_frame_rate else None,
        failure_reason=None if ok else hr.failure_reason,
        device_info={},
        parameters=data.parameters.model_dump(mode="json"),
    )
    session.measurements.append(
        PhysiologicalMeasurement(
            metric_type=MetricType.HEART_RATE,
            value=round(hr.heart_rate_bpm, 1) if ok and hr.heart_rate_bpm is not None else None,
            unit="bpm",
            value_status=ACCEPTED_VALUE_STATUS if ok else ValueStatus.UNAVAILABLE,
            signal_source=SignalSource.CAMERA_RPPG,
            confidence=round(hr.confidence, 4),
            algorithm=data.algorithm,
            details={
                "snr_db": hr.snr_db,
                "coverage": hr.coverage,
                "stability": hr.stability,
                "peak_heart_rate_bpm": hr.peak_heart_rate_bpm,
                "peak_agreement": hr.peak_agreement,
                "beats": hr.beats,
                "failure_reason": hr.failure_reason,
            },
        )
    )
    if data.prv is not None:
        p = data.prv
        details = {
            "failure_reason": p.failure_reason,
            "timing_noise_ms": p.timing_noise_ms,
            "rmssd_noise_floor_ms": p.rmssd_noise_floor_ms,
            "beats": p.beats,
            "intervals_accepted": p.intervals_accepted,
            "intervals_total": p.intervals_total,
            "artifact_fraction": p.artifact_fraction,
            "note": "Camera pulse-rate variability (PRV); not ECG-derived heart-rate variability (HRV).",
        }
        sdnn_details = (
            details
            if p.sdnn_ms is not None or p.status == "failed"
            else {
                **details,
                "failure_reason": "insufficient_duration",
            }
        )
        session.measurements += [
            _experimental(MetricType.PRV_MEAN_IBI, p.mean_ibi_ms, "ms", data.algorithm, details),
            _experimental(MetricType.PRV_SDNN, p.sdnn_ms, "ms", data.algorithm, sdnn_details),
            _experimental(MetricType.PRV_RMSSD, p.rmssd_ms, "ms", data.algorithm, details),
            _experimental(MetricType.PRV_PNN50, p.pnn50_pct, "%", data.algorithm, details),
        ]
    if data.respiration is not None:
        r = data.respiration
        session.measurements.append(
            _experimental(
                MetricType.RESPIRATORY_RATE,
                r.rate_per_min,
                "breaths/min",
                data.algorithm,
                {
                    "failure_reason": r.failure_reason,
                    "am_rate_per_min": r.am_rate_per_min,
                    "fm_rate_per_min": r.fm_rate_per_min,
                },
            )
        )

    windows = data.quality_windows
    session.quality_records.append(
        SignalQualityRecord(
            window_start_s=None,
            window_end_s=None,
            motion_score=round(1 - mean(w.motion_fraction for w in windows), 4) if windows else None,
            snr_db=hr.snr_db,
            stability_score=hr.stability,
            overall_confidence=round(hr.confidence, 4),
            quality_class=quality,
            details={"coverage": hr.coverage, "windows": len(windows)},
        )
    )
    for w in windows:
        session.quality_records.append(
            SignalQualityRecord(
                window_start_s=w.start_s,
                window_end_s=w.end_s,
                motion_score=round(1 - w.motion_fraction, 4),
                snr_db=w.snr_db,
                quality_class=window_quality_class(w),
                details={"status": w.status, "heart_rate_bpm": w.heart_rate_bpm},
            )
        )
    db.add(session)
    db.flush()
    return to_detail(session)
