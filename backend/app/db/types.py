"""Custom column types.

``EncryptedString`` provides application-level encryption at rest for
sensitive free-text fields (e.g. participant display names, notes). Values are
encrypted with Fernet (AES-128-CBC + HMAC-SHA256) using keys from
``FIELD_ENCRYPTION_KEYS``. Several keys may be configured to support rotation:
the first key encrypts, every key is tried for decryption.

Encrypted columns cannot be filtered or indexed — only use this type for data
that is displayed, never searched.
"""

from __future__ import annotations

import base64
import hashlib
from functools import lru_cache

import sqlalchemy as sa
from cryptography.fernet import Fernet, MultiFernet
from sqlalchemy.types import TypeDecorator

from app.core.config import get_settings


@lru_cache
def get_field_cipher() -> MultiFernet:
    settings = get_settings()
    if settings.field_encryption_keys:
        raw_keys = [k.strip() for k in settings.field_encryption_keys.get_secret_value().split(",") if k.strip()]
        keys = [Fernet(k.encode()) for k in raw_keys]
    else:
        # Development/test fallback: derive a key from SECRET_KEY. Production
        # start-up refuses to run without explicit FIELD_ENCRYPTION_KEYS.
        digest = hashlib.sha256(b"field-encryption:" + settings.secret_key.get_secret_value().encode()).digest()
        keys = [Fernet(base64.urlsafe_b64encode(digest))]
    return MultiFernet(keys)


class EncryptedString(TypeDecorator[str]):
    impl = sa.Text
    cache_ok = True

    def process_bind_param(self, value: str | None, dialect: sa.Dialect) -> str | None:
        if value is None:
            return None
        return get_field_cipher().encrypt(value.encode("utf-8")).decode("ascii")

    def process_result_value(self, value: str | None, dialect: sa.Dialect) -> str | None:
        if value is None:
            return None
        return get_field_cipher().decrypt(value.encode("ascii")).decode("utf-8")
