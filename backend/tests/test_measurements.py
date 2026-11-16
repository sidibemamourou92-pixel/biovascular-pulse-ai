"""Measurement history API. Values are SYNTHETIC test fixtures only."""

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy.exc import IntegrityError

from app.models.enums import MetricType, SessionStatus, SignalSource, ValueStatus
from app.models.measurement import PhysiologicalMeasurement
from tests.conftest import bearer, make_synthetic_session, register


@pytest.fixture
def user(client):
    body = register(client, "metrics@example.com")
    return body, uuid.UUID(body["user"]["id"])


def test_empty_history(client, user):
    body, _ = user
    listing = client.get("/api/v1/measurements", headers=bearer(body)).json()
    assert listing == {"items": [], "total": 0, "limit": 20, "offset": 0}
    summary = client.get("/api/v1/measurements/summary", headers=bearer(body)).json()
    assert summary["total_sessions"] == 0
    assert summary["latest_session"] is None
    assert summary["heart_rate_daily"] == []


def test_summary_aggregates_only_valid_heart_rate_values(client, db, user):
    body, user_id = user
    now = datetime.now(UTC).replace(hour=12, minute=0, second=0, microsecond=0)
    day1, day2 = now - timedelta(days=2), now - timedelta(days=1)
    make_synthetic_session(db, user_id, started_at=day1, heart_rate=60.0)
    make_synthetic_session(db, user_id, started_at=day1 + timedelta(hours=1), heart_rate=70.0)
    make_synthetic_session(db, user_id, started_at=day2, heart_rate=None, hr_status=ValueStatus.UNAVAILABLE)
    make_synthetic_session(db, user_id, started_at=day2 + timedelta(hours=1), status=SessionStatus.FAILED)

    summary = client.get("/api/v1/measurements/summary", headers=bearer(body)).json()
    assert summary["total_sessions"] == 4
    assert summary["completed_sessions"] == 3
    assert summary["failed_sessions"] == 1
    # Unavailable values and failed sessions never contribute numbers.
    assert len(summary["heart_rate_daily"]) == 1
    point = summary["heart_rate_daily"][0]
    assert (point["mean"], point["min"], point["max"], point["sessions"]) == (65.0, 60.0, 70.0, 2)
    latest = summary["latest_session"]
    assert latest["status"] == "FAILED"
    assert latest["failure_reason"] == "Insufficient signal quality"
    assert latest["measurements"] == []


def test_list_pagination_and_range_filter(client, db, user):
    body, user_id = user
    base = datetime.now(UTC) - timedelta(days=10)
    for i in range(5):
        make_synthetic_session(db, user_id, started_at=base + timedelta(days=i), heart_rate=60 + i)
    page = client.get("/api/v1/measurements?limit=2&offset=0", headers=bearer(body)).json()
    assert page["total"] == 5 and len(page["items"]) == 2
    assert page["items"][0]["heart_rate"]["value"] == 64  # newest first
    assert page["items"][0]["heart_rate"]["signal_source"] == "CAMERA_RPPG"

    start = (base + timedelta(days=2, hours=-1)).isoformat()
    ranged = client.get("/api/v1/measurements", params={"start": start}, headers=bearer(body)).json()
    assert ranged["total"] == 3


def test_invalid_ranges_are_rejected(client, user):
    body, _ = user
    now = datetime.now(UTC)
    inverted = client.get(
        "/api/v1/measurements",
        params={"start": now.isoformat(), "end": (now - timedelta(days=1)).isoformat()},
        headers=bearer(body),
    )
    assert inverted.status_code == 422 and inverted.json()["error"]["code"] == "invalid_range"
    too_long = client.get(
        "/api/v1/measurements/summary",
        params={"start": (now - timedelta(days=400)).isoformat(), "end": now.isoformat()},
        headers=bearer(body),
    )
    assert too_long.status_code == 422


def test_session_detail_and_deletion(client, db, user):
    body, user_id = user
    session = make_synthetic_session(db, user_id)
    detail = client.get(f"/api/v1/measurements/{session.id}", headers=bearer(body)).json()
    assert detail["algorithm"] == "POS"
    assert detail["quality"]["quality_class"] == "GOOD"
    assert client.delete(f"/api/v1/measurements/{session.id}", headers=bearer(body)).status_code == 204
    assert client.get(f"/api/v1/measurements/{session.id}", headers=bearer(body)).status_code == 404


def test_delete_entire_history(client, db, user):
    body, user_id = user
    for _ in range(3):
        make_synthetic_session(db, user_id)
    assert client.delete("/api/v1/measurements", headers=bearer(body)).json() == {"deleted": 3}
    assert client.get("/api/v1/measurements", headers=bearer(body)).json()["total"] == 0


def test_database_rejects_fabricated_unavailable_values(db, client, user):
    """An UNAVAILABLE metric must not carry a number (and vice versa)."""
    _, user_id = user
    session = make_synthetic_session(db, user_id)
    db.add(
        PhysiologicalMeasurement(
            session_id=session.id,
            metric_type=MetricType.RESPIRATORY_RATE,
            value=14.0,
            unit="br/min",
            value_status=ValueStatus.UNAVAILABLE,
            signal_source=SignalSource.CAMERA_RPPG,
            algorithm="POS",
        )
    )
    with pytest.raises(IntegrityError):
        db.flush()
    db.rollback()


def test_database_rejects_missing_value_for_measured_status(db, client, user):
    _, user_id = user
    session = make_synthetic_session(db, user_id)
    db.add(
        PhysiologicalMeasurement(
            session_id=session.id,
            metric_type=MetricType.PRV_RMSSD,
            value=None,
            unit="ms",
            value_status=ValueStatus.EXPERIMENTAL,
            signal_source=SignalSource.CAMERA_RPPG,
            algorithm="POS",
        )
    )
    with pytest.raises(IntegrityError):
        db.flush()
    db.rollback()
