from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import EmailStr, Field, field_validator, model_validator

from app.core.security import PASSWORD_MAX_LENGTH, validate_password_strength
from app.models.enums import AccountType
from app.schemas.common import ApiModel
from app.schemas.user import UserOut


def _check_password(value: str) -> str:
    problems = validate_password_strength(value)
    if problems:
        raise ValueError(" ".join(problems))
    return value


class RegisterRequest(ApiModel):
    email: EmailStr
    password: str = Field(max_length=PASSWORD_MAX_LENGTH)
    full_name: str = Field(min_length=1, max_length=200)
    account_type: AccountType = AccountType.PERSONAL
    # Required for ENTERPRISE (creates the organisation); optional practice /
    # institution name for PROFESSIONAL and RESEARCH accounts.
    organization_name: str | None = Field(default=None, max_length=200)
    profession: str | None = Field(default=None, max_length=120)
    accept_terms: bool

    _password = field_validator("password")(_check_password)

    @field_validator("email")
    @classmethod
    def _normalise_email(cls, v: str) -> str:
        return v.lower()

    @field_validator("accept_terms")
    @classmethod
    def _terms(cls, v: bool) -> bool:
        if not v:
            raise ValueError("You must accept the Terms of Service and Privacy Policy.")
        return v

    @model_validator(mode="after")
    def _organisation_required(self) -> RegisterRequest:
        if self.account_type == AccountType.ENTERPRISE and not (self.organization_name or "").strip():
            raise ValueError("organization_name is required for enterprise accounts.")
        return self


class LoginRequest(ApiModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=PASSWORD_MAX_LENGTH)

    @field_validator("email")
    @classmethod
    def _normalise_email(cls, v: str) -> str:
        return v.lower()


class TokenResponse(ApiModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserOut


class VerifyEmailRequest(ApiModel):
    token: str = Field(min_length=16, max_length=256)


class ForgotPasswordRequest(ApiModel):
    email: EmailStr

    @field_validator("email")
    @classmethod
    def _normalise_email(cls, v: str) -> str:
        return v.lower()


class ResetPasswordRequest(ApiModel):
    token: str = Field(min_length=16, max_length=256)
    new_password: str = Field(max_length=PASSWORD_MAX_LENGTH)

    _password = field_validator("new_password")(_check_password)


class ChangePasswordRequest(ApiModel):
    current_password: str = Field(min_length=1, max_length=PASSWORD_MAX_LENGTH)
    new_password: str = Field(max_length=PASSWORD_MAX_LENGTH)

    _password = field_validator("new_password")(_check_password)


class SessionOut(ApiModel):
    id: uuid.UUID
    created_at: datetime
    last_used_at: datetime | None
    expires_at: datetime
    user_agent: str | None
    ip_address: str | None
    current: bool
