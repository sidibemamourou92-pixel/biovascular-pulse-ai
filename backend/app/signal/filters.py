"""Zero-phase Butterworth band-pass filtering (SciPy reference implementation)."""

from __future__ import annotations

import numpy as np
from scipy import signal as sps

from app.signal.validation import SignalValidationError, validate_band

DEFAULT_BAND = (0.7, 4.0)  # Hz — 42 to 240 beats per minute
DEFAULT_ORDER = 2  # prototype order; a band-pass doubles it (4th-order filter)


def butter_bandpass_sos(low_hz: float, high_hz: float, fs: float, order: int = DEFAULT_ORDER) -> np.ndarray:
    validate_band((low_hz, high_hz), fs)
    return sps.butter(order, [low_hz, high_hz], btype="bandpass", fs=fs, output="sos")


def padlen(sos: np.ndarray) -> int:
    """Edge-padding length used by :func:`scipy.signal.sosfiltfilt`."""
    n = sos.shape[0]
    return 3 * (2 * n + 1 - min(int((sos[:, 2] == 0).sum()), int((sos[:, 5] == 0).sum())))


def bandpass(
    x: np.ndarray, fs: float, band: tuple[float, float] = DEFAULT_BAND, order: int = DEFAULT_ORDER
) -> np.ndarray:
    sos = butter_bandpass_sos(band[0], band[1], fs, order)
    x = np.asarray(x, dtype=float)
    if x.shape[0] <= padlen(sos):
        raise SignalValidationError("too_short", "Signal is too short to filter.")
    return sps.sosfiltfilt(sos, x)
