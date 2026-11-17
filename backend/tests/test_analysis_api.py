"""Server-side rPPG endpoint. Samples are SYNTHETIC test fixtures only."""

import json
import math

import numpy as np
import pytest
from sqlalchemy import select

from app.models.misc import AuditLog
from app.signal import extract_pulse_signals
from app.signal.synthetic import SyntheticConfig, dominant_frequency, generate
from tests.conftest import bearer, register

URL = "/api/v1/analysis/rppg"


def payload(traces, **overrides) -> dict:
    body = {
        "consent": True,
        "samples": {
            "t_ms": traces.t_ms.tolist(),
            "rgb": traces.rgb.tolist(),
            "background_rgb": traces.background.tolist(),
        },
    }
    body.update(overrides)
    return body


@pytest.fixture
def auth(client):
    return bearer(register(client, "signal@example.com"))


@pytest.fixture
def traces():
    return generate(SyntheticConfig(duration_s=20, heart_rate_bpm=66, noise_std=0.2, timestamp_jitter_ms=5, seed=9))


def test_requires_authentication(client, traces):
    assert client.post(URL, json=payload(traces)).status_code == 401


def test_requires_explicit_consent(client, auth, traces):
    response = client.post(URL, headers=auth, json=payload(traces, consent=False))
    assert response.status_code == 422
    assert "Consent" in response.json()["error"]["details"][0]["message"]


def test_extracts_every_algorithm_and_matches_the_engine(client, auth, traces, db):
    response = client.post(URL, headers=auth, json=payload(traces))
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["engine"]["name"] == "bvp-signal"
    assert set(body["results"]) == {"GREEN", "CHROM", "POS", "ICA"}
    assert body["errors"] == {}
    assert "not a medical device" in body["disclaimer"]

    direct = extract_pulse_signals(traces.t_ms, traces.rgb, background=traces.background)
    for name, r in body["results"].items():
        np.testing.assert_allclose(r["signal"], direct.results[name].signal, atol=1e-12)
        assert abs(dominant_frequency(np.asarray(r["signal"]), body["fs"]) * 60 - 66) < 2

    # Processing is audited without any signal data; nothing else is persisted.
    entry = db.scalar(select(AuditLog).where(AuditLog.action == "analysis.rppg_processed"))
    assert entry.details == {
        "samples": traces.t_ms.size,
        "algorithms": ["GREEN", "CHROM", "POS", "ICA"],
        "stored": False,
    }


def test_selected_algorithms_only(client, auth, traces):
    body = client.post(URL, headers=auth, json=payload(traces, algorithms=["POS"])).json()
    assert list(body["results"]) == ["POS"]


def test_signal_errors_are_reported_with_codes(client, auth):
    short = generate(SyntheticConfig(duration_s=2))
    response = client.post(URL, headers=auth, json=payload(short))
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "signal_too_short"

    unsorted = generate(SyntheticConfig(duration_s=6))
    body = payload(unsorted)
    body["samples"]["t_ms"][10] = body["samples"]["t_ms"][9]
    response = client.post(URL, headers=auth, json=body)
    assert response.status_code == 422 and response.json()["error"]["code"] == "signal_timestamps"


@pytest.mark.parametrize(
    "mutate",
    [
        lambda b: b["samples"]["rgb"].pop(),  # length mismatch
        lambda b: b["samples"]["rgb"][3].__setitem__(0, 300.0),  # outside 0-255
        lambda b: b.__setitem__("algorithms", ["POS", "POS"]),  # duplicates
        lambda b: b.__setitem__("algorithms", ["MAGIC"]),  # unknown
        lambda b: b["samples"].__setitem__("center_xy", [[1.0, 2.0]] * len(b["samples"]["t_ms"])),  # without widths
    ],
    ids=["length", "range", "duplicates", "unknown", "half-head-position"],
)
def test_rejects_malformed_samples(client, auth, mutate):
    body = payload(generate(SyntheticConfig(duration_s=6)))
    mutate(body)
    assert client.post(URL, headers=auth, json=body).status_code == 422


def test_rejects_non_finite_values(client, auth):
    body = payload(generate(SyntheticConfig(duration_s=6)))
    body["samples"]["rgb"][3][0] = math.nan
    # Standard JSON cannot encode NaN; send the token Python's parser accepts.
    raw = json.dumps(body)
    assert "NaN" in raw
    response = client.post(URL, headers={**auth, "Content-Type": "application/json"}, content=raw)
    assert response.status_code == 422


def test_rejects_recordings_longer_than_two_minutes(client, auth):
    body = payload(generate(SyntheticConfig(duration_s=6)))
    body["samples"]["t_ms"] = [t * 30 for t in body["samples"]["t_ms"]]
    response = client.post(URL, headers=auth, json=body)
    assert response.status_code == 422
    assert "120 s" in response.json()["error"]["details"][0]["message"]


def test_returns_heart_rate_per_algorithm(client, auth, traces):
    body = client.post(URL, headers=auth, json=payload(traces)).json()
    assert set(body["heart_rate"]) == {"GREEN", "CHROM", "POS", "ICA"}
    pos = body["heart_rate"]["POS"]
    assert pos["status"] == "ok" and pos["failure_reason"] is None
    assert pos["heart_rate_bpm"] == pytest.approx(66, abs=1.5)
    assert 0.5 <= pos["confidence"] <= 1
    assert pos["windows"] and all(w["end_ms"] > w["start_ms"] for w in pos["windows"])
    assert "not a medical device" in body["disclaimer"]


def test_noise_only_returns_explicit_failure(client, auth):
    noise = generate(SyntheticConfig(duration_s=20, pulse_amplitude=0.0, noise_std=0.2, seed=31))
    body = client.post(URL, headers=auth, json=payload(noise)).json()
    for estimate in body["heart_rate"].values():
        assert estimate["status"] == "failed"
        assert estimate["heart_rate_bpm"] is None
        assert estimate["failure_reason"] == "low_signal_quality"
        assert estimate["failure_message"]


def test_returns_prv_and_breathing_rate(client, auth):
    traces = generate(
        SyntheticConfig(duration_s=60, heart_rate_bpm=70, rsa_bpm=5, respiration_hz=0.25, noise_std=0.0, seed=12)
    )
    body = client.post(URL, headers=auth, json=payload(traces, algorithms=["POS"], source_fps=30.0)).json()
    prv = body["prv"]["POS"]
    assert prv["status"] == "ok" and prv["rmssd_ms"] > 0 and prv["sdnn_ms"] is not None
    assert prv["timing_noise_ms"] <= 4
    resp = body["respiration"]["POS"]
    assert resp["status"] == "ok" and resp["rate_per_min"] == pytest.approx(15, abs=0.5)
    assert {m["kind"] for m in resp["modulations"]} == {"AM", "FM"}
    assert "experimental" in body["disclaimer"].lower() and "HRV" in body["disclaimer"]


def test_prv_refused_for_low_camera_frame_rate(client, auth):
    traces = generate(SyntheticConfig(duration_s=40, heart_rate_bpm=70, rsa_bpm=5, noise_std=0.0, seed=13))
    body = client.post(URL, headers=auth, json=payload(traces, algorithms=["POS"], source_fps=15.0)).json()
    assert body["prv"]["POS"]["failure_reason"] == "frame_rate_too_low"
    assert body["prv"]["POS"]["rmssd_ms"] is None
    assert body["prv"]["POS"]["failure_message"]
