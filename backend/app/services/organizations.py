"""Tenant-scoped organisation access and management.

Isolation rule: every lookup goes through ``get_membership`` which requires an
ACTIVE membership of the *requesting* user. Non-members receive 404 so the
existence of other tenants is never disclosed.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

from fastapi import Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationFailedError
from app.core.security import generate_opaque_token, hash_token
from app.models.enums import ConsentType, OrgMemberRole, OrgMemberStatus
from app.models.organization import Department, Organization, OrganizationInvitation, OrganizationMember
from app.models.professional import ConsentRecord
from app.models.user import User
from app.schemas.organization import (
    DepartmentIn,
    DepartmentOut,
    InvitationCreate,
    InvitationCreatedOut,
    InvitationOut,
    JoinAcceptOut,
    JoinViewOut,
    MemberOut,
    MemberUpdate,
    OrganizationOut,
)
from app.services import plans
from app.services.audit import AuditAction, record_audit
from app.services.email import EmailMessage, send_email_safely


def get_membership(db: Session, user_id: uuid.UUID, organization_id: uuid.UUID) -> OrganizationMember:
    membership = db.scalar(
        select(OrganizationMember)
        .join(Organization, Organization.id == OrganizationMember.organization_id)
        .where(
            OrganizationMember.organization_id == organization_id,
            OrganizationMember.user_id == user_id,
            OrganizationMember.status == OrgMemberStatus.ACTIVE,
            Organization.is_active.is_(True),
        )
    )
    if membership is None:
        raise NotFoundError("Organization not found.")
    return membership


def require_org_admin(db: Session, user_id: uuid.UUID, organization_id: uuid.UUID) -> OrganizationMember:
    membership = get_membership(db, user_id, organization_id)
    if membership.role != OrgMemberRole.ADMIN:
        raise ForbiddenError("Organization administrator role required.")
    return membership


def _org_out(db: Session, org: Organization, my_role: OrgMemberRole) -> OrganizationOut:
    member_count = db.scalar(
        select(func.count())
        .select_from(OrganizationMember)
        .where(OrganizationMember.organization_id == org.id, OrganizationMember.status == OrgMemberStatus.ACTIVE)
    )
    department_count = db.scalar(
        select(func.count()).select_from(Department).where(Department.organization_id == org.id)
    )
    limits, limits_plan = plans.organization_limits(db, org.id)
    return OrganizationOut(
        id=org.id,
        name=org.name,
        slug=org.slug,
        type=org.type,
        data_region=org.data_region,
        created_at=org.created_at,
        my_role=my_role,
        member_count=member_count or 0,
        department_count=department_count or 0,
        plan_name=limits_plan.plan.name if limits_plan else None,
        pdf_reports=limits.get("pdf_reports") is True,
        api_access=limits.get("api_access") is True,
    )


def list_my_organizations(db: Session, user_id: uuid.UUID) -> list[OrganizationOut]:
    rows = db.execute(
        select(Organization, OrganizationMember.role)
        .join(OrganizationMember, OrganizationMember.organization_id == Organization.id)
        .where(
            OrganizationMember.user_id == user_id,
            OrganizationMember.status == OrgMemberStatus.ACTIVE,
            Organization.is_active.is_(True),
        )
        .order_by(Organization.name)
    ).all()
    return [_org_out(db, org, role) for org, role in rows]


def get_organization(db: Session, user_id: uuid.UUID, organization_id: uuid.UUID) -> OrganizationOut:
    membership = get_membership(db, user_id, organization_id)
    org = db.get(Organization, organization_id)
    assert org is not None
    return _org_out(db, org, membership.role)


def list_members(db: Session, user_id: uuid.UUID, organization_id: uuid.UUID) -> list[MemberOut]:
    require_org_admin(db, user_id, organization_id)
    rows = db.execute(
        select(OrganizationMember, User, Department.name)
        .join(User, User.id == OrganizationMember.user_id)
        .outerjoin(Department, Department.id == OrganizationMember.department_id)
        .where(OrganizationMember.organization_id == organization_id)
        .order_by(User.full_name)
    ).all()
    return [
        MemberOut(
            id=m.id,
            user_id=u.id,
            full_name=u.full_name,
            email=u.email,
            role=m.role,
            status=m.status,
            department=dept,
            joined_at=m.created_at,
        )
        for m, u, dept in rows
    ]


# --- seats -----------------------------------------------------------------------------


def seat_limit(db: Session, organization_id: uuid.UUID) -> int | None:
    """Seats allowed by the organisation's current plan; ``None`` when the plan sets no limit."""
    return plans.organization_seat_limit(db, organization_id)


def _pending_invitations(db: Session, organization_id: uuid.UUID) -> list[OrganizationInvitation]:
    return list(
        db.scalars(
            select(OrganizationInvitation)
            .where(
                OrganizationInvitation.organization_id == organization_id,
                OrganizationInvitation.accepted_at.is_(None),
                OrganizationInvitation.revoked_at.is_(None),
                OrganizationInvitation.expires_at > datetime.now(UTC),
            )
            .order_by(OrganizationInvitation.created_at.desc())
        )
    )


def _active_member_count(db: Session, organization_id: uuid.UUID) -> int:
    return (
        db.scalar(
            select(func.count())
            .select_from(OrganizationMember)
            .where(
                OrganizationMember.organization_id == organization_id,
                OrganizationMember.status == OrgMemberStatus.ACTIVE,
            )
        )
        or 0
    )


def _active_admin_count(db: Session, organization_id: uuid.UUID) -> int:
    return (
        db.scalar(
            select(func.count())
            .select_from(OrganizationMember)
            .where(
                OrganizationMember.organization_id == organization_id,
                OrganizationMember.status == OrgMemberStatus.ACTIVE,
                OrganizationMember.role == OrgMemberRole.ADMIN,
            )
        )
        or 0
    )


def _department_in_org(db: Session, organization_id: uuid.UUID, department_id: uuid.UUID) -> Department:
    department = db.scalar(
        select(Department).where(Department.id == department_id, Department.organization_id == organization_id)
    )
    if department is None:
        raise ValidationFailedError("Unknown department.", code="unknown_department")
    return department


# --- invitations -------------------------------------------------------------------------

INVITATION_TTL = timedelta(days=14)


def _invitation_out(db: Session, invitation: OrganizationInvitation) -> InvitationOut:
    department = db.get(Department, invitation.department_id) if invitation.department_id else None
    return InvitationOut(
        id=invitation.id,
        email=invitation.email,
        role=invitation.role,
        department=department.name if department else None,
        expires_at=invitation.expires_at,
        created_at=invitation.created_at,
    )


def list_invitations(db: Session, user: User, organization_id: uuid.UUID) -> list[InvitationOut]:
    require_org_admin(db, user.id, organization_id)
    return [_invitation_out(db, i) for i in _pending_invitations(db, organization_id)]


def create_invitation(
    db: Session, user: User, organization_id: uuid.UUID, data: InvitationCreate, *, request: Request | None
) -> InvitationCreatedOut:
    require_org_admin(db, user.id, organization_id)
    org = db.get(Organization, organization_id)
    assert org is not None
    email = data.email.strip().lower()
    if data.department_id is not None:
        _department_in_org(db, organization_id, data.department_id)

    existing_user = db.scalar(select(User).where(func.lower(User.email) == email))
    if existing_user is not None:
        member = db.scalar(
            select(OrganizationMember).where(
                OrganizationMember.organization_id == organization_id,
                OrganizationMember.user_id == existing_user.id,
                OrganizationMember.status == OrgMemberStatus.ACTIVE,
            )
        )
        if member is not None:
            raise ConflictError("This person is already a member.", code="already_member")

    now = datetime.now(UTC)
    pending = _pending_invitations(db, organization_id)
    # Emails are encrypted with a randomised scheme, so duplicates are found by decrypting.
    replaced = [i for i in pending if i.email.strip().lower() == email]
    limit = seat_limit(db, organization_id)
    if limit is not None and _active_member_count(db, organization_id) + len(pending) - len(replaced) >= limit:
        raise ForbiddenError(
            f"Your plan allows {limit} seats, counting members and pending invitations. "
            "An administrator can add seats on the Plan tab.",
            code="seat_limit_reached",
        )
    for previous in replaced:
        previous.revoked_at = now

    token = generate_opaque_token()
    invitation = OrganizationInvitation(
        organization_id=organization_id,
        email=email,
        role=data.role,
        department_id=data.department_id,
        invited_by_id=user.id,
        token_hash=hash_token(token),
        expires_at=now + INVITATION_TTL,
    )
    db.add(invitation)
    db.flush()
    url = f"{get_settings().frontend_url.rstrip('/')}/join#{token}"
    if data.send_email:
        send_email_safely(
            EmailMessage(
                to=email,
                subject=f"{user.full_name} invites you to join {org.name} on BioVascular Pulse AI",
                text=(
                    f"{user.full_name} invited you to join the {org.name} workspace on BioVascular Pulse AI.\n\n"
                    f"Accept here (link valid for {INVITATION_TTL.days} days; sign in or create an account "
                    f"with this email address):\n{url}\n\n"
                    "Joining does not share your measurements with the organisation. You decide separately "
                    "whether your results count toward its anonymised statistics, and you can stop at any time.\n\n"
                    "— BioVascular Pulse AI. Not a medical device."
                ),
            )
        )
    record_audit(
        db,
        AuditAction.ORG_INVITATION_CREATED,
        request=request,
        actor_user_id=user.id,
        organization_id=organization_id,
        resource_type="organization_invitation",
        resource_id=invitation.id,
        details={"role": data.role.value, "emailed": data.send_email, "replaced": len(replaced)},
    )
    out = _invitation_out(db, invitation)
    return InvitationCreatedOut(**out.model_dump(), url=url, emailed=data.send_email)


def revoke_invitation(
    db: Session, user: User, organization_id: uuid.UUID, invitation_id: uuid.UUID, *, request: Request | None
) -> None:
    require_org_admin(db, user.id, organization_id)
    invitation = db.scalar(
        select(OrganizationInvitation).where(
            OrganizationInvitation.id == invitation_id, OrganizationInvitation.organization_id == organization_id
        )
    )
    if invitation is None or invitation.accepted_at is not None or invitation.revoked_at is not None:
        raise NotFoundError("Invitation not found.")
    invitation.revoked_at = datetime.now(UTC)
    record_audit(
        db,
        AuditAction.ORG_INVITATION_REVOKED,
        request=request,
        actor_user_id=user.id,
        organization_id=organization_id,
        resource_type="organization_invitation",
        resource_id=invitation.id,
    )


def _invitation_for_token(db: Session, token: str) -> OrganizationInvitation:
    invitation = db.scalar(select(OrganizationInvitation).where(OrganizationInvitation.token_hash == hash_token(token)))
    if invitation is None:
        raise NotFoundError("This invitation link is not valid.", code="invitation_invalid")
    return invitation


def _invitation_status(invitation: OrganizationInvitation) -> str:
    if invitation.accepted_at is not None:
        return "accepted"
    if invitation.revoked_at is not None:
        return "revoked"
    if invitation.expires_at <= datetime.now(UTC):
        return "expired"
    return "pending"


def _mask_email(email: str) -> str:
    local, _, domain = email.partition("@")
    visible = local[:1] if len(local) <= 3 else local[:2]
    return f"{visible}{'•' * 3}@{domain}"


def view_invitation(db: Session, token: str) -> JoinViewOut:
    invitation = _invitation_for_token(db, token)
    org = db.get(Organization, invitation.organization_id)
    if org is None or not org.is_active:
        raise NotFoundError("This invitation link is not valid.", code="invitation_invalid")
    status = _invitation_status(invitation)
    return JoinViewOut(
        status=status,  # type: ignore[arg-type]
        organization_name=org.name,
        role=invitation.role,
        email_hint=_mask_email(invitation.email),
        expires_at=invitation.expires_at if status == "pending" else None,
    )


def accept_invitation(db: Session, user: User, token: str, *, request: Request | None) -> JoinAcceptOut:
    invitation = _invitation_for_token(db, token)
    org = db.get(Organization, invitation.organization_id)
    if org is None or not org.is_active:
        raise NotFoundError("This invitation link is not valid.", code="invitation_invalid")
    status = _invitation_status(invitation)
    if status != "pending":
        raise ConflictError(f"This invitation is {status}.", code=f"invitation_{status}")
    if not user.is_email_verified:
        raise ForbiddenError("Verify your email address before joining.", code="email_not_verified")
    if user.email.strip().lower() != invitation.email.strip().lower():
        raise ForbiddenError(
            "This invitation was sent to a different email address. Sign in with that address to accept it.",
            code="invitation_email_mismatch",
        )

    membership = db.scalar(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == org.id, OrganizationMember.user_id == user.id
        )
    )
    if membership is not None and membership.status == OrgMemberStatus.ACTIVE:
        raise ConflictError("You are already a member of this organisation.", code="already_member")
    limit = seat_limit(db, org.id)
    if limit is not None and _active_member_count(db, org.id) >= limit:
        # Possible after the plan's seats were reduced while the invitation was pending.
        raise ForbiddenError(
            "This organisation has no free seat at the moment. Ask its administrator to add seats.",
            code="seat_limit_reached",
        )
    if membership is None:
        membership = OrganizationMember(organization_id=org.id, user_id=user.id)
        db.add(membership)
    membership.role = invitation.role
    membership.status = OrgMemberStatus.ACTIVE
    membership.department_id = invitation.department_id
    invitation.accepted_at = datetime.now(UTC)
    db.flush()
    record_audit(
        db,
        AuditAction.ORG_MEMBER_JOINED,
        request=request,
        actor_user_id=user.id,
        organization_id=org.id,
        resource_type="organization_member",
        resource_id=membership.id,
        details={"role": invitation.role.value},
    )
    return JoinAcceptOut(organization_id=org.id, organization_name=org.name)


# --- members ------------------------------------------------------------------------------


def _member_in_org(db: Session, organization_id: uuid.UUID, member_id: uuid.UUID) -> OrganizationMember:
    member = db.scalar(
        select(OrganizationMember).where(
            OrganizationMember.id == member_id, OrganizationMember.organization_id == organization_id
        )
    )
    if member is None:
        raise NotFoundError("Member not found.")
    return member


def _member_out(db: Session, member: OrganizationMember) -> MemberOut:
    u = db.get(User, member.user_id)
    assert u is not None
    department = db.get(Department, member.department_id) if member.department_id else None
    return MemberOut(
        id=member.id,
        user_id=u.id,
        full_name=u.full_name,
        email=u.email,
        role=member.role,
        status=member.status,
        department=department.name if department else None,
        joined_at=member.created_at,
    )


def _ensure_not_last_admin(db: Session, member: OrganizationMember, message: str) -> None:
    if (
        member.role == OrgMemberRole.ADMIN
        and member.status == OrgMemberStatus.ACTIVE
        and _active_admin_count(db, member.organization_id) <= 1
    ):
        raise ConflictError(message, code="last_org_admin")


def update_member(
    db: Session,
    user: User,
    organization_id: uuid.UUID,
    member_id: uuid.UUID,
    data: MemberUpdate,
    *,
    request: Request | None,
) -> MemberOut:
    require_org_admin(db, user.id, organization_id)
    member = _member_in_org(db, organization_id, member_id)
    changes: dict[str, str | None] = {}
    if data.role is not None and data.role != member.role:
        if data.role != OrgMemberRole.ADMIN:
            _ensure_not_last_admin(
                db, member, "An organisation needs at least one administrator. Make someone else an admin first."
            )
        member.role = data.role
        changes["role"] = data.role.value
    if data.clear_department:
        if member.department_id is not None:
            member.department_id = None
            changes["department"] = None
    elif data.department_id is not None and data.department_id != member.department_id:
        _department_in_org(db, organization_id, data.department_id)
        member.department_id = data.department_id
        changes["department"] = str(data.department_id)
    if changes:
        db.flush()
        record_audit(
            db,
            AuditAction.ORG_MEMBER_UPDATED,
            request=request,
            actor_user_id=user.id,
            organization_id=organization_id,
            resource_type="organization_member",
            resource_id=member.id,
            details=changes,
        )
    return _member_out(db, member)


def _end_membership(db: Session, member: OrganizationMember) -> None:
    # Leaving ends any contribution to the organisation's statistics.
    now = datetime.now(UTC)
    for record in db.scalars(
        select(ConsentRecord).where(
            ConsentRecord.user_id == member.user_id,
            ConsentRecord.organization_id == member.organization_id,
            ConsentRecord.consent_type == ConsentType.ORGANIZATION_AGGREGATE,
            ConsentRecord.withdrawn_at.is_(None),
        )
    ):
        record.withdrawn_at = now
    db.delete(member)
    db.flush()


def remove_member(
    db: Session, user: User, organization_id: uuid.UUID, member_id: uuid.UUID, *, request: Request | None
) -> None:
    require_org_admin(db, user.id, organization_id)
    member = _member_in_org(db, organization_id, member_id)
    _ensure_not_last_admin(
        db, member, "An organisation needs at least one administrator. Make someone else an admin first."
    )
    record_audit(
        db,
        AuditAction.ORG_MEMBER_LEFT if member.user_id == user.id else AuditAction.ORG_MEMBER_REMOVED,
        request=request,
        actor_user_id=user.id,
        organization_id=organization_id,
        resource_type="organization_member",
        resource_id=member.id,
    )
    _end_membership(db, member)


def leave_organization(db: Session, user: User, organization_id: uuid.UUID, *, request: Request | None) -> None:
    member = get_membership(db, user.id, organization_id)
    if _active_member_count(db, organization_id) <= 1:
        raise ConflictError(
            "You are the only member of this organisation. Delete your account to close it, or invite "
            "someone and make them an administrator first.",
            code="last_org_member",
        )
    _ensure_not_last_admin(
        db, member, "You are the only administrator. Make another member an administrator before leaving."
    )
    record_audit(
        db,
        AuditAction.ORG_MEMBER_LEFT,
        request=request,
        actor_user_id=user.id,
        organization_id=organization_id,
        resource_type="organization_member",
        resource_id=member.id,
    )
    _end_membership(db, member)


# --- departments -----------------------------------------------------------------------------


def list_departments(db: Session, user: User, organization_id: uuid.UUID) -> list[DepartmentOut]:
    require_org_admin(db, user.id, organization_id)
    rows = db.execute(
        select(Department, func.count(OrganizationMember.id))
        .outerjoin(
            OrganizationMember,
            (OrganizationMember.department_id == Department.id) & (OrganizationMember.status == OrgMemberStatus.ACTIVE),
        )
        .where(Department.organization_id == organization_id)
        .group_by(Department.id)
        .order_by(Department.name)
    ).all()
    return [DepartmentOut(id=d.id, name=d.name, member_count=n) for d, n in rows]


def _department_name_taken(db: Session, organization_id: uuid.UUID, name: str, exclude: uuid.UUID | None) -> bool:
    query = select(Department.id).where(
        Department.organization_id == organization_id, func.lower(Department.name) == name.lower()
    )
    if exclude is not None:
        query = query.where(Department.id != exclude)
    return db.scalar(query) is not None


def create_department(
    db: Session, user: User, organization_id: uuid.UUID, data: DepartmentIn, *, request: Request | None
) -> DepartmentOut:
    require_org_admin(db, user.id, organization_id)
    name = data.name.strip()
    if not name:
        raise ValidationFailedError("A department needs a name.", code="invalid_name")
    if _department_name_taken(db, organization_id, name, None):
        raise ConflictError("A department with this name already exists.", code="department_exists")
    department = Department(organization_id=organization_id, name=name)
    db.add(department)
    db.flush()
    record_audit(
        db,
        AuditAction.ORG_DEPARTMENT_CREATED,
        request=request,
        actor_user_id=user.id,
        organization_id=organization_id,
        resource_type="department",
        resource_id=department.id,
    )
    return DepartmentOut(id=department.id, name=department.name, member_count=0)


def rename_department(
    db: Session,
    user: User,
    organization_id: uuid.UUID,
    department_id: uuid.UUID,
    data: DepartmentIn,
    *,
    request: Request | None,
) -> DepartmentOut:
    require_org_admin(db, user.id, organization_id)
    department = db.scalar(
        select(Department).where(Department.id == department_id, Department.organization_id == organization_id)
    )
    if department is None:
        raise NotFoundError("Department not found.")
    name = data.name.strip()
    if not name:
        raise ValidationFailedError("A department needs a name.", code="invalid_name")
    if _department_name_taken(db, organization_id, name, department.id):
        raise ConflictError("A department with this name already exists.", code="department_exists")
    department.name = name
    db.flush()
    record_audit(
        db,
        AuditAction.ORG_DEPARTMENT_UPDATED,
        request=request,
        actor_user_id=user.id,
        organization_id=organization_id,
        resource_type="department",
        resource_id=department.id,
    )
    members = db.scalar(
        select(func.count())
        .select_from(OrganizationMember)
        .where(OrganizationMember.department_id == department.id, OrganizationMember.status == OrgMemberStatus.ACTIVE)
    )
    return DepartmentOut(id=department.id, name=department.name, member_count=members or 0)


def delete_department(
    db: Session, user: User, organization_id: uuid.UUID, department_id: uuid.UUID, *, request: Request | None
) -> None:
    require_org_admin(db, user.id, organization_id)
    department = db.scalar(
        select(Department).where(Department.id == department_id, Department.organization_id == organization_id)
    )
    if department is None:
        raise NotFoundError("Department not found.")
    # Members and pending invitations keep their membership; their department is cleared (FK SET NULL).
    db.delete(department)
    db.flush()
    record_audit(
        db,
        AuditAction.ORG_DEPARTMENT_DELETED,
        request=request,
        actor_user_id=user.id,
        organization_id=organization_id,
        resource_type="department",
        resource_id=department_id,
    )
