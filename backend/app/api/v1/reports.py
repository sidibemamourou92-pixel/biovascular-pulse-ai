"""Branded PDF reports, generated on demand (never stored)."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Query, Request, Response

from app.api.deps import CurrentUser, DbSession
from app.core.rate_limit import enforce_rate_limit
from app.schemas.organization import StatisticsDays
from app.services import reports

router = APIRouter(prefix="/reports", tags=["reports"])

_PDF = {"content": {"application/pdf": {}}, "description": "PDF document"}


def _pdf(content: bytes, filename: str) -> Response:
    return Response(
        content=content,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


def _limit(user_id: uuid.UUID) -> None:
    enforce_rate_limit(f"reports:{user_id}", limit=30, window_seconds=3600)


@router.get("/me.pdf", response_class=Response, responses={200: _PDF}, summary="My measurement report (PDF)")
def my_report(
    request: Request, user: CurrentUser, db: DbSession, days: Annotated[StatisticsDays, Query()] = StatisticsDays.D90
) -> Response:
    _limit(user.id)
    content, name = reports.personal_report(db, user, int(days), request=request)
    db.commit()
    return _pdf(content, name)


@router.get(
    "/participants/{participant_id}.pdf",
    response_class=Response,
    responses={200: _PDF},
    summary="A participant's measurement report (PDF; requires their active consent)",
)
def participant_report(
    participant_id: uuid.UUID,
    request: Request,
    user: CurrentUser,
    db: DbSession,
    include_name: Annotated[bool, Query()] = False,
) -> Response:
    _limit(user.id)
    content, name = reports.participant_report(db, user, participant_id, include_name, request=request)
    db.commit()
    return _pdf(content, name)


@router.get(
    "/organizations/{organization_id}/statistics.pdf",
    response_class=Response,
    responses={200: _PDF},
    summary="Anonymised organisation statistics (PDF; members)",
)
def organization_report(
    organization_id: uuid.UUID,
    request: Request,
    user: CurrentUser,
    db: DbSession,
    days: Annotated[StatisticsDays, Query()] = StatisticsDays.D90,
) -> Response:
    _limit(user.id)
    content, name = reports.organization_report(db, user, organization_id, int(days), request=request)
    db.commit()
    return _pdf(content, name)
