"""Pulse-rate variability (PRV) from camera-detected beats — EXPERIMENTAL.

Camera PRV is derived from the timing of blood-volume pulse peaks. It is not
ECG-derived heart-rate variability (HRV): pulse transit time varies between
beats, the camera samples at ~30 frames per second, and beat times carry
estimation noise. Values are always reported as EXPERIMENTAL.

Method:

1. Prerequisite: a heart-rate estimate that passed every gate (``heart_rate``).
2. Beat timing signal: the pulse signal band-passed to ±``narrowband_hz``
   around the heart rate (zero-phase Butterworth). This keeps beat-to-beat
   rate changes up to 0.6 Hz (breathing up to 36 breaths/min) and removes the
   wide-band noise that otherwise makes the peak position jump within a beat
   (on synthetic data: beat-timing error 48 ms → 15 ms at moderate noise).
3. Timing-noise gate: from the spectrum around the heart rate, the noise
   floor is estimated on the flanks (``core_hz``…``narrowband_hz`` away from
   the heart rate; median, robust to physiological sidebands) and the
   beat-timing noise predicted as
   sigma_t = sqrt(N / 2S) / (2 pi f_HR). PRV is refused above
   ``max_timing_noise_ms``: timing noise inflates RMSSD by about
   sqrt(6)·sigma_t, so low variability cannot be distinguished from noise.
4. Beats: peaks as in ``peaks.py`` with a refractory distance of
   ``refractory_fraction`` of the cardiac period, refined to sub-sample times.
5. Intervals between consecutive beats are rejected when they overlap a
   motion-artifact region, when the interval is outside the pass band, or
   when it deviates from the median of its ``local_window`` neighbours by more
   than ``max_deviation_ratio`` (ectopic beats, missed or extra detections).
6. Time-domain indices over accepted intervals (Task Force 1996 definitions):
   mean IBI, SDNN (sample SD), RMSSD and pNN50 over successive differences of
   *adjacent* accepted intervals only.
7. Gates — any failure yields no values: source frame rate, duration,
   timing noise, artifact fraction, number of intervals and successive
   differences. SDNN is
   additionally reported only for recordings of at least
   ``min_duration_sdnn_s``. Frequency-domain indices (LF/HF) need several
   minutes of data and are not computed.

Known bias: at low heart rates (< ~65 bpm) with strong respiratory amplitude
modulation, band-pass filtering converts part of the amplitude modulation into
beat-timing modulation and RMSSD reads high (synthetic worst case +30 ms).
Template-matching beat timing was evaluated and not adopted (no overall gain).

Thresholds are provisional. Mirrors ``frontend/src/features/analysis/signal/prv.ts``.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from itertools import pairwise
from typing import Literal

import numpy as np
from scipy.signal import find_peaks

from app.signal.filters import bandpass
from app.signal.heart_rate import HeartRateEstimate
from app.signal.peaks import DEFAULT_MIN_PROMINENCE, refine_peak_times
from app.signal.spectrum import band_spectrum

IntervalStatus = Literal["accepted", "motion", "out_of_range", "outlier"]
PrvFailureReason = Literal[
    "heart_rate_unavailable",
    "frame_rate_too_low",
    "insufficient_duration",
    "timing_noise_too_high",
    "too_many_artifacts",
    "too_few_beats",
]

# The spectral estimate underestimates the beat-timing noise actually measured
# against ground truth by this factor (median on synthetic recordings,
# scripts/validate_prv_respiration.py); used for the reported noise floors.
TIMING_NOISE_CALIBRATION = 1.7

PRV_FAILURE_MESSAGES: dict[str, str] = {
    "heart_rate_unavailable": "Pulse-rate variability needs a heart-rate estimate that passed every check.",
    "frame_rate_too_low": "The camera frame rate was too low to time individual beats.",
    "insufficient_duration": "The recording was too short for pulse-rate variability.",
    "timing_noise_too_high": "The signal was too noisy to time individual beats precisely enough.",
    "too_many_artifacts": "Too many beats were affected by movement or irregular detection.",
    "too_few_beats": "Too few clean consecutive beats were detected.",
}


@dataclass(frozen=True)
class PrvConfig:
    narrowband_hz: float = 0.6
    core_hz: float = 0.4
    filter_order: int = 2
    # Calibrated on synthetic recordings (scripts/validate_prv_respiration.py):
    # at 4 ms the RMSSD error has median +3 ms and 90th percentile 12 ms.
    max_timing_noise_ms: float = 4.0
    refractory_fraction: float = 0.5
    min_prominence: float = DEFAULT_MIN_PROMINENCE
    local_window: int = 7
    max_deviation_ratio: float = 0.2
    min_source_fps: float = 25.0
    # A 30 s acquisition yields ~29.9 s of signal; ultra-short RMSSD from ~20-30 s is common practice.
    min_duration_s: float = 25.0
    # About one minute (a 60 s acquisition minus edge cropping).
    min_duration_sdnn_s: float = 58.0
    max_artifact_fraction: float = 0.2
    min_intervals: int = 25
    min_successive_differences: int = 20
    nn50_threshold_s: float = 0.05


@dataclass
class BeatInterval:
    start_s: float
    end_s: float
    ibi_s: float
    status: IntervalStatus


@dataclass
class BeatSeries:
    signal: np.ndarray  # narrow-band beat-timing signal the beats were found in
    peaks: np.ndarray  # sample indices
    times_s: np.ndarray  # refined peak times, from the first sample
    intervals: list[BeatInterval]


@dataclass
class PrvEstimate:
    algorithm: str
    status: Literal["ok", "failed"]
    failure_reason: PrvFailureReason | None
    duration_s: float
    beats: int
    intervals_total: int
    intervals_accepted: int
    artifact_fraction: float
    successive_differences: int
    timing_noise_ms: float | None = None
    # RMSSD that timing noise alone would produce (sqrt(6) * calibrated timing noise);
    # smaller RMSSD values cannot be distinguished from noise.
    rmssd_noise_floor_ms: float | None = None
    mean_ibi_ms: float | None = None
    mean_hr_bpm: float | None = None
    sdnn_ms: float | None = None
    rmssd_ms: float | None = None
    pnn50_pct: float | None = None
    # Why SDNN alone is unavailable while the other indices are reported.
    sdnn_note: str | None = None
    beat_series: BeatSeries | None = field(default=None, repr=False)


def _local_median(values: np.ndarray, i: int, half: int) -> float:
    lo, hi = max(0, i - half), min(values.size, i + half + 1)
    return float(np.median(values[lo:hi]))


def narrowband(heart_rate_bpm: float, fs: float, config: PrvConfig | None = None) -> tuple[float, float]:
    c = config or PrvConfig()
    f0 = heart_rate_bpm / 60.0
    return (max(0.1, f0 - c.narrowband_hz), min(0.45 * fs, f0 + c.narrowband_hz))


def beat_timing_signal(x: np.ndarray, fs: float, heart_rate_bpm: float, config: PrvConfig | None = None) -> np.ndarray:
    """Pulse signal band-passed around the heart rate."""
    c = config or PrvConfig()
    return bandpass(np.asarray(x, dtype=float), fs, narrowband(heart_rate_bpm, fs, c), c.filter_order)


def timing_noise_s(x: np.ndarray, fs: float, heart_rate_bpm: float, config: PrvConfig | None = None) -> float:
    """Predicted beat-timing noise (s) from the noise floor around the cardiac peak."""
    c = config or PrvConfig()
    f0 = heart_rate_bpm / 60.0
    spec = band_spectrum(x, fs, narrowband(heart_rate_bpm, fs, c), guard_hz=0.0)
    flank = np.abs(spec.freqs - f0) >= c.core_hz
    if not flank.any():
        return float("inf")
    # Median, not mean: discrete physiological sidebands (respiratory sinus
    # arrhythmia and its intermodulation products) occupy a few flank bins and
    # must not be counted as noise. For noise power (chi-squared, 2 d.o.f.) the
    # median is ln 2 times the mean.
    noise = float(np.median(spec.power[flank])) / np.log(2.0) * spec.power.size
    signal = float(spec.power.sum()) - noise
    if signal <= 0:
        return float("inf")
    return float(np.sqrt(noise / (2.0 * signal)) / (2.0 * np.pi * f0))


def detect_beats(
    x: np.ndarray,
    fs: float,
    band: tuple[float, float],
    motion: np.ndarray,
    heart_rate_bpm: float,
    config: PrvConfig | None = None,
) -> BeatSeries:
    c = config or PrvConfig()
    x = np.asarray(x, dtype=float)
    distance = max(int(np.ceil(fs / band[1])), int(np.ceil(c.refractory_fraction * fs * 60.0 / heart_rate_bpm)))
    peaks, _ = find_peaks(x, distance=distance, prominence=c.min_prominence)
    times = refine_peak_times(x, peaks, fs)
    ibis = np.diff(times)
    in_range = (ibis >= 1.0 / band[1]) & (ibis <= 1.0 / band[0])
    candidates = ibis[in_range]
    half = c.local_window // 2
    intervals: list[BeatInterval] = []
    k = 0  # index into candidates
    for j, ibi in enumerate(ibis):
        if not in_range[j]:
            status: IntervalStatus = "out_of_range"
        else:
            reference = _local_median(candidates, k, half)
            k += 1
            if motion[peaks[j] : peaks[j + 1] + 1].any():
                status = "motion"
            elif abs(ibi - reference) > c.max_deviation_ratio * reference:
                status = "outlier"
            else:
                status = "accepted"
        intervals.append(BeatInterval(float(times[j]), float(times[j + 1]), float(ibi), status))
    return BeatSeries(signal=x, peaks=peaks.astype(int), times_s=times, intervals=intervals)


@dataclass
class TimeDomainIndices:
    accepted: int
    successive_differences: int
    mean_ibi_s: float | None
    sdnn_s: float | None
    rmssd_s: float | None
    pnn50: float | None


def time_domain_indices(intervals: list[BeatInterval], nn50_threshold_s: float = 0.05) -> TimeDomainIndices:
    """Mean IBI, SDNN (ddof=1), RMSSD and pNN50 (fraction); differences only between adjacent accepted intervals."""
    accepted = np.array([iv.ibi_s for iv in intervals if iv.status == "accepted"])
    diffs = np.array(
        [b.ibi_s - a.ibi_s for a, b in pairwise(intervals) if a.status == "accepted" and b.status == "accepted"]
    )
    return TimeDomainIndices(
        accepted=int(accepted.size),
        successive_differences=int(diffs.size),
        mean_ibi_s=float(accepted.mean()) if accepted.size else None,
        sdnn_s=float(accepted.std(ddof=1)) if accepted.size > 1 else None,
        rmssd_s=float(np.sqrt(np.mean(diffs**2))) if diffs.size else None,
        pnn50=float(np.mean(np.abs(diffs) > nn50_threshold_s)) if diffs.size else None,
    )


def estimate_prv(
    signal: np.ndarray,
    fs: float,
    band: tuple[float, float],
    motion: np.ndarray,
    heart_rate: HeartRateEstimate,
    *,
    source_fps: float | None = None,
    config: PrvConfig | None = None,
) -> PrvEstimate:
    c = config or PrvConfig()
    x = np.asarray(signal, dtype=float)
    duration_s = (x.size - 1) / fs if x.size else 0.0
    base = {"algorithm": heart_rate.algorithm, "duration_s": duration_s}

    def failed(reason: PrvFailureReason, **extra) -> PrvEstimate:
        values = {
            "beats": 0,
            "intervals_total": 0,
            "intervals_accepted": 0,
            "artifact_fraction": 0.0,
            "successive_differences": 0,
        }
        values.update(extra)
        return PrvEstimate(status="failed", failure_reason=reason, **base, **values)

    if heart_rate.status != "ok" or heart_rate.heart_rate_bpm is None:
        return failed("heart_rate_unavailable")
    hr = heart_rate.heart_rate_bpm
    # Beats are always detected once a heart rate exists: the breathing-rate
    # module uses them even when PRV's stricter gates below fail.
    series = detect_beats(beat_timing_signal(x, fs, hr, c), fs, band, np.asarray(motion, dtype=bool), hr, c)
    idx = time_domain_indices(series.intervals, c.nn50_threshold_s)
    total = len(series.intervals)
    artifact = (total - idx.accepted) / total if total else 1.0
    sigma_ms = 1000.0 * timing_noise_s(x, fs, hr, c)
    counts = {
        "beats": int(series.peaks.size),
        "intervals_total": total,
        "intervals_accepted": idx.accepted,
        "artifact_fraction": float(artifact),
        "successive_differences": idx.successive_differences,
        "timing_noise_ms": sigma_ms if np.isfinite(sigma_ms) else None,
        "rmssd_noise_floor_ms": float(np.sqrt(6.0) * TIMING_NOISE_CALIBRATION * sigma_ms)
        if np.isfinite(sigma_ms)
        else None,
        "beat_series": series,
    }
    if source_fps is not None and source_fps < c.min_source_fps:
        return failed("frame_rate_too_low", **counts)
    if duration_s + 1.0 / fs < c.min_duration_s:
        return failed("insufficient_duration", **counts)
    if not sigma_ms <= c.max_timing_noise_ms:
        return failed("timing_noise_too_high", **counts)
    if artifact > c.max_artifact_fraction:
        return failed("too_many_artifacts", **counts)
    if idx.accepted < c.min_intervals or idx.successive_differences < c.min_successive_differences:
        return failed("too_few_beats", **counts)

    sdnn = None
    note = None
    if duration_s + 1.0 / fs >= c.min_duration_sdnn_s:
        sdnn = 1000.0 * idx.sdnn_s
    else:
        note = "SDNN needs about one minute of recording."
    return PrvEstimate(
        status="ok",
        failure_reason=None,
        **base,
        **counts,
        mean_ibi_ms=1000.0 * idx.mean_ibi_s,
        mean_hr_bpm=60.0 / idx.mean_ibi_s,
        sdnn_ms=sdnn,
        rmssd_ms=1000.0 * idx.rmssd_s,
        pnn50_pct=100.0 * idx.pnn50,
        sdnn_note=note,
    )
