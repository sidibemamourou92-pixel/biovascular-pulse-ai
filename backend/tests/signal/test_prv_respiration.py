"""Pulse-rate variability and breathing rate. All data are SYNTHETIC, never real measurements."""

import numpy as np
import pytest

from app.signal import extract_pulse_signals
from app.signal.heart_rate import HeartRateEstimate, analyze_heart_rate
from app.signal.prv import (
    PRV_FAILURE_MESSAGES,
    BeatInterval,
    PrvConfig,
    detect_beats,
    estimate_prv,
    time_domain_indices,
    timing_noise_s,
)
from app.signal.respiration import (
    RESPIRATION_FAILURE_MESSAGES,
    RespirationConfig,
    estimate_respiration,
    linear_detrend,
)
from app.signal.synthetic import SyntheticConfig, beat_times, generate
from app.signal.variability import analyze_variability

FS = 30.0
BAND = (0.7, 4.0)


def recording(**overrides):
    cfg = SyntheticConfig(**{"duration_s": 60, "heart_rate_bpm": 72, "noise_std": 0.0, "seed": 3, **overrides})
    s = generate(cfg)
    result = extract_pulse_signals(s.t_ms, s.rgb, background=s.background)
    hr = analyze_heart_rate(result)
    return s, result, hr, analyze_variability(result, hr, source_fps=30.0)


def truth_indices(beats_s: np.ndarray):
    ibi = np.diff(beats_s)
    return 1000 * ibi.mean(), 1000 * ibi.std(ddof=1), 1000 * np.sqrt(np.mean(np.diff(ibi) ** 2))


# --- synthetic ground truth ------------------------------------------------------


def test_synthetic_beat_times_follow_the_heart_rate():
    times = beat_times(SyntheticConfig(duration_s=60, heart_rate_bpm=60, hr_variation_bpm=0.0))
    np.testing.assert_allclose(np.diff(times), 1.0, atol=1e-6)
    rsa = beat_times(SyntheticConfig(duration_s=60, heart_rate_bpm=60, hr_variation_bpm=0.0, rsa_bpm=6))
    assert np.diff(rsa).std() > 0.02  # respiratory sinus arrhythmia varies the intervals


def test_rsa_default_keeps_previous_signals_unchanged():
    a = generate(SyntheticConfig(seed=4))
    b = generate(SyntheticConfig(seed=4, rsa_bpm=0.0))
    np.testing.assert_array_equal(a.rgb, b.rgb)


# --- time-domain indices -----------------------------------------------------------


def iv(ibi, status="accepted"):
    return BeatInterval(0.0, ibi, ibi, status)


def test_time_domain_indices_follow_task_force_definitions():
    ivs = [iv(0.80), iv(0.86), iv(0.81), iv(0.90), iv(0.84)]
    idx = time_domain_indices(ivs)
    ibi = np.array([0.80, 0.86, 0.81, 0.90, 0.84])
    d = np.diff(ibi)
    assert idx.mean_ibi_s == pytest.approx(ibi.mean())
    assert idx.sdnn_s == pytest.approx(ibi.std(ddof=1))
    assert idx.rmssd_s == pytest.approx(np.sqrt(np.mean(d**2)))
    assert idx.pnn50 == pytest.approx(np.mean(np.abs(d) > 0.05))  # 0.06, 0.05, 0.09, 0.06 → 3 of 4
    assert idx.pnn50 == pytest.approx(0.75)


def test_successive_differences_skip_rejected_intervals():
    ivs = [iv(0.80), iv(0.82), iv(1.40, "outlier"), iv(0.84), iv(0.86)]
    idx = time_domain_indices(ivs)
    assert idx.accepted == 4
    assert idx.successive_differences == 2  # 0.80→0.82 and 0.84→0.86 only
    assert idx.rmssd_s == pytest.approx(0.02)


def test_time_domain_indices_with_nothing_accepted():
    idx = time_domain_indices([iv(0.8, "motion")])
    assert idx.accepted == 0 and idx.mean_ibi_s is None and idx.rmssd_s is None


# --- beats --------------------------------------------------------------------------


def test_detected_beats_match_ground_truth_timing():
    s, result, hr, _ = recording(rsa_bpm=4)
    pos = result.results["POS"]
    from app.signal.prv import beat_timing_signal

    beats = detect_beats(
        beat_timing_signal(pos.signal, FS, hr["POS"].heart_rate_bpm),
        FS,
        BAND,
        np.zeros(pos.signal.size, bool),
        hr["POS"].heart_rate_bpm,
    )
    t = beats.times_s + pos.t_ms[0] / 1000
    err = np.array([np.min(np.abs(s.beat_times_s - v)) for v in t])
    assert beats.peaks.size == pytest.approx(s.beat_times_s.size, abs=1)
    assert np.std(err - err.mean()) < 0.012  # beat-to-beat timing noise under 12 ms
    assert all(b.status == "accepted" for b in beats.intervals)


def test_intervals_in_motion_regions_are_rejected():
    _, result, hr, _ = recording()
    pos = result.results["POS"]
    motion = np.zeros(pos.signal.size, bool)
    motion[600:900] = True
    from app.signal.prv import beat_timing_signal

    beats = detect_beats(beat_timing_signal(pos.signal, FS, 72), FS, BAND, motion, hr["POS"].heart_rate_bpm)
    statuses = [b.status for b in beats.intervals]
    assert "motion" in statuses
    assert all(b.status == "motion" for b in beats.intervals if 20.5 < b.start_s < 29.5)


def test_missing_beat_is_rejected_as_outlier():
    t = np.arange(0, 60, 1 / FS)
    x = np.sin(2 * np.pi * 1.2 * t)
    x[(t > 30.0) & (t < 30.9)] = -1.0  # one beat flattened → one long interval
    beats = detect_beats(x, FS, BAND, np.zeros(t.size, bool), 72.0)
    statuses = [b.status for b in beats.intervals]
    assert statuses.count("outlier") >= 1
    assert statuses.count("accepted") >= len(statuses) - 2


# --- PRV gates and accuracy ----------------------------------------------------


@pytest.mark.parametrize("rsa", [0.0, 3.0, 6.0])
def test_prv_recovers_variability_of_a_clean_recording(rsa):
    s, _result, _, var = recording(rsa_bpm=rsa)
    prv = var["POS"].prv
    assert prv.status == "ok", prv.failure_reason
    mean_ibi, sdnn, rmssd = truth_indices(s.beat_times_s)
    assert prv.mean_ibi_ms == pytest.approx(mean_ibi, abs=3)
    assert prv.sdnn_ms == pytest.approx(sdnn, abs=6)
    assert prv.rmssd_ms == pytest.approx(rmssd, abs=8)
    assert 0 <= prv.pnn50_pct <= 100
    assert prv.mean_hr_bpm == pytest.approx(72, abs=1)
    assert prv.timing_noise_ms <= PrvConfig().max_timing_noise_ms


def test_prv_requires_a_valid_heart_rate():
    _, result, _hr, _ = recording()
    failed = HeartRateEstimate(
        algorithm="POS",
        status="failed",
        failure_reason="low_signal_quality",
        heart_rate_bpm=None,
        confidence=0.0,
        quality_class="POOR",
        duration_s=60,
        snr_db=None,
        coverage=0.0,
        stability=None,
        peak_heart_rate_bpm=None,
        peak_agreement=None,
        beats=0,
    )
    pos = result.results["POS"]
    prv = estimate_prv(pos.signal, FS, BAND, result.motion_mask, failed)
    assert prv.status == "failed" and prv.failure_reason == "heart_rate_unavailable"
    assert prv.beat_series is None and prv.rmssd_ms is None


def test_prv_gates():
    _, result, hr, _ = recording()
    pos = result.results["POS"]
    low_fps = estimate_prv(pos.signal, FS, BAND, result.motion_mask, hr["POS"], source_fps=20)
    assert low_fps.failure_reason == "frame_rate_too_low" and low_fps.rmssd_ms is None
    assert low_fps.beat_series is not None  # beats are still available for breathing rate

    short = estimate_prv(pos.signal[:600], FS, BAND, result.motion_mask[:600], hr["POS"])
    assert short.failure_reason == "insufficient_duration"

    moving = result.motion_mask.copy()
    moving[::25] = True  # brief artifacts every 25 samples → most intervals overlap motion
    artifacts = estimate_prv(pos.signal, FS, BAND, moving[: pos.signal.size], hr["POS"])
    assert artifacts.failure_reason == "too_many_artifacts"


def test_noisy_recording_is_refused_for_timing_noise():
    _, _, _, var = recording(noise_std=0.15, seed=8)
    prv = var["POS"].prv
    assert prv.status == "failed" and prv.failure_reason == "timing_noise_too_high"
    assert prv.timing_noise_ms > PrvConfig().max_timing_noise_ms
    assert prv.rmssd_ms is None and prv.sdnn_ms is None and prv.pnn50_pct is None


def test_sdnn_needs_about_a_minute():
    _, _, _, var = recording(duration_s=45)
    prv = var["POS"].prv
    assert prv.status == "ok"
    assert prv.sdnn_ms is None and "one minute" in prv.sdnn_note
    assert prv.rmssd_ms is not None


def test_timing_noise_grows_with_sensor_noise():
    values = []
    for noise in (0.0, 0.05, 0.2):
        _, result, hr, _ = recording(noise_std=noise, seed=11)
        values.append(timing_noise_s(result.results["POS"].signal, FS, hr["POS"].heart_rate_bpm))
    assert values[0] < values[1] < values[2]


def test_timing_noise_ignores_physiological_sidebands():
    # Strong respiratory sinus arrhythmia without sensor noise is not "noise".
    _, result, hr, _ = recording(rsa_bpm=8, noise_std=0.0)
    assert 1000 * timing_noise_s(result.results["POS"].signal, FS, hr["POS"].heart_rate_bpm) < 2.0


# --- breathing rate ------------------------------------------------------------


def test_linear_detrend_removes_a_line_exactly():
    x = 3.0 + 0.5 * np.arange(50) + np.sin(np.arange(50))
    y = linear_detrend(x)
    t = np.arange(50)
    assert abs(y.mean()) < 1e-9 and abs(np.polyfit(t, y, 1)[0]) < 1e-12


@pytest.mark.parametrize("rate", [9.0, 12.0, 15.0, 20.0, 24.0])
def test_breathing_rate_is_recovered(rate):
    _, _, _, var = recording(respiration_hz=rate / 60, rsa_bpm=4, respiratory_am=0.15, heart_rate_bpm=75)
    resp = var["POS"].respiration
    assert resp.status == "ok", resp.failure_reason
    assert resp.rate_per_min == pytest.approx(rate, abs=0.5)
    assert {m.kind for m in resp.modulations} == {"AM", "FM"}
    assert all(m.valid for m in resp.modulations)


def test_no_breathing_modulation_yields_no_value():
    _, _, _, var = recording(rsa_bpm=0.0, respiratory_am=0.0, hr_variation_bpm=2.0, hr_variation_hz=0.1)
    resp = var["POS"].respiration
    assert resp.status == "failed" and resp.rate_per_min is None
    assert resp.failure_reason in ("no_respiratory_modulation", "modulations_disagree")


def test_breathing_band_is_capped_by_heart_rate():
    _, _, _, var = recording(heart_rate_bpm=60, respiration_hz=0.25, rsa_bpm=4)
    low, high = var["POS"].respiration.band_per_min
    assert low == pytest.approx(8.0)
    assert high == pytest.approx(0.45 * 60, abs=0.5)  # follows the estimated heart rate


def test_breathing_rate_needs_duration_and_heart_rate():
    _, result, hr, _ = recording(duration_s=20)
    var = analyze_variability(result, hr)
    assert var["POS"].respiration.failure_reason == "insufficient_duration"
    assert estimate_respiration(None, FS, None, algorithm="POS").failure_reason == "heart_rate_unavailable"


def test_breathing_rate_survives_prv_timing_gate():
    _, _, _, var = recording(noise_std=0.05, seed=9, rsa_bpm=6, respiratory_am=0.3, respiration_hz=0.25)
    v = var["POS"]
    assert v.prv.failure_reason == "timing_noise_too_high"
    assert v.respiration.status == "ok"
    assert v.respiration.rate_per_min == pytest.approx(15, abs=0.5)


def test_breathing_needs_modulation_larger_than_timing_noise():
    # Same breathing, much noisier beats: the breathing components no longer stand out from timing noise.
    _, _, _, var = recording(noise_std=0.15, seed=9, rsa_bpm=2, respiratory_am=0.05, respiration_hz=0.25)
    resp = var["POS"].respiration
    assert resp.status == "failed" and resp.rate_per_min is None
    assert any(m.noise_floor and m.depth < 1.5 * m.noise_floor for m in resp.modulations)


def test_rmssd_noise_floor_is_reported():
    _, _, _, var = recording(rsa_bpm=3)
    prv = var["POS"].prv
    assert prv.rmssd_noise_floor_ms == pytest.approx(np.sqrt(6) * 1.7 * prv.timing_noise_ms)


def test_failure_messages_cover_every_reason():
    from typing import get_args

    from app.signal.prv import PrvFailureReason
    from app.signal.respiration import RespirationFailureReason

    assert set(get_args(PrvFailureReason)) == set(PRV_FAILURE_MESSAGES)
    assert set(get_args(RespirationFailureReason)) == set(RESPIRATION_FAILURE_MESSAGES)
    assert RespirationConfig().band_low_hz == pytest.approx(8 / 60)


def test_variability_only_for_algorithms_with_a_heart_rate_estimate():
    _, _result, hr, var = recording()
    assert set(var) == set(hr)
    noise = generate(SyntheticConfig(duration_s=40, pulse_amplitude=0.0, noise_std=0.2, seed=5))
    r = extract_pulse_signals(noise.t_ms, noise.rgb, background=noise.background)
    v = analyze_variability(r, analyze_heart_rate(r))
    for item in v.values():
        assert item.prv.failure_reason == "heart_rate_unavailable"
        assert item.respiration.failure_reason == "heart_rate_unavailable"
