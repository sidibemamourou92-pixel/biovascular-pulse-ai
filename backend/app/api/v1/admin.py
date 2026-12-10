"""Platform administration (role SUPER_ADMIN). No measurement data is reachable here."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, Request

from app.api.deps import DbSession, require_roles
from app.models.enums import UserRole
from app.models.user import User
from app.schemas.admin import (
    AdminOrganizationList,
    AdminOrganizationOut,
    AdminOverviewOut,
    AdminPlanOut,
    AdminUserList,
    AdminUserOut,
    AuditList,
    ContactRequestOut,
    ContractIn,
    SuspendIn,
)
from app.services import admin as svc

router = APIRouter(prefix="/admin", tags=["platform administration"])
SuperAdmin = Annotated[User, Depends(require_roles(UserRole.SUPER_ADMIN))]
Limit = Annotated[int, Query(ge=1, le=200)]
Offset = Annotated[int, Query(ge=0)]


@router.get("/overview", response_model=AdminOverviewOut, summary="Platform counts and billing status")
def overview(admin: SuperAdmin, db: DbSession) -> AdminOverviewOut:
    return svc.overview(db)


@router.get("/users", response_model=AdminUserList, summary="Accounts")
def users(
    admin: SuperAdmin,
    db: DbSession,
    q: Annotated[str | None, Query(max_length=200)] = None,
    role: UserRole | None = None,
    status: Literal["active", "suspended", "unverified"] | None = None,
    limit: Limit = 50,
    offset: Offset = 0,
) -> AdminUserList:
    return svc.list_users(db, query=q, role=role, status=status, limit=limit, offset=offset)


@router.post("/users/{user_id}/suspend", response_model=AdminUserOut, summary="Suspend an account (signs it out)")
def suspend_user(
    user_id: uuid.UUID, data: SuspendIn, request: Request, admin: SuperAdmin, db: DbSession
) -> AdminUserOut:
    out = svc.suspend_user(db, admin, user_id, data.reason, request=request)
    db.commit()
    return out


@router.post("/users/{user_id}/reactivate", response_model=AdminUserOut, summary="Reactivate an account")
def reactivate_user(user_id: uuid.UUID, request: Request, admin: SuperAdmin, db: DbSession) -> AdminUserOut:
    out = svc.reactivate_user(db, admin, user_id, request=request)
    db.commit()
    return out


@router.get("/organizations", response_model=AdminOrganizationList, summary="Organisations")
def organizations(
    admin: SuperAdmin,
    db: DbSession,
    q: Annotated[str | None, Query(max_length=200)] = None,
    limit: Limit = 50,
    offset: Offset = 0,
) -> AdminOrganizationList:
    return svc.list_organizations(db, query=q, limit=limit, offset=offset)


@router.post(
    "/organizations/{organization_id}/suspend",
    response_model=AdminOrganizationOut,
    summary="Suspend an organisation (members lose access to it; API keys stop working)",
)
def suspend_organization(
    organization_id: uuid.UUID, data: SuspendIn, request: Request, admin: SuperAdmin, db: DbSession
) -> AdminOrganizationOut:
    out = svc.set_organization_active(db, admin, organization_id, False, data.reason, request=request)
    db.commit()
    return out


@router.post("/organizations/{organization_id}/reactivate", response_model=AdminOrganizationOut, summary="Reactivate")
def reactivate_organization(
    organization_id: uuid.UUID, request: Request, admin: SuperAdmin, db: DbSession
) -> AdminOrganizationOut:
    out = svc.set_organization_active(db, admin, organization_id, True, None, request=request)
    db.commit()
    return out


@router.put(
    "/organizations/{organization_id}/contract",
    response_model=AdminOrganizationOut,
    summary="Assign a contract plan (invoiced outside the platform)",
)
def assign_contract(
    organization_id: uuid.UUID, data: ContractIn, request: Request, admin: SuperAdmin, db: DbSession
) -> AdminOrganizationOut:
    out = svc.assign_contract(db, admin, organization_id, data, request=request)
    db.commit()
    return out


@router.delete(
    "/organizations/{organization_id}/contract", response_model=AdminOrganizationOut, summary="End a contract plan"
)
def end_contract(
    organization_id: uuid.UUID, request: Request, admin: SuperAdmin, db: DbSession
) -> AdminOrganizationOut:
    out = svc.end_contract(db, admin, organization_id, request=request)
    db.commit()
    return out


@router.get("/plans", response_model=list[AdminPlanOut], summary="Plan catalogue and provider prices")
def plans(admin: SuperAdmin, db: DbSession) -> list[AdminPlanOut]:
    return svc.list_plans(db)


@router.get("/audit", response_model=AuditList, summary="Audit log")
def audit(
    admin: SuperAdmin,
    db: DbSession,
    action: Annotated[str | None, Query(max_length=64)] = None,
    actor: Annotated[str | None, Query(max_length=320)] = None,
    organization_id: uuid.UUID | None = None,
    since: datetime | None = None,
    limit: Limit = 50,
    offset: Offset = 0,
) -> AuditList:
    return svc.audit_log(
        db, action=action, actor_email=actor, organization_id=organization_id, since=since, limit=limit, offset=offset
    )


@router.get("/contact-requests", response_model=list[ContactRequestOut], summary="Contact form messages")
def contact_requests(admin: SuperAdmin, db: DbSession, open_only: bool = True) -> list[ContactRequestOut]:
    return svc.list_contact_requests(db, open_only=open_only)


@router.post("/contact-requests/{request_id}/handled", response_model=ContactRequestOut, summary="Mark as handled")
def contact_handled(request_id: uuid.UUID, request: Request, admin: SuperAdmin, db: DbSession) -> ContactRequestOut:
    out = svc.mark_contact_handled(db, admin, request_id, request=request)
    db.commit()
    return out
