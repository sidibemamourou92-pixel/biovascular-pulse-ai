"""Tenant-scoped organisation access.

Isolation rule: every lookup goes through ``get_membership`` which requires an
ACTIVE membership of the *requesting* user. Non-members receive 404 so the
existence of other tenants is never disclosed.
"""

from __future__ import annotations

import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import ForbiddenError, NotFoundError
from app.models.enums import OrgMemberRole, OrgMemberStatus
from app.models.organization import Department, Organization, OrganizationMember
from app.models.user import User
from app.schemas.organization import MemberOut, OrganizationOut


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
