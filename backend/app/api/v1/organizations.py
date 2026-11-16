from __future__ import annotations

import uuid

from fastapi import APIRouter

from app.api.deps import CurrentUser, DbSession
from app.schemas.organization import MemberOut, OrganizationOut
from app.services import organizations as svc

router = APIRouter(prefix="/organizations", tags=["organizations"])


@router.get("", response_model=list[OrganizationOut], summary="Organizations I belong to")
def list_organizations(user: CurrentUser, db: DbSession) -> list[OrganizationOut]:
    return svc.list_my_organizations(db, user.id)


@router.get("/{organization_id}", response_model=OrganizationOut, summary="Organization detail (members only)")
def read_organization(organization_id: uuid.UUID, user: CurrentUser, db: DbSession) -> OrganizationOut:
    return svc.get_organization(db, user.id, organization_id)


@router.get(
    "/{organization_id}/members",
    response_model=list[MemberOut],
    summary="Organization members (organization admins only)",
)
def list_members(organization_id: uuid.UUID, user: CurrentUser, db: DbSession) -> list[MemberOut]:
    return svc.list_members(db, user.id, organization_id)
