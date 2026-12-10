"""Calibrate the per-window SNR threshold from noise-only input (SYNTHETIC).

Runs the full pipeline on synthetic colour traces that contain *no pulse*
(sensor noise, illumination drift, optional flicker) and reports the
distribution of blind window SNRs per algorithm — the null distribution. The
threshold ``HeartRateConfig.min_window_snr_db`` should sit above its upper
tail so that noise windows are rarely accepted; the gates on coverage and
stability then make accepting a noise-only *session* rarer still (reported
below). It also reports, for pulse amplitudes typical of webcams, how often a
session is accepted and the error of accepted estimates.

This is a software calibration on synthetic data. Thresholds must be revisited
with recordings that have a contact-PPG or ECG reference.

    .venv/bin/python scripts/calibrate_snr_threshold.py [--sessions 200]
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.signal import extract_pulse_signals
from app.signal.heart_rate import HeartRateConfig, analyze_heart_rate
from app.signal.synthetic import SyntheticConfig, generate

PERCENTILES = (50, 90, 95, 99, 99.9)


def run(config: SyntheticConfig, hr_config: HeartRateConfig):
    s = generate(config)
    result = extract_pulse_signals(s.t_ms, s.rgb, background=s.background)
    return analyze_heart_rate(result, hr_config)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--sessions", type=int, default=200)
    parser.add_argument("--duration", type=float, default=30.0)
    args = parser.parse_args()
    hr_config = HeartRateConfig()
    print(f"min_window_snr_db = {hr_config.min_window_snr_db} dB (current setting)\n")

    print("Null distribution — window SNR (dB) on noise-only input")
    window_snrs: dict[str, list[float]] = {}
    accepted: dict[str, int] = {}
    for seed in range(args.sessions):
        flicker = 0.002 if seed % 4 == 3 else 0.0
        cfg = SyntheticConfig(
            duration_s=args.duration,
            pulse_amplitude=0.0,
            noise_std=0.05 + 0.15 * (seed % 5) / 4,
            flicker_amplitude=flicker,
            flicker_hz=0.8 + 2.4 * ((seed * 7) % 10) / 10,
            seed=10_000 + seed,
        )
        for name, est in run(cfg, hr_config).items():
            window_snrs.setdefault(name, []).extend(w.snr_db for w in est.windows if w.snr_db is not None)
            accepted[name] = accepted.get(name, 0) + (est.status == "ok")
    header = "algorithm  windows  " + "  ".join(f"p{p:<5}" for p in PERCENTILES) + "  sessions accepted"
    print(header)
    for name, values in window_snrs.items():
        pct = np.percentile(values, PERCENTILES)
        cells = "  ".join(f"{v:6.2f}" for v in pct)
        print(f"{name:<9}  {len(values):7d}  {cells}  {accepted[name]}/{args.sessions}")

    print("\nPulse present — acceptance and absolute error (bpm) of accepted POS estimates")
    print("amplitude  accepted  MAE    max error")
    rng = np.random.default_rng(1)
    for amplitude in (0.0005, 0.001, 0.002, 0.004, 0.008):
        errors, ok = [], 0
        for seed in range(args.sessions // 4):
            bpm = float(rng.uniform(50, 120))
            cfg = SyntheticConfig(
                duration_s=args.duration,
                heart_rate_bpm=bpm,
                pulse_amplitude=amplitude,
                noise_std=0.2,
                seed=20_000 + seed,
            )
            est = run(cfg, hr_config)["POS"]
            if est.status == "ok":
                ok += 1
                errors.append(abs(est.heart_rate_bpm - bpm))
        mae = f"{np.mean(errors):5.2f}" if errors else "  -  "
        worst = f"{np.max(errors):6.2f}" if errors else "  -   "
        print(f"{amplitude:<9}  {ok:3d}/{args.sessions // 4:<4}  {mae}  {worst}")


if __name__ == "__main__":
    main()
