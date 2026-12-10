"""Realistic SYNTHETIC skin-colour traces for software testing only.

Model (after the skin reflection model of Wang et al., IEEE TBME 2017):

    C_k(t) = I(t) · c_k · (1 − a · pbv_k · p(t)) + noise

* ``p(t)``  blood-volume pulse with a systolic peak, dicrotic notch, slow
  heart-rate variability, optional respiratory sinus arrhythmia (heart-rate
  modulation at the breathing frequency) and respiratory amplitude modulation;
* ``pbv``   relative pulsatile strength per channel (blood-volume signature,
  de Haan & van Leest, Physiol. Meas. 2014);
* ``I(t)``  illumination: slow drift plus optional in-band flicker;
* noise     sensor noise on the region means; optional timestamp jitter.

Values generated here are never real measurements and must never be
presented as such.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np


@dataclass(frozen=True)
class SyntheticConfig:
    duration_s: float = 30.0
    fs: float = 30.0
    heart_rate_bpm: float = 72.0
    hr_variation_bpm: float = 2.0
    hr_variation_hz: float = 0.1
    respiration_hz: float = 0.25
    # Respiratory sinus arrhythmia: heart-rate modulation amplitude at respiration_hz.
    rsa_bpm: float = 0.0
    # Respiratory amplitude modulation of the pulse (relative).
    respiratory_am: float = 0.15
    pulse_amplitude: float = 0.006
    skin_rgb: tuple[float, float, float] = (180.0, 130.0, 110.0)
    background_rgb: tuple[float, float, float] = (120.0, 120.0, 120.0)
    pbv: tuple[float, float, float] = (0.33, 0.77, 0.53)
    illumination_drift: float = 0.02
    flicker_amplitude: float = 0.0
    flicker_hz: float = 1.7
    noise_std: float = 0.05
    timestamp_jitter_ms: float = 0.0
    seed: int = 0


@dataclass
class SyntheticTraces:
    t_ms: np.ndarray
    rgb: np.ndarray
    background: np.ndarray
    pulse: np.ndarray  # ground-truth blood volume, zero mean / unit variance
    heart_rate_hz: np.ndarray
    beat_times_s: np.ndarray  # ground-truth systolic peak times


# Phase of the systolic maximum within one cycle of ``pulse_waveform``.
_THETA = np.linspace(0.0, 2 * np.pi, 200_001)


def pulse_waveform(phase: np.ndarray) -> np.ndarray:
    """Blood-volume pulse shape: sharp systolic rise, dicrotic notch, slow decay."""
    return np.sin(phase) + 0.35 * np.sin(2 * phase + 0.7) + 0.1 * np.sin(3 * phase + 1.4)


def _phase(c: SyntheticConfig, t: np.ndarray) -> np.ndarray:
    """Analytic integral of the instantaneous heart-rate frequency."""
    f0 = c.heart_rate_bpm / 60.0
    df = c.hr_variation_bpm / 60.0
    phase = f0 * t - df / (2 * np.pi * c.hr_variation_hz) * np.cos(2 * np.pi * c.hr_variation_hz * t)
    if c.rsa_bpm:
        dr = c.rsa_bpm / 60.0
        phase = phase - dr / (2 * np.pi * c.respiration_hz) * np.cos(2 * np.pi * c.respiration_hz * t)
    return 2 * np.pi * phase


def beat_times(c: SyntheticConfig) -> np.ndarray:
    """Times (s) at which the noise-free pulse reaches its systolic maximum."""
    peak_phase = float(_THETA[np.argmax(pulse_waveform(_THETA))])
    tt = np.arange(0.0, c.duration_s + 1.0 / c.fs, 1e-4)
    ph = _phase(c, tt)
    k = np.arange(np.ceil((ph[0] - peak_phase) / (2 * np.pi)), np.floor((ph[-1] - peak_phase) / (2 * np.pi)) + 1)
    return np.interp(peak_phase + 2 * np.pi * k, ph, tt)


def generate(config: SyntheticConfig | None = None) -> SyntheticTraces:
    c = config or SyntheticConfig()
    rng = np.random.default_rng(c.seed)
    n = round(c.duration_s * c.fs)
    nominal = np.arange(n) / c.fs
    if c.timestamp_jitter_ms > 0:
        jitter = rng.uniform(-c.timestamp_jitter_ms, c.timestamp_jitter_ms, n) / 1000.0
        t = nominal + np.clip(jitter, -0.45 / c.fs, 0.45 / c.fs)
    else:
        t = nominal

    f0 = c.heart_rate_bpm / 60.0
    df = c.hr_variation_bpm / 60.0
    hr_hz = f0 + df * np.sin(2 * np.pi * c.hr_variation_hz * t)
    if c.rsa_bpm:
        hr_hz = hr_hz + c.rsa_bpm / 60.0 * np.sin(2 * np.pi * c.respiration_hz * t)
    phase = _phase(c, t)
    p = pulse_waveform(phase) * (1 + c.respiratory_am * np.sin(2 * np.pi * c.respiration_hz * t))
    p = (p - p.mean()) / p.std()

    illumination = (
        1.0
        + c.illumination_drift * np.sin(2 * np.pi * 0.05 * t)
        + c.flicker_amplitude * np.sin(2 * np.pi * c.flicker_hz * t)
        + 0.002 * np.sin(2 * np.pi * c.respiration_hz * t)
    )
    skin = np.column_stack(
        [
            illumination * c.skin_rgb[k] * (1 - c.pulse_amplitude * c.pbv[k] * p) + rng.normal(0, c.noise_std, n)
            for k in range(3)
        ]
    )
    background = np.column_stack([illumination * c.background_rgb[k] + rng.normal(0, c.noise_std, n) for k in range(3)])
    return SyntheticTraces(
        t_ms=t * 1000.0, rgb=skin, background=background, pulse=p, heart_rate_hz=hr_hz, beat_times_s=beat_times(c)
    )


def dominant_frequency(signal: np.ndarray, fs: float, band: tuple[float, float] = (0.7, 4.0)) -> float:
    """Frequency (Hz) of the largest in-band periodogram peak — a test helper,
    not the heart-rate estimator (which arrives in phase 5)."""
    padded = np.zeros(max(signal.size, 8192))
    padded[: signal.size] = signal - signal.mean()
    spectrum = np.abs(np.fft.rfft(padded)) ** 2
    freqs = np.fft.rfftfreq(padded.size, d=1.0 / fs)
    in_band = (freqs >= band[0]) & (freqs <= band[1])
    return float(freqs[in_band][np.argmax(spectrum[in_band])])
