"""Authentication domain logic: registration, credentials, sessions and
single-use tokens. Route handlers stay thin and call into this module."""

from __future__ import annotations

import re
import secrets
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from fastapi import Request
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import ConflictError, UnauthorizedError, ValidationFailedError
from app.core.rate_limit import client_ip
from app.core.security import (
    anonymize_ip,
    generate_opaque_token,
    hash_password,
    hash_token,
    password_needs_rehash,
    verify_password,
)
from app.models.billing import Subscription, SubscriptionPlan
from app.models.enums import (
    AccountType,
    AuthTokenPurpose,
    ConsentType,
    OrganizationType,
    OrgMemberRole,
    OrgMemberStatus,
    SubscriptionStatus,
    UserRole,
)
from app.models.organization import Organization, OrganizationMember
from app.models.professional import ConsentRecord, ProfessionalProfile
from app.models.user import AuthToken, User, UserSession
from app.schemas.auth import RegisterRequest
from app.services.audit import AuditAction, record_audit

ACCOUNT_TYPE_ROLE = {
    AccountType.PERSONAL: UserRole.PERSONAL_USER,
    AccountType.PROFESSIONAL: UserRole.PROFESSIONAL,
    AccountType.RESEARCH: UserRole.RESEARCHER,
    AccountType.ENTERPRISE: UserRole.ENTERPRISE_ADMIN,
}

DEFAULT_PLAN_CODE = "FREE"


def utcnow() -> datetime:
    return datetime.now(UTC)


def _aware(dt: datetime) -> datetime:
    """SQLite returns naive datetimes; PostgreSQL returns aware ones."""
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)


def slugify(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:100]
    return slug or "organization"


def _unique_slug(db: Session, name: str) -> str:
    base = slugify(name)
    slug = base
    while db.scalar(select(Organization.id).where(Organization.slug == slug)) is not None:
        slug = f"{base}-{secrets.token_hex(3)}"
    return slug


# --------------------------------------------------------------- registration


def register_user(db: Session, data: RegisterRequest, request: Request) -> User:
    if db.scalar(select(User.id).where(User.email == data.email)) is not None:
        raise ConflictError("An account with this email already exists.", code="email_taken")

    settings = get_settings()
    user = User(
        email=data.email,
        hashed_password=hash_password(data.password),
        full_name=data.full_name,
        role=ACCOUNT_TYPE_ROLE[data.account_type],
    )
    db.add(user)
    db.flush()

    plan = db.scalar(select(SubscriptionPlan).where(SubscriptionPlan.code == DEFAULT_PLAN_CODE))
    if plan is None:
        raise RuntimeError("Subscription plan catalogue is not seeded (run migrations).")

    organization: Organization | None = None
    if data.account_type == AccountType.ENTERPRISE:
        assert data.organization_name
        organization = Organization(
            name=data.organization_name.strip(),
            slug=_unique_slug(db, data.organization_name),
            type=OrganizationType.ENTERPRISE,
        )
        db.add(organization)
        db.flush()
        db.add(
            OrganizationMember(
                organization_id=organization.id,
                user_id=user.id,
                role=OrgMemberRole.ADMIN,
                status=OrgMemberStatus.ACTIVE,
            )
        )
        record_audit(
            db,
            AuditAction.ORGANIZATION_CREATED,
            request=request,
            actor_user_id=user.id,
            organization_id=organization.id,
            resource_type="organization",
            resource_id=organization.id,
        )

    if data.account_type in (AccountType.PROFESSIONAL, AccountType.RESEARCH):
        db.add(
            ProfessionalProfile(
                user_id=user.id,
                profession=data.profession,
                practice_name=(data.organization_name or None),
            )
        )

    # Every account starts on the free plan; enterprise plans attach to the
    # organisation rather than the individual.
    db.add(
        Subscription(
            plan_id=plan.id,
            user_id=None if organization else user.id,
            organization_id=organization.id if organization else None,
            status=SubscriptionStatus.ACTIVE,
        )
    )

    # Evidence of acceptance of the terms & privacy policy (GDPR art. 7(1)).
    db.add(
        ConsentRecord(
            consent_type=ConsentType.TERMS_AND_PRIVACY,
            user_id=user.id,
            policy_version=settings.policy_version,
            scope={"source": "registration", "ip": anonymize_ip(client_ip(request))},
        )
    )
    record_audit(
        db,
        AuditAction.USER_REGISTERED,
        request=request,
        actor_user_id=user.id,
        organization_id=organization.id if organization else None,
        resource_type="user",
        resource_id=user.id,
        details={"account_type": data.account_type.value},
    )
    return user


# ---------------------------------------------------------------- credentials


def authenticate(db: Session, email: str, password: str, request: Request) -> User:
    user = db.scalar(select(User).where(User.email == email))
    valid = verify_password(password, user.hashed_password if user else None)
    if not user or not valid or not user.is_active:
        record_audit(
            db,
            AuditAction.LOGIN_FAILED,
            request=request,
            actor_user_id=user.id if user else None,
            details={"reason": "inactive" if (user and valid) else "bad_credentials"},
        )
        db.commit()
        raise UnauthorizedError("Invalid email or password.", code="invalid_credentials")

    if user.hashed_password and password_needs_rehash(user.hashed_password):
        user.hashed_password = hash_password(password)
    user.last_login_at = utcnow()
    return user


# ------------------------------------------------------------------- sessions


@dataclass
class IssuedSession:
    session: UserSession
    refresh_token: str


def create_session(db: Session, user: User, request: Request) -> IssuedSession:
    settings = get_settings()
    refresh_token = generate_opaque_token()
    session = UserSession(
        user_id=user.id,
        refresh_token_hash=hash_token(refresh_token),
        user_agent=(request.headers.get("user-agent") or "")[:255] or None,
        ip_address=anonymize_ip(client_ip(request)),
        last_used_at=utcnow(),
        expires_at=utcnow() + timedelta(days=settings.refresh_token_ttl_days),
    )
    db.add(session)
    db.flush()
    return IssuedSession(session=session, refresh_token=refresh_token)


@dataclass
class RefreshResult:
    session: UserSession
    user: User
    # None when the previous token was presented inside the grace window: the
    # client keeps the cookie that the concurrent request already set.
    new_refresh_token: str | None


def refresh_session(db: Session, refresh_token: str) -> RefreshResult:
    settings = get_settings()
    now = utcnow()
    token_hash = hash_token(refresh_token)

    session = db.scalar(select(UserSession).where(UserSession.refresh_token_hash == token_hash))
    rotate = True
    if session is None:
        session = db.scalar(select(UserSession).where(UserSession.previous_refresh_token_hash == token_hash))
        grace = timedelta(seconds=settings.refresh_token_reuse_grace_seconds)
        if session is None or session.rotated_at is None or _aware(session.rotated_at) + grace < now:
            raise UnauthorizedError("Session is invalid or has expired.", code="invalid_refresh_token")
        rotate = False

    if session.revoked_at is not None or _aware(session.expires_at) <= now:
        raise UnauthorizedError("Session is invalid or has expired.", code="invalid_refresh_token")
    user = db.get(User, session.user_id)
    if user is None or not user.is_active:
        raise UnauthorizedError("Account is unavailable.", code="invalid_refresh_token")

    new_token: str | None = None
    if rotate:
        new_token = generate_opaque_token()
        session.previous_refresh_token_hash = session.refresh_token_hash
        session.refresh_token_hash = hash_token(new_token)
        session.rotated_at = now
    session.last_used_at = now
    return RefreshResult(session=session, user=user, new_refresh_token=new_token)


def revoke_session(db: Session, session: UserSession) -> None:
    if session.revoked_at is None:
        session.revoked_at = utcnow()


def revoke_all_sessions(db: Session, user_id: uuid.UUID, *, except_session_id: uuid.UUID | None = None) -> None:
    stmt = (
        update(UserSession)
        .where(UserSession.user_id == user_id, UserSession.revoked_at.is_(None))
        .values(revoked_at=utcnow())
    )
    if except_session_id is not None:
        stmt = stmt.where(UserSession.id != except_session_id)
    db.execute(stmt)


def find_session_by_refresh_token(db: Session, refresh_token: str) -> UserSession | None:
    token_hash = hash_token(refresh_token)
    return db.scalar(
        select(UserSession).where(
            (UserSession.refresh_token_hash == token_hash) | (UserSession.previous_refresh_token_hash == token_hash)
        )
    )


# ---------------------------------------------------------- single-use tokens


def issue_auth_token(db: Session, user: User, purpose: AuthTokenPurpose) -> str:
    settings = get_settings()
    ttl = (
        timedelta(hours=settings.email_verification_ttl_hours)
        if purpose == AuthTokenPurpose.EMAIL_VERIFICATION
        else timedelta(minutes=settings.password_reset_ttl_minutes)
    )
    # Invalidate outstanding tokens of the same purpose.
    db.execute(
        update(AuthToken)
        .where(AuthToken.user_id == user.id, AuthToken.purpose == purpose, AuthToken.consumed_at.is_(None))
        .values(consumed_at=utcnow())
    )
    raw = generate_opaque_token()
    db.add(AuthToken(user_id=user.id, purpose=purpose, token_hash=hash_token(raw), expires_at=utcnow() + ttl))
    return raw


def consume_auth_token(db: Session, raw_token: str, purpose: AuthTokenPurpose) -> User:
    token = db.scalar(
        select(AuthToken).where(AuthToken.token_hash == hash_token(raw_token), AuthToken.purpose == purpose)
    )
    if token is None or token.consumed_at is not None or _aware(token.expires_at) <= utcnow():
        raise ValidationFailedError("This link is invalid or has expired.", code="invalid_token")
    token.consumed_at = utcnow()
    user = db.get(User, token.user_id)
    if user is None or not user.is_active:
        raise ValidationFailedError("This link is invalid or has expired.", code="invalid_token")
    return user
