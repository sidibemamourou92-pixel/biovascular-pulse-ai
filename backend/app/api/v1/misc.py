from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, status
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app import __version__
from app.api.deps import DbSession
from app.core.rate_limit import rate_limit
from app.models.misc import ContactRequest
from app.schemas.common import MessageResponse
from app.schemas.contact import ContactRequestIn

logger = logging.getLogger("app.health")

router = APIRouter()


@router.get("/health", tags=["health"], summary="Liveness probe")
def health() -> dict:
    return {"status": "ok", "version": __version__}


@router.get("/health/ready", tags=["health"], summary="Readiness probe (checks database connectivity)")
def readiness(db: DbSession):
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        logger.exception("Database readiness check failed")
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={"status": "unavailable", "database": "unreachable"},
        )
    return {"status": "ok", "database": "ok"}


@router.post(
    "/contact",
    response_model=MessageResponse,
    status_code=status.HTTP_202_ACCEPTED,
    tags=["contact"],
    summary="Submit a contact request",
    dependencies=[Depends(rate_limit("contact", limit=5, window_seconds=3600))],
)
def submit_contact(data: ContactRequestIn, db: DbSession) -> MessageResponse:
    db.add(
        ContactRequest(
            name=data.name,
            email=str(data.email).lower(),
            organization=data.organization,
            topic=data.topic,
            message=data.message,
        )
    )
    db.commit()
    return MessageResponse(message="Thank you — your message has been received. We will reply by email.")
