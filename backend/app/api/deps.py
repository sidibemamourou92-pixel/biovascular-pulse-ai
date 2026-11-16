"""Shared FastAPI dependencies: database session, authentication and RBAC."""

from __future__ import annotations

import uuid
from collections.abc import Callable
from dataclasses import dataclass
from typing import Annotated

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.errors import ForbiddenError, UnauthorizedError
from app.core.security import TokenError, decode_access_token
from app.db.session import get_db
from app.models.enums import UserRole
from app.models.user import User, UserSession
from app.services.auth import _aware, utcnow

DbSession = Annotated[Session, Depends(get_db)]

_bearer = HTTPBearer(auto_error=False, description="Short-lived JWT access token")

# Cookie-authenticated endpoints (refresh/logout) additionally require this
# header. Browsers cannot attach custom headers to cross-site form posts
# without a CORS preflight, which our CORS policy rejects — a CSRF defence in
# depth on top of SameSite=strict cookies.
CLIENT_HEADER = "X-BVP-Client"


@dataclass(frozen=True)
class AuthContext:
    user: User
    session_id: uuid.UUID


def get_auth_context(
    db: DbSession,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> AuthContext:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise UnauthorizedError()
    try:
        claims = decode_access_token(credentials.credentials)
    except TokenError as exc:
        raise UnauthorizedError(exc.message, code=exc.code) from exc

    # Checking the session on every request makes logout and session
    # revocation effective immediately instead of at token expiry.
    session = db.get(UserSession, claims.session_id)
    if (
        session is None
        or session.user_id != claims.user_id
        or session.revoked_at is not None
        or _aware(session.expires_at) <= utcnow()
    ):
        raise UnauthorizedError("Session has ended. Please sign in again.", code="session_revoked")
    user = db.get(User, claims.user_id)
    if user is None or not user.is_active:
        raise UnauthorizedError("Account is unavailable.", code="account_unavailable")
    return AuthContext(user=user, session_id=session.id)


CurrentAuth = Annotated[AuthContext, Depends(get_auth_context)]


def get_current_user(auth: CurrentAuth) -> User:
    return auth.user


CurrentUser = Annotated[User, Depends(get_current_user)]


def require_roles(*roles: UserRole) -> Callable[[User], User]:
    allowed = frozenset(roles)

    def dependency(user: CurrentUser) -> User:
        if user.role not in allowed:
            raise ForbiddenError()
        return user

    return dependency


def require_client_header(request: Request) -> None:
    if request.headers.get(CLIENT_HEADER) != "web":
        raise ForbiddenError("Missing client header.", code="csrf_check_failed")
