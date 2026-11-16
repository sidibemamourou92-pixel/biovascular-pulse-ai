from __future__ import annotations

import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, Request, Response, status
from fastapi.responses import JSONResponse
from sqlalchemy import select

from app.api.deps import CurrentAuth, CurrentUser, DbSession, require_client_header
from app.core.config import get_settings
from app.core.errors import ConflictError, NotFoundError, UnauthorizedError
from app.core.rate_limit import client_ip, enforce_rate_limit, rate_limit
from app.core.request_context import get_request_id
from app.core.security import create_access_token, hash_password, verify_password
from app.models.enums import AuthTokenPurpose
from app.models.user import User, UserSession
from app.schemas.auth import (
    ChangePasswordRequest,
    ForgotPasswordRequest,
    LoginRequest,
    RegisterRequest,
    ResetPasswordRequest,
    SessionOut,
    TokenResponse,
    VerifyEmailRequest,
)
from app.schemas.common import MessageResponse
from app.services import auth as auth_service
from app.services.audit import AuditAction, record_audit
from app.services.email import (
    password_changed_email,
    password_reset_email,
    send_email_safely,
    verification_email,
)
from app.services.users import build_user_out

router = APIRouter(prefix="/auth", tags=["auth"])


def _cookie_path() -> str:
    return f"{get_settings().api_v1_prefix}/auth"


def set_refresh_cookie(response: Response, token: str) -> None:
    settings = get_settings()
    response.set_cookie(
        key=settings.refresh_cookie_name,
        value=token,
        max_age=settings.refresh_token_ttl_days * 86400,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        path=_cookie_path(),
    )


def clear_refresh_cookie(response: Response) -> None:
    settings = get_settings()
    response.delete_cookie(
        key=settings.refresh_cookie_name,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        path=_cookie_path(),
    )


def _token_response(db: DbSession, user: User, session: UserSession) -> TokenResponse:
    access_token, expires_in = create_access_token(user_id=user.id, session_id=session.id, role=user.role.value)
    return TokenResponse(access_token=access_token, expires_in=expires_in, user=build_user_out(db, user))


# ---------------------------------------------------------------- endpoints


@router.post(
    "/register",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create an account and sign in",
    dependencies=[Depends(rate_limit("auth:register", limit=10, window_seconds=3600))],
)
def register(
    data: RegisterRequest, request: Request, response: Response, background: BackgroundTasks, db: DbSession
) -> TokenResponse:
    user = auth_service.register_user(db, data, request)
    verify_token = auth_service.issue_auth_token(db, user, AuthTokenPurpose.EMAIL_VERIFICATION)
    issued = auth_service.create_session(db, user, request)
    db.commit()
    background.add_task(send_email_safely, verification_email(user.email, user.full_name, verify_token))
    set_refresh_cookie(response, issued.refresh_token)
    return _token_response(db, user, issued.session)


@router.post(
    "/login",
    response_model=TokenResponse,
    summary="Sign in with email and password",
    dependencies=[Depends(rate_limit("auth:login", limit=20, window_seconds=300))],
)
def login(data: LoginRequest, request: Request, response: Response, db: DbSession) -> TokenResponse:
    # Per-account limit protects against distributed credential stuffing.
    enforce_rate_limit(f"auth:login:email:{data.email}", limit=10, window_seconds=900)
    user = auth_service.authenticate(db, data.email, data.password, request)
    issued = auth_service.create_session(db, user, request)
    record_audit(db, AuditAction.LOGIN_SUCCEEDED, request=request, actor_user_id=user.id)
    db.commit()
    set_refresh_cookie(response, issued.refresh_token)
    return _token_response(db, user, issued.session)


@router.post(
    "/refresh",
    response_model=TokenResponse,
    summary="Exchange the refresh cookie for a new access token",
    dependencies=[
        Depends(require_client_header),
        Depends(rate_limit("auth:refresh", limit=60, window_seconds=60)),
    ],
)
def refresh(request: Request, response: Response, db: DbSession):
    token = request.cookies.get(get_settings().refresh_cookie_name)
    try:
        if not token:
            raise UnauthorizedError("No active session.", code="missing_refresh_token")
        result = auth_service.refresh_session(db, token)
    except UnauthorizedError as exc:
        failure = JSONResponse(
            status_code=401,
            content={"error": {"code": exc.code, "message": exc.message}, "request_id": get_request_id()},
        )
        clear_refresh_cookie(failure)
        return failure
    db.commit()
    if result.new_refresh_token:
        set_refresh_cookie(response, result.new_refresh_token)
    return _token_response(db, result.user, result.session)


@router.post(
    "/logout",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="End the current session",
    dependencies=[Depends(require_client_header)],
)
def logout(request: Request, db: DbSession) -> Response:
    token = request.cookies.get(get_settings().refresh_cookie_name)
    if token:
        session = auth_service.find_session_by_refresh_token(db, token)
        if session is not None:
            auth_service.revoke_session(db, session)
            record_audit(db, AuditAction.LOGOUT, request=request, actor_user_id=session.user_id)
            db.commit()
    response = Response(status_code=status.HTTP_204_NO_CONTENT)
    clear_refresh_cookie(response)
    return response


@router.post("/verify-email", response_model=MessageResponse, summary="Confirm an email address")
def verify_email(data: VerifyEmailRequest, request: Request, db: DbSession) -> MessageResponse:
    enforce_rate_limit(f"auth:verify:{client_ip(request)}", limit=20, window_seconds=600)
    user = auth_service.consume_auth_token(db, data.token, AuthTokenPurpose.EMAIL_VERIFICATION)
    if user.email_verified_at is None:
        user.email_verified_at = auth_service.utcnow()
        record_audit(db, AuditAction.EMAIL_VERIFIED, request=request, actor_user_id=user.id)
    db.commit()
    return MessageResponse(message="Your email address has been verified.")


@router.post(
    "/resend-verification",
    response_model=MessageResponse,
    summary="Send a new verification email to the signed-in user",
)
def resend_verification(user: CurrentUser, background: BackgroundTasks, db: DbSession) -> MessageResponse:
    if user.is_email_verified:
        raise ConflictError("Your email address is already verified.", code="already_verified")
    enforce_rate_limit(f"auth:resend:{user.id}", limit=3, window_seconds=3600)
    token = auth_service.issue_auth_token(db, user, AuthTokenPurpose.EMAIL_VERIFICATION)
    db.commit()
    background.add_task(send_email_safely, verification_email(user.email, user.full_name, token))
    return MessageResponse(message="A new verification email has been sent.")


_FORGOT_MESSAGE = "If an account exists for this email, a password reset link has been sent."


@router.post(
    "/forgot-password",
    response_model=MessageResponse,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Request a password reset email",
    dependencies=[Depends(rate_limit("auth:forgot", limit=10, window_seconds=900))],
)
def forgot_password(
    data: ForgotPasswordRequest, request: Request, background: BackgroundTasks, db: DbSession
) -> MessageResponse:
    enforce_rate_limit(f"auth:forgot:email:{data.email}", limit=3, window_seconds=3600)
    user = db.scalar(select(User).where(User.email == data.email))
    # Identical response whether or not the account exists (no enumeration).
    if user is not None and user.is_active and user.auth_provider == "local":
        token = auth_service.issue_auth_token(db, user, AuthTokenPurpose.PASSWORD_RESET)
        record_audit(db, AuditAction.PASSWORD_RESET_REQUESTED, request=request, actor_user_id=user.id)
        db.commit()
        background.add_task(send_email_safely, password_reset_email(user.email, user.full_name, token))
    return MessageResponse(message=_FORGOT_MESSAGE)


@router.post("/reset-password", response_model=MessageResponse, summary="Set a new password using a reset link")
def reset_password(
    data: ResetPasswordRequest, request: Request, background: BackgroundTasks, db: DbSession
) -> MessageResponse:
    enforce_rate_limit(f"auth:reset:{client_ip(request)}", limit=10, window_seconds=900)
    user = auth_service.consume_auth_token(db, data.token, AuthTokenPurpose.PASSWORD_RESET)
    user.hashed_password = hash_password(data.new_password)
    # Proving control of the inbox also verifies the email address.
    if user.email_verified_at is None:
        user.email_verified_at = auth_service.utcnow()
    auth_service.revoke_all_sessions(db, user.id)
    record_audit(db, AuditAction.PASSWORD_RESET_COMPLETED, request=request, actor_user_id=user.id)
    db.commit()
    background.add_task(send_email_safely, password_changed_email(user.email, user.full_name))
    return MessageResponse(message="Your password has been reset. Please sign in.")


@router.post("/change-password", response_model=MessageResponse, summary="Change password (signed in)")
def change_password(
    data: ChangePasswordRequest, auth: CurrentAuth, request: Request, background: BackgroundTasks, db: DbSession
) -> MessageResponse:
    user = auth.user
    enforce_rate_limit(f"auth:change-password:{user.id}", limit=10, window_seconds=900)
    if not verify_password(data.current_password, user.hashed_password):
        raise UnauthorizedError("Current password is incorrect.", code="invalid_credentials")
    user.hashed_password = hash_password(data.new_password)
    auth_service.revoke_all_sessions(db, user.id, except_session_id=auth.session_id)
    record_audit(db, AuditAction.PASSWORD_CHANGED, request=request, actor_user_id=user.id)
    db.commit()
    background.add_task(send_email_safely, password_changed_email(user.email, user.full_name))
    return MessageResponse(message="Password updated. Other sessions have been signed out.")


@router.get("/sessions", response_model=list[SessionOut], summary="List active sessions")
def list_sessions(auth: CurrentAuth, db: DbSession) -> list[SessionOut]:
    now = auth_service.utcnow()
    sessions = db.scalars(
        select(UserSession)
        .where(UserSession.user_id == auth.user.id, UserSession.revoked_at.is_(None), UserSession.expires_at > now)
        .order_by(UserSession.last_used_at.desc().nulls_last())
    ).all()
    return [
        SessionOut(
            id=s.id,
            created_at=s.created_at,
            last_used_at=s.last_used_at,
            expires_at=s.expires_at,
            user_agent=s.user_agent,
            ip_address=s.ip_address,
            current=s.id == auth.session_id,
        )
        for s in sessions
    ]


@router.delete("/sessions/{session_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Revoke a session")
def revoke_session(session_id: uuid.UUID, auth: CurrentAuth, request: Request, db: DbSession) -> Response:
    session = db.get(UserSession, session_id)
    if session is None or session.user_id != auth.user.id:
        raise NotFoundError("Session not found.")
    auth_service.revoke_session(db, session)
    record_audit(
        db,
        AuditAction.SESSION_REVOKED,
        request=request,
        actor_user_id=auth.user.id,
        resource_type="user_session",
        resource_id=session.id,
    )
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
