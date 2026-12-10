"""Signal engine tests. All traces are SYNTHETIC test fixtures (see
app/signal/synthetic.py) — never real measurements."""

from __future__ import annotations

import numpy as np
import pytest
from scipy import signal as sps
from sklearn.decomposition import FastICA

from app.signal import PipelineConfig, SignalValidationError, extract_pulse_signals
from app.signal.algorithms import ALGORITHMS
from app.signal.algorithms.ica import fastica
from app.signal.filters import bandpass, butter_bandpass_sos
from app.signal.motion import detect_motion_artifacts
from app.signal.preprocessing import (
    compensate_illumination,
    detrend_smoothness_priors,
    resample_uniform,
    smoothness_priors_lambda,
    split_segments,
    zscore,
)
from app.signal.synthetic import SyntheticConfig, dominant_frequency, generate

FS = 30.0
BAND = (0.7, 4.0)


def truth_on(result, traces) -> np.ndarray:
    return bandpass(np.interp(result.t_ms, traces.t_ms, traces.pulse), FS, BAND)


def corr(a: np.ndarray, b: np.ndarray) -> float:
    return float(np.corrcoef(a, b)[0, 1])


# ------------------------------------------------------------------ filters


def test_bandpass_passes_pulse_band_and_rejects_outside():
    sos = butter_bandpass_sos(*BAND, FS)
    _freqs, response = sps.sosfreqz(sos, worN=[0.1, 1.5, 10.0], fs=FS)
    gain = np.abs(response)
    assert gain[1] > 0.9  # 90 bpm passes
    assert gain[0] < 0.05 and gain[2] < 0.05


def test_bandpass_rejects_invalid_band_and_short_signals():
    with pytest.raises(SignalValidationError):
        butter_bandpass_sos(4.0, 0.7, FS)
    with pytest.raises(SignalValidationError):
        butter_bandpass_sos(0.7, 20.0, FS)  # above Nyquist
    with pytest.raises(SignalValidationError):
        bandpass(np.ones(10), FS)


# ------------------------------------------------------------ preprocessing


def test_split_segments_on_invalid_samples_and_gaps():
    t = np.array([0, 33, 66, 100, 133, 600, 633, 666, 700])
    valid = np.array([1, 1, 0, 1, 1, 1, 1, 1, 1], dtype=bool)
    assert split_segments(t, valid, 250) == [(0, 2), (3, 5), (5, 9)]


def test_resampling_is_exact_for_linear_signals():
    t = np.array([0.0, 30.0, 70.0, 100.0, 140.0])
    grid, values = resample_uniform(t, 2.0 * t + 5.0, FS)
    np.testing.assert_allclose(grid, np.arange(5) * 1000 / 30)
    np.testing.assert_allclose(values[:, 0], 2.0 * grid + 5.0)


def test_resampling_rejects_unsorted_timestamps():
    with pytest.raises(SignalValidationError):
        resample_uniform(np.array([0.0, 20.0, 10.0]), np.zeros(3), FS)


def test_detrending_removes_slow_trend_and_keeps_pulse():
    t = np.arange(600) / FS
    pulse = np.sin(2 * np.pi * 1.2 * t)
    trend = 0.5 * t**2 / t[-1] ** 2 + 3.0
    out = detrend_smoothness_priors(pulse + trend, smoothness_priors_lambda(FS))
    assert abs(out.mean()) < 0.05
    assert corr(out[60:-60], pulse[60:-60]) > 0.97


def test_illumination_compensation_removes_background_correlated_light():
    t = np.arange(900) / FS
    light = 1 + 0.02 * np.sin(2 * np.pi * 1.7 * t)
    pulse = 0.004 * np.sin(2 * np.pi * 1.2 * t)
    skin = np.column_stack([light * 150 * (1 - k * pulse) for k in (0.3, 0.8, 0.5)])
    background = np.column_stack([light * 120] * 3)
    fixed = compensate_illumination(skin, background)
    residual = fixed[:, 1] / fixed[:, 1].mean() - 1
    assert corr(residual, -pulse) > 0.99


def test_zscore_reports_flat_signals():
    out, flat = zscore(np.full(50, 3.0))
    assert flat and not out.any()


# ------------------------------------------------------------------- motion


def test_motion_mask_flags_jumps_and_fast_head_movement():
    n = 300
    rng = np.random.default_rng(1)
    luma = 120 + rng.normal(0, 0.05, n)
    luma[150:] += 8  # sudden shadow
    center = np.column_stack([np.full(n, 320.0), np.full(n, 240.0)])
    center[60:70, 0] += np.linspace(0, 60, 10)  # quick head turn
    mask = detect_motion_artifacts(luma, FS, center, np.full(n, 180.0))
    assert mask[150] and mask[65]
    assert not mask[:40].any() and not mask[200:].any()


def test_motion_mask_is_clear_for_steady_traces():
    luma = 120 + np.random.default_rng(2).normal(0, 0.05, 300)
    assert not detect_motion_artifacts(luma, FS).any()


# --------------------------------------------------------------- algorithms


@pytest.mark.parametrize("name", list(ALGORITHMS))
def test_algorithm_validates_input(name):
    algorithm = ALGORITHMS[name]
    good = generate(SyntheticConfig(duration_s=10)).rgb
    with pytest.raises(SignalValidationError, match="shape"):
        algorithm.extract(good[:, :2], FS, BAND)
    bad = good.copy()
    bad[5, 1] = np.nan
    with pytest.raises(SignalValidationError, match="NaN"):
        algorithm.extract(bad, FS, BAND)
    with pytest.raises(SignalValidationError, match="At least"):
        algorithm.extract(good[:20], FS, BAND)
    with pytest.raises(SignalValidationError):
        algorithm.extract(-good, FS, BAND)
    with pytest.raises(SignalValidationError):
        algorithm.extract(good, 2.0, BAND)


@pytest.mark.parametrize("name", list(ALGORITHMS))
def test_algorithm_output_contract(name):
    rgb = generate(SyntheticConfig(duration_s=12)).rgb
    out = ALGORITHMS[name].extract(rgb, FS, BAND)
    assert out.signal.shape == (rgb.shape[0],)
    assert np.isfinite(out.signal).all()
    assert 0 <= out.valid_start < out.valid_stop <= rgb.shape[0]
    again = ALGORITHMS[name].extract(rgb, FS, BAND)
    np.testing.assert_array_equal(out.signal, again.signal)  # deterministic


@pytest.mark.parametrize("name", list(ALGORITHMS))
@pytest.mark.parametrize(
    "config",
    [
        SyntheticConfig(heart_rate_bpm=72),
        SyntheticConfig(heart_rate_bpm=55, seed=1),
        SyntheticConfig(heart_rate_bpm=110, noise_std=0.3, timestamp_jitter_ms=8, seed=3),
        SyntheticConfig(skin_rgb=(95.0, 62.0, 48.0), pulse_amplitude=0.004, noise_std=0.1, seed=4),
    ],
    ids=["72bpm", "55bpm", "110bpm-noisy-jitter", "darker-skin"],
)
def test_algorithm_recovers_synthetic_pulse(name, config):
    traces = generate(config)
    result = extract_pulse_signals(traces.t_ms, traces.rgb, background=traces.background, algorithms=[name])
    r = result.results[name]
    assert abs(dominant_frequency(r.signal, FS) * 60 - config.heart_rate_bpm) < 2.0
    assert corr(r.signal, truth_on(r, traces)) > 0.8  # also checks orientation (positive)


@pytest.mark.parametrize("name", ["CHROM", "POS"])
def test_colour_projection_methods_reject_in_band_light_flicker(name):
    traces = generate(SyntheticConfig(flicker_amplitude=0.01, flicker_hz=1.7))
    r = extract_pulse_signals(traces.t_ms, traces.rgb, algorithms=[name]).results[name]
    assert abs(dominant_frequency(r.signal, FS) * 60 - 72) < 2.0


def test_green_needs_background_compensation_under_flicker():
    traces = generate(SyntheticConfig(flicker_amplitude=0.01, flicker_hz=1.7))
    raw = extract_pulse_signals(traces.t_ms, traces.rgb, algorithms=["GREEN"]).results["GREEN"]
    assert abs(dominant_frequency(raw.signal, FS) * 60 - 102) < 2.0  # locked onto the flicker
    fixed = extract_pulse_signals(traces.t_ms, traces.rgb, background=traces.background, algorithms=["GREEN"]).results[
        "GREEN"
    ]
    assert fixed.illumination_compensated
    assert abs(dominant_frequency(fixed.signal, FS) * 60 - 72) < 2.0


def test_constant_input_yields_a_flat_signal_not_a_fabricated_pulse():
    # Regression: detrending a constant channel leaves ~1e-13 residue that ICA
    # used to normalise into a unit-variance "signal".
    t = np.arange(300) * 1000 / FS
    rgb = np.tile([218.79, 162.79, 132.82], (300, 1))
    result = extract_pulse_signals(t, rgb, background=np.tile([75.0, 75.7, 80.0], (300, 1)))
    assert set(result.results) == {"GREEN", "CHROM", "POS", "ICA"}
    assert all(r.flat and not r.signal.any() for r in result.results.values())


def test_ica_rejects_linearly_dependent_channels_without_failing_other_algorithms():
    t = np.arange(300) * 1000 / FS
    g = 120 + np.sin(np.arange(300) / 5.0)
    rgb = np.column_stack([g, g, g])
    with pytest.raises(SignalValidationError, match="linearly dependent"):
        ALGORITHMS["ICA"].extract(rgb, FS, BAND)
    result = extract_pulse_signals(t, rgb, algorithms=["ICA", "GREEN"])
    assert result.errors["ICA"].code == "degenerate"
    assert "GREEN" in result.results


def test_algorithm_needing_a_longer_window_is_reported_not_fatal():
    traces = generate(SyntheticConfig(duration_s=4.5))
    result = extract_pulse_signals(traces.t_ms, traces.rgb)
    assert result.errors["ICA"].code == "too_short"  # ICA needs 5 s
    assert set(result.results) == {"GREEN", "CHROM", "POS"}


def test_fastica_matches_scikit_learn_up_to_order_and_sign():
    rng = np.random.default_rng(7)
    n = 2000
    sources = np.vstack(
        [
            np.sin(np.linspace(0, 60, n)),
            np.sign(np.sin(np.linspace(0, 23, n))),
            rng.laplace(size=n),
        ]
    )
    mixed = np.array([[1.0, 0.5, 0.3], [0.4, 1.0, 0.6], [0.7, 0.2, 1.0]]) @ sources
    x = (mixed - mixed.mean(axis=1, keepdims=True)) / mixed.std(axis=1, keepdims=True)
    ours, iterations, _ = fastica(x)
    assert iterations < 200
    theirs = FastICA(n_components=3, whiten="unit-variance", random_state=0, max_iter=1000).fit_transform(x.T).T
    similarity = np.abs(np.corrcoef(ours, theirs)[:3, 3:])
    assert (similarity.max(axis=1) > 0.99).all()


# ----------------------------------------------------------------- pipeline


def test_pipeline_uses_the_longest_valid_segment_and_reports_motion():
    traces = generate(SyntheticConfig(duration_s=30))
    valid = np.ones(traces.t_ms.size, dtype=bool)
    valid[200:230] = False  # face lost for one second
    result = extract_pulse_signals(traces.t_ms, traces.rgb, valid=valid, algorithms=["POS"])
    assert result.segment_start_ms == pytest.approx(traces.t_ms[230])
    assert result.motion_mask.shape == result.t_ms.shape
    latest = extract_pulse_signals(
        traces.t_ms, traces.rgb, valid=valid, algorithms=["POS"], config=PipelineConfig(segment="latest")
    )
    assert latest.segment_start_ms == result.segment_start_ms


def test_pipeline_requires_enough_continuous_signal():
    traces = generate(SyntheticConfig(duration_s=3))
    with pytest.raises(SignalValidationError, match="continuous"):
        extract_pulse_signals(traces.t_ms, traces.rgb)


def test_pipeline_rejects_unknown_algorithms():
    traces = generate(SyntheticConfig(duration_s=6))
    with pytest.raises(SignalValidationError, match="Unknown"):
        extract_pulse_signals(traces.t_ms, traces.rgb, algorithms=["MAGIC"])
