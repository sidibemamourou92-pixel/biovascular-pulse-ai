"""Organisation API keys.

A key looks like ``bvp_<prefix>_<secret>``. Only the prefix (for lookup) and a
SHA-256 hash of the whole key are stored; the key itself is returned once, at
creation. The only scope is ``statistics:read``: a key reads the organisation's
anonymised statistics and nothing else — no member, department membership or
individual data is reachable with it.
"""

from __future__ import annotations

import secrets
import uuid
from datetime import UTC, datetime, timedelta

from fastapi import Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ForbiddenError, NotFoundError, UnauthorizedError
from app.core.security import hash_token, tokens_equal
from app.models.organization import ApiKey, Organization
from app.models.user import User
from app.schemas.organization import ApiKeyCreate, ApiKeyCreatedOut, ApiKeyOut
from app.services import plans
from app.services.audit import AuditAction, record_audit
from app.services.organizations import require_org_admin

KEY_PREFIX = "bvp"
SCOPE_STATISTICS = "statistics:read"
MAX_ACTIVE_KEYS = 20
_PREFIX_ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789"
_LAST_USED_GRANULARITY = timedelta(minutes=1)


def _out(key: ApiKey) -> ApiKeyOut:
    return ApiKeyOut(
        id=key.id,
        name=key.name,
        prefix=key.prefix,
        scopes=list(key.scopes),
        created_at=key.created_at,
        last_used_at=key.last_used_at,
        expires_at=key.expires_at,
        revoked_at=key.revoked_at,
    )


def list_keys(db: Session, user: User, organization_id: uuid.UUID) -> list[ApiKeyOut]:
    require_org_admin(db, user.id, organization_id)
    keys = db.scalars(
        select(ApiKey).where(ApiKey.organization_id == organization_id).order_by(ApiKey.created_at.desc())
    ).all()
    return [_out(k) for k in keys]


def _require_api_access(db: Session, organization_id: uuid.UUID) -> None:
    if not plans.organization_has(db, organization_id, "api_access"):
        raise ForbiddenError(
            "API access is not included in this organisation's plan. An administrator can upgrade it on the Plan tab.",
            code="plan_upgrade_required",
        )


def create_key(
    db: Session, user: User, organization_id: uuid.UUID, data: ApiKeyCreate, *, request: Request | None
) -> ApiKeyCreatedOut:
    require_org_admin(db, user.id, organization_id)
    _require_api_access(db, organization_id)
    now = datetime.now(UTC)
    active = db.scalars(
        select(ApiKey).where(ApiKey.organization_id == organization_id, ApiKey.revoked_at.is_(None))
    ).all()
    if sum(1 for k in active if k.expires_at is None or k.expires_at > now) >= MAX_ACTIVE_KEYS:
        raise ForbiddenError(
            f"An organisation can have at most {MAX_ACTIVE_KEYS} active keys. Revoke one first.",
            code="api_key_limit_reached",
        )
    prefix = "".join(secrets.choice(_PREFIX_ALPHABET) for _ in range(10))
    raw = f"{KEY_PREFIX}_{prefix}_{secrets.token_urlsafe(32)}"
    key = ApiKey(
        organization_id=organization_id,
        created_by_id=user.id,
        name=data.name.strip(),
        prefix=prefix,
        key_hash=hash_token(raw),
        scopes=sorted(set(data.scopes)),
        expires_at=now + timedelta(days=data.expires_in_days) if data.expires_in_days else None,
    )
    db.add(key)
    db.flush()
    record_audit(
        db,
        AuditAction.ORG_API_KEY_CREATED,
        request=request,
        actor_user_id=user.id,
        organization_id=organization_id,
        resource_type="api_key",
        resource_id=key.id,
        details={"prefix": prefix, "scopes": key.scopes},
    )
    return ApiKeyCreatedOut(**_out(key).model_dump(), key=raw)


def revoke_key(
    db: Session, user: User, organization_id: uuid.UUID, key_id: uuid.UUID, *, request: Request | None
) -> ApiKeyOut:
    require_org_admin(db, user.id, organization_id)
    key = db.scalar(select(ApiKey).where(ApiKey.id == key_id, ApiKey.organization_id == organization_id))
    if key is None:
        raise NotFoundError("API key not found.")
    if key.revoked_at is None:
        key.revoked_at = datetime.now(UTC)
        record_audit(
            db,
            AuditAction.ORG_API_KEY_REVOKED,
            request=request,
            actor_user_id=user.id,
            organization_id=organization_id,
            resource_type="api_key",
            resource_id=key.id,
        )
    return _out(key)


def authenticate(db: Session, raw: str | None, scope: str) -> ApiKey:
    """Resolve an ``X-API-Key`` header; every failure gives the same 401."""
    invalid = UnauthorizedError("Invalid or missing API key.", code="invalid_api_key")
    if not raw:
        raise invalid
    parts = raw.strip().split("_", 2)
    if len(parts) != 3 or parts[0] != KEY_PREFIX or not parts[1] or not parts[2]:
        raise invalid
    key = db.scalar(select(ApiKey).where(ApiKey.prefix == parts[1]))
    if key is None or not tokens_equal(key.key_hash, hash_token(raw.strip())):
        raise invalid
    now = datetime.now(UTC)
    if key.revoked_at is not None or (key.expires_at is not None and key.expires_at <= now):
        raise invalid
    org = db.get(Organization, key.organization_id)
    if org is None or not org.is_active:
        raise invalid
    if scope not in key.scopes:
        raise ForbiddenError("This API key does not have the required scope.", code="insufficient_scope")
    _require_api_access(db, key.organization_id)
    if key.last_used_at is None or now - key.last_used_at >= _LAST_USED_GRANULARITY:
        key.last_used_at = now
    return key
