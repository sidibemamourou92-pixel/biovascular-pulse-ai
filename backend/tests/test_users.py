import uuid

from sqlalchemy import select

from app.models.enums import OrgMemberRole, UserRole
from app.models.measurement import MeasurementSession
from app.models.misc import AuditLog
from app.models.organization import Organization, OrganizationMember
from app.models.user import User
from tests.conftest import STRONG_PASSWORD, bearer, make_synthetic_session, register


def test_update_profile(client):
    body = register(client, "mia@example.com")
    response = client.patch(
        "/api/v1/users/me",
        headers=bearer(body),
        json={"full_name": "Mia Updated", "timezone": "Europe/Paris", "locale": "fr"},
    )
    assert response.status_code == 200
    data = response.json()
    assert (data["full_name"], data["timezone"], data["locale"]) == ("Mia Updated", "Europe/Paris", "fr")


def test_update_profile_validates_input(client):
    headers = bearer(register(client, "nina@example.com"))
    assert client.patch("/api/v1/users/me", headers=headers, json={"timezone": "Mars/Olympus"}).status_code == 422
    assert client.patch("/api/v1/users/me", headers=headers, json={"locale": "xx"}).status_code == 422
    # Role and email are not writable through the profile endpoint.
    response = client.patch("/api/v1/users/me", headers=headers, json={"role": "SUPER_ADMIN"})
    assert response.status_code == 200 and response.json()["role"] == "PERSONAL_USER"


def test_delete_account_requires_password_and_erases_data(client, db):
    body = register(client, "omar@example.com")
    user_id = uuid.UUID(body["user"]["id"])
    make_synthetic_session(db, user_id)

    wrong = client.request("DELETE", "/api/v1/users/me", headers=bearer(body), json={"password": "wrong-pass-1"})
    assert wrong.status_code == 401

    ok = client.request("DELETE", "/api/v1/users/me", headers=bearer(body), json={"password": STRONG_PASSWORD})
    assert ok.status_code == 204
    db.expire_all()
    assert db.get(User, user_id) is None
    assert db.scalars(select(MeasurementSession).where(MeasurementSession.user_id == user_id)).all() == []
    # The audit trail survives without a link to the erased account.
    entry = db.scalar(select(AuditLog).where(AuditLog.action == "user.account_deleted"))
    assert entry is not None and entry.actor_user_id is None
    login = client.post("/api/v1/auth/login", json={"email": "omar@example.com", "password": STRONG_PASSWORD})
    assert login.status_code == 401


def test_sole_enterprise_admin_deletion_removes_empty_organization(client, db):
    body = register(client, "solo@corp.example.com", account_type="ENTERPRISE", organization_name="Solo Corp")
    org_id = uuid.UUID(body["user"]["memberships"][0]["organization_id"])
    ok = client.request("DELETE", "/api/v1/users/me", headers=bearer(body), json={"password": STRONG_PASSWORD})
    assert ok.status_code == 204
    db.expire_all()
    assert db.get(Organization, org_id) is None


def test_last_admin_cannot_orphan_an_organization(client, db):
    body = register(client, "boss@corp.example.com", account_type="ENTERPRISE", organization_name="Busy Corp")
    org_id = uuid.UUID(body["user"]["memberships"][0]["organization_id"])
    member = User(email="worker@corp.example.com", full_name="Worker", role=UserRole.ENTERPRISE_MEMBER)
    db.add(member)
    db.flush()
    db.add(OrganizationMember(organization_id=org_id, user_id=member.id, role=OrgMemberRole.MEMBER))
    db.flush()

    response = client.request("DELETE", "/api/v1/users/me", headers=bearer(body), json={"password": STRONG_PASSWORD})
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "last_org_admin"
