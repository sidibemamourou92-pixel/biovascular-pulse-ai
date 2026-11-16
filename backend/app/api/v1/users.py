from __future__ import annotations

from fastapi import APIRouter, Request, Response, status

from app.api.deps import CurrentUser, DbSession
from app.api.v1.auth import clear_refresh_cookie
from app.core.errors import UnauthorizedError
from app.core.rate_limit import enforce_rate_limit
from app.core.security import verify_password
from app.models.enums import ConsentType
from app.schemas.measurement import ConsentOut, ConsentWithdrawOut
from app.schemas.user import DeleteAccountRequest, UserOut, UserUpdate
from app.services import consents
from app.services.audit import AuditAction, record_audit
from app.services.measurements import delete_all_sessions
from app.services.users import build_user_out, delete_account

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/me", response_model=UserOut, summary="Current user profile")
def read_me(user: CurrentUser, db: DbSession) -> UserOut:
    return build_user_out(db, user)


@router.patch("/me", response_model=UserOut, summary="Update profile")
def update_me(data: UserUpdate, user: CurrentUser, request: Request, db: DbSession) -> UserOut:
    changes = data.model_dump(exclude_unset=True, exclude_none=True)
    for field, value in changes.items():
        setattr(user, field, value)
    if changes:
        record_audit(
            db, AuditAction.PROFILE_UPDATED, request=request, actor_user_id=user.id, details={"fields": sorted(changes)}
        )
    db.commit()
    db.refresh(user)
    return build_user_out(db, user)


@router.delete(
    "/me",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Permanently delete the account and all personal data",
)
def delete_me(data: DeleteAccountRequest, user: CurrentUser, request: Request, db: DbSession) -> Response:
    enforce_rate_limit(f"users:delete:{user.id}", limit=5, window_seconds=900)
    if not verify_password(data.password, user.hashed_password):
        raise UnauthorizedError("Password is incorrect.", code="invalid_credentials")
    delete_account(db, user, request)
    db.commit()
    response = Response(status_code=status.HTTP_204_NO_CONTENT)
    clear_refresh_cookie(response)
    return response


@router.get("/me/consents", response_model=list[ConsentOut], summary="My consent records")
def list_my_consents(user: CurrentUser, db: DbSession) -> list[ConsentOut]:
    return consents.list_consents(db, user.id)


@router.post(
    "/me/consents/{consent_type}/withdraw",
    response_model=ConsentWithdrawOut,
    summary="Withdraw a consent",
    description=(
        "Withdrawing consent to store measurements also permanently deletes the stored measurement history, "
        "because that consent is its only legal basis."
    ),
)
def withdraw_my_consent(
    consent_type: ConsentType, user: CurrentUser, request: Request, db: DbSession
) -> ConsentWithdrawOut:
    enforce_rate_limit(f"users:consent:{user.id}", limit=20, window_seconds=3600)
    consents.withdraw(db, user.id, consent_type, request=request)
    deleted = 0
    if consent_type == ConsentType.CLOUD_MEASUREMENT_STORAGE:
        deleted = delete_all_sessions(db, user.id)
        record_audit(
            db,
            AuditAction.MEASUREMENTS_DELETED,
            request=request,
            actor_user_id=user.id,
            details={"scope": "all", "count": deleted, "reason": "consent_withdrawn"},
        )
    db.commit()
    return ConsentWithdrawOut(consents=consents.list_consents(db, user.id), deleted_sessions=deleted)
