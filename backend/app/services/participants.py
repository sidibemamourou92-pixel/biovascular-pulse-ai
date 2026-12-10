"""Professional workspace: participants, invitation links and PROFESSIONAL_ACCESS consent.

Rules:

* A professional sees only participants they own (others → 404).
* Physiological data of a participant is accessible — and new sessions can be
  saved — only while the participant's own PROFESSIONAL_ACCESS consent granted
  to that professional is active.
* Consent is given and withdrawn by the participant through a private link.
  The link token travels in the URL fragment and request bodies, never in a
  URL path, so it cannot appear in server or proxy logs; only its SHA-256
  hash is stored.
* Withdrawing consent deletes the participant's stored measurements (the
  consent was their only legal basis, GDPR art. 17(1)(b)) and revokes the link.
"""

from __future__ import annotations

import secrets
import uuid
from datetime import UTC, datetime, timedelta

from fastapi import Request
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import ConflictError, ForbiddenError, NotFoundError
from app.core.security import generate_opaque_token, hash_token
from app.models.enums import ConsentType, MeasurementContext, ParticipantStatus
from app.models.measurement import MeasurementSession
from app.models.professional import ConsentRecord, Participant, ParticipantInvitation, ProfessionalProfile
from app.models.user import User
from app.schemas.participant import (
    ConsentLinkStatus,
    ConsentViewOut,
    InvitationOut,
    ParticipantConsentOut,
    ParticipantCreate,
    ParticipantOut,
    ParticipantUpdate,
)
from app.services.audit import AuditAction, record_audit
from app.services.email import EmailMessage, send_email_safely

INVITATION_TTL = timedelta(days=14)
CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no 0/O, 1/I


def consent_statements(professional_name: str) -> list[str]:
    """What the participant agrees to; stored with the consent record as evidence."""
    return [
        f"{professional_name} may record measurement sessions with you using a webcam. Video is processed on the "
        "device used for the session and is never recorded or uploaded.",
        "Derived values from those sessions — heart rate, signal quality and the experimental pulse-rate "
        f"variability and breathing rate — are stored in {professional_name}'s workspace and visible to them.",
        "You are identified there by a pseudonymous code; any name or contact details are encrypted at rest.",
        "You can withdraw this consent at any time with this private link. Your stored measurements are then "
        "permanently deleted.",
        "BioVascular Pulse AI is not a medical device and does not provide a diagnosis.",
    ]


# --- helpers ------------------------------------------------------------------


def _professional_name(db: Session, user: User) -> tuple[str, str | None, str | None]:
    profile = db.scalar(select(ProfessionalProfile).where(ProfessionalProfile.user_id == user.id))
    return user.full_name, profile.practice_name if profile else None, profile.profession if profile else None


def active_consent(db: Session, participant: Participant, professional_id: uuid.UUID) -> ConsentRecord | None:
    return db.scalar(
        select(ConsentRecord)
        .where(
            ConsentRecord.participant_id == participant.id,
            ConsentRecord.consent_type == ConsentType.PROFESSIONAL_ACCESS,
            ConsentRecord.granted_to_user_id == professional_id,
            ConsentRecord.withdrawn_at.is_(None),
        )
        .order_by(ConsentRecord.granted_at.desc())
    )


def _latest_consent(db: Session, participant: Participant) -> ConsentRecord | None:
    return db.scalar(
        select(ConsentRecord)
        .where(
            ConsentRecord.participant_id == participant.id,
            ConsentRecord.consent_type == ConsentType.PROFESSIONAL_ACCESS,
        )
        .order_by(ConsentRecord.granted_at.desc())
    )


def _pending_invitation(db: Session, participant: Participant) -> ParticipantInvitation | None:
    return db.scalar(
        select(ParticipantInvitation)
        .where(ParticipantInvitation.participant_id == participant.id, ParticipantInvitation.revoked_at.is_(None))
        .order_by(ParticipantInvitation.created_at.desc())
    )


def owned_participant(db: Session, user: User, participant_id: uuid.UUID) -> Participant:
    participant = db.scalar(
        select(Participant).where(Participant.id == participant_id, Participant.owner_user_id == user.id)
    )
    if participant is None:
        raise NotFoundError("Participant not found.")
    return participant


def require_access(db: Session, user: User, participant: Participant) -> ConsentRecord:
    consent = active_consent(db, participant, user.id)
    if consent is None:
        raise ForbiddenError(
            "This participant has not given (or has withdrawn) consent for you to access their measurements.",
            code="participant_consent_required",
        )
    return consent


def to_out(db: Session, participant: Participant, professional_id: uuid.UUID) -> ParticipantOut:
    latest = _latest_consent(db, participant)
    active = latest is not None and latest.withdrawn_at is None and latest.granted_to_user_id == professional_id
    count = last = None
    if active:
        count, last = db.execute(
            select(func.count(MeasurementSession.id), func.max(MeasurementSession.started_at)).where(
                MeasurementSession.participant_id == participant.id
            )
        ).one()
    invitation = _pending_invitation(db, participant)
    awaiting = invitation is not None and invitation.accepted_at is None
    return ParticipantOut(
        id=participant.id,
        pseudonymous_code=participant.pseudonymous_code,
        display_name=participant.display_name,
        contact_email=participant.contact_email,
        birth_year=participant.birth_year,
        notes=participant.notes,
        status=participant.status,
        consent=ParticipantConsentOut(
            active=active,
            granted_at=latest.granted_at,
            withdrawn_at=latest.withdrawn_at,
            policy_version=latest.policy_version,
        )
        if latest
        else None,
        session_count=count,
        last_session_at=last,
        invitation_expires_at=invitation.expires_at if awaiting else None,
        invitation_pending=awaiting and invitation.expires_at > datetime.now(UTC),
        created_at=participant.created_at,
    )


def _unique_code(db: Session, owner_id: uuid.UUID) -> str:
    for _ in range(20):
        code = "P-" + "".join(secrets.choice(CODE_ALPHABET) for _ in range(5))
        exists = db.scalar(
            select(Participant.id).where(Participant.owner_user_id == owner_id, Participant.pseudonymous_code == code)
        )
        if not exists:
            return code
    raise ConflictError("Could not generate a unique participant code.", code="code_generation_failed")


# --- professional operations -------------------------------------------------------


def list_participants(db: Session, user: User) -> list[ParticipantOut]:
    rows = db.scalars(
        select(Participant).where(Participant.owner_user_id == user.id).order_by(Participant.created_at.desc())
    ).all()
    return [to_out(db, p, user.id) for p in rows]


def create_participant(
    db: Session, user: User, data: ParticipantCreate, request: Request | None
) -> tuple[Participant, InvitationOut]:
    code = data.pseudonymous_code or _unique_code(db, user.id)
    if db.scalar(
        select(Participant.id).where(Participant.owner_user_id == user.id, Participant.pseudonymous_code == code)
    ):
        raise ConflictError("You already have a participant with this code.", code="participant_code_taken")
    participant = Participant(
        owner_user_id=user.id,
        pseudonymous_code=code,
        display_name=data.display_name,
        contact_email=str(data.contact_email) if data.contact_email else None,
        birth_year=data.birth_year,
        notes=data.notes,
        status=ParticipantStatus.INVITED,
    )
    db.add(participant)
    db.flush()
    record_audit(
        db,
        AuditAction.PARTICIPANT_CREATED,
        request=request,
        actor_user_id=user.id,
        resource_type="participant",
        resource_id=participant.id,
    )
    invitation = create_invitation(db, user, participant, send_email=data.send_invitation_email, request=request)
    return participant, invitation


def update_participant(
    db: Session, user: User, participant: Participant, data: ParticipantUpdate, request: Request | None
) -> Participant:
    changes = data.model_dump(exclude_unset=True)
    for field, value in changes.items():
        setattr(participant, field, str(value) if field == "contact_email" and value else value)
    if changes:
        record_audit(
            db,
            AuditAction.PARTICIPANT_UPDATED,
            request=request,
            actor_user_id=user.id,
            resource_type="participant",
            resource_id=participant.id,
            details={"fields": sorted(changes)},
        )
    return participant


def delete_participant(db: Session, user: User, participant: Participant, request: Request | None) -> None:
    record_audit(
        db,
        AuditAction.PARTICIPANT_DELETED,
        request=request,
        actor_user_id=user.id,
        resource_type="participant",
        resource_id=participant.id,
    )
    db.delete(participant)  # sessions, values, consents and invitations cascade


def create_invitation(
    db: Session, user: User, participant: Participant, *, send_email: bool, request: Request | None
) -> InvitationOut:
    if participant.status == ParticipantStatus.WITHDRAWN and active_consent(db, participant, user.id) is None:
        # A new invitation after withdrawal asks again, from scratch.
        participant.status = ParticipantStatus.INVITED
    now = datetime.now(UTC)
    for previous in db.scalars(
        select(ParticipantInvitation).where(
            ParticipantInvitation.participant_id == participant.id, ParticipantInvitation.revoked_at.is_(None)
        )
    ):
        previous.revoked_at = now
    token = generate_opaque_token()
    invitation = ParticipantInvitation(
        participant_id=participant.id,
        created_by_id=user.id,
        token_hash=hash_token(token),
        expires_at=now + INVITATION_TTL,
        # With consent already active, the new link replaces the participant's private link
        # for reviewing or withdrawing it (it cannot be used to consent twice).
        accepted_at=now if active_consent(db, participant, user.id) else None,
    )
    db.add(invitation)
    db.flush()
    url = f"{get_settings().frontend_url.rstrip('/')}/consent#{token}"
    emailed = False
    if send_email and participant.contact_email:
        name, practice, _ = _professional_name(db, user)
        sender = f"{name}{f' ({practice})' if practice else ''}"
        send_email_safely(
            EmailMessage(
                to=participant.contact_email,
                subject=f"{sender} asks for your consent — BioVascular Pulse AI",
                text=(
                    f"{sender} would like to record contactless measurement sessions with you.\n\n"
                    f"Read what this means and decide here (link valid for {INVITATION_TTL.days} days):\n{url}\n\n"
                    "You can withdraw your consent at any time with the same link.\n\n"
                    "— BioVascular Pulse AI. Not a medical device."
                ),
            )
        )
        emailed = True
    record_audit(
        db,
        AuditAction.PARTICIPANT_INVITED,
        request=request,
        actor_user_id=user.id,
        resource_type="participant",
        resource_id=participant.id,
        details={"emailed": emailed},
    )
    return InvitationOut(url=url, expires_at=invitation.expires_at, emailed=emailed)


# --- participant (public link) operations ------------------------------------------------


def _invitation_for_token(db: Session, token: str) -> ParticipantInvitation:
    invitation = db.scalar(select(ParticipantInvitation).where(ParticipantInvitation.token_hash == hash_token(token)))
    if invitation is None:
        raise NotFoundError("This consent link is not valid.", code="consent_link_invalid")
    return invitation


def _link_status(db: Session, invitation: ParticipantInvitation, participant: Participant) -> ConsentLinkStatus:
    owner = participant.owner_user_id
    if invitation.revoked_at is not None:
        latest = _latest_consent(db, participant)
        withdrawn = latest is not None and latest.withdrawn_at is not None
        # Revoked by a withdrawal made with it, or replaced by a newer link.
        return "withdrawn" if invitation.accepted_at is not None and withdrawn else "revoked"
    if invitation.accepted_at is not None:
        return "active" if owner and active_consent(db, participant, owner) else "withdrawn"
    if invitation.expires_at <= datetime.now(UTC):
        return "expired"
    return "pending"


def view_consent(db: Session, token: str) -> ConsentViewOut:
    invitation = _invitation_for_token(db, token)
    participant = db.get(Participant, invitation.participant_id)
    professional = db.get(User, participant.owner_user_id) if participant and participant.owner_user_id else None
    if participant is None or professional is None:
        raise NotFoundError("This consent link is not valid.", code="consent_link_invalid")
    name, practice, profession = _professional_name(db, professional)
    latest = _latest_consent(db, participant)
    status = _link_status(db, invitation, participant)
    return ConsentViewOut(
        status=status,
        participant_code=participant.pseudonymous_code,
        professional_name=name,
        practice_name=practice,
        profession=profession,
        statements=consent_statements(name),
        policy_version=get_settings().policy_version,
        granted_at=latest.granted_at if latest and status in ("active", "withdrawn") else None,
        withdrawn_at=latest.withdrawn_at if latest and status == "withdrawn" else None,
        expires_at=invitation.expires_at if status == "pending" else None,
    )


def accept_consent(db: Session, token: str, request: Request | None) -> ConsentViewOut:
    invitation = _invitation_for_token(db, token)
    participant = db.get(Participant, invitation.participant_id)
    professional = db.get(User, participant.owner_user_id) if participant and participant.owner_user_id else None
    if participant is None or professional is None:
        raise NotFoundError("This consent link is not valid.", code="consent_link_invalid")
    status = _link_status(db, invitation, participant)
    if status == "active":
        return view_consent(db, token)
    if status != "pending":
        raise ConflictError(
            "This link can no longer be used to give consent. Ask for a new invitation.", code=f"consent_link_{status}"
        )
    name, _, _ = _professional_name(db, professional)
    now = datetime.now(UTC)
    record = ConsentRecord(
        consent_type=ConsentType.PROFESSIONAL_ACCESS,
        participant_id=participant.id,
        granted_to_user_id=professional.id,
        policy_version=get_settings().policy_version,
        scope={"source": "invitation", "invitation_id": str(invitation.id), "statements": consent_statements(name)},
        granted_at=now,
    )
    db.add(record)
    invitation.accepted_at = now
    participant.status = ParticipantStatus.ACTIVE
    db.flush()
    record_audit(
        db,
        AuditAction.CONSENT_GRANTED,
        request=request,
        resource_type="participant",
        resource_id=participant.id,
        details={"consent_type": ConsentType.PROFESSIONAL_ACCESS.value, "source": "invitation"},
    )
    return view_consent(db, token)


def withdraw_consent(db: Session, token: str, request: Request | None) -> tuple[ConsentLinkStatus, int]:
    invitation = _invitation_for_token(db, token)
    participant = db.get(Participant, invitation.participant_id)
    if participant is None or participant.owner_user_id is None:
        raise NotFoundError("This consent link is not valid.", code="consent_link_invalid")
    if _link_status(db, invitation, participant) != "active":
        raise ConflictError("There is no active consent to withdraw with this link.", code="consent_not_active")
    now = datetime.now(UTC)
    for record in db.scalars(
        select(ConsentRecord).where(
            ConsentRecord.participant_id == participant.id,
            ConsentRecord.consent_type == ConsentType.PROFESSIONAL_ACCESS,
            ConsentRecord.withdrawn_at.is_(None),
        )
    ):
        record.withdrawn_at = now
    deleted = db.execute(delete(MeasurementSession).where(MeasurementSession.participant_id == participant.id))
    count = deleted.rowcount or 0
    invitation.revoked_at = now
    participant.status = ParticipantStatus.WITHDRAWN
    record_audit(
        db,
        AuditAction.CONSENT_WITHDRAWN,
        request=request,
        resource_type="participant",
        resource_id=participant.id,
        details={"consent_type": ConsentType.PROFESSIONAL_ACCESS.value, "deleted_sessions": count},
    )
    return "withdrawn", count


# --- measurements for a participant -------------------------------------------------


def participant_for_measurement(db: Session, user: User, participant_id: uuid.UUID) -> Participant:
    participant = owned_participant(db, user, participant_id)
    require_access(db, user, participant)
    return participant


MEASUREMENT_CONTEXT = MeasurementContext.PROFESSIONAL
