"""Platform administration (SUPER_ADMIN)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select

from app.core.security import hash_password
from app.models.billing import Subscription, SubscriptionPlan
from app.models.enums import SubscriptionStatus, UserRole
from app.models.user import User
from tests.conftest import STRONG_PASSWORD, bearer, register

API = "/api/v1/admin"


@pytest.fixture
def admin(client, db):
    db.add(
        User(
            email="root@platform.example.com",
            full_name="Platform Admin",
            role=UserRole.SUPER_ADMIN,
            hashed_password=hash_password(STRONG_PASSWORD),
            email_verified_at=datetime.now(UTC),
        )
    )
    db.flush()
    login = client.post("/api/v1/auth/login", json={"email": "root@platform.example.com", "password": STRONG_PASSWORD})
    assert login.status_code == 200, login.text
    return bearer(login.json())


def _org(client):
    body = register(client, "boss@acme.example.com", account_type="ENTERPRISE", organization_name="Acme")
    return bearer(body), body["user"]["memberships"][0]["organization_id"]


def test_only_platform_administrators(client, admin):
    personal = bearer(register(client, "ada@example.com"))
    org_admin, _ = _org(client)
    for auth in (personal, org_admin):
        for path in ("/overview", "/users", "/organizations", "/plans", "/audit", "/contact-requests"):
            assert client.get(f"{API}{path}", headers=auth).status_code == 403, path
    assert client.get(f"{API}/overview").status_code == 401
    me = client.get("/api/v1/users/me", headers=admin).json()
    assert "ADMIN" in me["environments"]


def test_overview_has_counts_only(client, admin):
    _org(client)
    register(client, "ada@example.com")
    out = client.get(f"{API}/overview", headers=admin).json()
    assert out["users_total"] == 3 and out["users_by_role"]["SUPER_ADMIN"] == 1
    assert out["organizations_total"] == 1 and out["users_unverified"] == 2
    assert out["billing"] == {
        "provider": "none",
        "enabled": False,
        "webhook_secret_set": False,
        "prices_configured": [],
        "last_event_at": None,
        "events_30d": 0,
        "ignored_events_30d": 0,
    }
    assert set(out) >= {"sessions_saved_30d", "reports_generated_30d", "open_contact_requests"}


def test_suspend_and_reactivate_accounts(client, db, admin):
    body = register(client, "ada@example.com", full_name="Ada Lovelace")
    auth = bearer(body)
    found = client.get(f"{API}/users", headers=admin, params={"q": "lovelace"}).json()
    assert found["total"] == 1 and found["items"][0]["plan"] == "FREE"
    user_id = found["items"][0]["id"]

    suspended = client.post(f"{API}/users/{user_id}/suspend", headers=admin, json={"reason": "Abuse report #12"})
    assert suspended.status_code == 200 and suspended.json()["is_active"] is False
    assert client.get("/api/v1/users/me", headers=auth).status_code == 401
    login = client.post("/api/v1/auth/login", json={"email": "ada@example.com", "password": STRONG_PASSWORD})
    assert login.status_code == 401
    assert client.get(f"{API}/users", headers=admin, params={"status": "suspended"}).json()["total"] == 1

    assert client.post(f"{API}/users/{user_id}/reactivate", headers=admin).json()["is_active"] is True
    assert (
        client.post("/api/v1/auth/login", json={"email": "ada@example.com", "password": STRONG_PASSWORD}).status_code
        == 200
    )

    me = db.scalar(select(User).where(User.role == UserRole.SUPER_ADMIN))
    self_suspend = client.post(f"{API}/users/{me.id}/suspend", headers=admin, json={"reason": "testing"})
    assert self_suspend.status_code == 409
    assert client.post(f"{API}/users/{uuid.uuid4()}/reactivate", headers=admin).status_code == 404
    entries = client.get(f"{API}/audit", headers=admin, params={"action": "admin.user"}).json()["items"]
    assert {e["action"] for e in entries} == {"admin.user_suspended", "admin.user_reactivated"}
    assert all(e["actor_email"] == "root@platform.example.com" for e in entries)


def test_organisation_contracts_and_suspension(client, db, admin):
    auth, org_id = _org(client)
    orgs = client.get(f"{API}/organizations", headers=admin, params={"q": "acme"}).json()
    assert orgs["items"][0]["plan"] == "FREE" and orgs["items"][0]["seat_limit"] == 10

    until = (datetime.now(UTC) + timedelta(days=365)).isoformat()
    contract = client.put(
        f"{API}/organizations/{org_id}/contract",
        headers=admin,
        json={"plan_code": "ENTERPRISE", "seats": 50, "current_period_end": until},
    )
    assert contract.status_code == 200
    assert contract.json()["plan"] == "ENTERPRISE" and contract.json()["seat_limit"] == 50
    assert contract.json()["managed_by"] == "manual"
    status = client.get(f"/api/v1/billing/organizations/{org_id}", headers=auth).json()
    assert status["api_access"] is True and status["subscription"]["managed_by"] == "manual"
    past = client.put(
        f"{API}/organizations/{org_id}/contract",
        headers=admin,
        json={"plan_code": "TEAM", "seats": 5, "current_period_end": "2020-01-01T00:00:00Z"},
    )
    assert past.status_code == 422
    assert (
        client.put(
            f"{API}/organizations/{org_id}/contract", headers=admin, json={"plan_code": "PERSONAL", "seats": 1}
        ).status_code
        == 422
    )

    ended = client.delete(f"{API}/organizations/{org_id}/contract", headers=admin)
    assert ended.json()["plan"] == "FREE"
    assert client.delete(f"{API}/organizations/{org_id}/contract", headers=admin).status_code == 404

    # Organisations paying online are managed through the provider.
    plan = db.scalar(select(SubscriptionPlan).where(SubscriptionPlan.code == "TEAM"))
    db.add(
        Subscription(
            organization_id=uuid.UUID(org_id),
            plan_id=plan.id,
            status=SubscriptionStatus.ACTIVE,
            provider="stripe",
            provider_subscription_id="sub_paid",
            seats=8,
        )
    )
    db.flush()
    managed = client.put(
        f"{API}/organizations/{org_id}/contract", headers=admin, json={"plan_code": "ENTERPRISE", "seats": 50}
    )
    assert managed.status_code == 409 and managed.json()["error"]["code"] == "managed_by_provider"

    key = client.post(f"/api/v1/organizations/{org_id}/api-keys", headers=auth, json={"name": "BI"}).json()["key"]
    suspended = client.post(f"{API}/organizations/{org_id}/suspend", headers=admin, json={"reason": "Unpaid"})
    assert suspended.json()["is_active"] is False
    assert client.get(f"/api/v1/organizations/{org_id}", headers=auth).status_code == 404
    assert client.get("/api/v1/org-api/statistics", headers={"X-API-Key": key}).status_code == 401
    client.post(f"{API}/organizations/{org_id}/reactivate", headers=admin)
    assert client.get(f"/api/v1/organizations/{org_id}", headers=auth).status_code == 200


def test_audit_never_shows_who_contributes(client, db, admin):
    auth, org_id = _org(client)
    member_body = register(client, "member@example.com")
    member = bearer(member_body)
    from tests.test_enterprise import _verify

    _verify(db, "member@example.com")
    invitation = client.post(
        f"/api/v1/organizations/{org_id}/invitations", headers=auth, json={"email": "member@example.com"}
    ).json()
    client.post(
        "/api/v1/organization-invitations/accept", headers=member, json={"token": invitation["url"].split("#")[1]}
    )
    client.put(f"/api/v1/organizations/{org_id}/contribution", headers=member, json={"contribute": True})

    consents = client.get(f"{API}/audit", headers=admin, params={"action": "consent."}).json()["items"]
    contribution = [c for c in consents if c["details"].get("consent_type") == "ORGANIZATION_AGGREGATE"]
    assert contribution and all(
        c["actor_hidden"] and c["actor_email"] is None and c["resource_id"] is None for c in contribution
    )
    by_person = client.get(f"{API}/audit", headers=admin, params={"actor": "member@example.com"}).json()
    assert by_person["total"] == len(by_person["items"])
    assert all(i["details"].get("consent_type") != "ORGANIZATION_AGGREGATE" for i in by_person["items"])
    assert any(i["action"] == "organization.member_joined" for i in by_person["items"])


def test_contact_requests_and_plans(client, admin):
    sent = client.post(
        "/api/v1/contact",
        json={
            "name": "Sam Buyer",
            "email": "sam@example.com",
            "topic": "SALES",
            "message": "We would like an Enterprise quote for 300 people.",
            "consent": True,
        },
    )
    assert sent.status_code == 202
    open_requests = client.get(f"{API}/contact-requests", headers=admin).json()
    assert [r["name"] for r in open_requests] == ["Sam Buyer"]
    handled = client.post(f"{API}/contact-requests/{open_requests[0]['id']}/handled", headers=admin).json()
    assert handled["handled_at"] is not None
    assert client.get(f"{API}/contact-requests", headers=admin).json() == []
    assert len(client.get(f"{API}/contact-requests", headers=admin, params={"open_only": False}).json()) == 1

    plans = {p["code"]: p for p in client.get(f"{API}/plans", headers=admin).json()}
    assert plans["TEAM"]["is_public"] is True and plans["TEAM"]["provider_prices"] == []
