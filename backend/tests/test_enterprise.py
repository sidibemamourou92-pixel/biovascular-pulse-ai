"""Enterprise workspace: invitations, members, departments, contribution consent,
k-anonymous statistics and API keys.

Physiological values here are SYNTHETIC fixtures for software testing only.
"""

from __future__ import annotations

import hashlib
import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select, text

from app.core.config import get_settings
from app.models.billing import Subscription, SubscriptionPlan
from app.models.enums import (
    ConsentType,
    MetricType,
    OrgMemberRole,
    SignalSource,
    UserRole,
    ValueStatus,
)
from app.models.measurement import PhysiologicalMeasurement
from app.models.misc import AuditLog
from app.models.organization import ApiKey, Department, OrganizationInvitation, OrganizationMember
from app.models.professional import ConsentRecord
from app.models.user import User
from app.services.email import get_email_backend
from app.services.org_statistics import MIN_GROUP, band
from tests.conftest import bearer, make_synthetic_session, register

API = "/api/v1/organizations"


def _verify(db, email: str) -> None:
    user = db.scalar(select(User).where(User.email == email))
    user.email_verified_at = datetime.now(UTC)
    db.flush()


@pytest.fixture
def org(client, db):
    body = register(client, "admin@acme.example.com", account_type="ENTERPRISE", organization_name="Acme")
    _verify(db, "admin@acme.example.com")
    return {"auth": bearer(body), "id": body["user"]["memberships"][0]["organization_id"]}


def _invite(client, org, email: str, **extra) -> dict:
    response = client.post(f"{API}/{org['id']}/invitations", headers=org["auth"], json={"email": email, **extra})
    assert response.status_code == 201, response.text
    return response.json()


def _token(invitation: dict) -> str:
    url = invitation["url"]
    assert "/join#" in url
    return url.split("#", 1)[1]


def _join(client, db, org, email: str, **extra) -> dict:
    """Invite ``email``, register it, verify it and accept; returns auth headers and member id."""
    token = _token(_invite(client, org, email, **extra))
    body = register(client, email)
    _verify(db, email)
    auth = bearer(body)
    accepted = client.post("/api/v1/organization-invitations/accept", headers=auth, json={"token": token})
    assert accepted.status_code == 200, accepted.text
    member = db.scalar(
        select(OrganizationMember).where(
            OrganizationMember.user_id == uuid.UUID(body["user"]["id"]),
            OrganizationMember.organization_id == uuid.UUID(org["id"]),
        )
    )
    return {"auth": auth, "user_id": uuid.UUID(body["user"]["id"]), "member_id": str(member.id)}


# --- invitations ---------------------------------------------------------------------------


def test_invitation_link_lifecycle(client, db, org):
    invitation = _invite(client, org, "Newcomer@Example.com", role="MEMBER")
    token = _token(invitation)
    assert invitation["email"] == "newcomer@example.com"
    assert invitation["emailed"] is True
    message = get_email_backend().outbox[-1]  # type: ignore[attr-defined]
    assert message.to == "newcomer@example.com" and invitation["url"] in message.text
    assert "does not share your measurements" in message.text

    # Only a hash of the token is stored, and the email is encrypted at rest.
    row = db.execute(text("SELECT email, token_hash FROM organization_invitations")).one()
    assert row.token_hash == hashlib.sha256(token.encode()).hexdigest()
    assert "newcomer" not in row.email

    view = client.post("/api/v1/organization-invitations/view", json={"token": token}).json()
    assert view["status"] == "pending"
    assert view["organization_name"] == "Acme"
    assert view["email_hint"] == "ne•••@example.com"

    assert client.post("/api/v1/organization-invitations/accept", json={"token": token}).status_code == 401

    other = register(client, "someone-else@example.com")
    _verify(db, "someone-else@example.com")
    mismatch = client.post("/api/v1/organization-invitations/accept", headers=bearer(other), json={"token": token})
    assert mismatch.status_code == 403 and mismatch.json()["error"]["code"] == "invitation_email_mismatch"

    invitee = register(client, "newcomer@example.com")
    unverified = client.post("/api/v1/organization-invitations/accept", headers=bearer(invitee), json={"token": token})
    assert unverified.status_code == 403 and unverified.json()["error"]["code"] == "email_not_verified"

    _verify(db, "newcomer@example.com")
    accepted = client.post("/api/v1/organization-invitations/accept", headers=bearer(invitee), json={"token": token})
    assert accepted.status_code == 200
    assert accepted.json()["organization_name"] == "Acme"

    me = client.get("/api/v1/users/me", headers=bearer(invitee)).json()
    assert me["role"] == "PERSONAL_USER"
    assert "ENTERPRISE" in me["environments"]
    assert [m["organization_name"] for m in me["memberships"]] == ["Acme"]

    again = client.post("/api/v1/organization-invitations/accept", headers=bearer(invitee), json={"token": token})
    assert again.status_code == 409 and again.json()["error"]["code"] == "invitation_accepted"
    assert client.post("/api/v1/organization-invitations/view", json={"token": token}).json()["status"] == "accepted"
    assert client.get(f"{API}/{org['id']}/invitations", headers=org["auth"]).json() == []


def test_invitation_revoke_expiry_and_replacement(client, db, org):
    first = _invite(client, org, "pat@example.com")
    second = _invite(client, org, "pat@example.com")
    view = lambda t: client.post("/api/v1/organization-invitations/view", json={"token": t}).json()  # noqa: E731
    assert view(_token(first))["status"] == "revoked"
    assert view(_token(second))["status"] == "pending"
    pending = client.get(f"{API}/{org['id']}/invitations", headers=org["auth"]).json()
    assert [p["email"] for p in pending] == ["pat@example.com"]

    assert client.delete(f"{API}/{org['id']}/invitations/{second['id']}", headers=org["auth"]).status_code == 204
    assert view(_token(second))["status"] == "revoked"
    assert client.delete(f"{API}/{org['id']}/invitations/{second['id']}", headers=org["auth"]).status_code == 404

    third = _invite(client, org, "pat@example.com")
    record = db.get(OrganizationInvitation, uuid.UUID(third["id"]))
    record.expires_at = datetime.now(UTC) - timedelta(minutes=1)
    db.flush()
    assert view(_token(third))["status"] == "expired"
    pat = register(client, "pat@example.com")
    _verify(db, "pat@example.com")
    expired = client.post("/api/v1/organization-invitations/accept", headers=bearer(pat), json={"token": _token(third)})
    assert expired.status_code == 409 and expired.json()["error"]["code"] == "invitation_expired"

    invalid = client.post("/api/v1/organization-invitations/view", json={"token": "x" * 43})
    assert invalid.status_code == 404


def test_cannot_invite_existing_member_or_unknown_department(client, db, org):
    _join(client, db, org, "member@example.com")
    dup = client.post(f"{API}/{org['id']}/invitations", headers=org["auth"], json={"email": "member@example.com"})
    assert dup.status_code == 409 and dup.json()["error"]["code"] == "already_member"
    bad = client.post(
        f"{API}/{org['id']}/invitations",
        headers=org["auth"],
        json={"email": "x@example.com", "department_id": str(uuid.uuid4())},
    )
    assert bad.status_code == 422 and bad.json()["error"]["code"] == "unknown_department"


def test_invitation_assigns_role_and_department(client, db, org):
    dept = client.post(f"{API}/{org['id']}/departments", headers=org["auth"], json={"name": "Research"}).json()
    joined = _join(client, db, org, "lead@example.com", role="ADMIN", department_id=dept["id"])
    members = {m["email"]: m for m in client.get(f"{API}/{org['id']}/members", headers=org["auth"]).json()}
    assert members["lead@example.com"]["role"] == "ADMIN"
    assert members["lead@example.com"]["department"] == "Research"
    # The new admin can manage the organisation.
    assert client.get(f"{API}/{org['id']}/invitations", headers=joined["auth"]).status_code == 200


def test_seat_limit_counts_members_and_pending_invitations(client, db, org):
    plan = db.scalar(select(SubscriptionPlan).where(SubscriptionPlan.code == "PROFESSIONAL"))
    subscription = db.scalar(select(Subscription).where(Subscription.organization_id == uuid.UUID(org["id"])))
    subscription.plan_id = plan.id
    db.flush()
    db.expire_all()
    seats = plan.limits["seats"]
    for i in range(seats - 1):  # the admin already holds one seat
        _invite(client, org, f"seat{i}@example.com")
    full = client.post(f"{API}/{org['id']}/invitations", headers=org["auth"], json={"email": "extra@example.com"})
    assert full.status_code == 403 and full.json()["error"]["code"] == "seat_limit_reached"
    # Re-sending an invitation replaces it and needs no extra seat.
    _invite(client, org, "seat0@example.com")


def test_management_requires_admin_and_membership(client, db, org):
    member = _join(client, db, org, "member@example.com")
    for method, path, body in (
        ("post", "invitations", {"email": "x@example.com"}),
        ("get", "invitations", None),
        ("get", "departments", None),
        ("post", "departments", {"name": "Ops"}),
        ("get", "api-keys", None),
        ("post", "api-keys", {"name": "BI"}),
    ):
        response = client.request(method, f"{API}/{org['id']}/{path}", headers=member["auth"], json=body)
        assert response.status_code == 403, path

    outsider = register(client, "admin@other.example.com", account_type="ENTERPRISE", organization_name="Other")
    for path in ("invitations", "departments", "api-keys", "statistics", "contribution", "members"):
        response = client.get(f"{API}/{org['id']}/{path}", headers=bearer(outsider))
        assert response.status_code == 404, path


# --- members ---------------------------------------------------------------------------------


def test_member_role_department_and_last_admin_protection(client, db, org):
    member = _join(client, db, org, "member@example.com")
    members = client.get(f"{API}/{org['id']}/members", headers=org["auth"]).json()
    admin_member = next(m for m in members if m["email"] == "admin@acme.example.com")

    demote = client.patch(
        f"{API}/{org['id']}/members/{admin_member['id']}", headers=org["auth"], json={"role": "MEMBER"}
    )
    assert demote.status_code == 409 and demote.json()["error"]["code"] == "last_org_admin"
    remove_self = client.delete(f"{API}/{org['id']}/members/{admin_member['id']}", headers=org["auth"])
    assert remove_self.status_code == 409
    leave = client.post(f"{API}/{org['id']}/leave", headers=org["auth"])
    assert leave.status_code == 409 and leave.json()["error"]["code"] == "last_org_admin"

    dept = client.post(f"{API}/{org['id']}/departments", headers=org["auth"], json={"name": "Ops"}).json()
    updated = client.patch(
        f"{API}/{org['id']}/members/{member['member_id']}",
        headers=org["auth"],
        json={"role": "ADMIN", "department_id": dept["id"]},
    )
    assert updated.status_code == 200
    assert updated.json()["role"] == "ADMIN" and updated.json()["department"] == "Ops"
    cleared = client.patch(
        f"{API}/{org['id']}/members/{member['member_id']}", headers=org["auth"], json={"clear_department": True}
    )
    assert cleared.json()["department"] is None

    # With a second admin, the first can step down.
    demote = client.patch(
        f"{API}/{org['id']}/members/{admin_member['id']}", headers=org["auth"], json={"role": "MEMBER"}
    )
    assert demote.status_code == 200
    unknown = client.patch(f"{API}/{org['id']}/members/{uuid.uuid4()}", headers=member["auth"], json={"role": "ADMIN"})
    assert unknown.status_code == 404
    extra = client.patch(
        f"{API}/{org['id']}/members/{member['member_id']}", headers=member["auth"], json={"role": "ADMIN", "x": 1}
    )
    assert extra.status_code == 422


def test_removing_or_leaving_ends_contribution(client, db, org):
    a = _join(client, db, org, "a@example.com")
    b = _join(client, db, org, "b@example.com")
    for m in (a, b):
        assert (
            client.put(f"{API}/{org['id']}/contribution", headers=m["auth"], json={"contribute": True}).status_code
            == 200
        )

    assert client.delete(f"{API}/{org['id']}/members/{a['member_id']}", headers=org["auth"]).status_code == 204
    assert client.post(f"{API}/{org['id']}/leave", headers=b["auth"]).status_code == 204
    active = db.scalars(
        select(ConsentRecord).where(
            ConsentRecord.consent_type == ConsentType.ORGANIZATION_AGGREGATE, ConsentRecord.withdrawn_at.is_(None)
        )
    ).all()
    assert active == []
    assert client.get(f"{API}/{org['id']}", headers=b["auth"]).status_code == 404
    me = client.get("/api/v1/users/me", headers=b["auth"]).json()
    assert me["environments"] == ["PERSONAL"] and me["memberships"] == []


def test_sole_member_cannot_leave(client, org):
    response = client.post(f"{API}/{org['id']}/leave", headers=org["auth"])
    assert response.status_code == 409 and response.json()["error"]["code"] == "last_org_member"


# --- departments ---------------------------------------------------------------------------------


def test_department_crud(client, db, org):
    created = client.post(f"{API}/{org['id']}/departments", headers=org["auth"], json={"name": " Sales "})
    assert created.status_code == 201 and created.json()["name"] == "Sales"
    dup = client.post(f"{API}/{org['id']}/departments", headers=org["auth"], json={"name": "sales"})
    assert dup.status_code == 409
    blank = client.post(f"{API}/{org['id']}/departments", headers=org["auth"], json={"name": "   "})
    assert blank.status_code == 422

    member = _join(client, db, org, "rep@example.com", department_id=created.json()["id"])
    listed = client.get(f"{API}/{org['id']}/departments", headers=org["auth"]).json()
    assert listed == [{"id": created.json()["id"], "name": "Sales", "member_count": 1}]

    renamed = client.patch(
        f"{API}/{org['id']}/departments/{created.json()['id']}", headers=org["auth"], json={"name": "Field sales"}
    )
    assert renamed.json() == {"id": created.json()["id"], "name": "Field sales", "member_count": 1}

    assert (
        client.delete(f"{API}/{org['id']}/departments/{created.json()['id']}", headers=org["auth"]).status_code == 204
    )
    db.expire_all()
    assert db.get(OrganizationMember, uuid.UUID(member["member_id"])).department_id is None
    assert client.get(f"{API}/{org['id']}/departments", headers=org["auth"]).json() == []


# --- contribution consent ----------------------------------------------------------------------------


def test_contribution_is_opt_in_and_not_visible_to_admins(client, db, org):
    member = _join(client, db, org, "member@example.com")
    initial = client.get(f"{API}/{org['id']}/contribution", headers=member["auth"]).json()
    assert initial["contributing"] is False and initial["since"] is None
    assert initial["history_enabled"] is False
    assert any("at least 5" in s for s in initial["statements"])

    on = client.put(f"{API}/{org['id']}/contribution", headers=member["auth"], json={"contribute": True}).json()
    assert on["contributing"] is True and on["since"] is not None
    record = db.scalar(select(ConsentRecord).where(ConsentRecord.consent_type == ConsentType.ORGANIZATION_AGGREGATE))
    assert record.organization_id == uuid.UUID(org["id"])
    assert record.scope["statements"] == on["statements"]

    # Nothing an admin can read reveals who contributes.
    members = client.get(f"{API}/{org['id']}/members", headers=org["auth"]).json()
    assert all(
        set(m) == {"id", "user_id", "full_name", "email", "role", "status", "department", "joined_at"} for m in members
    )
    audit = db.scalars(select(AuditLog).where(AuditLog.action == "consent.granted")).all()
    org_aggregate = [a for a in audit if a.details.get("consent_type") == "ORGANIZATION_AGGREGATE"]
    assert org_aggregate and all(a.organization_id is None for a in org_aggregate)

    consents = client.get("/api/v1/users/me/consents", headers=member["auth"]).json()
    entry = next(c for c in consents if c["consent_type"] == "ORGANIZATION_AGGREGATE")
    assert entry["organization_name"] == "Acme" and entry["active"] is True

    # Idempotent, and stopping is immediate.
    client.put(f"{API}/{org['id']}/contribution", headers=member["auth"], json={"contribute": True})
    assert (
        len(
            db.scalars(
                select(ConsentRecord).where(
                    ConsentRecord.withdrawn_at.is_(None),
                    ConsentRecord.consent_type == ConsentType.ORGANIZATION_AGGREGATE,
                )
            ).all()
        )
        == 1
    )
    off = client.put(f"{API}/{org['id']}/contribution", headers=member["auth"], json={"contribute": False}).json()
    assert off["contributing"] is False
    # Withdrawing from settings is not possible for this consent type: it is managed per organisation.
    bad = client.post("/api/v1/users/me/consents/ORGANIZATION_AGGREGATE/withdraw", headers=member["auth"])
    assert bad.status_code in (404, 405, 422)


# --- statistics ------------------------------------------------------------------------------------


def _member(db, org_id: str, email: str, *, department_id=None) -> User:
    user = User(email=email, full_name=email.split("@")[0], role=UserRole.PERSONAL_USER, hashed_password=None)
    db.add(user)
    db.flush()
    db.add(
        OrganizationMember(
            organization_id=uuid.UUID(org_id), user_id=user.id, role=OrgMemberRole.MEMBER, department_id=department_id
        )
    )
    db.flush()
    return user


def _contribute(db, user: User, org_id: str, *, since: datetime) -> ConsentRecord:
    record = ConsentRecord(
        consent_type=ConsentType.ORGANIZATION_AGGREGATE,
        user_id=user.id,
        organization_id=uuid.UUID(org_id),
        policy_version=get_settings().policy_version,
        scope={},
        granted_at=since,
    )
    db.add(record)
    db.flush()
    return record


def _session(db, user: User, heart_rate: float, *, days_ago: float, rmssd: float | None = None):
    session = make_synthetic_session(
        db,
        user.id,
        started_at=datetime.now(UTC) - timedelta(days=days_ago),
        heart_rate=heart_rate,
        hr_status=ValueStatus.ESTIMATED,
    )
    if rmssd is not None:
        db.add(
            PhysiologicalMeasurement(
                session_id=session.id,
                metric_type=MetricType.PRV_RMSSD,
                value=rmssd,
                unit="ms",
                value_status=ValueStatus.EXPERIMENTAL,
                signal_source=SignalSource.CAMERA_RPPG,
                algorithm="POS",
            )
        )
        db.flush()
    return session


def _stats(client, org, days: int = 90) -> dict:
    response = client.get(f"{API}/{org['id']}/statistics", params={"days": days}, headers=org["auth"])
    assert response.status_code == 200, response.text
    return response.json()


def test_band():
    assert [band(n) for n in (0, 4, 5, 9, 10, 19, 20, 999, 10000)] == [
        None,
        None,
        "5–9",
        "5–9",
        "10–19",
        "10–19",
        "20–49",
        "500–999",
        "10000+",
    ]


def test_statistics_are_suppressed_below_the_minimum_group(client, db, org):
    since = datetime.now(UTC) - timedelta(days=30)
    for i in range(MIN_GROUP - 1):
        user = _member(db, org["id"], f"m{i}@example.com")
        _contribute(db, user, org["id"], since=since)
        _session(db, user, 60 + i, days_ago=2)
    stats = _stats(client, org)
    assert stats["minimum_group_size"] == MIN_GROUP
    assert stats["active_members"] == MIN_GROUP  # admin + 4
    assert stats["overall"]["suppressed"] is True
    assert stats["overall"]["heart_rate_bpm"] is None and stats["overall"]["contributors_band"] is None
    assert stats["contributors_band"] is None and stats["sessions_band"] is None
    assert stats["weekly_heart_rate"] == []


def test_statistics_use_per_person_medians_from_consenting_members_only(client, db, org):
    since = datetime.now(UTC) - timedelta(days=20)
    contributors = []
    for i, hr in enumerate((60.0, 65.0, 70.0, 75.0, 80.0)):
        user = _member(db, org["id"], f"c{i}@example.com")
        _contribute(db, user, org["id"], since=since)
        _session(db, user, hr, days_ago=3, rmssd=40.0 + i if i < 4 else None)
        contributors.append(user)
    # One person with many sessions still counts once.
    for _ in range(10):
        _session(db, contributors[4], 80.0, days_ago=1)
    # Sessions before consent, from a non-contributor, failed or unavailable values are excluded.
    _session(db, contributors[0], 200.0, days_ago=25)
    bystander = _member(db, org["id"], "bystander@example.com")
    _session(db, bystander, 150.0, days_ago=2)
    withdrawn = _member(db, org["id"], "withdrawn@example.com")
    _contribute(db, withdrawn, org["id"], since=since).withdrawn_at = datetime.now(UTC)
    _session(db, withdrawn, 150.0, days_ago=2)
    make_synthetic_session(db, contributors[1].id, heart_rate=None, hr_status=ValueStatus.UNAVAILABLE)

    stats = _stats(client, org)
    overall = stats["overall"]
    assert overall["suppressed"] is False
    assert overall["heart_rate_bpm"] == {"median": 70.0, "p25": 65.0, "p75": 75.0, "contributors_band": "5–9"}
    assert overall["contributors_band"] == "5–9"
    # Only four people have an RMSSD value: suppressed on its own.
    assert overall["rmssd_ms"] is None
    assert overall["breathing_per_min"] is None
    assert stats["contributors_band"] == "5–9" and stats["sessions_band"] == "10–19"
    assert any("not ECG" in n for n in stats["notes"])
    assert any("must not be used" in n for n in stats["notes"])
    reported = [w for w in stats["weekly_heart_rate"] if not w["suppressed"]]
    assert reported and all(w["median"] is not None for w in reported)

    # Stopping takes effect immediately.
    db.scalar(select(ConsentRecord).where(ConsentRecord.user_id == contributors[0].id)).withdrawn_at = datetime.now(UTC)
    db.flush()
    assert _stats(client, org)["overall"]["suppressed"] is True


def test_department_breakdown_suppresses_small_departments(client, db, org):
    big = Department(organization_id=uuid.UUID(org["id"]), name="Operations")
    small = Department(organization_id=uuid.UUID(org["id"]), name="Legal")
    db.add_all([big, small])
    db.flush()
    since = datetime.now(UTC) - timedelta(days=10)
    for i in range(6):
        user = _member(db, org["id"], f"ops{i}@example.com", department_id=big.id)
        _contribute(db, user, org["id"], since=since)
        _session(db, user, 70.0 + i, days_ago=2)
    for i in range(2):
        user = _member(db, org["id"], f"legal{i}@example.com", department_id=small.id)
        _contribute(db, user, org["id"], since=since)
        _session(db, user, 90.0, days_ago=2)

    stats = _stats(client, org, days=30)
    groups = {g["label"]: g for g in stats["departments"]}
    assert set(groups) == {"Operations", "Legal", "No department"}
    assert groups["Operations"]["suppressed"] is False
    assert groups["Operations"]["heart_rate_bpm"]["contributors_band"] == "5–9"
    assert groups["Legal"] == {
        "label": "Legal",
        "contributors_band": None,
        "suppressed": True,
        "heart_rate_bpm": None,
        "rmssd_ms": None,
        "breathing_per_min": None,
    }
    assert groups["No department"]["suppressed"] is True
    assert stats["overall"]["heart_rate_bpm"]["median"] == 73.5  # 70 to 75 (six people) and 90 (two)


def test_statistics_days_are_restricted_and_members_can_view(client, db, org):
    member = _join(client, db, org, "member@example.com")
    assert client.get(f"{API}/{org['id']}/statistics", params={"days": 7}, headers=org["auth"]).status_code == 422
    assert client.get(f"{API}/{org['id']}/statistics", headers=member["auth"]).status_code == 200


# --- API keys ----------------------------------------------------------------------------------------


def _with_api_access(db, org_id: str) -> None:
    """API access follows the plan (phase 9): give the organisation a contract plan that includes it."""
    from app.services.billing import assign_manual_subscription

    admin = db.scalar(select(User).where(User.role == UserRole.ENTERPRISE_ADMIN).limit(1))
    assign_manual_subscription(
        db, admin, uuid.UUID(org_id), plan_code="TEAM", seats=20, current_period_end=None, request=None
    )


def test_api_key_lifecycle(client, db, org):
    _with_api_access(db, org["id"])
    created = client.post(
        f"{API}/{org['id']}/api-keys", headers=org["auth"], json={"name": "BI dashboard", "expires_in_days": 30}
    )
    assert created.status_code == 201, created.text
    body = created.json()
    key = body["key"]
    assert key.startswith(f"bvp_{body['prefix']}_") and body["scopes"] == ["statistics:read"]
    stored = db.get(ApiKey, uuid.UUID(body["id"]))
    assert stored.key_hash == hashlib.sha256(key.encode()).hexdigest()
    assert key not in str(db.execute(text("SELECT * FROM api_keys")).all())

    listed = client.get(f"{API}/{org['id']}/api-keys", headers=org["auth"]).json()
    assert len(listed) == 1 and "key" not in listed[0]

    ok = client.get("/api/v1/org-api/statistics", headers={"X-API-Key": key})
    assert ok.status_code == 200 and ok.json()["organization_name"] == "Acme"
    db.expire_all()
    assert db.get(ApiKey, uuid.UUID(body["id"])).last_used_at is not None

    for headers, params in (
        ({}, {}),
        ({"X-API-Key": key + "x"}, {}),
        ({"X-API-Key": "bvp_unknown_secret"}, {}),
        ({"X-API-Key": "not-a-key"}, {}),
        ({}, {"api_key": key}),
        ({"Authorization": f"Bearer {key}"}, {}),
    ):
        response = client.get("/api/v1/org-api/statistics", headers=headers, params=params)
        assert response.status_code == 401, (headers, params)
        assert response.json()["error"]["code"] == "invalid_api_key"

    # The key reads statistics only; it is not a user session.
    assert client.get(f"{API}/{org['id']}/members", headers={"X-API-Key": key}).status_code == 401

    revoked = client.delete(f"{API}/{org['id']}/api-keys/{body['id']}", headers=org["auth"])
    assert revoked.status_code == 200 and revoked.json()["revoked_at"] is not None
    assert client.get("/api/v1/org-api/statistics", headers={"X-API-Key": key}).status_code == 401


def test_expired_api_key_and_tenant_scoping(client, db, org):
    _with_api_access(db, org["id"])
    key = client.post(f"{API}/{org['id']}/api-keys", headers=org["auth"], json={"name": "k"}).json()
    other = register(client, "admin@other.example.com", account_type="ENTERPRISE", organization_name="Other")
    other_org = other["user"]["memberships"][0]["organization_id"]
    _with_api_access(db, other_org)
    other_key = client.post(f"{API}/{other_org}/api-keys", headers=bearer(other), json={"name": "k"}).json()
    assert (
        client.get("/api/v1/org-api/statistics", headers={"X-API-Key": other_key["key"]}).json()["organization_name"]
        == "Other"
    )
    # An admin of another tenant cannot touch this tenant's keys.
    assert client.delete(f"{API}/{org['id']}/api-keys/{key['id']}", headers=bearer(other)).status_code == 404
    assert client.delete(f"{API}/{other_org}/api-keys/{key['id']}", headers=bearer(other)).status_code == 404

    db.get(ApiKey, uuid.UUID(key["id"])).expires_at = datetime.now(UTC) - timedelta(seconds=1)
    db.flush()
    assert client.get("/api/v1/org-api/statistics", headers={"X-API-Key": key["key"]}).status_code == 401


def test_api_key_scopes_are_validated(client, org):
    bad = client.post(
        f"{API}/{org['id']}/api-keys", headers=org["auth"], json={"name": "k", "scopes": ["members:read"]}
    )
    assert bad.status_code == 422
    empty = client.post(f"{API}/{org['id']}/api-keys", headers=org["auth"], json={"name": "k", "scopes": []})
    assert empty.status_code == 422
