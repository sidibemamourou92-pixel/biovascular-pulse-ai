"""Authorization and multi-tenant isolation tests."""

import uuid

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.deps import get_current_user, require_roles
from app.core.errors import register_exception_handlers
from app.models.enums import OrgMemberRole, UserRole
from app.models.organization import OrganizationMember
from app.models.user import User
from tests.conftest import bearer, make_synthetic_session, register


@pytest.fixture
def two_tenants(client):
    a = register(client, "admin@tenant-a.example.com", account_type="ENTERPRISE", organization_name="Tenant A")
    b = register(client, "admin@tenant-b.example.com", account_type="ENTERPRISE", organization_name="Tenant B")
    return a, b


def _org_id(body: dict) -> str:
    return body["user"]["memberships"][0]["organization_id"]


def test_admin_sees_only_own_organization(client, two_tenants):
    a, _ = two_tenants
    orgs = client.get("/api/v1/organizations", headers=bearer(a)).json()
    assert [o["name"] for o in orgs] == ["Tenant A"]
    assert client.get(f"/api/v1/organizations/{_org_id(a)}", headers=bearer(a)).status_code == 200


def test_cross_tenant_access_returns_404(client, two_tenants):
    a, b = two_tenants
    for path in (f"/api/v1/organizations/{_org_id(b)}", f"/api/v1/organizations/{_org_id(b)}/members"):
        response = client.get(path, headers=bearer(a))
        assert response.status_code == 404, path


def test_member_cannot_list_members_but_admin_can(client, db, two_tenants):
    a, _ = two_tenants
    org_id = uuid.UUID(_org_id(a))
    member = User(
        email="member@tenant-a.example.com",
        full_name="Member",
        role=UserRole.ENTERPRISE_MEMBER,
        hashed_password=None,
    )
    db.add(member)
    db.flush()
    db.add(OrganizationMember(organization_id=org_id, user_id=member.id, role=OrgMemberRole.MEMBER))
    db.flush()

    members = client.get(f"/api/v1/organizations/{org_id}/members", headers=bearer(a))
    assert members.status_code == 200
    assert {m["email"] for m in members.json()} == {"admin@tenant-a.example.com", "member@tenant-a.example.com"}

    from starlette.requests import Request

    from app.core.security import create_access_token
    from app.services.auth import create_session

    request = Request({"type": "http", "headers": [], "client": None})
    issued = create_session(db, member, request)
    token, _ = create_access_token(user_id=member.id, session_id=issued.session.id, role=member.role.value)
    headers = {"Authorization": f"Bearer {token}"}
    assert client.get(f"/api/v1/organizations/{org_id}", headers=headers).status_code == 200
    forbidden = client.get(f"/api/v1/organizations/{org_id}/members", headers=headers)
    assert forbidden.status_code == 403


def test_personal_user_has_no_organizations(client):
    body = register(client, "solo@example.com")
    assert client.get("/api/v1/organizations", headers=bearer(body)).json() == []


def test_measurements_are_isolated_between_users(client, db):
    a = register(client, "a@example.com")
    b = register(client, "b@example.com")
    session_a = make_synthetic_session(db, uuid.UUID(a["user"]["id"]))

    assert client.get(f"/api/v1/measurements/{session_a.id}", headers=bearer(a)).status_code == 200
    assert client.get(f"/api/v1/measurements/{session_a.id}", headers=bearer(b)).status_code == 404
    assert client.delete(f"/api/v1/measurements/{session_a.id}", headers=bearer(b)).status_code == 404
    assert client.get("/api/v1/measurements", headers=bearer(b)).json()["total"] == 0
    assert client.delete("/api/v1/measurements", headers=bearer(b)).json() == {"deleted": 0}
    # A's data is untouched by B's bulk delete.
    assert client.get("/api/v1/measurements", headers=bearer(a)).json()["total"] == 1


def test_require_roles_dependency():
    app = FastAPI()
    register_exception_handlers(app)
    user = User(email="r@example.com", full_name="R", role=UserRole.RESEARCHER)
    app.dependency_overrides[get_current_user] = lambda: user

    @app.get("/research-only")
    def research_only(_: User = __import__("fastapi").Depends(require_roles(UserRole.RESEARCHER))):
        return {"ok": True}

    @app.get("/admin-only")
    def admin_only(_: User = __import__("fastapi").Depends(require_roles(UserRole.SUPER_ADMIN))):
        return {"ok": True}

    with TestClient(app) as c:
        assert c.get("/research-only").status_code == 200
        assert c.get("/admin-only").status_code == 403
