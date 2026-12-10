"""Platform administration (role SUPER_ADMIN).

What administrators can see and do is deliberately narrow:

* accounts, organisations, plans, payments and the audit log — metadata only;
* never measurements or reports of any person (only platform-wide counts), and never who
  contributes to an organisation's statistics: in the audit view the actor of an
  organisation-contribution consent is hidden;
* suspend and reactivate accounts (sessions are revoked) and organisations, assign or end
  contract plans for organisations, mark contact requests as handled.

Every change is audited with the administrator as actor.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

from fastapi import Request
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import ConflictError, NotFoundError
from app.models.billing import BillingEvent, PaymentTransaction, Subscription, SubscriptionPlan
from app.models.enums import ConsentType, OrgMemberStatus, PaymentStatus, UserRole
from app.models.measurement import MeasurementSession
from app.models.misc import AuditLog, ContactRequest, GeneratedReport
from app.models.organization import Organization, OrganizationMember
from app.models.user import User
from app.schemas.admin import (
    AdminOrganizationList,
    AdminOrganizationOut,
    AdminOverviewOut,
    AdminPlanOut,
    AdminUserList,
    AdminUserOut,
    AuditEntryOut,
    AuditList,
    BillingStatusOut,
    ContactRequestOut,
    ContractIn,
    RevenueOut,
)
from app.services import billing, plans
from app.services.audit import AuditAction, record_audit
from app.services.auth import revoke_all_sessions

HIDDEN_CONSENTS = {ConsentType.ORGANIZATION_AGGREGATE.value}


def _count(db: Session, query) -> int:
    return db.scalar(select(func.count()).select_from(query.subquery())) or 0


# --- overview ---------------------------------------------------------------------------------


def billing_status(db: Session) -> BillingStatusOut:
    settings = get_settings()
    provider = billing.get_payment_provider()
    since = datetime.now(UTC) - timedelta(days=30)
    return BillingStatusOut(
        provider=settings.payment_provider if provider is None else provider.name,
        enabled=provider is not None,
        webhook_secret_set=settings.stripe_webhook_secret is not None,
        prices_configured=sorted(f"{code}:{interval.value}" for code, interval in provider.configured_prices())
        if provider
        else [],
        last_event_at=db.scalar(select(func.max(BillingEvent.created_at))),
        events_30d=db.scalar(select(func.count()).select_from(BillingEvent).where(BillingEvent.created_at >= since))
        or 0,
        ignored_events_30d=db.scalar(
            select(func.count())
            .select_from(BillingEvent)
            .where(BillingEvent.created_at >= since, BillingEvent.outcome.like("ignored%"))
        )
        or 0,
    )


def overview(db: Session) -> AdminOverviewOut:
    since = datetime.now(UTC) - timedelta(days=30)
    by_role = dict(db.execute(select(User.role, func.count()).group_by(User.role)).all())
    live = select(Subscription).where(Subscription.status.in_(plans.LIVE_STATUSES))
    paid = db.execute(
        select(SubscriptionPlan.code, func.count())
        .join(Subscription, Subscription.plan_id == SubscriptionPlan.id)
        .where(
            Subscription.status.in_(plans.LIVE_STATUSES),
            Subscription.provider_subscription_id.is_not(None),
        )
        .group_by(SubscriptionPlan.code)
    ).all()
    revenue = db.execute(
        select(
            PaymentTransaction.currency,
            func.coalesce(
                func.sum(PaymentTransaction.amount_cents).filter(PaymentTransaction.status == PaymentStatus.SUCCEEDED),
                0,
            ),
            func.count().filter(PaymentTransaction.status == PaymentStatus.FAILED),
        )
        .where(PaymentTransaction.occurred_at >= since)
        .group_by(PaymentTransaction.currency)
    ).all()
    return AdminOverviewOut(
        users_total=sum(by_role.values()),
        users_by_role={role.value: count for role, count in by_role.items()},
        users_unverified=db.scalar(select(func.count()).select_from(User).where(User.email_verified_at.is_(None))) or 0,
        users_suspended=db.scalar(select(func.count()).select_from(User).where(User.is_active.is_(False))) or 0,
        organizations_total=db.scalar(select(func.count()).select_from(Organization)) or 0,
        organizations_suspended=db.scalar(
            select(func.count()).select_from(Organization).where(Organization.is_active.is_(False))
        )
        or 0,
        paid_subscriptions_by_plan=dict(paid),
        contracts=_count(db, live.where(Subscription.provider == plans.MANUAL_PROVIDER)),
        payments_30d=[RevenueOut(currency=c, succeeded_cents=int(s), failed_count=int(f)) for c, s, f in revenue],
        sessions_saved_30d=db.scalar(
            select(func.count()).select_from(MeasurementSession).where(MeasurementSession.created_at >= since)
        )
        or 0,
        reports_generated_30d=db.scalar(
            select(func.count()).select_from(GeneratedReport).where(GeneratedReport.created_at >= since)
        )
        or 0,
        open_contact_requests=db.scalar(
            select(func.count()).select_from(ContactRequest).where(ContactRequest.handled_at.is_(None))
        )
        or 0,
        billing=billing_status(db),
    )


# --- users ---------------------------------------------------------------------------------------------


def _user_out(db: Session, user: User) -> AdminUserOut:
    subscription, _ = billing.current_for_user(db, user)
    orgs = db.scalars(
        select(Organization.name)
        .join(OrganizationMember, OrganizationMember.organization_id == Organization.id)
        .where(OrganizationMember.user_id == user.id, OrganizationMember.status == OrgMemberStatus.ACTIVE)
        .order_by(Organization.name)
    ).all()
    return AdminUserOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        email_verified=user.is_email_verified,
        is_active=user.is_active,
        created_at=user.created_at,
        last_login_at=user.last_login_at,
        plan=subscription.plan.code if subscription else None,
        organizations=list(orgs),
    )


def list_users(
    db: Session, *, query: str | None, role: UserRole | None, status: str | None, limit: int, offset: int
) -> AdminUserList:
    stmt = select(User)
    if query:
        like = f"%{query.strip().lower()}%"
        stmt = stmt.where(or_(func.lower(User.email).like(like), func.lower(User.full_name).like(like)))
    if role:
        stmt = stmt.where(User.role == role)
    if status == "suspended":
        stmt = stmt.where(User.is_active.is_(False))
    elif status == "active":
        stmt = stmt.where(User.is_active.is_(True))
    elif status == "unverified":
        stmt = stmt.where(User.email_verified_at.is_(None))
    total = _count(db, stmt)
    users = db.scalars(stmt.order_by(User.created_at.desc()).limit(limit).offset(offset)).all()
    return AdminUserList(items=[_user_out(db, u) for u in users], total=total)


def _get_user(db: Session, user_id: uuid.UUID) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise NotFoundError("User not found.")
    return user


def suspend_user(db: Session, admin: User, user_id: uuid.UUID, reason: str, *, request: Request | None) -> AdminUserOut:
    user = _get_user(db, user_id)
    if user.id == admin.id:
        raise ConflictError("You cannot suspend your own account.", code="cannot_suspend_self")
    if user.role == UserRole.SUPER_ADMIN:
        active_admins = db.scalar(
            select(func.count()).select_from(User).where(User.role == UserRole.SUPER_ADMIN, User.is_active.is_(True))
        )
        if (active_admins or 0) <= 1:
            raise ConflictError("The last platform administrator cannot be suspended.", code="last_super_admin")
    if user.is_active:
        user.is_active = False
        revoke_all_sessions(db, user.id)
        record_audit(
            db,
            AuditAction.ADMIN_USER_SUSPENDED,
            request=request,
            actor_user_id=admin.id,
            resource_type="user",
            resource_id=user.id,
            details={"reason": reason},
        )
    db.flush()
    return _user_out(db, user)


def reactivate_user(db: Session, admin: User, user_id: uuid.UUID, *, request: Request | None) -> AdminUserOut:
    user = _get_user(db, user_id)
    if not user.is_active:
        user.is_active = True
        record_audit(
            db,
            AuditAction.ADMIN_USER_REACTIVATED,
            request=request,
            actor_user_id=admin.id,
            resource_type="user",
            resource_id=user.id,
        )
    db.flush()
    return _user_out(db, user)


# --- organisations ---------------------------------------------------------------------------------------


def _organization_out(db: Session, org: Organization) -> AdminOrganizationOut:
    subscription = plans.current_subscription(db, organization_id=org.id)
    members = db.scalar(
        select(func.count())
        .select_from(OrganizationMember)
        .where(OrganizationMember.organization_id == org.id, OrganizationMember.status == OrgMemberStatus.ACTIVE)
    )
    return AdminOrganizationOut(
        id=org.id,
        name=org.name,
        slug=org.slug,
        type=org.type,
        is_active=org.is_active,
        created_at=org.created_at,
        member_count=members or 0,
        plan=subscription.plan.code if subscription else None,
        managed_by=billing._managed_by(subscription) if subscription else None,
        seats=subscription.seats if subscription else None,
        seat_limit=plans.organization_seat_limit(db, org.id),
        current_period_end=subscription.current_period_end if subscription else None,
    )


def list_organizations(db: Session, *, query: str | None, limit: int, offset: int) -> AdminOrganizationList:
    stmt = select(Organization)
    if query:
        like = f"%{query.strip().lower()}%"
        stmt = stmt.where(or_(func.lower(Organization.name).like(like), func.lower(Organization.slug).like(like)))
    total = _count(db, stmt)
    orgs = db.scalars(stmt.order_by(Organization.created_at.desc()).limit(limit).offset(offset)).all()
    return AdminOrganizationList(items=[_organization_out(db, o) for o in orgs], total=total)


def _get_org(db: Session, organization_id: uuid.UUID) -> Organization:
    org = db.get(Organization, organization_id)
    if org is None:
        raise NotFoundError("Organization not found.")
    return org


def set_organization_active(
    db: Session, admin: User, organization_id: uuid.UUID, active: bool, reason: str | None, *, request: Request | None
) -> AdminOrganizationOut:
    org = _get_org(db, organization_id)
    if org.is_active != active:
        org.is_active = active
        record_audit(
            db,
            AuditAction.ADMIN_ORGANIZATION_REACTIVATED if active else AuditAction.ADMIN_ORGANIZATION_SUSPENDED,
            request=request,
            actor_user_id=admin.id,
            organization_id=org.id,
            resource_type="organization",
            resource_id=org.id,
            details={"reason": reason} if reason else {},
        )
    db.flush()
    return _organization_out(db, org)


def assign_contract(
    db: Session, admin: User, organization_id: uuid.UUID, data: ContractIn, *, request: Request | None
) -> AdminOrganizationOut:
    org = _get_org(db, organization_id)
    billing.assign_manual_subscription(
        db,
        admin,
        org.id,
        plan_code=data.plan_code,
        seats=data.seats,
        current_period_end=data.current_period_end,
        request=request,
    )
    return _organization_out(db, org)


def end_contract(
    db: Session, admin: User, organization_id: uuid.UUID, *, request: Request | None
) -> AdminOrganizationOut:
    org = _get_org(db, organization_id)
    if billing.end_manual_subscription(db, admin, org.id, request=request) == 0:
        raise NotFoundError("This organisation has no contract plan.", code="no_contract")
    db.flush()
    return _organization_out(db, org)


# --- plans -------------------------------------------------------------------------------------------------


def list_plans(db: Session) -> list[AdminPlanOut]:
    provider = billing.get_payment_provider()
    configured = {f"{c}:{i.value}" for c, i in provider.configured_prices()} if provider else set()
    result = []
    for plan in db.scalars(select(SubscriptionPlan).order_by(SubscriptionPlan.sort_order)).all():
        base = billing.plan_out(plan, provider)
        result.append(
            AdminPlanOut(
                **base.model_dump(),
                is_public=plan.is_public,
                is_active=plan.is_active,
                provider_prices=sorted(k.split(":")[1] for k in configured if k.startswith(f"{plan.code}:")),
            )
        )
    return result


# --- audit log ------------------------------------------------------------------------------------------------


def audit_log(
    db: Session,
    *,
    action: str | None,
    actor_email: str | None,
    organization_id: uuid.UUID | None,
    since: datetime | None,
    limit: int,
    offset: int,
) -> AuditList:
    stmt = select(AuditLog)
    if action:
        stmt = stmt.where(AuditLog.action.like(f"{action.strip()}%"))
    if actor_email:
        actor_ids = select(User.id).where(func.lower(User.email) == actor_email.strip().lower())
        # Filtering by person must not reveal their contribution choices either (not even as a count).
        stmt = stmt.where(
            AuditLog.actor_user_id.in_(actor_ids),
            or_(
                ~AuditLog.action.like("consent.%"),
                AuditLog.details["consent_type"].as_string().not_in(HIDDEN_CONSENTS),
                AuditLog.details["consent_type"].as_string().is_(None),
            ),
        )
    if organization_id:
        stmt = stmt.where(AuditLog.organization_id == organization_id)
    if since:
        stmt = stmt.where(AuditLog.created_at >= since)
    total = _count(db, stmt)
    rows = db.scalars(stmt.order_by(AuditLog.created_at.desc()).limit(limit).offset(offset)).all()
    emails = dict(
        db.execute(
            select(User.id, User.email).where(User.id.in_({r.actor_user_id for r in rows if r.actor_user_id}))
        ).all()
    )
    names = dict(
        db.execute(
            select(Organization.id, Organization.name).where(
                Organization.id.in_({r.organization_id for r in rows if r.organization_id})
            )
        ).all()
    )
    items = []
    for row in rows:
        # Who contributes to an organisation's statistics is not shown to anyone, platform staff included.
        hidden = row.action.startswith("consent.") and (row.details or {}).get("consent_type") in HIDDEN_CONSENTS
        items.append(
            AuditEntryOut(
                id=row.id,
                created_at=row.created_at,
                action=row.action,
                actor_email=None if hidden else emails.get(row.actor_user_id),
                actor_hidden=hidden,
                organization=names.get(row.organization_id),
                resource_type=row.resource_type,
                resource_id=None if hidden else row.resource_id,
                ip_address=None if hidden else row.ip_address,
                details=row.details or {},
            )
        )
    return AuditList(items=items, total=total)


# --- contact requests -------------------------------------------------------------------------------------------


def list_contact_requests(db: Session, *, open_only: bool) -> list[ContactRequestOut]:
    stmt = select(ContactRequest)
    if open_only:
        stmt = stmt.where(ContactRequest.handled_at.is_(None))
    rows = db.scalars(stmt.order_by(ContactRequest.created_at.desc()).limit(200)).all()
    return [ContactRequestOut.model_validate(r) for r in rows]


def mark_contact_handled(
    db: Session, admin: User, request_id: uuid.UUID, *, request: Request | None
) -> ContactRequestOut:
    contact = db.get(ContactRequest, request_id)
    if contact is None:
        raise NotFoundError("Contact request not found.")
    if contact.handled_at is None:
        contact.handled_at = datetime.now(UTC)
        record_audit(
            db,
            AuditAction.ADMIN_CONTACT_HANDLED,
            request=request,
            actor_user_id=admin.id,
            resource_type="contact_request",
            resource_id=contact.id,
        )
    db.flush()
    return ContactRequestOut.model_validate(contact)
