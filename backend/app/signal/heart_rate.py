"""Heart-rate estimation, signal quality and the explicit-failure rule.

For one pulse signal (one algorithm's pipeline output):

1. Slide a ``window_s`` window in ``step_s`` steps over the signal.
2. Per window: motion fraction from the motion-artifact mask; band spectrum;
   spectral peak (parabolic interpolation); blind SNR (de Haan & Jeanne 2013).
   A window is *valid* only if it is not flat, has at most
   ``max_motion_fraction`` motion, its peak is not on a band edge, and its SNR
   reaches ``min_window_snr_db``.
3. Session heart rate = median of the valid windows' estimates.
4. Gates — any failure yields **no value** and a ``failure_reason``:
   duration, flat signal, coverage (share of valid windows), stability (share
   of valid windows within ``stability_tolerance_bpm`` of the median), and
   overall confidence.
5. Cross-check: rate from systolic-peak intervals; disagreement with the
   spectral estimate lowers confidence.

Thresholds are *provisional*: ``min_window_snr_db`` is set from the null
distribution of window SNRs on noise-only input
(``scripts/calibrate_snr_threshold.py``); the others are engineering choices
to be calibrated against recordings with a contact reference.

Status policy: accepted values are reported as ``ESTIMATED``. ``MEASURED`` is
reserved until the engine has been validated against a reference device.

Mirrors ``frontend/src/features/analysis/signal/heartRate.ts``.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

import numpy as np

from app.signal.peaks import DEFAULT_MIN_PROMINENCE, beat_intervals
from app.signal.pipeline import PipelineResult
from app.signal.spectrum import (
    DEFAULT_RESOLUTION_HZ,
    FUNDAMENTAL_HALFWIDTH_HZ,
    HARMONIC_HALFWIDTH_HZ,
    band_spectrum,
    snr_db,
    spectral_peak,
)

WindowStatus = Literal["valid", "flat", "motion", "band_edge", "low_snr"]
FailureReason = Literal[
    "insufficient_duration",
    "no_signal",
    "excessive_motion",
    "low_signal_quality",
    "unstable_estimate",
]
QualityClass = Literal["EXCELLENT", "GOOD", "FAIR", "POOR", "UNUSABLE"]

FAILURE_MESSAGES: dict[str, str] = {
    "insufficient_duration": "The recording was too short for a heart-rate estimate.",
    "no_signal": "No pulse signal was found in the skin colour.",
    "excessive_motion": "There was too much movement during the recording.",
    "low_signal_quality": "The pulse signal was too weak or too noisy.",
    "unstable_estimate": "The estimates varied too much across the recording to be reliable.",
}


@dataclass(frozen=True)
class HeartRateConfig:
    window_s: float = 10.0
    step_s: float = 1.0
    resolution_hz: float = DEFAULT_RESOLUTION_HZ
    fundamental_halfwidth_hz: float = FUNDAMENTAL_HALFWIDTH_HZ
    harmonic_halfwidth_hz: float = HARMONIC_HALFWIDTH_HZ
    max_motion_fraction: float = 0.1
    # Provisional, from the noise-only null distribution (see module docstring).
    min_window_snr_db: float = 1.5
    good_snr_db: float = 6.0
    min_duration_s: float = 15.0
    min_coverage: float = 0.5
    stability_tolerance_bpm: float = 7.0
    min_stability: float = 0.6
    min_confidence: float = 0.5
    min_prominence: float = DEFAULT_MIN_PROMINENCE
    min_intervals: int = 5
    peak_tolerance_bpm: float = 5.0
    peak_tolerance_ratio: float = 0.05
    peak_disagreement_penalty: float = 0.8


@dataclass
class HeartRateWindow:
    start_ms: float
    end_ms: float
    status: WindowStatus
    heart_rate_bpm: float | None
    snr_db: float | None
    motion_fraction: float


@dataclass
class HeartRateEstimate:
    algorithm: str
    status: Literal["ok", "failed"]
    failure_reason: FailureReason | None
    heart_rate_bpm: float | None
    confidence: float
    quality_class: QualityClass
    duration_s: float
    snr_db: float | None
    coverage: float
    stability: float | None
    peak_heart_rate_bpm: float | None
    peak_agreement: bool | None
    beats: int
    windows: list[HeartRateWindow] = field(default_factory=list)


def evaluate_window(
    x: np.ndarray,
    fs: float,
    band: tuple[float, float],
    motion: np.ndarray,
    *,
    flat: bool,
    start_ms: float,
    config: HeartRateConfig,
) -> HeartRateWindow:
    end_ms = start_ms + 1000.0 * (x.size - 1) / fs
    motion_fraction = float(np.mean(motion)) if motion.size else 0.0
    if flat or float(np.ptp(x)) == 0.0:
        return HeartRateWindow(start_ms, end_ms, "flat", None, None, motion_fraction)
    spec = band_spectrum(x, fs, band, config.resolution_hz)
    peak = spectral_peak(spec)
    snr = snr_db(spec, peak.frequency_hz, config.fundamental_halfwidth_hz, config.harmonic_halfwidth_hz)
    bpm = 60.0 * peak.frequency_hz
    if motion_fraction > config.max_motion_fraction:
        status: WindowStatus = "motion"
    elif peak.at_band_edge:
        status = "band_edge"
    elif snr < config.min_window_snr_db:
        status = "low_snr"
    else:
        status = "valid"
    return HeartRateWindow(start_ms, end_ms, status, bpm, snr, motion_fraction)


def _quality_class(confidence: float) -> QualityClass:
    if confidence >= 0.9:
        return "EXCELLENT"
    if confidence >= 0.75:
        return "GOOD"
    return "FAIR"


def estimate_heart_rate(
    signal: np.ndarray,
    t_ms: np.ndarray,
    fs: float,
    band: tuple[float, float],
    motion: np.ndarray,
    *,
    algorithm: str,
    flat: bool = False,
    config: HeartRateConfig | None = None,
) -> HeartRateEstimate:
    c = config or HeartRateConfig()
    x = np.asarray(signal, dtype=float)
    m = np.asarray(motion, dtype=bool)
    if m.shape != x.shape or np.asarray(t_ms).shape != x.shape:
        raise ValueError("signal, t_ms and motion must have the same length")
    n = x.size
    duration_s = (n - 1) / fs if n else 0.0
    length = round(c.window_s * fs)
    step = max(1, round(c.step_s * fs))

    windows = [
        evaluate_window(x[s : s + length], fs, band, m[s : s + length], flat=flat, start_ms=float(t_ms[s]), config=c)
        for s in range(0, n - length + 1, step)
    ]

    def failed(reason: FailureReason, **extra) -> HeartRateEstimate:
        base = {
            "snr_db": None,
            "coverage": 0.0,
            "stability": None,
            "peak_heart_rate_bpm": None,
            "peak_agreement": None,
            "beats": 0,
            "confidence": 0.0,
        }
        base.update(extra)
        no_signal = reason in ("no_signal", "insufficient_duration")
        return HeartRateEstimate(
            algorithm=algorithm,
            status="failed",
            failure_reason=reason,
            heart_rate_bpm=None,
            quality_class="UNUSABLE" if no_signal else "POOR",
            duration_s=duration_s,
            windows=windows,
            **base,
        )

    if duration_s < c.min_duration_s or not windows:
        return failed("insufficient_duration")
    if flat or all(w.status == "flat" for w in windows):
        return failed("no_signal")

    valid = [w for w in windows if w.status == "valid"]
    coverage = len(valid) / len(windows)
    if coverage < c.min_coverage:
        motion_count = sum(w.status == "motion" for w in windows)
        other_count = len(windows) - len(valid) - motion_count
        reason: FailureReason = "excessive_motion" if motion_count >= other_count else "low_signal_quality"
        snrs = [w.snr_db for w in valid]
        return failed(reason, coverage=coverage, snr_db=float(np.median(snrs)) if snrs else None)

    rates = np.array([w.heart_rate_bpm for w in valid], dtype=float)
    snrs = np.array([w.snr_db for w in valid], dtype=float)
    hr = float(np.median(rates))
    median_snr = float(np.median(snrs))
    stability = float(np.mean(np.abs(rates - hr) <= c.stability_tolerance_bpm))

    beats = beat_intervals(x, fs, band, m, c.min_prominence)
    peak_hr = None
    agreement = None
    if beats.intervals_s.size >= c.min_intervals:
        peak_hr = 60.0 / float(np.median(beats.intervals_s))
        agreement = abs(peak_hr - hr) <= max(c.peak_tolerance_bpm, c.peak_tolerance_ratio * hr)

    snr_score = float(np.clip((median_snr - c.min_window_snr_db) / (c.good_snr_db - c.min_window_snr_db), 0.0, 1.0))
    confidence = 0.4 * snr_score + 0.3 * coverage + 0.3 * stability
    if not agreement:
        confidence *= c.peak_disagreement_penalty

    common = {
        "snr_db": median_snr,
        "coverage": coverage,
        "stability": stability,
        "peak_heart_rate_bpm": peak_hr,
        "peak_agreement": agreement,
        "beats": int(beats.peak_times_s.size),
        "confidence": confidence,
    }
    if stability < c.min_stability:
        return failed("unstable_estimate", **common)
    if confidence < c.min_confidence:
        return failed("low_signal_quality", **common)
    return HeartRateEstimate(
        algorithm=algorithm,
        status="ok",
        failure_reason=None,
        heart_rate_bpm=hr,
        quality_class=_quality_class(confidence),
        duration_s=duration_s,
        windows=windows,
        **common,
    )


def analyze_heart_rate(result: PipelineResult, config: HeartRateConfig | None = None) -> dict[str, HeartRateEstimate]:
    """Estimate heart rate for every algorithm in a pipeline result."""
    out: dict[str, HeartRateEstimate] = {}
    step_ms = 1000.0 / result.fs
    for name, r in result.results.items():
        offset = round((r.t_ms[0] - result.t_ms[0]) / step_ms) if r.t_ms.size else 0
        motion = result.motion_mask[offset : offset + r.signal.size]
        out[name] = estimate_heart_rate(
            r.signal, r.t_ms, result.fs, result.band, motion, algorithm=name, flat=r.flat, config=config
        )
    return out
