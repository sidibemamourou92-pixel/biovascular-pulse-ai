import uuid
from datetime import UTC, datetime, timedelta

import jwt
import pytest
from sqlalchemy import text

from app.core.config import Settings, get_settings
from app.core.rate_limit import MemoryRateLimiter
from app.core.security import (
    TokenError,
    anonymize_ip,
    create_access_token,
    decode_access_token,
    hash_password,
    hash_token,
    validate_password_strength,
    verify_password,
)
from app.models.enums import ParticipantStatus
from app.models.professional import Participant


def test_password_hash_roundtrip():
    hashed = hash_password("a-long-passphrase-1")
    assert hashed.startswith("$argon2id$")
    assert verify_password("a-long-passphrase-1", hashed)
    assert not verify_password("wrong-passphrase-1", hashed)
    assert not verify_password("anything-1", None)


@pytest.mark.parametrize(
    ("password", "ok"),
    [("short1", False), ("aaaaaaaaaaaa", False), ("onlyletterslong", False), ("good-pass-phrase-7", True)],
)
def test_password_strength(password, ok):
    assert (validate_password_strength(password) == []) is ok


def test_access_token_roundtrip():
    user_id, session_id = uuid.uuid4(), uuid.uuid4()
    token, ttl = create_access_token(user_id=user_id, session_id=session_id, role="PERSONAL_USER")
    claims = decode_access_token(token)
    assert claims.user_id == user_id and claims.session_id == session_id
    assert ttl == get_settings().access_token_ttl_minutes * 60


def test_expired_and_tampered_tokens_are_rejected():
    settings = get_settings()
    past = datetime.now(UTC) - timedelta(hours=1)
    expired = jwt.encode(
        {
            "sub": str(uuid.uuid4()),
            "sid": str(uuid.uuid4()),
            "typ": "access",
            "iss": settings.jwt_issuer,
            "aud": settings.jwt_audience,
            "iat": int(past.timestamp()),
            "exp": int((past + timedelta(minutes=1)).timestamp()),
        },
        settings.secret_key.get_secret_value(),
        algorithm="HS256",
    )
    with pytest.raises(TokenError) as exc:
        decode_access_token(expired)
    assert exc.value.code == "token_expired"

    token, _ = create_access_token(user_id=uuid.uuid4(), session_id=uuid.uuid4(), role="PERSONAL_USER")
    claims = jwt.decode(token, options={"verify_signature": False})
    forged = jwt.encode(claims, "attacker-controlled-key-0123456789abcdef", algorithm="HS256")
    with pytest.raises(TokenError) as exc:
        decode_access_token(forged)
    assert exc.value.code == "invalid_token"


def test_alg_none_token_is_rejected():
    payload = {"sub": str(uuid.uuid4()), "sid": str(uuid.uuid4()), "typ": "access"}
    unsigned = jwt.encode(payload, key=None, algorithm="none")
    with pytest.raises(TokenError):
        decode_access_token(unsigned)


def test_ip_anonymisation():
    assert anonymize_ip("203.0.113.77") == "203.0.113.0"
    assert anonymize_ip("2001:db8:abcd:1234::1") == "2001:db8:abcd::"
    assert anonymize_ip("not-an-ip") is None


def test_token_hash_is_deterministic_and_not_plaintext():
    assert hash_token("abc") == hash_token("abc")
    assert hash_token("abc") != "abc"


def test_memory_rate_limiter_blocks_after_limit():
    limiter = MemoryRateLimiter()
    results = [limiter.hit("k", limit=3, window_seconds=60).allowed for _ in range(4)]
    assert results == [True, True, True, False]


def test_production_settings_reject_insecure_defaults():
    with pytest.raises(ValueError, match="SECRET_KEY"):
        Settings(environment="production", _env_file=None)


def test_encrypted_fields_are_ciphertext_at_rest(db, client):
    from tests.conftest import register

    owner = register(client, "pro@example.com", account_type="PROFESSIONAL")
    participant = Participant(
        owner_user_id=uuid.UUID(owner["user"]["id"]),
        pseudonymous_code="P-0001",
        display_name="Jane Example",
        status=ParticipantStatus.INVITED,
    )
    db.add(participant)
    db.flush()
    raw = db.execute(text("SELECT display_name FROM participants WHERE id = :id"), {"id": participant.id}).scalar_one()
    assert "Jane" not in raw
    db.expire(participant)
    assert participant.display_name == "Jane Example"


def test_access_log_drops_query_strings():
    """A secret put in a URL by mistake (e.g. ?api_key=) is never written to the access log."""
    import logging

    from app.core.logging import QueryStringRedactionFilter

    record = logging.LogRecord(
        "uvicorn.access",
        logging.INFO,
        __file__,
        1,
        '%s - "%s %s HTTP/%s" %d',
        ("127.0.0.1:5000", "GET", "/api/v1/org-api/statistics?api_key=bvp_abc_secret", "1.1", 401),
        None,
    )
    assert QueryStringRedactionFilter().filter(record) is True
    message = record.getMessage()
    assert "secret" not in message
    assert "/api/v1/org-api/statistics?[redacted]" in message
    assert any(isinstance(f, QueryStringRedactionFilter) for f in logging.getLogger("uvicorn.access").filters)


def test_stripe_configuration_is_checked_at_start_up():
    secure = {
        "environment": "production",
        "secret_key": "s" * 40,
        "field_encryption_keys": "k",
        "cookie_secure": True,
        "email_backend": "smtp",
        "_env_file": None,
    }
    Settings(**secure)  # billing disabled: nothing else required
    with pytest.raises(ValueError, match="STRIPE_SECRET_KEY must be set"):
        Settings(**secure, payment_provider="stripe")
    with pytest.raises(ValueError, match="live-mode key"):
        Settings(**secure, payment_provider="stripe", stripe_secret_key="sk_test_x", stripe_webhook_secret="whsec_x")
    with pytest.raises(ValueError, match="STRIPE_WEBHOOK_SECRET"):
        Settings(**secure, payment_provider="stripe", stripe_secret_key="sk_live_x")
    with pytest.raises(ValueError, match="https"):
        Settings(
            **secure,
            payment_provider="stripe",
            stripe_secret_key="sk_live_x",
            stripe_webhook_secret="whsec_x",
            stripe_api_base="http://stripe.local",
        )
    Settings(**secure, payment_provider="stripe", stripe_secret_key="rk_live_x", stripe_webhook_secret="whsec_x")
