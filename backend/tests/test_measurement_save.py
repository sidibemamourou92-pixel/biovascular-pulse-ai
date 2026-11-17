"""Saving browser-processed sessions, storage consent and its withdrawal.

All values are SYNTHETIC software-test data, never real measurements.
"""

import copy
import json
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select

from app.models.enums import ConsentType, MetricType, ValueStatus
from app.models.measurement import MeasurementSession, PhysiologicalMeasurement, SignalQualityRecord
from app.models.misc import AuditLog
from app.models.professional import ConsentRecord
from tests.conftest import bearer, register

URL = "/api/v1/measurements"


def save_payload(**overrides) -> dict:
    ended = datetime.now(UTC) - timedelta(seconds=5)
    started = ended - timedelta(seconds=31)
    body = {
        "consent": True,
        "started_at": started.isoformat(),
        "ended_at": ended.isoformat(),
        "duration_seconds": 30.0,
        "mean_frame_rate": 30.1,
        "algorithm": "POS",
        "algorithm_version": "0.5.0",
        "heart_rate": {
            "status": "ok",
            "heart_rate_bpm": 71.86,
            "failure_reason": None,
            "confidence": 0.87,
            "snr_db": 7.4,
            "coverage": 0.95,
            "stability": 1.0,
            "peak_heart_rate_bpm": 72.1,
            "peak_agreement": True,
            "beats": 35,
        },
        "quality_windows": [
            {
                "start_s": float(i),
                "end_s": i + 9.97,
                "status": "valid",
                "snr_db": 7.0 + i / 10,
                "heart_rate_bpm": 71.9,
                "motion_fraction": 0.0,
            }
            for i in range(20)
        ]
        + [
            {
                "start_s": 20.0,
                "end_s": 29.97,
                "status": "motion",
                "snr_db": 2.0,
                "heart_rate_bpm": 80.0,
                "motion_fraction": 0.3,
            }
        ],
        "parameters": {"fs": 30, "band_hz": [0.7, 4.0], "window_s": 10, "step_s": 1, "min_window_snr_db": 1.5},
    }
    body.update(overrides)
    return body


def failed_payload(**overrides) -> dict:
    body = save_payload(**overrides)
    body["heart_rate"] = {
        "status": "failed",
        "heart_rate_bpm": None,
        "failure_reason": "low_signal_quality",
        "confidence": 0.0,
        "snr_db": None,
        "coverage": 0.1,
        "stability": None,
        "peak_heart_rate_bpm": None,
        "peak_agreement": None,
        "beats": 0,
    }
    return body


@pytest.fixture
def user(client):
    tokens = register(client, "saver@example.com")
    return tokens, bearer(tokens)


def storage_consents(db, user_id):
    return db.scalars(
        select(ConsentRecord).where(
            ConsentRecord.user_id == user_id, ConsentRecord.consent_type == ConsentType.CLOUD_MEASUREMENT_STORAGE
        )
    ).all()


def user_id(client, auth):
    return client.get("/api/v1/users/me", headers=auth).json()["id"]


def test_requires_authentication(client):
    assert client.post(URL, json=save_payload()).status_code == 401


def test_requires_storage_consent(client, user, db):
    _, auth = user
    response = client.post(URL, headers=auth, json=save_payload(consent=False))
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "consent_required"
    assert db.scalars(select(MeasurementSession)).all() == []


def test_saves_an_accepted_estimate_as_estimated(client, user, db):
    _, auth = user
    response = client.post(URL, headers=auth, json=save_payload())
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["status"] == "COMPLETED"
    assert body["processing_mode"] == "BROWSER"
    assert body["algorithm"] == "POS" and body["algorithm_version"] == "0.5.0"
    assert body["heart_rate"] == {
        "metric_type": "HEART_RATE",
        "value": 71.9,
        "unit": "bpm",
        "value_status": "ESTIMATED",
        "signal_source": "CAMERA_RPPG",
        "confidence": 0.87,
        "algorithm": "POS",
    }
    assert body["quality_class"] == "GOOD"
    assert body["quality"]["snr_db"] == 7.4
    assert body["quality"]["motion_score"] == pytest.approx(1 - 0.3 / 21, abs=1e-4)
    assert len(body["quality_windows"]) == 21
    assert body["quality_windows"][-1]["quality_class"] == "POOR"
    assert body["quality_windows"][0]["quality_class"] == "GOOD"

    uid = user_id(client, auth)
    consents = storage_consents(db, uid)
    assert len(consents) == 1 and consents[0].withdrawn_at is None
    actions = db.scalars(select(AuditLog.action).where(AuditLog.actor_user_id == uid)).all()
    assert "consent.granted" in actions and "measurements.saved" in actions

    listed = client.get(URL, headers=auth).json()
    assert listed["total"] == 1 and listed["items"][0]["heart_rate"]["value"] == 71.9
    summary = client.get(f"{URL}/summary", headers=auth).json()
    assert summary["completed_sessions"] == 1
    assert summary["heart_rate_daily"][0]["mean"] == 71.9


def test_existing_consent_is_reused(client, user, db):
    _, auth = user
    assert client.post(URL, headers=auth, json=save_payload()).status_code == 201
    assert client.post(URL, headers=auth, json=save_payload(consent=False)).status_code == 201
    assert len(storage_consents(db, user_id(client, auth))) == 1


def test_saves_a_failed_estimate_without_a_value(client, user, db):
    _, auth = user
    response = client.post(URL, headers=auth, json=failed_payload())
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["status"] == "FAILED"
    assert body["failure_reason"] == "low_signal_quality"
    assert body["heart_rate"]["value"] is None
    assert body["heart_rate"]["value_status"] == "UNAVAILABLE"
    assert body["quality_class"] == "POOR"
    stored = db.scalar(select(PhysiologicalMeasurement))
    assert stored.metric_type == MetricType.HEART_RATE and stored.value is None
    assert stored.value_status == ValueStatus.UNAVAILABLE
    summary = client.get(f"{URL}/summary", headers=auth).json()
    assert summary["failed_sessions"] == 1 and summary["heart_rate_daily"] == []


def test_no_signal_failure_is_unusable(client, user):
    _, auth = user
    body = failed_payload()
    body["heart_rate"]["failure_reason"] = "no_signal"
    assert client.post(URL, headers=auth, json=body).json()["quality_class"] == "UNUSABLE"


def mutate(path: str, value):
    def apply(body: dict) -> dict:
        body = copy.deepcopy(body)
        target = body
        keys = path.split(".")
        for key in keys[:-1]:
            target = target[int(key)] if key.isdigit() else target[key]
        target[keys[-1]] = value
        return body

    return apply


@pytest.mark.parametrize(
    "change",
    [
        mutate("heart_rate.heart_rate_bpm", None),  # ok without a value
        mutate("heart_rate.failure_reason", "no_signal"),  # ok with a failure reason
        mutate("heart_rate.heart_rate_bpm", 300.0),
        mutate("heart_rate.heart_rate_bpm", 20.0),
        mutate("heart_rate.confidence", 1.5),
        mutate("heart_rate.status", "great"),
        mutate("algorithm", "MAGIC"),
        mutate("algorithm_version", "latest"),
        mutate("duration_seconds", 0),
        mutate("duration_seconds", 120.0),  # longer than the recorded span
        mutate("started_at", "2026-01-01T10:00:00"),  # no time zone
        mutate("ended_at", (datetime.now(UTC) + timedelta(hours=1)).isoformat()),
        mutate("started_at", (datetime.now(UTC) - timedelta(days=3)).isoformat()),
        mutate("quality_windows.0.end_s", 0.0),
        mutate("quality_windows.0.status", "excellent"),
        mutate("parameters.band_hz", [4.0, 0.7]),
        mutate("frames", ["base64-image-data"]),  # unknown fields are rejected
        mutate("heart_rate.value_status", "MEASURED"),  # the client cannot choose the label
    ],
)
def test_rejects_invalid_or_inconsistent_payloads(client, user, change, db):
    _, auth = user
    response = client.post(URL, headers=auth, json=change(save_payload()))
    assert response.status_code == 422, response.text
    assert db.scalars(select(MeasurementSession)).all() == []


def test_failed_estimate_cannot_carry_a_value(client, user):
    _, auth = user
    body = failed_payload()
    body["heart_rate"]["heart_rate_bpm"] = 70.0
    assert client.post(URL, headers=auth, json=body).status_code == 422


def test_low_confidence_value_is_refused(client, user):
    _, auth = user
    body = save_payload()
    body["heart_rate"]["confidence"] = 0.3
    response = client.post(URL, headers=auth, json=body)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "confidence_too_low"


def test_windows_beyond_the_session_are_refused(client, user):
    _, auth = user
    body = save_payload()
    body["quality_windows"].append(
        {"start_s": 50.0, "end_s": 60.0, "status": "valid", "snr_db": 5.0, "heart_rate_bpm": 70.0, "motion_fraction": 0}
    )
    assert client.post(URL, headers=auth, json=body).json()["error"]["code"] == "invalid_windows"


def test_non_finite_values_are_rejected(client, user):
    _, auth = user
    raw = json.dumps(save_payload()).replace('"snr_db": 7.4', '"snr_db": NaN')
    response = client.post(URL, headers={**auth, "Content-Type": "application/json"}, content=raw)
    assert response.status_code == 422


def test_free_plan_monthly_limit(client, user, db):
    _, auth = user
    for _ in range(10):
        assert client.post(URL, headers=auth, json=save_payload()).status_code == 201
    response = client.post(URL, headers=auth, json=save_payload())
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "plan_limit_reached"
    assert len(db.scalars(select(MeasurementSession)).all()) == 10


def test_saved_sessions_are_private(client, user):
    _, auth = user
    session_id = client.post(URL, headers=auth, json=save_payload()).json()["id"]
    other = bearer(register(client, "other-saver@example.com"))
    assert client.get(f"{URL}/{session_id}", headers=other).status_code == 404
    assert client.get(URL, headers=other).json()["total"] == 0


# --- consents ----------------------------------------------------------------


def test_lists_consents(client, user):
    _, auth = user
    consents = client.get("/api/v1/users/me/consents", headers=auth).json()
    assert [c["consent_type"] for c in consents] == ["TERMS_AND_PRIVACY"]
    client.post(URL, headers=auth, json=save_payload())
    consents = client.get("/api/v1/users/me/consents", headers=auth).json()
    storage = [c for c in consents if c["consent_type"] == "CLOUD_MEASUREMENT_STORAGE"]
    assert len(storage) == 1 and storage[0]["active"] is True and storage[0]["withdrawn_at"] is None


def test_withdrawing_storage_consent_erases_history(client, user, db):
    _, auth = user
    client.post(URL, headers=auth, json=save_payload())
    client.post(URL, headers=auth, json=failed_payload(consent=False))
    response = client.post("/api/v1/users/me/consents/CLOUD_MEASUREMENT_STORAGE/withdraw", headers=auth)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["deleted_sessions"] == 2
    storage = [c for c in body["consents"] if c["consent_type"] == "CLOUD_MEASUREMENT_STORAGE"]
    assert storage[0]["active"] is False and storage[0]["withdrawn_at"] is not None
    assert db.scalars(select(MeasurementSession)).all() == []
    assert db.scalars(select(PhysiologicalMeasurement)).all() == []
    assert db.scalars(select(SignalQualityRecord)).all() == []
    uid = user_id(client, auth)
    actions = db.scalars(select(AuditLog.action).where(AuditLog.actor_user_id == uid)).all()
    assert "consent.withdrawn" in actions and "measurements.deleted" in actions

    # Saving again needs a new, explicit consent.
    again = client.post(URL, headers=auth, json=save_payload(consent=False))
    assert again.status_code == 403 and again.json()["error"]["code"] == "consent_required"
    assert client.post(URL, headers=auth, json=save_payload()).status_code == 201
    records = storage_consents(db, uid)
    assert len(records) == 2 and sum(r.withdrawn_at is None for r in records) == 1


def test_terms_consent_cannot_be_withdrawn_here(client, user):
    _, auth = user
    response = client.post("/api/v1/users/me/consents/TERMS_AND_PRIVACY/withdraw", headers=auth)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "consent_not_withdrawable"


def test_unknown_consent_type(client, user):
    _, auth = user
    assert client.post("/api/v1/users/me/consents/EVERYTHING/withdraw", headers=auth).status_code == 422


# --- pulse-rate variability and breathing rate (EXPERIMENTAL) ------------------------

PRV_OK = {
    "status": "ok",
    "failure_reason": None,
    "mean_ibi_ms": 834.62,
    "sdnn_ms": 41.27,
    "rmssd_ms": 38.94,
    "pnn50_pct": 21.4,
    "timing_noise_ms": 1.8,
    "beats": 72,
    "intervals_accepted": 69,
    "intervals_total": 71,
    "artifact_fraction": 0.028,
}
RESP_OK = {
    "status": "ok",
    "failure_reason": None,
    "rate_per_min": 14.86,
    "am_rate_per_min": 14.9,
    "fm_rate_per_min": 14.8,
}


def metrics(body: dict) -> dict:
    return {m["metric_type"]: m for m in body["measurements"]}


def test_prv_and_breathing_are_stored_as_experimental(client, user):
    _, auth = user
    response = client.post(URL, headers=auth, json=save_payload(prv=PRV_OK, respiration=RESP_OK))
    assert response.status_code == 201, response.text
    m = metrics(response.json())
    assert m["HEART_RATE"]["value_status"] == "ESTIMATED"
    for metric, value, unit in [
        ("PRV_MEAN_IBI", 834.6, "ms"),
        ("PRV_SDNN", 41.3, "ms"),
        ("PRV_RMSSD", 38.9, "ms"),
        ("PRV_PNN50", 21.4, "%"),
        ("RESPIRATORY_RATE", 14.9, "breaths/min"),
    ]:
        assert m[metric]["value"] == value and m[metric]["unit"] == unit
        assert m[metric]["value_status"] == "EXPERIMENTAL"
        assert m[metric]["signal_source"] == "CAMERA_RPPG"
    assert "PRV_LF_HF_RATIO" not in m  # frequency-domain PRV is not computed


def test_sdnn_without_a_minute_is_unavailable(client, user):
    _, auth = user
    prv = {**PRV_OK, "sdnn_ms": None}
    m = metrics(client.post(URL, headers=auth, json=save_payload(prv=prv)).json())
    assert m["PRV_SDNN"]["value"] is None and m["PRV_SDNN"]["value_status"] == "UNAVAILABLE"
    assert m["PRV_RMSSD"]["value_status"] == "EXPERIMENTAL"


def test_failed_prv_and_breathing_are_stored_without_values(client, user, db):
    _, auth = user
    prv = {
        **{k: None for k in ("mean_ibi_ms", "sdnn_ms", "rmssd_ms", "pnn50_pct")},
        "status": "failed",
        "failure_reason": "timing_noise_too_high",
        "timing_noise_ms": 9.5,
        "beats": 70,
        "intervals_accepted": 68,
        "intervals_total": 69,
        "artifact_fraction": 0.01,
    }
    resp = {"status": "failed", "failure_reason": "no_respiratory_modulation", "rate_per_min": None}
    m = metrics(client.post(URL, headers=auth, json=save_payload(prv=prv, respiration=resp)).json())
    for metric in ("PRV_MEAN_IBI", "PRV_SDNN", "PRV_RMSSD", "PRV_PNN50", "RESPIRATORY_RATE"):
        assert m[metric]["value"] is None and m[metric]["value_status"] == "UNAVAILABLE"
    stored = db.scalars(
        select(PhysiologicalMeasurement).where(PhysiologicalMeasurement.metric_type == MetricType.PRV_RMSSD)
    ).one()
    assert stored.details["failure_reason"] == "timing_noise_too_high"


def test_dashboard_shows_latest_prv_and_breathing(client, user):
    _, auth = user
    client.post(URL, headers=auth, json=save_payload(prv=PRV_OK, respiration=RESP_OK))
    latest = client.get(f"{URL}/summary", headers=auth).json()["latest_session"]
    m = {x["metric_type"]: x for x in latest["measurements"]}
    assert m["PRV_RMSSD"]["value"] == 38.9 and m["RESPIRATORY_RATE"]["value"] == 14.9


@pytest.mark.parametrize(
    "overrides",
    [
        {"prv": {**PRV_OK, "rmssd_ms": None}},  # accepted without an index
        {"prv": {**PRV_OK, "status": "failed", "failure_reason": "too_few_beats"}},  # failed with indices
        {"prv": {**PRV_OK, "failure_reason": "too_few_beats"}},
        {"prv": {**PRV_OK, "intervals_accepted": 80}},
        {"prv": {**PRV_OK, "rmssd_ms": 900.0}},
        {"prv": {**PRV_OK, "value_status": "MEASURED"}},  # the client cannot choose a label
        {"respiration": {**RESP_OK, "rate_per_min": None}},
        {"respiration": {"status": "failed", "failure_reason": "modulations_disagree", "rate_per_min": 15.0}},
        {"respiration": {**RESP_OK, "rate_per_min": 90.0}},
        {"prv": {**PRV_OK, "failure_reason": "made_up"}},
    ],
)
def test_rejects_inconsistent_prv_or_breathing(client, user, overrides):
    _, auth = user
    assert client.post(URL, headers=auth, json=save_payload(**overrides)).status_code == 422


def test_prv_requires_an_accepted_heart_rate(client, user):
    _, auth = user
    body = failed_payload(prv=PRV_OK)
    response = client.post(URL, headers=auth, json=body)
    assert response.status_code == 422
    body = failed_payload(respiration=RESP_OK)
    assert client.post(URL, headers=auth, json=body).status_code == 422
