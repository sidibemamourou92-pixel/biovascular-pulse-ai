"""Branded PDF reports. Physiological values are SYNTHETIC fixtures for software testing only."""

from __future__ import annotations

import hashlib
import io
import uuid
from datetime import UTC, datetime, timedelta

import pytest
from pypdf import PdfReader
from sqlalchemy import select

from app.models.billing import Subscription, SubscriptionPlan
from app.models.enums import MetricType, SignalSource, SubscriptionStatus, ValueStatus
from app.models.measurement import PhysiologicalMeasurement
from app.models.misc import AuditLog, GeneratedReport
from app.models.user import User
from app.services.billing import assign_manual_subscription
from tests.conftest import bearer, make_synthetic_session, register
from tests.test_measurement_save import save_payload
from tests.test_participants import accept, create, token_of


def pdf_text(content: bytes) -> str:
    reader = PdfReader(io.BytesIO(content))
    return "\n".join(page.extract_text() for page in reader.pages)


def give_plan(db, user_email: str, code: str) -> None:
    user = db.scalar(select(User).where(User.email == user_email))
    plan = db.scalar(select(SubscriptionPlan).where(SubscriptionPlan.code == code))
    db.add(
        Subscription(
            user_id=user.id,
            plan_id=plan.id,
            status=SubscriptionStatus.ACTIVE,
            provider="stripe",
            provider_subscription_id=f"sub_{uuid.uuid4().hex[:8]}",
        )
    )
    db.flush()


def add_rmssd(db, session, value: float) -> None:
    db.add(
        PhysiologicalMeasurement(
            session_id=session.id,
            metric_type=MetricType.PRV_RMSSD,
            value=value,
            unit="ms",
            value_status=ValueStatus.EXPERIMENTAL,
            signal_source=SignalSource.CAMERA_RPPG,
            algorithm="POS",
        )
    )
    db.flush()


def test_personal_report_requires_a_plan_with_pdf_reports(client, db):
    auth = bearer(register(client, "ada@example.com"))
    refused = client.get("/api/v1/reports/me.pdf", headers=auth)
    assert refused.status_code == 403 and refused.json()["error"]["code"] == "plan_upgrade_required"
    assert "printable report" in refused.json()["error"]["message"]
    assert client.get("/api/v1/reports/me.pdf", headers=auth, params={"days": 7}).status_code == 422


def test_personal_report_content(client, db):
    body = register(client, "ada@example.com", full_name="Ada Lovelace")
    auth = bearer(body)
    give_plan(db, "ada@example.com", "PERSONAL")
    user_id = uuid.UUID(body["user"]["id"])
    now = datetime.now(UTC)
    for days_ago, bpm in ((1, 64.0), (2, 70.0), (3, 76.0)):
        s = make_synthetic_session(
            db, user_id, started_at=now - timedelta(days=days_ago), heart_rate=bpm, hr_status=ValueStatus.ESTIMATED
        )
        if days_ago == 1:
            add_rmssd(db, s, 42.0)
    from app.models.enums import SessionStatus

    failed = make_synthetic_session(db, user_id, started_at=now - timedelta(hours=5), status=SessionStatus.FAILED)
    failed.failure_reason = "excessive_motion"
    db.flush()
    make_synthetic_session(db, user_id, started_at=now - timedelta(days=200), heart_rate=99.0)  # outside 90 days

    response = client.get("/api/v1/reports/me.pdf", headers=auth)
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    assert response.headers["cache-control"] == "no-store"
    assert response.headers["content-disposition"].startswith('attachment; filename="measurement-report-')
    content = response.content
    assert content.startswith(b"%PDF")
    text = pdf_text(content)
    for expected in (
        "Measurement report",
        "Ada Lovelace",
        "Estimated",
        "Experimental",
        "Unavailable",
        "Too much movement",
        "not ECG heart-rate variability",
        "Not a medical device",
        "Page 1 of",
        "70 bpm",  # median of 64, 70, 76
        "64–76",
    ):
        assert expected in text, expected
    assert "99" not in text.split("Sessions")[-1]  # the 200-day-old session is outside the period

    record = db.scalar(select(GeneratedReport).where(GeneratedReport.user_id == user_id))
    assert record.storage_key is None and record.file_size_bytes == len(content)
    assert record.checksum_sha256 == hashlib.sha256(content).hexdigest()
    assert record.parameters == {"days": 90, "sessions": 4}
    assert db.scalar(select(AuditLog).where(AuditLog.action == "report.generated")) is not None


def test_empty_personal_report_says_so(client, db):
    auth = bearer(register(client, "new@example.com"))
    give_plan(db, "new@example.com", "PREMIUM")
    text = pdf_text(client.get("/api/v1/reports/me.pdf", headers=auth, params={"days": 30}).content)
    assert "No sessions in this period." in text and "Unavailable" in text


@pytest.fixture
def pro(client, db):
    auth = bearer(register(client, "pro@example.com", account_type="PROFESSIONAL", full_name="Dr. Ada Example"))
    give_plan(db, "pro@example.com", "PROFESSIONAL")
    return auth


def test_participant_report_requires_consent_and_hides_the_name_by_default(client, db, pro):
    created = create(client, pro, display_name="Jane Roe")
    pid = created["participant"]["id"]
    code = created["participant"]["pseudonymous_code"]
    refused = client.get(f"/api/v1/reports/participants/{pid}.pdf", headers=pro)
    assert refused.status_code == 403 and refused.json()["error"]["code"] == "participant_consent_required"

    assert accept(client, token_of(created)).status_code == 200
    saved = client.post("/api/v1/measurements", headers=pro, json=save_payload(participant_id=pid))
    assert saved.status_code == 201, saved.text

    default = pdf_text(client.get(f"/api/v1/reports/participants/{pid}.pdf", headers=pro).content)
    assert code in default and "Jane Roe" not in default
    assert "prepared by Dr. Ada Example" in default and "participant's consent given on" in default
    named = pdf_text(
        client.get(f"/api/v1/reports/participants/{pid}.pdf", headers=pro, params={"include_name": True}).content
    )
    assert "Jane Roe" in named

    other = bearer(register(client, "pro2@example.com", account_type="PROFESSIONAL"))
    assert client.get(f"/api/v1/reports/participants/{pid}.pdf", headers=other).status_code == 404


def test_organization_report_is_plan_gated_and_contains_no_individuals(client, db):
    from tests.test_enterprise import _contribute, _member, _session

    body = register(client, "admin@acme.example.com", account_type="ENTERPRISE", organization_name="Acme")
    auth, org_id = bearer(body), body["user"]["memberships"][0]["organization_id"]
    refused = client.get(f"/api/v1/reports/organizations/{org_id}/statistics.pdf", headers=auth)
    assert refused.status_code == 403 and refused.json()["error"]["code"] == "plan_upgrade_required"

    admin = db.scalar(select(User).where(User.email == "admin@acme.example.com"))
    assign_manual_subscription(
        db, admin, uuid.UUID(org_id), plan_code="TEAM", seats=20, current_period_end=None, request=None
    )
    small = pdf_text(client.get(f"/api/v1/reports/organizations/{org_id}/statistics.pdf", headers=auth).content)
    assert "Anonymised statistics" in small and "Not enough contributors yet" in small

    since = datetime.now(UTC) - timedelta(days=20)
    for i, hr in enumerate((60.0, 65.0, 70.0, 75.0, 80.0)):
        member = _member(db, org_id, f"person{i}@example.com")
        member.full_name = f"Distinctive Name {i}"
        _contribute(db, member, org_id, since=since)
        _session(db, member, hr, days_ago=3)
        _session(db, member, hr, days_ago=10)
    db.flush()
    response = client.get(f"/api/v1/reports/organizations/{org_id}/statistics.pdf", headers=auth, params={"days": 30})
    text = pdf_text(response.content)
    assert "70 (65–75)" in text and "5–9" in text
    assert "Distinctive Name" not in text and "person0@example.com" not in text
    assert "must not be used" in text
    record = db.scalar(select(GeneratedReport).where(GeneratedReport.organization_id == uuid.UUID(org_id)))
    assert record.report_type.value == "ORGANIZATION_AGGREGATE"

    outsider = bearer(register(client, "x@example.com"))
    assert client.get(f"/api/v1/reports/organizations/{org_id}/statistics.pdf", headers=outsider).status_code == 404
