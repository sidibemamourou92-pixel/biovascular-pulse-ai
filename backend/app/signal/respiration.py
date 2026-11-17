"""Respiratory rate from respiratory modulation of the pulse — EXPERIMENTAL.

Breathing modulates the pulse in two ways that are measurable from beats
(Charlton et al., Physiol. Meas. 2016; Karlen et al., IEEE TBME 2013):

* AM — amplitude modulation: pulse amplitude (peak minus preceding trough of
  the beat-timing signal) changes with intrathoracic pressure;
* FM — frequency modulation: respiratory sinus arrhythmia changes the
  inter-beat interval.

Each modulation series (accepted beats only, from ``prv.detect_beats``) is
resampled to ``resample_hz``, linearly detrended and analysed with the same
band spectrum as heart rate (Hann, zero-padded, parabolic peak, guard bands)
in a breathing band from 8 /min up to the lower of 36 /min and
``nyquist_fraction`` × the heart rate (a series sampled once per beat cannot
represent faster breathing). The floor is 8 /min, not 6: slower oscillations of
heart rate and pulse amplitude (Mayer waves, ~0.1 Hz) are indistinguishable
from slow breathing with this method; on synthetic recordings without any
breathing modulation the 6 /min floor reported a rate in 15 % of sessions, the
8 /min floor in about 5 %.

A modulation is *valid* when its peak is not on a band edge and the share of
band power within ±``peak_halfwidth_hz`` of the peak reaches
``min_concentration`` (calibrated on synthetic beats without respiratory
modulation, see ``scripts/validate_prv_respiration.py``). The rate is
reported only when both modulations are valid and agree within
``max_disagreement_per_min`` ("smart fusion", Karlen et al. 2013); the value
is their mean. Otherwise: no value and a failure reason.

Limitations: AM is measured on the narrow-band beat-timing signal, where part
of FM is converted into AM, so the two indicators are not fully independent;
baseline (intensity) wander is not used because in camera recordings it is
dominated by head movement and lighting. Mirrors ``signal/respiration.ts``.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

import numpy as np

from app.signal.preprocessing import resample_uniform
from app.signal.prv import BeatSeries
from app.signal.spectrum import band_spectrum, spectral_peak

RespirationFailureReason = Literal[
    "heart_rate_unavailable",
    "insufficient_duration",
    "too_few_beats",
    "no_respiratory_modulation",
    "modulations_disagree",
]

RESPIRATION_FAILURE_MESSAGES: dict[str, str] = {
    "heart_rate_unavailable": "Breathing rate needs a heart-rate estimate that passed every check.",
    "insufficient_duration": "The recording was too short to estimate a breathing rate.",
    "too_few_beats": "Too few clean beats were detected to follow breathing.",
    "no_respiratory_modulation": "No clear breathing rhythm was found in the pulse.",
    "modulations_disagree": "The two breathing indicators in the pulse disagreed.",
}


@dataclass(frozen=True)
class RespirationConfig:
    resample_hz: float = 4.0
    band_low_hz: float = 8.0 / 60.0
    band_high_hz: float = 0.6
    nyquist_fraction: float = 0.45
    guard_hz: float = 0.05
    peak_halfwidth_hz: float = 0.05
    min_concentration: float = 0.5
    max_disagreement_per_min: float = 4.0
    min_duration_s: float = 30.0
    min_beats: int = 20


@dataclass
class ModulationEstimate:
    kind: Literal["AM", "FM"]
    valid: bool
    rate_per_min: float | None
    concentration: float
    at_band_edge: bool


@dataclass
class RespirationEstimate:
    algorithm: str
    status: Literal["ok", "failed"]
    failure_reason: RespirationFailureReason | None
    rate_per_min: float | None
    band_per_min: tuple[float, float] | None
    modulations: list[ModulationEstimate]


def linear_detrend(x: np.ndarray) -> np.ndarray:
    """Remove the least-squares line (closed form, mirrored exactly in TypeScript)."""
    n = x.size
    t = np.arange(n, dtype=float)
    tm = (n - 1) / 2.0
    xm = float(x.mean())
    slope = float(((t - tm) * (x - xm)).sum() / ((t - tm) ** 2).sum())
    return x - (xm + slope * (t - tm))


def modulation_spectrum_estimate(
    times_s: np.ndarray, values: np.ndarray, kind: Literal["AM", "FM"], band: tuple[float, float], c: RespirationConfig
) -> ModulationEstimate:
    _, u = resample_uniform(times_s * 1000.0, values.reshape(-1, 1), c.resample_hz)
    series = linear_detrend(u[:, 0])
    spec = band_spectrum(series, c.resample_hz, band, guard_hz=c.guard_hz)
    peak = spectral_peak(spec)
    total = float(spec.power.sum())
    near = float(spec.power[np.abs(spec.freqs - peak.frequency_hz) <= c.peak_halfwidth_hz].sum())
    concentration = near / total if total > 0 else 0.0
    valid = (not peak.at_band_edge) and concentration >= c.min_concentration
    return ModulationEstimate(kind, valid, 60.0 * peak.frequency_hz, concentration, peak.at_band_edge)


def estimate_respiration(
    beats: BeatSeries | None,
    fs: float,
    heart_rate_bpm: float | None,
    *,
    algorithm: str,
    config: RespirationConfig | None = None,
) -> RespirationEstimate:
    """``beats`` come from ``prv.detect_beats`` (present whenever a heart rate exists)."""
    c = config or RespirationConfig()

    def failed(reason: RespirationFailureReason, modulations=None, band=None) -> RespirationEstimate:
        return RespirationEstimate(algorithm, "failed", reason, None, band, modulations or [])

    if heart_rate_bpm is None or beats is None:
        return failed("heart_rate_unavailable")
    x = beats.signal
    if (x.size - 1) / fs + 1.0 / fs < c.min_duration_s:
        return failed("insufficient_duration")

    high = min(c.band_high_hz, c.nyquist_fraction * heart_rate_bpm / 60.0)
    band = (c.band_low_hz, high)
    band_per_min = (60.0 * band[0], 60.0 * band[1])

    am_t, am_v, fm_t, fm_v = [], [], [], []
    for j, interval in enumerate(beats.intervals):
        if interval.status != "accepted":
            continue
        start, end = beats.peaks[j], beats.peaks[j + 1]
        am_t.append(beats.times_s[j + 1])
        am_v.append(x[end] - x[start : end + 1].min())
        fm_t.append(beats.times_s[j + 1])
        fm_v.append(interval.ibi_s)
    if len(am_t) < c.min_beats or am_t[-1] - am_t[0] + 1.0 / fs < c.min_duration_s * 0.8:
        return failed("too_few_beats", band=band_per_min)

    modulations = [
        modulation_spectrum_estimate(np.array(am_t), np.array(am_v), "AM", band, c),
        modulation_spectrum_estimate(np.array(fm_t), np.array(fm_v), "FM", band, c),
    ]
    valid = [m for m in modulations if m.valid]
    if len(valid) < 2:
        return failed("no_respiratory_modulation", modulations, band_per_min)
    am, fm = valid
    if abs(am.rate_per_min - fm.rate_per_min) > c.max_disagreement_per_min:
        return failed("modulations_disagree", modulations, band_per_min)
    return RespirationEstimate(
        algorithm, "ok", None, (am.rate_per_min + fm.rate_per_min) / 2.0, band_per_min, modulations
    )
