from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Query, Request, Response, status

from app.api.deps import CurrentUser, DbSession
from app.core.errors import NotFoundError, ValidationFailedError
from app.core.rate_limit import enforce_rate_limit
from app.models.user import User
from app.schemas.measurement import (
    DeletedCountOut,
    MeasurementCreate,
    MeasurementSummaryOut,
    SessionDetailOut,
    SessionListOut,
)
from app.services import measurements as svc
from app.services.audit import AuditAction, record_audit
from app.services.billing import get_current_subscription

router = APIRouter(prefix="/measurements", tags=["measurements"])

MAX_RANGE_DAYS = 366


def _aware(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)


def _validate_range(start: datetime | None, end: datetime | None) -> tuple[datetime | None, datetime | None]:
    start, end = _aware(start), _aware(end)
    if start and end and end <= start:
        raise ValidationFailedError("`end` must be after `start`.", code="invalid_range")
    if start and end and end - start > timedelta(days=MAX_RANGE_DAYS):
        raise ValidationFailedError(f"Date range cannot exceed {MAX_RANGE_DAYS} days.", code="invalid_range")
    return start, end


def _monthly_session_limit(db: DbSession, user: User) -> int | None:
    try:
        limit = get_current_subscription(db, user).plan.limits.get("sessions_per_month")
    except NotFoundError:
        return None
    return int(limit) if limit is not None else None


@router.post(
    "",
    response_model=SessionDetailOut,
    status_code=status.HTTP_201_CREATED,
    summary="Save a session processed in the browser",
    description=(
        "Stores derived values only — the heart-rate result, its confidence and signal-quality metadata. "
        "Requires the user's consent to store measurements (given with `consent: true` the first time, "
        "withdrawable in settings). The server decides the value status: accepted values are stored as "
        "ESTIMATED and failed estimates as UNAVAILABLE with no value."
    ),
)
def create_measurement(data: MeasurementCreate, user: CurrentUser, request: Request, db: DbSession) -> SessionDetailOut:
    enforce_rate_limit(f"measurements:create:{user.id}", limit=60, window_seconds=3600)
    detail = svc.create_session(db, user, data, monthly_limit=_monthly_session_limit(db, user), request=request)
    record_audit(
        db,
        AuditAction.MEASUREMENT_SAVED,
        request=request,
        actor_user_id=user.id,
        resource_type="measurement_session",
        resource_id=detail.id,
        details={
            "status": detail.status.value,
            "algorithm": detail.algorithm,
            "context": detail.context.value,
        },
    )
    db.commit()
    return detail


@router.get("", response_model=SessionListOut, summary="List my measurement sessions")
def list_measurements(
    user: CurrentUser,
    db: DbSession,
    start: Annotated[datetime | None, Query(description="Inclusive lower bound (ISO 8601)")] = None,
    end: Annotated[datetime | None, Query(description="Exclusive upper bound (ISO 8601)")] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> SessionListOut:
    start, end = _validate_range(start, end)
    items, total = svc.list_sessions(db, user.id, start=start, end=end, limit=limit, offset=offset)
    return SessionListOut(items=items, total=total, limit=limit, offset=offset)


@router.get("/summary", response_model=MeasurementSummaryOut, summary="Dashboard summary for a date range")
def measurement_summary(
    user: CurrentUser,
    db: DbSession,
    start: Annotated[datetime | None, Query()] = None,
    end: Annotated[datetime | None, Query()] = None,
) -> MeasurementSummaryOut:
    end = _aware(end) or datetime.now(UTC)
    start = _aware(start) or end - timedelta(days=30)
    start, end = _validate_range(start, end)
    assert start and end
    return svc.summarize(db, user.id, start=start, end=end, tz=user.timezone)


@router.get("/{session_id}", response_model=SessionDetailOut, summary="Measurement session detail")
def read_measurement(session_id: uuid.UUID, user: CurrentUser, db: DbSession) -> SessionDetailOut:
    return svc.get_session(db, user.id, session_id)


@router.delete("/{session_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete one session")
def delete_measurement(session_id: uuid.UUID, user: CurrentUser, request: Request, db: DbSession) -> Response:
    svc.delete_session(db, user.id, session_id)
    record_audit(
        db,
        AuditAction.MEASUREMENTS_DELETED,
        request=request,
        actor_user_id=user.id,
        resource_type="measurement_session",
        resource_id=session_id,
    )
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("", response_model=DeletedCountOut, summary="Delete my entire measurement history")
def delete_all_measurements(user: CurrentUser, request: Request, db: DbSession) -> DeletedCountOut:
    deleted = svc.delete_all_sessions(db, user.id)
    record_audit(
        db,
        AuditAction.MEASUREMENTS_DELETED,
        request=request,
        actor_user_id=user.id,
        details={"scope": "all", "count": deleted},
    )
    db.commit()
    return DeletedCountOut(deleted=deleted)
