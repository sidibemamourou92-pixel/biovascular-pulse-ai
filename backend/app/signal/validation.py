"""Input/output validation shared by every signal-processing step.

Errors carry a stable ``code`` so the API can return actionable messages.
"""

from __future__ import annotations

import math

import numpy as np

MIN_FS = 10.0
MAX_FS = 240.0
EPS = 1e-12


class SignalValidationError(ValueError):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


def validate_fs(fs: float) -> float:
    if not (isinstance(fs, int | float) and math.isfinite(fs) and MIN_FS <= fs <= MAX_FS):
        raise SignalValidationError("sampling_rate", f"Sampling rate must be between {MIN_FS} and {MAX_FS} Hz.")
    return float(fs)


def validate_band(band: tuple[float, float], fs: float) -> tuple[float, float]:
    low, high = band
    if not (0 < low < high < fs / 2):
        raise SignalValidationError("band", "Pass band must satisfy 0 < low < high < fs/2.")
    return float(low), float(high)


def validate_rgb(rgb: np.ndarray, fs: float, *, min_duration_s: float) -> np.ndarray:
    """Validate uniformly sampled RGB traces of shape (n, 3)."""
    arr = np.asarray(rgb, dtype=float)
    if arr.ndim != 2 or arr.shape[1] != 3:
        raise SignalValidationError("shape", "RGB traces must have shape (n, 3).")
    if not np.isfinite(arr).all():
        raise SignalValidationError("non_finite", "RGB traces contain NaN or infinite values.")
    validate_fs(fs)
    needed = math.ceil(min_duration_s * fs)
    if arr.shape[0] < needed:
        raise SignalValidationError(
            "too_short", f"At least {min_duration_s:g} s of signal ({needed} samples) is required."
        )
    if (arr.mean(axis=0) <= 0).any():
        raise SignalValidationError("non_positive", "Each colour channel must have a positive mean.")
    return arr


def validate_output(signal: np.ndarray, n: int) -> np.ndarray:
    out = np.asarray(signal, dtype=float)
    if out.shape != (n,) or not np.isfinite(out).all():
        raise SignalValidationError("invalid_output", "Algorithm produced an invalid signal.")
    return out


def validate_timestamps(t_ms: np.ndarray) -> np.ndarray:
    t = np.asarray(t_ms, dtype=float)
    if t.ndim != 1 or t.size < 2 or not np.isfinite(t).all():
        raise SignalValidationError("timestamps", "Timestamps must be a finite 1-D array.")
    if (np.diff(t) <= 0).any():
        raise SignalValidationError("timestamps", "Timestamps must be strictly increasing.")
    return t
