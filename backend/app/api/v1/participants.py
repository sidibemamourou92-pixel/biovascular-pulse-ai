"""Professional workspace (role PROFESSIONAL) and the participant's public consent link."""

from __future__ import annotations

import csv
import io
import uuid

from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.api.deps import DbSession, require_roles
from app.core.errors import NotFoundError
from app.core.rate_limit import client_ip, enforce_rate_limit
from app.models.enums import MetricType, UserRole
from app.models.measurement import MeasurementSession
from app.models.user import User
from app.schemas.measurement import SessionDetailOut, SessionListOut
from app.schemas.participant import (
    ConsentAcceptIn,
    ConsentTokenIn,
    ConsentViewOut,
    ConsentWithdrawOut,
    InvitationCreate,
    InvitationOut,
    ParticipantCreate,
    ParticipantCreatedOut,
    ParticipantOut,
    ParticipantUpdate,
)
from app.services import measurements as msvc
from app.services import participants as svc
from app.services.audit import AuditAction, record_audit

router = APIRouter(prefix="/participants", tags=["professional workspace"])
consent_router = APIRouter(prefix="/consent", tags=["participant consent"])

Professional = Depends(require_roles(UserRole.PROFESSIONAL))


@router.get("", response_model=list[ParticipantOut], summary="My participants")
def list_participants(db: DbSession, user: User = Professional) -> list[ParticipantOut]:
    return svc.list_participants(db, user)


@router.post(
    "",
    response_model=ParticipantCreatedOut,
    status_code=status.HTTP_201_CREATED,
    summary="Add a participant and create their consent invitation link",
)
def create_participant(
    data: ParticipantCreate, request: Request, db: DbSession, user: User = Professional
) -> ParticipantCreatedOut:
    enforce_rate_limit(f"participants:create:{user.id}", limit=100, window_seconds=3600)
    participant, invitation = svc.create_participant(db, user, data, request)
    db.commit()
    return ParticipantCreatedOut(participant=svc.to_out(db, participant, user.id), invitation=invitation)


@router.get("/{participant_id}", response_model=ParticipantOut, summary="Participant detail")
def read_participant(participant_id: uuid.UUID, db: DbSession, user: User = Professional) -> ParticipantOut:
    return svc.to_out(db, svc.owned_participant(db, user, participant_id), user.id)


@router.patch("/{participant_id}", response_model=ParticipantOut, summary="Update participant details")
def update_participant(
    participant_id: uuid.UUID, data: ParticipantUpdate, request: Request, db: DbSession, user: User = Professional
) -> ParticipantOut:
    participant = svc.update_participant(db, user, svc.owned_participant(db, user, participant_id), data, request)
    db.commit()
    return svc.to_out(db, participant, user.id)


@router.delete(
    "/{participant_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a participant and all their data",
)
def delete_participant(
    participant_id: uuid.UUID, request: Request, db: DbSession, user: User = Professional
) -> Response:
    svc.delete_participant(db, user, svc.owned_participant(db, user, participant_id), request)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/{participant_id}/invitations",
    response_model=InvitationOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new consent link (replaces the previous one)",
)
def create_invitation(
    participant_id: uuid.UUID, data: InvitationCreate, request: Request, db: DbSession, user: User = Professional
) -> InvitationOut:
    enforce_rate_limit(f"participants:invite:{user.id}", limit=60, window_seconds=3600)
    invitation = svc.create_invitation(
        db, user, svc.owned_participant(db, user, participant_id), send_email=data.send_email, request=request
    )
    db.commit()
    return invitation


def _participant_sessions(db: DbSession, participant_id: uuid.UUID):
    return (
        select(MeasurementSession)
        .where(MeasurementSession.participant_id == participant_id)
        .options(selectinload(MeasurementSession.measurements), selectinload(MeasurementSession.quality_records))
        .order_by(MeasurementSession.started_at.desc())
    )


@router.get(
    "/{participant_id}/sessions",
    response_model=SessionListOut,
    summary="Participant's sessions (requires their active consent)",
)
def list_sessions(participant_id: uuid.UUID, db: DbSession, user: User = Professional) -> SessionListOut:
    participant = svc.owned_participant(db, user, participant_id)
    svc.require_access(db, user, participant)
    rows = db.scalars(_participant_sessions(db, participant.id)).all()
    return SessionListOut(items=[msvc.to_summary(s) for s in rows], total=len(rows), limit=len(rows), offset=0)


@router.get(
    "/{participant_id}/sessions/{session_id}",
    response_model=SessionDetailOut,
    summary="Participant session detail (requires their active consent)",
)
def read_session(
    participant_id: uuid.UUID, session_id: uuid.UUID, db: DbSession, user: User = Professional
) -> SessionDetailOut:
    participant = svc.owned_participant(db, user, participant_id)
    svc.require_access(db, user, participant)
    session = db.scalar(_participant_sessions(db, participant.id).where(MeasurementSession.id == session_id))
    if session is None:
        raise NotFoundError("Measurement session not found.")
    return msvc.to_detail(session)


EXPORT_METRICS = [
    (MetricType.HEART_RATE, "heart_rate_bpm", "heart_rate_status"),
    (MetricType.PRV_MEAN_IBI, "prv_mean_ibi_ms", "prv_mean_ibi_status"),
    (MetricType.PRV_SDNN, "prv_sdnn_ms", "prv_sdnn_status"),
    (MetricType.PRV_RMSSD, "prv_rmssd_ms", "prv_rmssd_status"),
    (MetricType.PRV_PNN50, "prv_pnn50_pct", "prv_pnn50_status"),
    (MetricType.RESPIRATORY_RATE, "respiratory_rate_per_min", "respiratory_rate_status"),
]


@router.get(
    "/{participant_id}/export.csv",
    summary="Export the participant's sessions as CSV (derived values only)",
    response_class=Response,
)
def export_sessions(participant_id: uuid.UUID, request: Request, db: DbSession, user: User = Professional) -> Response:
    participant = svc.owned_participant(db, user, participant_id)
    svc.require_access(db, user, participant)
    rows = db.scalars(_participant_sessions(db, participant.id)).all()
    out = io.StringIO()
    out.write(f"# BioVascular Pulse AI — participant {participant.pseudonymous_code}. Derived values only.\n")
    out.write("# Heart rate: camera-based estimate. PRV (not ECG-derived HRV) and breathing rate: experimental.\n")
    out.write("# Not a medical device.\n")
    writer = csv.writer(out)
    header = ["session_id", "started_at", "duration_s", "status", "failure_reason", "algorithm", "algorithm_version"]
    for _, name, status_name in EXPORT_METRICS:
        header += [name, status_name]
    header += ["heart_rate_confidence", "quality_class"]
    writer.writerow(header)
    for s in reversed(rows):
        values = {m.metric_type: m for m in s.measurements}
        quality = next((q for q in s.quality_records if q.window_start_s is None), None)
        row = [
            s.id,
            s.started_at.isoformat(),
            s.duration_seconds,
            s.status.value,
            s.failure_reason or "",
            s.algorithm,
            s.algorithm_version,
        ]
        for metric, _, _ in EXPORT_METRICS:
            m = values.get(metric)
            row += [m.value if m and m.value is not None else "", m.value_status.value if m else ""]
        hr = values.get(MetricType.HEART_RATE)
        row += [
            hr.confidence if hr and hr.confidence is not None else "",
            quality.quality_class.value if quality else "",
        ]
        writer.writerow(row)
    record_audit(
        db,
        AuditAction.PARTICIPANT_DATA_EXPORTED,
        request=request,
        actor_user_id=user.id,
        resource_type="participant",
        resource_id=participant.id,
        details={"sessions": len(rows), "format": "csv"},
    )
    db.commit()
    return Response(
        content=out.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="participant-{participant.pseudonymous_code}.csv"'},
    )


# --- public: the participant's private link (token in the request body, never in a URL) ---


def _limit(request: Request) -> None:
    enforce_rate_limit(f"consent:{client_ip(request)}", limit=60, window_seconds=3600)


@consent_router.post("/view", response_model=ConsentViewOut, summary="What a consent link asks for, and its status")
def view_consent(data: ConsentTokenIn, request: Request, db: DbSession) -> ConsentViewOut:
    _limit(request)
    return svc.view_consent(db, data.token)


@consent_router.post("/accept", response_model=ConsentViewOut, summary="Give consent (participant)")
def accept_consent(data: ConsentAcceptIn, request: Request, db: DbSession) -> ConsentViewOut:
    _limit(request)
    out = svc.accept_consent(db, data.token, request)
    db.commit()
    return out


@consent_router.post(
    "/withdraw",
    response_model=ConsentWithdrawOut,
    summary="Withdraw consent (participant); deletes their stored measurements",
)
def withdraw_consent(data: ConsentTokenIn, request: Request, db: DbSession) -> ConsentWithdrawOut:
    _limit(request)
    status_, deleted = svc.withdraw_consent(db, data.token, request)
    db.commit()
    return ConsentWithdrawOut(status=status_, deleted_sessions=deleted)
