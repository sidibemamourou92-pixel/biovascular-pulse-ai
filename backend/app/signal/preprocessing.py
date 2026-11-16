"""Trace preparation: segmentation, uniform resampling, detrending,
normalisation and illumination compensation."""

from __future__ import annotations

import math

import numpy as np
from scipy.linalg import solveh_banded

from app.signal.validation import EPS, SignalValidationError, validate_timestamps

MAX_GAP_MS = 250.0


def split_segments(t_ms: np.ndarray, valid: np.ndarray, max_gap_ms: float = MAX_GAP_MS) -> list[tuple[int, int]]:
    """Contiguous runs of valid samples whose consecutive gaps are <= max_gap_ms.

    Returns ``(start, stop)`` index pairs (stop exclusive).
    """
    t = np.asarray(t_ms, dtype=float)
    ok = np.asarray(valid, dtype=bool)
    segments: list[tuple[int, int]] = []
    start: int | None = None
    for i in range(t.size):
        if not ok[i]:
            if start is not None:
                segments.append((start, i))
                start = None
            continue
        if start is None:
            start = i
        elif t[i] - t[i - 1] > max_gap_ms:
            segments.append((start, i))
            start = i
    if start is not None:
        segments.append((start, t.size))
    return segments


def uniform_grid(t_ms: np.ndarray, fs: float) -> np.ndarray:
    t = validate_timestamps(t_ms)
    step = 1000.0 / fs
    n = math.floor((t[-1] - t[0]) / step + 1e-9) + 1
    return t[0] + np.arange(n) * step


def resample_uniform(t_ms: np.ndarray, values: np.ndarray, fs: float) -> tuple[np.ndarray, np.ndarray]:
    """Linear interpolation of each column onto a uniform grid starting at t[0]."""
    t = validate_timestamps(t_ms)
    v = np.asarray(values, dtype=float)
    if v.ndim == 1:
        v = v[:, None]
    if v.shape[0] != t.size:
        raise SignalValidationError("shape", "Timestamps and values must have the same length.")
    grid = uniform_grid(t, fs)
    out = np.column_stack([np.interp(grid, t, v[:, c]) for c in range(v.shape[1])])
    return grid, out


def smoothness_priors_lambda(fs: float, cutoff_hz: float = 0.4) -> float:
    """Regularisation giving a trend cut-off near ``cutoff_hz`` at sampling rate ``fs``."""
    return 1.0 / (2.0 - 2.0 * math.cos(2.0 * math.pi * cutoff_hz / fs))


def detrend_smoothness_priors(x: np.ndarray, lam: float) -> np.ndarray:
    """Smoothness-priors detrending (Tarvainen et al., IEEE TBME 2002).

    Solves ``(I + λ² D₂ᵀD₂) z = x`` for the trend ``z`` and returns ``x − z``.
    The system is symmetric positive-definite and pentadiagonal, solved in O(n).
    """
    x = np.asarray(x, dtype=float)
    n = x.size
    if n < 4:
        raise SignalValidationError("too_short", "At least 4 samples are required to detrend.")
    lam2 = lam * lam
    # Diagonals of D₂ᵀD₂ (second-difference operator), upper banded form for solveh_banded.
    d0 = np.full(n, 6.0)
    d0[[0, -1]] = 1.0
    d0[[1, -2]] = 5.0
    d1 = np.full(n - 1, -4.0)
    d1[[0, -1]] = -2.0
    d2 = np.ones(n - 2)
    ab = np.zeros((3, n))
    ab[2] = 1.0 + lam2 * d0
    ab[1, 1:] = lam2 * d1
    ab[0, 2:] = lam2 * d2
    trend = solveh_banded(ab, x)
    return x - trend


def normalize_by_mean(x: np.ndarray) -> np.ndarray:
    """Temporal normalisation: x / mean(x) − 1, per column."""
    x = np.asarray(x, dtype=float)
    return x / x.mean(axis=0) - 1.0


# Pulse signals from the algorithms are in relative (normalised) units; even a
# small face region quantised to 8 bits resolves ~1e-5, so anything below this
# is floating-point residue, not signal.
FLAT_STD = 1e-10


def zscore(x: np.ndarray, min_std: float = EPS) -> tuple[np.ndarray, bool]:
    """Zero-mean, unit-variance. Returns (signal, flat) where flat means no variance."""
    x = np.asarray(x, dtype=float)
    centered = x - x.mean()
    sd = centered.std()
    if sd < max(min_std, EPS):
        return np.zeros_like(centered), True
    return centered / sd, False


def compensate_illumination(rgb: np.ndarray, background: np.ndarray) -> np.ndarray:
    """Remove the component of each skin trace explained by background intensity.

    A windowed least-squares variant of the illumination rectification of
    Li et al. (CVPR 2014): background light changes affect skin and background
    alike, so the background-correlated part of the normalised skin trace is
    subtracted. The pulse is absent from the background and is preserved.
    """
    skin = np.asarray(rgb, dtype=float)
    bg = np.asarray(background, dtype=float)
    if skin.shape != bg.shape:
        raise SignalValidationError("shape", "Background traces must match the skin traces.")
    out = np.empty_like(skin)
    for c in range(skin.shape[1]):
        mean_c = skin[:, c].mean()
        f = skin[:, c] / mean_c - 1.0
        f -= f.mean()
        b_mean = bg[:, c].mean()
        b = bg[:, c] / b_mean - 1.0 if b_mean > EPS else np.zeros_like(f)
        b = b - b.mean()
        bb = float(b @ b)
        beta = float(f @ b) / bb if bb > EPS else 0.0
        out[:, c] = (1.0 + f - beta * b) * mean_c
    return out


def luma(rgb: np.ndarray) -> np.ndarray:
    rgb = np.asarray(rgb, dtype=float)
    return 0.299 * rgb[:, 0] + 0.587 * rgb[:, 1] + 0.114 * rgb[:, 2]
