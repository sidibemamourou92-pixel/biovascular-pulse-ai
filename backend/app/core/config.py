"""Application configuration.

All configuration is read from environment variables (or a local `.env` file in
development). Secrets are typed as ``SecretStr`` so they are never accidentally
logged or serialised. Production deployments are validated at start-up so the
service refuses to boot with insecure defaults.
"""

from __future__ import annotations

import json
from functools import lru_cache
from typing import Annotated, Literal

from pydantic import SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

# Development-only default. Staging/production refuse to start with it.
_INSECURE_DEV_SECRET = "dev-insecure-secret-change-me-0123456789abcdef"  # noqa: S105


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # ------------------------------------------------------------------ app
    app_name: str = "BioVascular Pulse AI"
    environment: Literal["development", "test", "staging", "production"] = "development"
    api_v1_prefix: str = "/api/v1"
    log_level: str = "INFO"
    expose_docs: bool = True

    # ------------------------------------------------------------- database
    database_url: str = "postgresql+psycopg://biovascular:biovascular@localhost:5432/biovascular"
    db_pool_size: int = 10
    db_max_overflow: int = 20
    db_echo: bool = False

    # --------------------------------------------------------- auth / JWT
    secret_key: SecretStr = SecretStr(_INSECURE_DEV_SECRET)
    jwt_algorithm: Literal["HS256", "HS384", "HS512"] = "HS256"
    jwt_issuer: str = "biovascular-pulse-ai"
    jwt_audience: str = "biovascular-pulse-ai:api"
    access_token_ttl_minutes: int = 15
    refresh_token_ttl_days: int = 14
    # Grace window during which the previous refresh token is still accepted,
    # so concurrent refreshes (e.g. two tabs) do not log the user out.
    refresh_token_reuse_grace_seconds: int = 60
    refresh_cookie_name: str = "bvp_refresh"
    cookie_secure: bool = False
    cookie_samesite: Literal["lax", "strict"] = "strict"
    email_verification_ttl_hours: int = 48
    password_reset_ttl_minutes: int = 60

    # Application-level encryption for sensitive free-text fields
    # (participant names, notes). Comma-separated Fernet keys; the first key
    # encrypts, all keys decrypt — this enables key rotation.
    field_encryption_keys: SecretStr | None = None

    # ------------------------------------------------------------- web/CORS
    frontend_url: str = "http://localhost:5173"
    cors_origins: str = "http://localhost:5173"

    # ---------------------------------------------------------------- email
    email_backend: Literal["console", "smtp"] = "console"
    email_from: str = "BioVascular Pulse AI <no-reply@biovascular.local>"
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_username: str | None = None
    smtp_password: SecretStr | None = None
    smtp_use_starttls: bool = True

    # ---------------------------------------------------------- rate limits
    rate_limit_enabled: bool = True
    rate_limit_backend: Literal["memory", "redis"] = "memory"
    redis_url: str | None = None

    # -------------------------------------------------------------- billing
    # "none" disables self-service purchases (plans can still be assigned by a platform
    # administrator). Provider secrets come only from the environment and are never sent to
    # the browser.
    payment_provider: Literal["none", "stripe"] = "none"
    stripe_secret_key: SecretStr | None = None
    stripe_webhook_secret: SecretStr | None = None
    # Price identifiers per plan and interval, as JSON: {"PERSONAL:MONTH": "price_...", ...}.
    stripe_prices: Annotated[dict[str, str], NoDecode] = {}
    stripe_api_base: str = "https://api.stripe.com"
    stripe_webhook_tolerance_seconds: int = 300

    # ------------------------------------------------------------- privacy
    # Version of the terms/privacy policy a user accepts at registration.
    policy_version: str = "2026-11-draft"

    @field_validator("stripe_prices", mode="before")
    @classmethod
    def _parse_prices(cls, value: object) -> object:
        if isinstance(value, str):
            value = value.strip()
            return json.loads(value) if value else {}
        return value

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @model_validator(mode="after")
    def _validate_secure_configuration(self) -> Settings:
        if self.environment not in ("production", "staging"):
            return self
        problems: list[str] = []
        secret = self.secret_key.get_secret_value()
        if secret == _INSECURE_DEV_SECRET or len(secret) < 32:
            problems.append("SECRET_KEY must be set to a random value of at least 32 characters")
        if not self.field_encryption_keys:
            problems.append("FIELD_ENCRYPTION_KEYS must be set (Fernet key)")
        if not self.cookie_secure:
            problems.append("COOKIE_SECURE must be true (HTTPS only)")
        if self.email_backend == "console":
            problems.append("EMAIL_BACKEND must not be 'console'")
        if self.rate_limit_backend == "redis" and not self.redis_url:
            problems.append("REDIS_URL is required when RATE_LIMIT_BACKEND=redis")
        if self.payment_provider == "stripe":
            key = self.stripe_secret_key.get_secret_value() if self.stripe_secret_key else ""
            if not key.startswith(("sk_", "rk_")):
                problems.append("STRIPE_SECRET_KEY must be set to a Stripe secret or restricted key")
            elif self.is_production and key.startswith(("sk_test_", "rk_test_")):
                problems.append("STRIPE_SECRET_KEY must be a live-mode key in production")
            if not self.stripe_webhook_secret or not self.stripe_webhook_secret.get_secret_value().startswith("whsec_"):
                problems.append("STRIPE_WEBHOOK_SECRET must be set (whsec_...)")
            if not self.stripe_api_base.startswith("https://"):
                problems.append("STRIPE_API_BASE must use https")
        if problems:
            raise ValueError("Insecure configuration for %s: %s" % (self.environment, "; ".join(problems)))
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
