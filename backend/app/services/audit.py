"""Security audit logging."""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import Request
from sqlalchemy.orm import Session

from app.core.rate_limit import client_ip
from app.core.request_context import get_request_id
from app.core.security import anonymize_ip
from app.models.misc import AuditLog


class AuditAction:
    USER_REGISTERED = "user.registered"
    LOGIN_SUCCEEDED = "auth.login_succeeded"
    LOGIN_FAILED = "auth.login_failed"
    LOGOUT = "auth.logout"
    SESSION_REVOKED = "auth.session_revoked"
    EMAIL_VERIFIED = "auth.email_verified"
    PASSWORD_RESET_REQUESTED = "auth.password_reset_requested"
    PASSWORD_RESET_COMPLETED = "auth.password_reset_completed"
    PASSWORD_CHANGED = "auth.password_changed"
    PROFILE_UPDATED = "user.profile_updated"
    ACCOUNT_DELETED = "user.account_deleted"
    MEASUREMENTS_DELETED = "measurements.deleted"
    MEASUREMENT_SAVED = "measurements.saved"
    CONSENT_GRANTED = "consent.granted"
    CONSENT_WITHDRAWN = "consent.withdrawn"
    PARTICIPANT_CREATED = "participant.created"
    PARTICIPANT_UPDATED = "participant.updated"
    PARTICIPANT_DELETED = "participant.deleted"
    PARTICIPANT_INVITED = "participant.invited"
    PARTICIPANT_DATA_EXPORTED = "participant.data_exported"
    ORGANIZATION_CREATED = "organization.created"
    ORG_INVITATION_CREATED = "organization.invitation_created"
    ORG_INVITATION_REVOKED = "organization.invitation_revoked"
    ORG_MEMBER_JOINED = "organization.member_joined"
    ORG_MEMBER_UPDATED = "organization.member_updated"
    ORG_MEMBER_REMOVED = "organization.member_removed"
    ORG_MEMBER_LEFT = "organization.member_left"
    ORG_DEPARTMENT_CREATED = "organization.department_created"
    ORG_DEPARTMENT_UPDATED = "organization.department_updated"
    ORG_DEPARTMENT_DELETED = "organization.department_deleted"
    ORG_API_KEY_CREATED = "organization.api_key_created"
    ORG_API_KEY_REVOKED = "organization.api_key_revoked"
    BILLING_CHECKOUT_STARTED = "billing.checkout_started"
    BILLING_PORTAL_OPENED = "billing.portal_opened"
    BILLING_SUBSCRIPTION_SYNCED = "billing.subscription_synced"
    REPORT_GENERATED = "report.generated"
    ADMIN_USER_SUSPENDED = "admin.user_suspended"
    ADMIN_USER_REACTIVATED = "admin.user_reactivated"
    ADMIN_ORGANIZATION_SUSPENDED = "admin.organization_suspended"
    ADMIN_ORGANIZATION_REACTIVATED = "admin.organization_reactivated"
    ADMIN_SUBSCRIPTION_ASSIGNED = "admin.subscription_assigned"
    ADMIN_SUBSCRIPTION_ENDED = "admin.subscription_ended"
    ADMIN_CONTACT_HANDLED = "admin.contact_handled"


def record_audit(
    db: Session,
    action: str,
    *,
    request: Request | None = None,
    actor_user_id: uuid.UUID | None = None,
    organization_id: uuid.UUID | None = None,
    resource_type: str | None = None,
    resource_id: str | uuid.UUID | None = None,
    details: dict[str, Any] | None = None,
) -> AuditLog:
    """Add an audit entry to the current unit of work (committed with it)."""
    entry = AuditLog(
        action=action,
        actor_user_id=actor_user_id,
        organization_id=organization_id,
        resource_type=resource_type,
        resource_id=str(resource_id) if resource_id is not None else None,
        ip_address=anonymize_ip(client_ip(request)) if request else None,
        user_agent=(request.headers.get("user-agent") or "")[:255] if request else None,
        request_id=get_request_id(),
        details=details or {},
    )
    db.add(entry)
    return entry
