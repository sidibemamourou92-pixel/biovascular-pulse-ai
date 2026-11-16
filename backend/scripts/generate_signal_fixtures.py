"""Generate cross-validation fixtures for the TypeScript signal library.

Run from ``backend/``:

    .venv/bin/python scripts/generate_signal_fixtures.py

Every stage of the Python reference engine (SciPy filters, preprocessing,
each algorithm, the full pipeline) is evaluated on SYNTHETIC traces and the
results are written to
``frontend/src/features/analysis/signal/__fixtures__/reference.json``.
The frontend test-suite asserts that the browser implementation reproduces
them. Re-run after any change to the engine.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from scipy import signal as sps

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

from app.signal import ENGINE_VERSION, PipelineConfig, extract_pulse_signals  # noqa: E402
from app.signal.algorithms import ALGORITHMS  # noqa: E402
from app.signal.filters import butter_bandpass_sos  # noqa: E402
from app.signal.motion import detect_motion_artifacts  # noqa: E402
from app.signal.preprocessing import (  # noqa: E402
    compensate_illumination,
    detrend_smoothness_priors,
    luma,
    resample_uniform,
    smoothness_priors_lambda,
)
from app.signal.synthetic import SyntheticConfig, generate  # noqa: E402

OUT = BACKEND.parent / "frontend" / "src" / "features" / "analysis" / "signal" / "__fixtures__" / "reference.json"
FS = 30.0
BAND = (0.7, 4.0)


def arr(x) -> list:
    return np.asarray(x, dtype=float).tolist()


def build_fixtures() -> dict:
    """Compute every fixture from the current engine (deterministic: fixed seeds, no I/O)."""
    rng = np.random.default_rng(42)
    fixtures: dict = {
        "generated_by": "backend/scripts/generate_signal_fixtures.py",
        "engine_version": ENGINE_VERSION,
        "note": "SYNTHETIC test data only - not real measurements.",
        "fs": FS,
        "band": list(BAND),
    }

    # Butterworth magnitude responses (section pairing may differ, responses must not).
    freqs = np.linspace(0.05, 14.9, 60)
    fixtures["butter"] = []
    for order in (1, 2, 3, 4):
        sos = butter_bandpass_sos(*BAND, FS, order)
        _, h = sps.sosfreqz(sos, worN=freqs, fs=FS)
        fixtures["butter"].append({"order": order, "freqs": arr(freqs), "magnitude": arr(np.abs(h))})

    # Zero-phase filtering of an arbitrary signal.
    x = rng.normal(size=240) + np.sin(np.arange(240) / 4.0) + np.linspace(0, 3, 240)
    fixtures["sosfiltfilt"] = {
        order: {"x": arr(x), "y": arr(sps.sosfiltfilt(butter_bandpass_sos(*BAND, FS, order), x))} for order in (1, 2, 3)
    }

    lam = smoothness_priors_lambda(FS)
    fixtures["detrend"] = {"lambda": lam, "x": arr(x), "y": arr(detrend_smoothness_priors(x, lam))}

    # Synthetic recording: jitter, noise, in-band flicker, a tracking gap and a shadow.
    traces = generate(
        SyntheticConfig(
            duration_s=12,
            heart_rate_bpm=84,
            noise_std=0.15,
            timestamp_jitter_ms=6,
            flicker_amplitude=0.004,
            flicker_hz=1.1,
            seed=11,
        )
    )
    rgb = traces.rgb.copy()
    rgb[270:, :] *= 0.94  # sudden shadow at 9 s
    n = traces.t_ms.size
    valid = np.ones(n, dtype=bool)
    valid[15:20] = False
    center = np.column_stack([320 + rng.normal(0, 0.3, n), 230 + rng.normal(0, 0.3, n)])
    center[180:186, 0] += np.linspace(0, 40, 6)  # quick head movement at 6 s
    width = 180 + rng.normal(0, 0.2, n)

    grid, uniform = resample_uniform(traces.t_ms, np.hstack([rgb, traces.background]), FS)
    rgb_u = uniform[:, :3]
    fixtures["input"] = {
        "t_ms": arr(traces.t_ms),
        "rgb": arr(rgb),
        "background": arr(traces.background),
        "valid": valid.tolist(),
        "center": arr(center),
        "width": arr(width),
    }
    fixtures["uniform"] = {
        "t_ms": arr(grid),
        "rgb": arr(rgb_u),
        "background": arr(uniform[:, 3:]),
        "compensated": arr(compensate_illumination(rgb_u, uniform[:, 3:])),
        "motion_mask": detect_motion_artifacts(luma(rgb_u), FS).tolist(),
    }
    fixtures["algorithms"] = {}
    for name, algorithm in ALGORITHMS.items():
        out = algorithm.extract(rgb_u, FS, BAND)
        fixtures["algorithms"][name] = {"signal": arr(out.signal), "valid": [out.valid_start, out.valid_stop]}

    result = extract_pulse_signals(
        traces.t_ms,
        rgb,
        background=traces.background,
        valid=valid,
        center_xy=center,
        face_width=width,
        config=PipelineConfig(fs=FS, band=BAND),
    )
    fixtures["pipeline"] = {
        "segment": [result.segment_start_ms, result.segment_end_ms],
        "t_ms": arr(result.t_ms),
        "motion_mask": result.motion_mask.tolist(),
        "results": {
            name: {
                "t_ms": arr(r.t_ms),
                "signal": arr(r.signal),
                "flat": r.flat,
                "compensated": r.illumination_compensated,
            }
            for name, r in result.results.items()
        },
    }

    return fixtures


def main() -> None:
    fixtures = build_fixtures()
    OUT.write_text(json.dumps(fixtures, separators=(",", ":")) + "\n")
    print(f"wrote {OUT.relative_to(BACKEND.parent)} ({OUT.stat().st_size / 1024:.0f} KiB)")


if __name__ == "__main__":
    main()
