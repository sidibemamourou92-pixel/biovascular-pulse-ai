"""Read/delete access to a user's own measurement history.

All queries are scoped to the data subject (``user_id``). Organisation and
professional access paths will be added with their own consent checks; they
must never reuse these helpers without that scoping.
"""

from __future__ import annotations

import uuid
from collections import defaultdict
from datetime import datetime
from zoneinfo import ZoneInfo

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import NotFoundError
from app.models.enums import MetricType, SessionStatus, ValueStatus
from app.models.measurement import MeasurementSession
from app.schemas.measurement import (
    DailyMetricPoint,
    MeasurementSummaryOut,
    MetricValueOut,
    SessionDetailOut,
    SessionSummaryOut,
    SignalQualityOut,
)

MAX_SUMMARY_SESSIONS = 5000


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
