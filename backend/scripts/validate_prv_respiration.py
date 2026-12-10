"""Validate and calibrate PRV and breathing-rate estimation on SYNTHETIC data.

* PRV: for synthetic recordings with known beat times (respiratory sinus
  arrhythmia, slow rate variation, sensor noise), compares mean IBI, SDNN and
  RMSSD with the ground truth computed over the same recording, and reports
  how often PRV is refused by the timing-noise gate.
* Breathing rate, null distribution: recordings *without* respiratory
  modulation (but with slow non-respiratory rate variation, as in Mayer waves)
  — the share of sessions that still report a rate (false acceptance), and the
  distribution of spectral concentration, which sets ``min_concentration``.
* Breathing rate with modulation: acceptance and absolute error for 8–24 /min.

This is a software calibration on synthetic data; thresholds must be revisited
with recordings that have a reference (capnography, respiration belt, ECG).

    .venv/bin/python scripts/validate_prv_respiration.py [--sessions 120]
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.signal import extract_pulse_signals
from app.signal.heart_rate import analyze_heart_rate
from app.signal.respiration import RespirationConfig
from app.signal.synthetic import SyntheticConfig, generate
from app.signal.variability import analyze_variability

ALGORITHM = "POS"


def run(cfg: SyntheticConfig):
    s = generate(cfg)
    result = extract_pulse_signals(s.t_ms, s.rgb, background=s.background, algorithms=[ALGORITHM])
    hr = analyze_heart_rate(result)
    return s, analyze_variability(result, hr, source_fps=30.0).get(ALGORITHM)


def summary(errors: list[float]) -> str:
    if not errors:
        return "   -      -      -"
    e = np.asarray(errors)
    return f"{np.median(e):6.1f} {np.percentile(np.abs(e), 90):6.1f} {np.abs(e).max():6.1f}"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--sessions", type=int, default=120)
    args = parser.parse_args()
    rng = np.random.default_rng(0)
    n = args.sessions

    print("PRV — 60 s recordings, POS; errors in ms (median signed / p90 abs / max abs)")
    print("noise   accepted   meanIBI                 SDNN                    RMSSD")
    for noise in (0.0, 0.02, 0.05, 0.1):
        errs = {"ibi": [], "sdnn": [], "rmssd": []}
        accepted = total = 0
        for i in range(n // 4):
            cfg = SyntheticConfig(
                duration_s=60,
                heart_rate_bpm=float(rng.uniform(55, 95)),
                rsa_bpm=float(rng.uniform(0, 8)),
                respiration_hz=float(rng.uniform(0.15, 0.35)),
                pulse_amplitude=float(rng.choice([0.004, 0.006, 0.008])),
                noise_std=noise,
                seed=40_000 + i,
            )
            s, v = run(cfg)
            if v is None:
                continue
            total += 1
            if v.prv.status != "ok":
                continue
            accepted += 1
            # Ground truth over the analysed span.
            t0 = v.prv.beat_series.times_s[0]
            t1 = v.prv.beat_series.times_s[-1]
            truth = s.beat_times_s[(s.beat_times_s >= t0 - 0.5) & (s.beat_times_s <= t1 + 0.5)]
            ibi = np.diff(truth)
            errs["ibi"].append(v.prv.mean_ibi_ms - 1000 * ibi.mean())
            if v.prv.sdnn_ms is not None:
                errs["sdnn"].append(v.prv.sdnn_ms - 1000 * ibi.std(ddof=1))
            errs["rmssd"].append(v.prv.rmssd_ms - 1000 * np.sqrt(np.mean(np.diff(ibi) ** 2)))
        print(
            f"{noise:<6}  {accepted:3d}/{total:<4}  {summary(errs['ibi'])}   {summary(errs['sdnn'])}   "
            f"{summary(errs['rmssd'])}"
        )

    print("\nBreathing rate — null (no respiratory modulation), 60 s")
    conc = []
    reported = 0
    for i in range(n):
        cfg = SyntheticConfig(
            duration_s=60,
            heart_rate_bpm=float(rng.uniform(55, 95)),
            rsa_bpm=0.0,
            respiratory_am=0.0,
            hr_variation_bpm=float(rng.uniform(0, 4)),
            hr_variation_hz=float(rng.uniform(0.04, 0.15)),
            noise_std=float(rng.choice([0.0, 0.02, 0.05, 0.1])),
            seed=50_000 + i,
        )
        _, v = run(cfg)
        if v is None:
            continue
        conc += [m.concentration for m in v.respiration.modulations if not m.at_band_edge]
        reported += v.respiration.status == "ok"
    pct = np.percentile(conc, [50, 90, 95, 99]) if conc else [np.nan] * 4
    print(f"  concentration (non-edge peaks) p50 {pct[0]:.2f}  p90 {pct[1]:.2f}  p95 {pct[2]:.2f}  p99 {pct[3]:.2f}")
    print(
        f"  sessions reporting a rate: {reported}/{n}   (min_concentration = {RespirationConfig().min_concentration})"
    )

    print("\nBreathing rate — with modulation, 60 s; error in breaths/min")
    print("noise   accepted   median  p90abs  maxabs")
    for noise in (0.0, 0.05, 0.1):
        errors = []
        total = 0
        for i in range(n // 3):
            rate = float(rng.uniform(8, 24))
            cfg = SyntheticConfig(
                duration_s=60,
                heart_rate_bpm=float(rng.uniform(60, 95)),
                respiration_hz=rate / 60,
                rsa_bpm=float(rng.uniform(1, 6)),
                respiratory_am=float(rng.uniform(0.05, 0.2)),
                noise_std=noise,
                seed=60_000 + i,
            )
            _, v = run(cfg)
            if v is None:
                continue
            total += 1
            if v.respiration.status == "ok":
                errors.append(v.respiration.rate_per_min - rate)
        print(f"{noise:<6}  {len(errors):3d}/{total:<4}  {summary(errors)}")


if __name__ == "__main__":
    main()
