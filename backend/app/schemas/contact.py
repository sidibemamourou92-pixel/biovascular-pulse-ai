from __future__ import annotations

from pydantic import EmailStr, Field, field_validator

from app.models.enums import ContactTopic
from app.schemas.common import ApiModel


class ContactRequestIn(ApiModel):
    name: str = Field(min_length=1, max_length=200)
    email: EmailStr
    organization: str | None = Field(default=None, max_length=200)
    topic: ContactTopic = ContactTopic.GENERAL
    message: str = Field(min_length=10, max_length=5000)
    consent: bool

    @field_validator("consent")
    @classmethod
    def _consent(cls, v: bool) -> bool:
        if not v:
            raise ValueError("Consent to process your message is required.")
        return v
