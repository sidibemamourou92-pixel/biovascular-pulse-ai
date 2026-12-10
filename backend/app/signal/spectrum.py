"""Band-limited power spectrum, spectral peak and blind signal-to-noise ratio.

Every quantity is computed on one analysis window of a pulse signal that is
already band-passed and z-scored by the pipeline.

* Spectrum: Hann-windowed periodogram, zero-padded so that bins are at most
  ``resolution_hz`` apart, evaluated only on bins inside the pass band.
* Peak: highest in-band bin refined by parabolic interpolation. The window is
  flagged when that maximum sits on the first or last in-band bin, or when a
  bin in the ``LEAKAGE_GUARD_HZ`` guard bands just outside the pass band is
  stronger: the dominant component is then outside the physiological range
  (e.g. respiration) and what appears in the band is its spectral leakage.
* SNR (de Haan & Jeanne, IEEE TBME 2013): power within ±0.1 Hz of the peak
  frequency plus ±0.2 Hz of its first harmonic, over the remaining in-band
  power, in dB. Used blind (around the estimated peak, not a reference HR).

Mirrors ``frontend/src/features/analysis/signal/spectrum.ts``.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np

from app.signal.validation import EPS, SignalValidationError

DEFAULT_RESOLUTION_HZ = 0.005
FUNDAMENTAL_HALFWIDTH_HZ = 0.1
HARMONIC_HALFWIDTH_HZ = 0.2
LEAKAGE_GUARD_HZ = 0.3


def fft_length(n: int, fs: float, resolution_hz: float = DEFAULT_RESOLUTION_HZ) -> int:
    """Smallest power of two ≥ n giving bins at most ``resolution_hz`` apart."""
    target = max(n, math.ceil(fs / resolution_hz))
    return 1 << (target - 1).bit_length()


@dataclass
class BandSpectrum:
    freqs: np.ndarray
    power: np.ndarray
    bin_hz: float
    # Strongest bin in the guard bands outside the pass band (0 when none).
    guard_max: float


def band_spectrum(
    x: np.ndarray,
    fs: float,
    band: tuple[float, float],
    resolution_hz: float = DEFAULT_RESOLUTION_HZ,
    guard_hz: float = LEAKAGE_GUARD_HZ,
) -> BandSpectrum:
    x = np.asarray(x, dtype=float)
    n = x.size
    if n < 8 or not np.isfinite(x).all():
        raise SignalValidationError("invalid_window", "A spectrum needs at least 8 finite samples.")
    nfft = fft_length(n, fs, resolution_hz)
    window = np.hanning(n)
    spectrum = np.fft.rfft((x - x.mean()) * window, nfft)
    k_lo = math.ceil(band[0] * nfft / fs)
    k_hi = math.floor(band[1] * nfft / fs)
    norm = float(window @ window)
    k = np.arange(k_lo, k_hi + 1)
    power = np.abs(spectrum[k]) ** 2 / norm
    g_lo = max(1, math.ceil((band[0] - guard_hz) * nfft / fs))
    g_hi = min(nfft // 2, math.floor((band[1] + guard_hz) * nfft / fs))
    guard = np.r_[np.arange(g_lo, k_lo), np.arange(k_hi + 1, g_hi + 1)]
    guard_max = float((np.abs(spectrum[guard]) ** 2 / norm).max()) if guard.size else 0.0
    return BandSpectrum(freqs=k * fs / nfft, power=power, bin_hz=fs / nfft, guard_max=guard_max)


@dataclass
class SpectralPeak:
    frequency_hz: float
    at_band_edge: bool


def spectral_peak(spec: BandSpectrum) -> SpectralPeak:
    p = spec.power
    i = int(np.argmax(p))
    if i == 0 or i == p.size - 1 or spec.guard_max > p[i]:
        return SpectralPeak(float(spec.freqs[i]), True)
    a, b, c = p[i - 1], p[i], p[i + 1]
    denom = a - 2.0 * b + c
    delta = 0.5 * (a - c) / denom if denom < 0 else 0.0
    return SpectralPeak(float(spec.freqs[i] + delta * spec.bin_hz), False)


def snr_db(
    spec: BandSpectrum,
    f0: float,
    fundamental_halfwidth_hz: float = FUNDAMENTAL_HALFWIDTH_HZ,
    harmonic_halfwidth_hz: float = HARMONIC_HALFWIDTH_HZ,
) -> float:
    f = spec.freqs
    in_template = (np.abs(f - f0) <= fundamental_halfwidth_hz) | (np.abs(f - 2.0 * f0) <= harmonic_halfwidth_hz)
    signal = float(spec.power[in_template].sum())
    noise = float(spec.power[~in_template].sum())
    return 10.0 * math.log10(max(signal, EPS) / max(noise, EPS))
