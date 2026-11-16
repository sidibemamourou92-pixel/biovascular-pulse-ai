"""rPPG extraction pipeline (reference implementation).

    raw samples (timestamps, skin RGB means, optional background RGB and head
    position) → valid segment → uniform resampling → motion-artifact mask →
    optional illumination compensation → algorithm → band-pass (zero-phase) →
    sign orientation → z-score

Output signals are in arbitrary units (z-scores): camera rPPG amplitude is not
calibrated. No physiological value (heart rate etc.) is derived here.
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass, field
from typing import Literal

import numpy as np

from app.signal.algorithms import ALGORITHMS
from app.signal.filters import DEFAULT_BAND, DEFAULT_ORDER, bandpass
from app.signal.motion import detect_motion_artifacts
from app.signal.preprocessing import (
    FLAT_STD,
    MAX_GAP_MS,
    compensate_illumination,
    luma,
    resample_uniform,
    split_segments,
    zscore,
)
from app.signal.validation import SignalValidationError, validate_band, validate_fs, validate_timestamps

ENGINE_NAME = "bvp-signal"
ENGINE_VERSION = "0.4.0"


@dataclass(frozen=True)
class PipelineConfig:
    fs: float = 30.0
    band: tuple[float, float] = DEFAULT_BAND
    filter_order: int = DEFAULT_ORDER
    max_gap_ms: float = MAX_GAP_MS
    min_duration_s: float = 4.0
    segment: Literal["longest", "latest"] = "longest"
    # Background-referenced compensation for the methods without intrinsic
    # robustness to intensity changes: GREEN (no colour model) and ICA (whose
    # component selection can lock onto in-band light flicker). CHROM and POS
    # cancel intensity changes by construction.
    illumination_compensation: frozenset[str] = field(default_factory=lambda: frozenset({"GREEN", "ICA"}))


@dataclass
class AlgorithmResult:
    algorithm: str
    t_ms: np.ndarray
    signal: np.ndarray
    flat: bool
    illumination_compensated: bool


@dataclass
class AlgorithmError:
    code: str
    message: str


@dataclass
class PipelineResult:
    fs: float
    band: tuple[float, float]
    segment_start_ms: float
    segment_end_ms: float
    t_ms: np.ndarray
    rgb: np.ndarray
    motion_mask: np.ndarray
    results: dict[str, AlgorithmResult]
    # An algorithm that cannot process this segment (too short for its window,
    # degenerate input) is reported here; the others still return results.
    errors: dict[str, AlgorithmError] = field(default_factory=dict)


def _select_segment(t: np.ndarray, segments: list[tuple[int, int]], mode: str) -> tuple[int, int]:
    if mode == "latest":
        return segments[-1]
    # Longest by duration; on ties the latest wins.
    return max(reversed(segments), key=lambda s: t[s[1] - 1] - t[s[0]])


def extract_pulse_signals(
    t_ms: Iterable[float],
    rgb: Iterable[Iterable[float]],
    *,
    background: Iterable[Iterable[float]] | None = None,
    valid: Iterable[bool] | None = None,
    center_xy: Iterable[Iterable[float]] | None = None,
    face_width: Iterable[float] | None = None,
    algorithms: Iterable[str] | None = None,
    config: PipelineConfig | None = None,
) -> PipelineResult:
    config = config or PipelineConfig()
    fs = validate_fs(config.fs)
    band = validate_band(config.band, fs)
    t = validate_timestamps(np.asarray(list(t_ms) if not isinstance(t_ms, np.ndarray) else t_ms, dtype=float))
    x = np.asarray(rgb, dtype=float)
    n = t.size
    if x.shape != (n, 3) or not np.isfinite(x).all():
        raise SignalValidationError("shape", "RGB samples must be finite with shape (n, 3) matching timestamps.")

    names = list(algorithms) if algorithms is not None else list(ALGORITHMS)
    unknown = [a for a in names if a not in ALGORITHMS]
    if unknown or not names:
        raise SignalValidationError("algorithm", f"Unknown algorithm(s): {', '.join(unknown) or 'none'}.")

    columns = [x]
    bg = center = width = None
    if background is not None:
        bg = np.asarray(background, dtype=float)
        if bg.shape != (n, 3) or not np.isfinite(bg).all():
            raise SignalValidationError("shape", "Background samples must match the RGB samples.")
        columns.append(bg)
    if center_xy is not None and face_width is not None:
        center = np.asarray(center_xy, dtype=float)
        width = np.asarray(face_width, dtype=float).reshape(-1, 1)
        if center.shape != (n, 2) or width.shape != (n, 1):
            raise SignalValidationError("shape", "Head-position samples must match the RGB samples.")
        columns += [center, width]

    mask = np.ones(n, dtype=bool) if valid is None else np.asarray(list(valid), dtype=bool)
    segments = split_segments(t, mask, config.max_gap_ms)
    if not segments:
        raise SignalValidationError("no_valid_segment", "No valid samples to analyse.")
    start, stop = _select_segment(t, segments, config.segment)
    if (t[stop - 1] - t[start]) / 1000.0 < config.min_duration_s:
        raise SignalValidationError(
            "too_short", f"At least {config.min_duration_s:g} s of continuous face tracking is required."
        )

    grid, u = resample_uniform(t[start:stop], np.hstack(columns)[start:stop], fs)
    rgb_u = u[:, :3]
    col = 3
    bg_u = None
    if bg is not None:
        bg_u = u[:, col : col + 3]
        col += 3
    if center is not None:
        motion = detect_motion_artifacts(luma(rgb_u), fs, u[:, col : col + 2], u[:, col + 2])
    else:
        motion = detect_motion_artifacts(luma(rgb_u), fs)

    # Orientation reference: band-passed negative normalised green, whose peaks
    # are blood-volume maxima.
    green = rgb_u[:, 1]
    reference = bandpass(-(green / green.mean() - 1.0), fs, band, config.filter_order)

    results: dict[str, AlgorithmResult] = {}
    errors: dict[str, AlgorithmError] = {}
    for name in names:
        compensate = name in config.illumination_compensation and bg_u is not None
        source = compensate_illumination(rgb_u, bg_u) if compensate else rgb_u
        try:
            out = ALGORITHMS[name].extract(source, fs, band)
        except SignalValidationError as exc:
            errors[name] = AlgorithmError(exc.code, exc.message)
            continue
        sl = slice(out.valid_start, out.valid_stop)
        s = bandpass(out.signal[sl], fs, band, config.filter_order)
        ref = reference[sl]
        if float((s - s.mean()) @ (ref - ref.mean())) < 0:
            s = -s
        s, flat = zscore(s, FLAT_STD)
        results[name] = AlgorithmResult(name, grid[sl], s, flat, compensate)

    return PipelineResult(
        fs=fs,
        band=band,
        segment_start_ms=float(t[start]),
        segment_end_ms=float(t[stop - 1]),
        t_ms=grid,
        rgb=rgb_u,
        motion_mask=motion,
        results=results,
        errors=errors,
    )
