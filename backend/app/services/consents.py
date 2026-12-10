"""Consent records for storing derived measurements (GDPR Art. 6(1)(a), 7 and 9(2)(a)).

Grants are append-only evidence; withdrawal sets ``withdrawn_at``. Withdrawing
consent to store measurements also erases the stored measurement history,
since that consent is its only legal basis (Art. 17(1)(b)).
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from fastapi import Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import ValidationFailedError
from app.models.enums import ConsentType
from app.models.organization import Organization
from app.models.professional import ConsentRecord
from app.schemas.measurement import ConsentOut
from app.services.audit import AuditAction, record_audit

# Consents a user can grant or withdraw from their own account settings.
USER_MANAGED = (ConsentType.CLOUD_MEASUREMENT_STORAGE,)


def to_out(record: ConsentRecord, organization_name: str | None = None) -> ConsentOut:
    return ConsentOut(
        id=record.id,
        consent_type=record.consent_type,
        policy_version=record.policy_version,
        granted_at=record.granted_at,
        withdrawn_at=record.withdrawn_at,
        active=record.withdrawn_at is None,
        organization_id=record.organization_id,
        organization_name=organization_name,
    )


def list_consents(db: Session, user_id: uuid.UUID) -> list[ConsentOut]:
    rows = db.execute(
        select(ConsentRecord, Organization.name)
        .outerjoin(Organization, Organization.id == ConsentRecord.organization_id)
        .where(ConsentRecord.user_id == user_id, ConsentRecord.participant_id.is_(None))
        .order_by(ConsentRecord.granted_at.desc(), ConsentRecord.created_at.desc())
    ).all()
    return [to_out(r, org_name) for r, org_name in rows]


def active_consent(db: Session, user_id: uuid.UUID, consent_type: ConsentType) -> ConsentRecord | None:
    return db.scalar(
        select(ConsentRecord).where(
            ConsentRecord.user_id == user_id,
            ConsentRecord.participant_id.is_(None),
            ConsentRecord.granted_to_user_id.is_(None),
            ConsentRecord.consent_type == consent_type,
            ConsentRecord.withdrawn_at.is_(None),
        )
    )


def grant(
    db: Session, user_id: uuid.UUID, consent_type: ConsentType, *, request: Request | None, source: str
) -> ConsentRecord:
    record = ConsentRecord(
        consent_type=consent_type,
        user_id=user_id,
        policy_version=get_settings().policy_version,
        scope={"source": source},
        granted_at=datetime.now(UTC),
    )
    db.add(record)
    db.flush()
    record_audit(
        db,
        AuditAction.CONSENT_GRANTED,
        request=request,
        actor_user_id=user_id,
        resource_type="consent",
        resource_id=record.id,
        details={"consent_type": consent_type.value, "source": source},
    )
    return record


def withdraw(db: Session, user_id: uuid.UUID, consent_type: ConsentType, *, request: Request | None) -> int:
    """Withdraw every active grant of ``consent_type``; returns how many were active."""
    if consent_type not in USER_MANAGED:
        raise ValidationFailedError(
            "This consent cannot be withdrawn from settings. To withdraw acceptance of the terms, delete your account.",
            code="consent_not_withdrawable",
        )
    now = datetime.now(UTC)
    rows = db.scalars(
        select(ConsentRecord).where(
            ConsentRecord.user_id == user_id,
            ConsentRecord.participant_id.is_(None),
            ConsentRecord.granted_to_user_id.is_(None),
            ConsentRecord.consent_type == consent_type,
            ConsentRecord.withdrawn_at.is_(None),
        )
    ).all()
    for r in rows:
        r.withdrawn_at = now
    if rows:
        record_audit(
            db,
            AuditAction.CONSENT_WITHDRAWN,
            request=request,
            actor_user_id=user_id,
            resource_type="consent",
            details={"consent_type": consent_type.value, "records": len(rows)},
        )
    return len(rows)
