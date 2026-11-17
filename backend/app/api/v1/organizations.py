"""Organisation workspace: membership, invitations, departments, contribution, statistics, API keys.

Tenant isolation: every route goes through the organisation service, which
requires an ACTIVE membership of the requesting user (non-members get 404).
Management routes additionally require the organisation's ADMIN role.
"""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Query, Request, Response, status

from app.api.deps import CurrentUser, DbSession
from app.core.rate_limit import client_ip, enforce_rate_limit
from app.schemas.organization import (
    ApiKeyCreate,
    ApiKeyCreatedOut,
    ApiKeyOut,
    ContributionIn,
    ContributionOut,
    DepartmentIn,
    DepartmentOut,
    InvitationCreate,
    InvitationCreatedOut,
    InvitationOut,
    JoinAcceptOut,
    JoinTokenIn,
    JoinViewOut,
    MemberOut,
    MemberUpdate,
    OrganizationOut,
    StatisticsDays,
    StatisticsOut,
)
from app.services import api_keys, org_statistics
from app.services import organizations as svc

router = APIRouter(prefix="/organizations", tags=["organizations"])
join_router = APIRouter(prefix="/organization-invitations", tags=["organization invitations"])


@router.get("", response_model=list[OrganizationOut], summary="Organizations I belong to")
def list_organizations(user: CurrentUser, db: DbSession) -> list[OrganizationOut]:
    return svc.list_my_organizations(db, user.id)


@router.get("/{organization_id}", response_model=OrganizationOut, summary="Organization detail (members only)")
def read_organization(organization_id: uuid.UUID, user: CurrentUser, db: DbSession) -> OrganizationOut:
    return svc.get_organization(db, user.id, organization_id)


# --- members ------------------------------------------------------------------------------


@router.get(
    "/{organization_id}/members",
    response_model=list[MemberOut],
    summary="Organization members (organization admins only)",
)
def list_members(organization_id: uuid.UUID, user: CurrentUser, db: DbSession) -> list[MemberOut]:
    return svc.list_members(db, user.id, organization_id)


@router.patch(
    "/{organization_id}/members/{member_id}",
    response_model=MemberOut,
    summary="Change a member's role or department (admins)",
)
def update_member(
    organization_id: uuid.UUID,
    member_id: uuid.UUID,
    data: MemberUpdate,
    request: Request,
    user: CurrentUser,
    db: DbSession,
) -> MemberOut:
    out = svc.update_member(db, user, organization_id, member_id, data, request=request)
    db.commit()
    return out


@router.delete(
    "/{organization_id}/members/{member_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Remove a member (admins)",
)
def remove_member(
    organization_id: uuid.UUID, member_id: uuid.UUID, request: Request, user: CurrentUser, db: DbSession
) -> Response:
    svc.remove_member(db, user, organization_id, member_id, request=request)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{organization_id}/leave", status_code=status.HTTP_204_NO_CONTENT, summary="Leave the organization")
def leave(organization_id: uuid.UUID, request: Request, user: CurrentUser, db: DbSession) -> Response:
    svc.leave_organization(db, user, organization_id, request=request)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- invitations -----------------------------------------------------------------------------


@router.get(
    "/{organization_id}/invitations", response_model=list[InvitationOut], summary="Pending invitations (admins)"
)
def list_invitations(organization_id: uuid.UUID, user: CurrentUser, db: DbSession) -> list[InvitationOut]:
    return svc.list_invitations(db, user, organization_id)


@router.post(
    "/{organization_id}/invitations",
    response_model=InvitationCreatedOut,
    status_code=status.HTTP_201_CREATED,
    summary="Invite someone by email (admins); the link is returned once",
)
def create_invitation(
    organization_id: uuid.UUID, data: InvitationCreate, request: Request, user: CurrentUser, db: DbSession
) -> InvitationCreatedOut:
    enforce_rate_limit(f"org:invite:{user.id}", limit=100, window_seconds=3600)
    out = svc.create_invitation(db, user, organization_id, data, request=request)
    db.commit()
    return out


@router.delete(
    "/{organization_id}/invitations/{invitation_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Revoke a pending invitation (admins)",
)
def revoke_invitation(
    organization_id: uuid.UUID, invitation_id: uuid.UUID, request: Request, user: CurrentUser, db: DbSession
) -> Response:
    svc.revoke_invitation(db, user, organization_id, invitation_id, request=request)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- departments -------------------------------------------------------------------------------


@router.get("/{organization_id}/departments", response_model=list[DepartmentOut], summary="Departments (admins)")
def list_departments(organization_id: uuid.UUID, user: CurrentUser, db: DbSession) -> list[DepartmentOut]:
    return svc.list_departments(db, user, organization_id)


@router.post(
    "/{organization_id}/departments",
    response_model=DepartmentOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create a department (admins)",
)
def create_department(
    organization_id: uuid.UUID, data: DepartmentIn, request: Request, user: CurrentUser, db: DbSession
) -> DepartmentOut:
    out = svc.create_department(db, user, organization_id, data, request=request)
    db.commit()
    return out


@router.patch(
    "/{organization_id}/departments/{department_id}",
    response_model=DepartmentOut,
    summary="Rename a department (admins)",
)
def rename_department(
    organization_id: uuid.UUID,
    department_id: uuid.UUID,
    data: DepartmentIn,
    request: Request,
    user: CurrentUser,
    db: DbSession,
) -> DepartmentOut:
    out = svc.rename_department(db, user, organization_id, department_id, data, request=request)
    db.commit()
    return out


@router.delete(
    "/{organization_id}/departments/{department_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a department (admins); its members stay in the organization",
)
def delete_department(
    organization_id: uuid.UUID, department_id: uuid.UUID, request: Request, user: CurrentUser, db: DbSession
) -> Response:
    svc.delete_department(db, user, organization_id, department_id, request=request)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- contribution and statistics -----------------------------------------------------------------


@router.get(
    "/{organization_id}/contribution",
    response_model=ContributionOut,
    summary="Whether my results count toward the organization's anonymised statistics",
)
def read_contribution(organization_id: uuid.UUID, user: CurrentUser, db: DbSession) -> ContributionOut:
    return org_statistics.get_contribution(db, user, organization_id)


@router.put(
    "/{organization_id}/contribution",
    response_model=ContributionOut,
    summary="Start or stop contributing my results to the anonymised statistics",
)
def set_contribution(
    organization_id: uuid.UUID, data: ContributionIn, request: Request, user: CurrentUser, db: DbSession
) -> ContributionOut:
    out = org_statistics.set_contribution(db, user, organization_id, data.contribute, request=request)
    db.commit()
    return out


@router.get(
    "/{organization_id}/statistics",
    response_model=StatisticsOut,
    summary="Anonymised statistics (members); groups under the minimum size are suppressed",
)
def read_statistics(
    organization_id: uuid.UUID,
    user: CurrentUser,
    db: DbSession,
    days: Annotated[StatisticsDays, Query()] = StatisticsDays.D90,
) -> StatisticsOut:
    return org_statistics.statistics_for_member(db, user, organization_id, int(days))


# --- API keys --------------------------------------------------------------------------------------


@router.get("/{organization_id}/api-keys", response_model=list[ApiKeyOut], summary="API keys (admins)")
def list_api_keys(organization_id: uuid.UUID, user: CurrentUser, db: DbSession) -> list[ApiKeyOut]:
    return api_keys.list_keys(db, user, organization_id)


@router.post(
    "/{organization_id}/api-keys",
    response_model=ApiKeyCreatedOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create an API key (admins); the key is shown once",
)
def create_api_key(
    organization_id: uuid.UUID, data: ApiKeyCreate, request: Request, user: CurrentUser, db: DbSession
) -> ApiKeyCreatedOut:
    out = api_keys.create_key(db, user, organization_id, data, request=request)
    db.commit()
    return out


@router.delete(
    "/{organization_id}/api-keys/{key_id}",
    response_model=ApiKeyOut,
    summary="Revoke an API key (admins)",
)
def revoke_api_key(
    organization_id: uuid.UUID, key_id: uuid.UUID, request: Request, user: CurrentUser, db: DbSession
) -> ApiKeyOut:
    out = api_keys.revoke_key(db, user, organization_id, key_id, request=request)
    db.commit()
    return out


# --- joining (invitee) -------------------------------------------------------------------------------


def _limit(request: Request) -> None:
    enforce_rate_limit(f"org_join:{client_ip(request)}", limit=60, window_seconds=3600)


@join_router.post("/view", response_model=JoinViewOut, summary="What an invitation link is for, and its status")
def view_invitation(data: JoinTokenIn, request: Request, db: DbSession) -> JoinViewOut:
    _limit(request)
    return svc.view_invitation(db, data.token)


@join_router.post(
    "/accept",
    response_model=JoinAcceptOut,
    summary="Accept an invitation (signed in, with the invited and verified email address)",
)
def accept_invitation(data: JoinTokenIn, request: Request, user: CurrentUser, db: DbSession) -> JoinAcceptOut:
    _limit(request)
    out = svc.accept_invitation(db, user, data.token, request=request)
    db.commit()
    return out
