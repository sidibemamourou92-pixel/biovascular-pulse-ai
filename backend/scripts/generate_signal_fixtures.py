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

from app.signal import ENGINE_VERSION, PipelineConfig, SignalValidationError, extract_pulse_signals  # noqa: E402
from app.signal.algorithms import ALGORITHMS  # noqa: E402
from app.signal.filters import butter_bandpass_sos  # noqa: E402
from app.signal.heart_rate import HeartRateEstimate, analyze_heart_rate, estimate_heart_rate  # noqa: E402
from app.signal.motion import detect_motion_artifacts  # noqa: E402
from app.signal.peaks import beat_intervals, detect_peaks, refine_peak_times  # noqa: E402
from app.signal.preprocessing import (  # noqa: E402
    compensate_illumination,
    detrend_smoothness_priors,
    luma,
    resample_uniform,
    smoothness_priors_lambda,
)
from app.signal.spectrum import band_spectrum, snr_db, spectral_peak  # noqa: E402
from app.signal.synthetic import SyntheticConfig, generate  # noqa: E402
from app.signal.variability import analyze_variability  # noqa: E402

OUT = BACKEND.parent / "frontend" / "src" / "features" / "analysis" / "signal" / "__fixtures__" / "reference.json"
FS = 30.0
BAND = (0.7, 4.0)


def arr(x) -> list:
    return np.asarray(x, dtype=float).tolist()


def estimate_json(e: HeartRateEstimate) -> dict:
    return {
        "status": e.status,
        "failure_reason": e.failure_reason,
        "heart_rate_bpm": e.heart_rate_bpm,
        "confidence": e.confidence,
        "quality_class": e.quality_class,
        "duration_s": e.duration_s,
        "snr_db": e.snr_db,
        "coverage": e.coverage,
        "stability": e.stability,
        "peak_heart_rate_bpm": e.peak_heart_rate_bpm,
        "peak_agreement": e.peak_agreement,
        "beats": e.beats,
        "windows": [
            {
                "start_ms": w.start_ms,
                "end_ms": w.end_ms,
                "status": w.status,
                "heart_rate_bpm": w.heart_rate_bpm,
                "snr_db": w.snr_db,
                "motion_fraction": w.motion_fraction,
            }
            for w in e.windows
        ],
    }


def heart_rate_fixtures(rng: np.random.Generator) -> dict:
    """Spectrum, peak and heart-rate stages, fed with pipeline outputs."""
    t = np.arange(300) / FS
    window = np.sin(2 * np.pi * 1.37 * t + 0.4) + 0.4 * np.sin(2 * np.pi * 2.74 * t) + 0.5 * rng.normal(size=300)
    spec = band_spectrum(window, FS, BAND)
    peak = spectral_peak(spec)
    leak = band_spectrum(np.sin(2 * np.pi * 0.45 * t), FS, BAND)
    spectrum = {
        "x": arr(window),
        "freqs": arr(spec.freqs),
        "power": arr(spec.power),
        "bin_hz": spec.bin_hz,
        "guard_max": spec.guard_max,
        "peak_hz": peak.frequency_hz,
        "at_band_edge": peak.at_band_edge,
        "snr_db": snr_db(spec, peak.frequency_hz),
        "leakage": {"guard_max": leak.guard_max, "at_band_edge": spectral_peak(leak).at_band_edge},
    }

    t2 = np.arange(600) / FS
    x = np.sin(2 * np.pi * 1.15 * t2) + 0.35 * np.sin(2 * np.pi * 2.3 * t2 + 0.7) + 0.35 * rng.normal(size=600)
    x[100:104] = x[100]  # a plateau
    motion = np.zeros(600, dtype=bool)
    motion[300:360] = True
    found = detect_peaks(x, FS, BAND[1])
    beats = beat_intervals(x, FS, BAND, motion)
    peaks = {
        "x": arr(x),
        "motion": motion.tolist(),
        "peaks": found.tolist(),
        "times_s": arr(refine_peak_times(x, found, FS)),
        "intervals_s": arr(beats.intervals_s),
    }

    cases = []
    traces = generate(
        SyntheticConfig(duration_s=30, heart_rate_bpm=78, noise_std=0.2, flicker_amplitude=0.003, seed=21)
    )
    center = np.column_stack([np.full(traces.t_ms.size, 320.0), np.full(traces.t_ms.size, 240.0)])
    center[500:530, 0] += 60 * np.sin(np.linspace(0, np.pi, 30))  # head movement at ~17 s
    width = np.full(traces.t_ms.size, 180.0)
    result = extract_pulse_signals(
        traces.t_ms, traces.rgb, background=traces.background, center_xy=center, face_width=width
    )
    estimates = analyze_heart_rate(result)
    step_ms = 1000.0 / result.fs
    for name in ("POS", "CHROM", "GREEN", "ICA"):
        r = result.results[name]
        offset = round((r.t_ms[0] - result.t_ms[0]) / step_ms)
        cases.append(
            {
                "name": f"pulse-78-{name}",
                "algorithm": name,
                "t_ms": arr(r.t_ms),
                "signal": arr(r.signal),
                "motion": result.motion_mask[offset : offset + r.signal.size].tolist(),
                "flat": r.flat,
                "expected": estimate_json(estimates[name]),
            }
        )

    noise = generate(SyntheticConfig(duration_s=20, pulse_amplitude=0.0, noise_std=0.2, seed=22))
    noise_result = extract_pulse_signals(noise.t_ms, noise.rgb, background=noise.background, algorithms=["POS"])
    r = noise_result.results["POS"]
    cases.append(
        {
            "name": "noise-only-POS",
            "algorithm": "POS",
            "t_ms": arr(r.t_ms),
            "signal": arr(r.signal),
            "motion": noise_result.motion_mask.tolist(),
            "flat": r.flat,
            "expected": estimate_json(analyze_heart_rate(noise_result)["POS"]),
        }
    )

    t3 = np.arange(900) / FS
    jump = np.where(t3 < 15, np.sin(2 * np.pi * 1.0 * t3), np.sin(2 * np.pi * 1.9 * t3))
    still = np.zeros(900, dtype=bool)
    cases.append(
        {
            "name": "rhythm-change",
            "algorithm": "POS",
            "t_ms": arr(t3 * 1000),
            "signal": arr(jump),
            "motion": still.tolist(),
            "flat": False,
            "expected": estimate_json(estimate_heart_rate(jump, t3 * 1000, FS, BAND, still, algorithm="POS")),
        }
    )
    return {"spectrum": spectrum, "peaks": peaks, "cases": cases}


def variability_fixtures() -> dict:
    """PRV and breathing rate, fed with pipeline outputs and the Python heart-rate estimate."""
    cases = []
    specs = [
        (
            "clean-rsa",
            dict(duration_s=60, heart_rate_bpm=68, rsa_bpm=5, respiration_hz=0.25, noise_std=0.0, seed=31),
            None,
        ),
        (
            "noisy",
            dict(
                duration_s=60,
                heart_rate_bpm=72,
                rsa_bpm=6,
                respiratory_am=0.3,
                respiration_hz=0.25,
                noise_std=0.05,
                seed=9,
            ),
            None,
        ),
        (
            "movement",
            dict(duration_s=60, heart_rate_bpm=80, rsa_bpm=3, respiration_hz=0.3, noise_std=0.0, seed=32),
            (900, 960),
        ),
        (
            "no-breathing",
            dict(duration_s=45, heart_rate_bpm=75, rsa_bpm=0.0, respiratory_am=0.0, noise_std=0.0, seed=33),
            None,
        ),
    ]
    for name, cfg, move in specs:
        traces = generate(SyntheticConfig(**cfg))
        n = traces.t_ms.size
        center = np.column_stack([np.full(n, 320.0), np.full(n, 240.0)])
        if move:
            a, b = move
            center[a:b, 0] += 50 * np.sin(np.linspace(0, np.pi, b - a))
        result = extract_pulse_signals(
            traces.t_ms,
            traces.rgb,
            background=traces.background,
            center_xy=center,
            face_width=np.full(n, 180.0),
            algorithms=["POS"],
        )
        hr = analyze_heart_rate(result)
        v = analyze_variability(result, hr, source_fps=30.0)["POS"]
        p, r = v.prv, v.respiration
        series = p.beat_series
        cases.append(
            {
                "name": name,
                "t_ms": arr(result.results["POS"].t_ms),
                "signal": arr(result.results["POS"].signal),
                "motion": result.motion_mask.tolist(),
                "heart_rate": {"status": hr["POS"].status, "heart_rate_bpm": hr["POS"].heart_rate_bpm},
                "source_fps": 30.0,
                "prv": {
                    "status": p.status,
                    "failure_reason": p.failure_reason,
                    "beats": p.beats,
                    "intervals_total": p.intervals_total,
                    "intervals_accepted": p.intervals_accepted,
                    "artifact_fraction": p.artifact_fraction,
                    "successive_differences": p.successive_differences,
                    "timing_noise_ms": p.timing_noise_ms,
                    "rmssd_noise_floor_ms": p.rmssd_noise_floor_ms,
                    "mean_ibi_ms": p.mean_ibi_ms,
                    "mean_hr_bpm": p.mean_hr_bpm,
                    "sdnn_ms": p.sdnn_ms,
                    "rmssd_ms": p.rmssd_ms,
                    "pnn50_pct": p.pnn50_pct,
                    "sdnn_note": p.sdnn_note,
                    "peaks": series.peaks.tolist() if series else None,
                    "times_s": arr(series.times_s) if series else None,
                    "interval_status": [i.status for i in series.intervals] if series else None,
                },
                "respiration": {
                    "status": r.status,
                    "failure_reason": r.failure_reason,
                    "rate_per_min": r.rate_per_min,
                    "band_per_min": list(r.band_per_min) if r.band_per_min else None,
                    "modulations": [
                        {
                            "kind": m.kind,
                            "valid": m.valid,
                            "rate_per_min": m.rate_per_min,
                            "concentration": m.concentration,
                            "at_band_edge": m.at_band_edge,
                            "depth": m.depth,
                            "noise_floor": m.noise_floor,
                        }
                        for m in r.modulations
                    ],
                },
            }
        )
    return {"cases": cases}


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
        try:
            out = algorithm.extract(rgb_u, FS, BAND)
        except SignalValidationError as exc:
            # e.g. ICA refusing a non-converged pulse component; the browser must refuse too.
            fixtures["algorithms"][name] = {"error": exc.code}
            continue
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

    fixtures["heart_rate"] = heart_rate_fixtures(np.random.default_rng(7))
    fixtures["variability"] = variability_fixtures()

    return fixtures


def main() -> None:
    fixtures = build_fixtures()
    OUT.write_text(json.dumps(fixtures, separators=(",", ":")) + "\n")
    print(f"wrote {OUT.relative_to(BACKEND.parent)} ({OUT.stat().st_size / 1024:.0f} KiB)")


if __name__ == "__main__":
    main()
