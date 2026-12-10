"""Systolic-peak detection and inter-beat intervals.

Peaks are local maxima at least ``1 / band_high`` seconds apart (the fastest
rate the pass band admits) with a minimum topographic prominence, exactly as
``scipy.signal.find_peaks(x, distance=..., prominence=...)``; the browser
implementation (``peaks.ts``) replicates that algorithm and is cross-validated
against SciPy. Peak times are refined to sub-sample precision by parabolic
interpolation.

Intervals are kept only between consecutive peaks that are both outside
motion-artifact regions and only when they correspond to a rate inside the
pass band. Used here as an independent cross-check of the spectral heart
rate; camera-derived intervals are *pulse* intervals (PRV), not ECG R-R
intervals (HRV).
"""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np
from scipy.signal import find_peaks

DEFAULT_MIN_PROMINENCE = 0.5  # z-score units


def peak_distance_samples(fs: float, band_high_hz: float) -> int:
    return max(1, math.ceil(fs / band_high_hz))


def detect_peaks(
    x: np.ndarray, fs: float, band_high_hz: float, min_prominence: float = DEFAULT_MIN_PROMINENCE
) -> np.ndarray:
    peaks, _ = find_peaks(
        np.asarray(x, dtype=float), distance=peak_distance_samples(fs, band_high_hz), prominence=min_prominence
    )
    return peaks.astype(int)


def refine_peak_times(x: np.ndarray, peaks: np.ndarray, fs: float) -> np.ndarray:
    """Peak times in seconds from the first sample, parabolically interpolated."""
    times = np.empty(peaks.size)
    for j, p in enumerate(peaks):
        delta = 0.0
        if 0 < p < x.size - 1:
            a, b, c = x[p - 1], x[p], x[p + 1]
            denom = a - 2.0 * b + c
            if denom < 0:
                delta = 0.5 * (a - c) / denom
        times[j] = (p + delta) / fs
    return times


@dataclass
class BeatIntervals:
    peak_times_s: np.ndarray
    intervals_s: np.ndarray


def beat_intervals(
    x: np.ndarray,
    fs: float,
    band: tuple[float, float],
    motion: np.ndarray | None = None,
    min_prominence: float = DEFAULT_MIN_PROMINENCE,
) -> BeatIntervals:
    x = np.asarray(x, dtype=float)
    peaks = detect_peaks(x, fs, band[1], min_prominence)
    times = refine_peak_times(x, peaks, fs)
    clean = np.ones(peaks.size, dtype=bool) if motion is None else ~np.asarray(motion, dtype=bool)[peaks]
    intervals = []
    for j in range(1, peaks.size):
        if not (clean[j] and clean[j - 1]):
            continue
        ibi = times[j] - times[j - 1]
        if 1.0 / band[1] <= ibi <= 1.0 / band[0]:
            intervals.append(ibi)
    return BeatIntervals(peak_times_s=times, intervals_s=np.asarray(intervals, dtype=float))
