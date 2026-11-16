"""Heart-rate estimation, signal quality and the explicit-failure rule.

All signals here are SYNTHETIC test data, never real measurements.
"""

import numpy as np
import pytest
from scipy.signal import find_peaks

from app.signal import extract_pulse_signals
from app.signal.heart_rate import (
    FAILURE_MESSAGES,
    HeartRateConfig,
    analyze_heart_rate,
    estimate_heart_rate,
    evaluate_window,
)
from app.signal.peaks import beat_intervals, detect_peaks, peak_distance_samples, refine_peak_times
from app.signal.spectrum import band_spectrum, fft_length, snr_db, spectral_peak
from app.signal.synthetic import SyntheticConfig, generate
from app.signal.validation import SignalValidationError

FS = 30.0
BAND = (0.7, 4.0)


def tone(freq_hz: float, seconds: float = 10.0, fs: float = FS, phase: float = 0.3) -> np.ndarray:
    t = np.arange(round(seconds * fs)) / fs
    return np.sin(2 * np.pi * freq_hz * t + phase)


def run(**overrides):
    s = generate(SyntheticConfig(**overrides))
    result = extract_pulse_signals(s.t_ms, s.rgb, background=s.background)
    return result, analyze_heart_rate(result)


# --- spectrum ---------------------------------------------------------------


def test_fft_length_is_power_of_two_with_requested_resolution():
    assert fft_length(300, 30.0, 0.005) == 8192
    assert fft_length(10_000, 30.0, 0.005) == 16384
    assert 30.0 / fft_length(300, 30.0, 0.005) <= 0.005


def test_band_spectrum_covers_only_the_pass_band():
    spec = band_spectrum(tone(1.2), FS, BAND)
    assert spec.freqs[0] >= BAND[0] and spec.freqs[-1] <= BAND[1]
    assert spec.freqs[0] - BAND[0] < spec.bin_hz and BAND[1] - spec.freqs[-1] < spec.bin_hz
    assert np.all(spec.power >= 0)


@pytest.mark.parametrize("freq", [0.8, 1.0, 1.2345, 1.6, 2.5, 3.7])
def test_spectral_peak_recovers_tone_frequency(freq):
    peak = spectral_peak(band_spectrum(tone(freq), FS, BAND))
    assert not peak.at_band_edge
    assert abs(peak.frequency_hz - freq) < 0.002  # 0.12 bpm


@pytest.mark.parametrize("freq", [0.15, 0.3, 0.45, 0.6, 4.2, 5.0, 8.0])
def test_dominant_component_outside_band_is_flagged(freq):
    # Its leakage forms local maxima *inside* the band; the guard bands catch it.
    assert spectral_peak(band_spectrum(tone(freq), FS, BAND)).at_band_edge


def test_out_of_band_component_weaker_than_pulse_is_tolerated():
    x = tone(1.2) + 0.3 * tone(0.3, phase=1.0)
    peak = spectral_peak(band_spectrum(x, FS, BAND))
    assert not peak.at_band_edge and abs(peak.frequency_hz - 1.2) < 0.01


def test_snr_separates_pulse_from_noise():
    rng = np.random.default_rng(0)
    clean = band_spectrum(tone(1.2) + 0.1 * rng.standard_normal(300), FS, BAND)
    noise = band_spectrum(rng.standard_normal(300), FS, BAND)
    assert snr_db(clean, spectral_peak(clean).frequency_hz) > 10
    assert snr_db(noise, spectral_peak(noise).frequency_hz) < 1.5


def test_snr_counts_first_harmonic_as_signal():
    x = tone(1.0) + 0.6 * tone(2.0, phase=1.0)
    spec = band_spectrum(x, FS, BAND)
    with_harmonic = snr_db(spec, 1.0)
    without = snr_db(spec, 1.0, harmonic_halfwidth_hz=0.0)
    assert with_harmonic > without + 3


def test_spectrum_rejects_invalid_window():
    with pytest.raises(SignalValidationError):
        band_spectrum(np.ones(5), FS, BAND)
    with pytest.raises(SignalValidationError):
        band_spectrum(np.array([0.0, np.nan] * 10), FS, BAND)


# --- peaks ------------------------------------------------------------------


def test_detect_peaks_matches_scipy_and_respects_band_distance():
    rng = np.random.default_rng(1)
    x = tone(1.3, 20) + 0.3 * rng.standard_normal(600)
    d = peak_distance_samples(FS, BAND[1])
    assert d == 8
    expected, _ = find_peaks(x, distance=d, prominence=0.5)
    np.testing.assert_array_equal(detect_peaks(x, FS, BAND[1]), expected)
    assert np.all(np.diff(expected) >= d)


def test_refined_peak_times_are_subsample_accurate():
    f = 1.1
    x = tone(f, 20, phase=0.0)  # maxima at t = (1/4 + k) / f
    peaks = detect_peaks(x, FS, BAND[1])
    times = refine_peak_times(x, peaks, FS)
    truth = (0.25 + np.arange(times.size)) / f
    # The first maximum may fall before sample 1; align on the nearest truth.
    k = np.round(times * f - 0.25).astype(int)
    np.testing.assert_allclose(times, (0.25 + k) / f, atol=2e-3)
    assert truth.size == times.size


def test_beat_intervals_skip_motion_and_out_of_band_intervals():
    x = tone(1.25, 20)
    clean = beat_intervals(x, FS, BAND)
    np.testing.assert_allclose(clean.intervals_s, 0.8, atol=3e-3)
    motion = np.zeros(x.size, dtype=bool)
    motion[200:400] = True
    masked = beat_intervals(x, FS, BAND, motion)
    assert masked.intervals_s.size < clean.intervals_s.size
    assert masked.peak_times_s.size == clean.peak_times_s.size  # peaks are kept, intervals are not


# --- windows ----------------------------------------------------------------


def test_window_status_precedence():
    c = HeartRateConfig()
    x = tone(1.2)
    still = np.zeros(x.size, dtype=bool)
    assert evaluate_window(x, FS, BAND, still, flat=False, start_ms=0, config=c).status == "valid"
    assert evaluate_window(x, FS, BAND, still, flat=True, start_ms=0, config=c).status == "flat"
    moving = still.copy()
    moving[:60] = True
    w = evaluate_window(x, FS, BAND, moving, flat=False, start_ms=0, config=c)
    assert w.status == "motion" and w.motion_fraction == pytest.approx(0.2)
    assert w.heart_rate_bpm == pytest.approx(72, abs=0.2)  # still reported for transparency
    assert evaluate_window(tone(0.4), FS, BAND, still, flat=False, start_ms=0, config=c).status == "band_edge"
    rng = np.random.default_rng(5)
    noisy = evaluate_window(rng.standard_normal(300), FS, BAND, still, flat=False, start_ms=0, config=c)
    assert noisy.status == "low_snr"
    assert evaluate_window(np.zeros(300), FS, BAND, still, flat=False, start_ms=0, config=c).status == "flat"


def test_window_timing():
    c = HeartRateConfig()
    w = evaluate_window(tone(1.2), FS, BAND, np.zeros(300, bool), flat=False, start_ms=1000.0, config=c)
    assert w.start_ms == 1000.0 and w.end_ms == pytest.approx(1000.0 + 299 / FS * 1000)


# --- session estimates ------------------------------------------------------


@pytest.mark.parametrize("bpm", [48, 60, 72, 90, 110, 150])
def test_recovers_heart_rate_with_every_algorithm(bpm):
    _, estimates = run(duration_s=30, heart_rate_bpm=bpm, seed=bpm)
    for name, est in estimates.items():
        assert est.status == "ok", (name, est.failure_reason)
        assert est.heart_rate_bpm == pytest.approx(bpm, abs=1.0), name
        assert est.peak_agreement is True, name
        assert 0.5 <= est.confidence <= 1.0
        assert est.quality_class in ("FAIR", "GOOD", "EXCELLENT")
        assert est.coverage == 1.0 and est.stability == 1.0
        assert est.snr_db > HeartRateConfig().min_window_snr_db


def test_darker_skin_and_jitter_still_recovered():
    _, estimates = run(
        duration_s=30,
        heart_rate_bpm=66,
        skin_rgb=(95.0, 62.0, 48.0),
        pulse_amplitude=0.004,
        timestamp_jitter_ms=8.0,
        seed=4,
    )
    assert estimates["POS"].status == "ok"
    assert estimates["POS"].heart_rate_bpm == pytest.approx(66, abs=1.0)


@pytest.mark.parametrize("seed", range(8))
def test_noise_only_never_yields_a_value(seed):
    _, estimates = run(duration_s=30, pulse_amplitude=0.0, noise_std=0.1 + 0.05 * seed, seed=100 + seed)
    for est in estimates.values():
        assert est.status == "failed"
        assert est.heart_rate_bpm is None
        assert est.failure_reason == "low_signal_quality"
        assert est.quality_class in ("POOR", "UNUSABLE")


def test_constant_input_is_no_signal():
    n = 900
    t = np.arange(n) * 1000 / FS
    rgb = np.tile([150.0, 110.0, 90.0], (n, 1))
    estimates = analyze_heart_rate(extract_pulse_signals(t, rgb, background=np.tile([100.0] * 3, (n, 1))))
    for est in estimates.values():
        assert est.status == "failed" and est.failure_reason == "no_signal" and est.heart_rate_bpm is None
        assert est.quality_class == "UNUSABLE" and est.confidence == 0.0


def test_short_recording_is_insufficient_duration():
    _, estimates = run(duration_s=12, seed=2)
    est = estimates["POS"]
    assert est.status == "failed" and est.failure_reason == "insufficient_duration"
    assert est.heart_rate_bpm is None and est.windows  # 12 s still has windows to inspect


def test_motion_dominated_recording_fails_with_motion_reason():
    x = tone(1.2, 30)
    t = np.arange(x.size) * 1000 / FS
    motion = np.zeros(x.size, dtype=bool)
    motion[::20] = True
    motion[1::20] = True
    motion[2::20] = True  # 15 % of every window
    est = estimate_heart_rate(x, t, FS, BAND, motion, algorithm="POS")
    assert est.status == "failed" and est.failure_reason == "excessive_motion"
    assert all(w.status == "motion" for w in est.windows)


def test_partial_motion_is_excluded_but_estimate_survives():
    x = tone(1.2, 30)
    t = np.arange(x.size) * 1000 / FS
    motion = np.zeros(x.size, dtype=bool)
    motion[750:800] = True  # last seconds
    est = estimate_heart_rate(x, t, FS, BAND, motion, algorithm="POS")
    assert est.status == "ok"
    assert any(w.status == "motion" for w in est.windows)
    assert est.coverage < 1.0
    assert est.heart_rate_bpm == pytest.approx(72, abs=0.3)


def test_changing_rhythm_is_unstable():
    first, second = tone(1.0, 15), tone(1.9, 15)
    x = np.concatenate([first, second])
    t = np.arange(x.size) * 1000 / FS
    est = estimate_heart_rate(x, t, FS, BAND, np.zeros(x.size, bool), algorithm="POS")
    assert est.status == "failed" and est.failure_reason == "unstable_estimate"
    assert est.heart_rate_bpm is None
    assert est.stability < HeartRateConfig().min_stability


def test_peak_disagreement_lowers_confidence():
    x = tone(1.2, 30)
    t = np.arange(x.size) * 1000 / FS
    still = np.zeros(x.size, bool)
    agree = estimate_heart_rate(x, t, FS, BAND, still, algorithm="POS")
    # A prominence threshold no peak can reach removes the cross-check.
    no_check = estimate_heart_rate(x, t, FS, BAND, still, algorithm="POS", config=HeartRateConfig(min_prominence=10.0))
    assert agree.peak_agreement is True and no_check.peak_agreement is None
    assert no_check.confidence == pytest.approx(agree.confidence * 0.8, abs=1e-4)


def test_failed_estimates_never_carry_a_value_across_conditions():
    rng = np.random.default_rng(9)
    for i in range(12):
        amplitude = float(rng.choice([0.0, 0.0005, 0.001, 0.002, 0.006]))
        _, estimates = run(duration_s=20, pulse_amplitude=amplitude, noise_std=0.2, seed=300 + i)
        for est in estimates.values():
            assert (est.status == "ok") == (est.heart_rate_bpm is not None)
            assert (est.status == "failed") == (est.failure_reason is not None)
            if est.failure_reason:
                assert est.failure_reason in FAILURE_MESSAGES


def test_motion_mask_is_aligned_with_cropped_algorithms():
    result, estimates = run(duration_s=30, seed=3)
    chrom = result.results["CHROM"]
    assert chrom.signal.size < result.t_ms.size  # CHROM is cropped
    assert estimates["CHROM"].windows[0].start_ms == pytest.approx(chrom.t_ms[0])


def test_mismatched_inputs_raise():
    with pytest.raises(ValueError):
        estimate_heart_rate(np.zeros(10), np.zeros(9), FS, BAND, np.zeros(10, bool), algorithm="POS")


# --- ICA reproducibility (found by end-to-end testing) -------------------------


def _ica_case(seed: int):
    return generate(
        SyntheticConfig(
            duration_s=30,
            heart_rate_bpm=50 + seed,
            pulse_amplitude=[0.002, 0.004, 0.008][seed % 3],
            noise_std=0.1 + 0.1 * (seed % 4),
            seed=500 + seed,
        )
    )


def test_ica_reports_non_convergence_instead_of_a_chaotic_waveform():
    # Without the convergence requirement this case changed by up to 3.7 z-units
    # when the input changed by 1e-14 relative.
    s = _ica_case(9)
    result = extract_pulse_signals(s.t_ms, s.rgb, background=s.background)
    assert "ICA" not in result.results
    assert result.errors["ICA"].code == "not_converged"
    assert {"GREEN", "CHROM", "POS"} <= set(result.results)  # the others are unaffected
    assert "ICA" not in analyze_heart_rate(result)


@pytest.mark.parametrize("seed", [0, 1, 3, 12])
def test_converged_ica_is_reproducible_under_rounding_noise(seed):
    s = _ica_case(seed)
    a = extract_pulse_signals(s.t_ms, s.rgb, background=s.background, algorithms=["ICA"])
    b = extract_pulse_signals(s.t_ms, s.rgb * (1 + 1e-14), background=s.background, algorithms=["ICA"])
    assert "ICA" in a.results and "ICA" in b.results
    np.testing.assert_allclose(a.results["ICA"].signal, b.results["ICA"].signal, atol=1e-8)
