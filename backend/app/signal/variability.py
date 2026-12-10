"""Pulse-rate variability and breathing rate for every algorithm of a pipeline result.

Both are EXPERIMENTAL and are computed only for algorithms whose heart-rate
estimate passed every gate. Mirrors ``signal/variability.ts``.
"""

from __future__ import annotations

from dataclasses import dataclass

from app.signal.heart_rate import HeartRateEstimate
from app.signal.pipeline import PipelineResult
from app.signal.prv import PrvConfig, PrvEstimate, estimate_prv
from app.signal.respiration import RespirationConfig, RespirationEstimate, estimate_respiration


@dataclass
class VariabilityResult:
    prv: PrvEstimate
    respiration: RespirationEstimate


def analyze_variability(
    result: PipelineResult,
    heart_rates: dict[str, HeartRateEstimate],
    *,
    source_fps: float | None = None,
    prv_config: PrvConfig | None = None,
    respiration_config: RespirationConfig | None = None,
) -> dict[str, VariabilityResult]:
    out: dict[str, VariabilityResult] = {}
    step_ms = 1000.0 / result.fs
    for name, r in result.results.items():
        hr = heart_rates.get(name)
        if hr is None:
            continue
        offset = round((r.t_ms[0] - result.t_ms[0]) / step_ms) if r.t_ms.size else 0
        motion = result.motion_mask[offset : offset + r.signal.size]
        prv = estimate_prv(r.signal, result.fs, result.band, motion, hr, source_fps=source_fps, config=prv_config)
        respiration = estimate_respiration(
            prv.beat_series,
            result.fs,
            hr.heart_rate_bpm if hr.status == "ok" else None,
            algorithm=name,
            timing_noise_ms=prv.timing_noise_ms,
            config=respiration_config,
        )
        out[name] = VariabilityResult(prv=prv, respiration=respiration)
    return out
