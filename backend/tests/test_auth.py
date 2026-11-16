from datetime import timedelta

from sqlalchemy import select

from app.core.config import get_settings
from app.models.billing import Subscription
from app.models.enums import ConsentType
from app.models.misc import AuditLog
from app.models.professional import ConsentRecord
from app.models.user import User, UserSession
from tests.conftest import CLIENT_HEADERS, STRONG_PASSWORD, bearer, last_email_token, register

COOKIE = get_settings().refresh_cookie_name


# ---------------------------------------------------------------- register


def test_register_personal_account(client, db):
    body = register(client, "Alice@Example.com", full_name="Alice")
    assert body["token_type"] == "bearer"
    assert body["user"]["email"] == "alice@example.com"  # normalised
    assert body["user"]["role"] == "PERSONAL_USER"
    assert body["user"]["email_verified"] is False
    assert body["user"]["environments"] == ["PERSONAL"]
    assert client.cookies.get(COOKIE)

    user = db.scalar(select(User).where(User.email == "alice@example.com"))
    assert user.hashed_password != STRONG_PASSWORD
    sub = db.scalar(select(Subscription).where(Subscription.user_id == user.id))
    assert sub.plan.code == "FREE"
    consent = db.scalar(select(ConsentRecord).where(ConsentRecord.user_id == user.id))
    assert consent.consent_type == ConsentType.TERMS_AND_PRIVACY
    assert db.scalar(select(AuditLog).where(AuditLog.action == "user.registered"))


def test_register_enterprise_creates_organization(client):
    body = register(client, "admin@acme.example.com", account_type="ENTERPRISE", organization_name="Acme Health")
    user = body["user"]
    assert user["role"] == "ENTERPRISE_ADMIN"
    assert user["memberships"][0]["organization_name"] == "Acme Health"
    assert user["memberships"][0]["role"] == "ADMIN"
    sub = client.get("/api/v1/subscriptions/me", headers=bearer(body)).json()
    assert sub["scope"] == "ORGANIZATION"


def test_register_professional_creates_profile(client):
    body = register(client, "doc@example.com", account_type="PROFESSIONAL")
    assert body["user"]["professional_profile"]["verification_status"] == "PENDING"
    assert body["user"]["environments"] == ["PERSONAL", "PROFESSIONAL"]


def test_register_rejects_duplicates_weak_passwords_and_missing_consent(client):
    register(client, "dup@example.com")
    dup = client.post(
        "/api/v1/auth/register",
        json={"email": "DUP@example.com", "password": STRONG_PASSWORD, "full_name": "X", "accept_terms": True},
    )
    assert dup.status_code == 409 and dup.json()["error"]["code"] == "email_taken"

    weak = client.post(
        "/api/v1/auth/register",
        json={"email": "w@example.com", "password": "short", "full_name": "X", "accept_terms": True},
    )
    assert weak.status_code == 422
    assert weak.json()["error"]["details"][0]["field"] == "password"

    no_terms = client.post(
        "/api/v1/auth/register",
        json={"email": "t@example.com", "password": STRONG_PASSWORD, "full_name": "X", "accept_terms": False},
    )
    assert no_terms.status_code == 422

    no_org = client.post(
        "/api/v1/auth/register",
        json={
            "email": "e@example.com",
            "password": STRONG_PASSWORD,
            "full_name": "X",
            "accept_terms": True,
            "account_type": "ENTERPRISE",
        },
    )
    assert no_org.status_code == 422


def test_register_cannot_self_assign_privileged_roles(client):
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": "x@example.com",
            "password": STRONG_PASSWORD,
            "full_name": "X",
            "accept_terms": True,
            "account_type": "SUPER_ADMIN",
        },
    )
    assert response.status_code == 422


# ------------------------------------------------------------------- login


def test_login_success_and_failure_messages_do_not_enumerate(client):
    register(client, "bob@example.com")
    client.cookies.clear()
    ok = client.post("/api/v1/auth/login", json={"email": "BOB@example.com", "password": STRONG_PASSWORD})
    assert ok.status_code == 200
    assert client.get("/api/v1/users/me", headers=bearer(ok.json())).json()["email"] == "bob@example.com"

    wrong = client.post("/api/v1/auth/login", json={"email": "bob@example.com", "password": "nope-nope-1"})
    unknown = client.post("/api/v1/auth/login", json={"email": "ghost@example.com", "password": "nope-nope-1"})
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json()["error"]["message"] == unknown.json()["error"]["message"]


def test_login_is_rate_limited_per_account(client):
    register(client, "brute@example.com")
    codes = [
        client.post("/api/v1/auth/login", json={"email": "brute@example.com", "password": "bad-guess-00"}).status_code
        for _ in range(11)
    ]
    assert codes[:10] == [401] * 10
    assert codes[10] == 429


def test_protected_endpoints_require_a_valid_token(client):
    assert client.get("/api/v1/users/me").status_code == 401
    bad = client.get("/api/v1/users/me", headers={"Authorization": "Bearer not-a-jwt"})
    assert bad.status_code == 401 and bad.json()["error"]["code"] == "invalid_token"


# ----------------------------------------------------------------- refresh


def test_refresh_rotates_cookie_with_grace_window(client, db):
    register(client, "carol@example.com")
    original = client.cookies.get(COOKIE)

    first = client.post("/api/v1/auth/refresh", headers=CLIENT_HEADERS)
    assert first.status_code == 200
    rotated = client.cookies.get(COOKIE)
    assert rotated and rotated != original

    # A concurrent request still holding the previous token succeeds inside the
    # grace window without rotating again.
    client.cookies.set(COOKIE, original, path="/api/v1/auth")
    concurrent = client.post("/api/v1/auth/refresh", headers=CLIENT_HEADERS)
    assert concurrent.status_code == 200

    # After the grace window the previous token is rejected.
    session = db.scalar(select(UserSession))
    session.rotated_at = session.rotated_at - timedelta(seconds=get_settings().refresh_token_reuse_grace_seconds + 5)
    db.flush()
    client.cookies.clear()
    client.cookies.set(COOKIE, original, path="/api/v1/auth")
    stale = client.post("/api/v1/auth/refresh", headers=CLIENT_HEADERS)
    assert stale.status_code == 401


def test_refresh_requires_client_header(client):
    register(client, "dave@example.com")
    response = client.post("/api/v1/auth/refresh")
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "csrf_check_failed"


def test_refresh_without_cookie_is_unauthorized(client):
    response = client.post("/api/v1/auth/refresh", headers=CLIENT_HEADERS)
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "missing_refresh_token"


# ------------------------------------------------------------------ logout


def test_logout_revokes_session_immediately(client):
    body = register(client, "erin@example.com")
    headers = bearer(body)
    assert client.get("/api/v1/users/me", headers=headers).status_code == 200
    assert client.post("/api/v1/auth/logout", headers=CLIENT_HEADERS).status_code == 204
    after = client.get("/api/v1/users/me", headers=headers)
    assert after.status_code == 401 and after.json()["error"]["code"] == "session_revoked"
    assert client.post("/api/v1/auth/refresh", headers=CLIENT_HEADERS).status_code == 401


# ------------------------------------------------------- email verification


def test_email_verification_flow(client):
    body = register(client, "frank@example.com")
    token = last_email_token("/verify-email")
    assert client.post("/api/v1/auth/verify-email", json={"token": token}).status_code == 200
    me = client.get("/api/v1/users/me", headers=bearer(body)).json()
    assert me["email_verified"] is True
    # Tokens are single-use.
    reuse = client.post("/api/v1/auth/verify-email", json={"token": token})
    assert reuse.status_code == 422 and reuse.json()["error"]["code"] == "invalid_token"
    # Already verified users cannot request another email.
    assert client.post("/api/v1/auth/resend-verification", headers=bearer(body)).status_code == 409


def test_resend_verification_invalidates_previous_token(client):
    body = register(client, "gina@example.com")
    first = last_email_token("/verify-email")
    assert client.post("/api/v1/auth/resend-verification", headers=bearer(body)).status_code == 200
    second = last_email_token("/verify-email")
    assert first != second
    assert client.post("/api/v1/auth/verify-email", json={"token": first}).status_code == 422
    assert client.post("/api/v1/auth/verify-email", json={"token": second}).status_code == 200


# ----------------------------------------------------------- password reset


def test_password_reset_flow_revokes_sessions(client):
    body = register(client, "hank@example.com")
    old_headers = bearer(body)
    unknown = client.post("/api/v1/auth/forgot-password", json={"email": "nobody@example.com"})
    known = client.post("/api/v1/auth/forgot-password", json={"email": "hank@example.com"})
    assert unknown.status_code == known.status_code == 202
    assert unknown.json() == known.json()

    token = last_email_token("/reset-password")
    new_password = "Another-Strong-Pass-9"
    reset = client.post("/api/v1/auth/reset-password", json={"token": token, "new_password": new_password})
    assert reset.status_code == 200
    assert client.get("/api/v1/users/me", headers=old_headers).status_code == 401

    login = client.post("/api/v1/auth/login", json={"email": "hank@example.com", "password": new_password})
    assert login.status_code == 200
    assert login.json()["user"]["email_verified"] is True
    again = client.post("/api/v1/auth/reset-password", json={"token": token, "new_password": "Yet-Another-Pass-8"})
    assert again.status_code == 422


def test_change_password_keeps_current_session_only(client):
    first = register(client, "ivy@example.com")
    second = client.post("/api/v1/auth/login", json={"email": "ivy@example.com", "password": STRONG_PASSWORD}).json()

    bad = client.post(
        "/api/v1/auth/change-password",
        headers=bearer(first),
        json={"current_password": "wrong-password-1", "new_password": "Brand-New-Pass-77"},
    )
    assert bad.status_code == 401

    ok = client.post(
        "/api/v1/auth/change-password",
        headers=bearer(first),
        json={"current_password": STRONG_PASSWORD, "new_password": "Brand-New-Pass-77"},
    )
    assert ok.status_code == 200
    assert client.get("/api/v1/users/me", headers=bearer(first)).status_code == 200
    assert client.get("/api/v1/users/me", headers=bearer(second)).status_code == 401


# ---------------------------------------------------------------- sessions


def test_list_and_revoke_sessions(client):
    first = register(client, "jack@example.com")
    second = client.post("/api/v1/auth/login", json={"email": "jack@example.com", "password": STRONG_PASSWORD}).json()
    sessions = client.get("/api/v1/auth/sessions", headers=bearer(first)).json()
    assert len(sessions) == 2
    assert sum(s["current"] for s in sessions) == 1
    other = next(s for s in sessions if not s["current"])
    assert client.delete(f"/api/v1/auth/sessions/{other['id']}", headers=bearer(first)).status_code == 204
    assert client.get("/api/v1/users/me", headers=bearer(second)).status_code == 401


def test_cannot_revoke_another_users_session(client):
    a = register(client, "kate@example.com")
    b = register(client, "leo@example.com")
    b_session = client.get("/api/v1/auth/sessions", headers=bearer(b)).json()[0]
    response = client.delete(f"/api/v1/auth/sessions/{b_session['id']}", headers=bearer(a))
    assert response.status_code == 404
    assert client.get("/api/v1/users/me", headers=bearer(b)).status_code == 200
