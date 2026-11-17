from __future__ import annotations

from fastapi import Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import ConflictError
from app.models.enums import OrganizationType, OrgMemberRole, OrgMemberStatus
from app.models.organization import Organization, OrganizationMember
from app.models.user import User
from app.schemas.user import ROLE_ENVIRONMENTS, Environment, MembershipOut, ProfessionalProfileOut, UserOut
from app.services.audit import AuditAction, record_audit


def _environments(user: User, organizations: list[Organization]) -> list[Environment]:
    """Role environments, plus ENTERPRISE for anyone who joined an enterprise organisation by invitation."""
    environments = list(ROLE_ENVIRONMENTS[user.role])
    if "ENTERPRISE" not in environments and any(o.type == OrganizationType.ENTERPRISE for o in organizations):
        environments.append("ENTERPRISE")
    return environments


def build_user_out(db: Session, user: User) -> UserOut:
    rows = db.execute(
        select(OrganizationMember, Organization)
        .join(Organization, Organization.id == OrganizationMember.organization_id)
        .where(
            OrganizationMember.user_id == user.id,
            OrganizationMember.status == OrgMemberStatus.ACTIVE,
            Organization.is_active.is_(True),
        )
        .order_by(Organization.name)
    ).all()
    profile = user.professional_profile
    return UserOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        email_verified=user.is_email_verified,
        locale=user.locale,
        timezone=user.timezone,
        created_at=user.created_at,
        environments=_environments(user, [org for _, org in rows]),
        memberships=[
            MembershipOut(
                organization_id=org.id,
                organization_name=org.name,
                organization_type=org.type,
                role=member.role,
            )
            for member, org in rows
        ],
        professional_profile=ProfessionalProfileOut.model_validate(profile) if profile else None,
    )


def delete_account(db: Session, user: User, request: Request) -> None:
    """Erase the account and all personal data (GDPR art. 17).

    Organisations where the user is the only active member are deleted with
    the account. If the user is the last admin of an organisation that still
    has other members, deletion is refused until admin rights are transferred,
    so the tenant is never left unmanaged.
    """
    memberships = db.scalars(
        select(OrganizationMember)
        .options(selectinload(OrganizationMember.organization))
        .where(OrganizationMember.user_id == user.id)
    ).all()

    orgs_to_delete: list[Organization] = []
    for membership in memberships:
        if membership.role != OrgMemberRole.ADMIN:
            continue
        org_id = membership.organization_id
        other_members = db.scalar(
            select(func.count())
            .select_from(OrganizationMember)
            .where(OrganizationMember.organization_id == org_id, OrganizationMember.user_id != user.id)
        )
        other_admins = db.scalar(
            select(func.count())
            .select_from(OrganizationMember)
            .where(
                OrganizationMember.organization_id == org_id,
                OrganizationMember.user_id != user.id,
                OrganizationMember.role == OrgMemberRole.ADMIN,
                OrganizationMember.status == OrgMemberStatus.ACTIVE,
            )
        )
        if other_members == 0:
            orgs_to_delete.append(membership.organization)
        elif other_admins == 0:
            raise ConflictError(
                f"You are the only administrator of “{membership.organization.name}”. "
                "Transfer the administrator role before deleting your account.",
                code="last_org_admin",
            )

    # Audit entry survives deletion with the actor nulled by the FK policy.
    record_audit(
        db,
        AuditAction.ACCOUNT_DELETED,
        request=request,
        resource_type="user",
        resource_id=user.id,
        details={"deleted_organizations": [str(o.id) for o in orgs_to_delete]},
    )
    for org in orgs_to_delete:
        db.delete(org)
    db.delete(user)
