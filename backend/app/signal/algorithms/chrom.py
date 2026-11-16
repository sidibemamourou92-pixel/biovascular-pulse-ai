"""CHROM — de Haan & Jeanne, "Robust pulse rate from chrominance-based
rPPG", IEEE Transactions on Biomedical Engineering 60(10), 2013.

Within short windows the normalised colour traces are projected onto two
chrominance signals

    X = 3R − 2G,    Y = 1.5R + G − 1.5B

which, under a standardised skin-tone assumption, cancel the specular
(colourless) reflection component. After band-pass filtering, the pulse is
``S = X_f − α·Y_f`` with ``α = σ(X_f)/σ(Y_f)``. Windows of 1.6 s are combined
by overlap-add with a periodic Hann window at 50 % overlap, which sums to
exactly one; the first and last half-windows are therefore not valid.

Limitations: assumes white-balanced, roughly white illumination; strongly
coloured light breaks the standardised skin-tone model.
"""

from __future__ import annotations

import math

import numpy as np
from scipy import signal as sps

from app.signal.algorithms.base import AlgorithmInfo, AlgorithmOutput
from app.signal.filters import DEFAULT_ORDER, butter_bandpass_sos, padlen
from app.signal.validation import EPS, SignalValidationError, validate_output, validate_rgb

WINDOW_S = 1.6

INFO = AlgorithmInfo(
    id="CHROM",
    name="Chrominance (CHROM)",
    reference="de Haan & Jeanne, IEEE TBME 2013",
    version="1.0.0",
    min_duration_s=3.2,
    summary="Chrominance projection cancelling specular reflection.",
    limitations="Assumes white-balanced illumination.",
)


def window_length(fs: float) -> int:
    win = math.ceil(WINDOW_S * fs)
    return win + 1 if win % 2 else win


class Chrom:
    info = INFO

    def extract(self, rgb: np.ndarray, fs: float, band: tuple[float, float]) -> AlgorithmOutput:
        x = validate_rgb(rgb, fs, min_duration_s=INFO.min_duration_s)
        n = x.shape[0]
        win = window_length(fs)
        half = win // 2
        sos = butter_bandpass_sos(band[0], band[1], fs, DEFAULT_ORDER)
        if win <= padlen(sos):
            raise SignalValidationError("sampling_rate", "Sampling rate too low for CHROM windows.")
        hann = sps.windows.hann(win, sym=False)
        out = np.zeros(n)
        starts = list(range(0, n - win + 1, half))
        if not starts:
            raise SignalValidationError("too_short", "Signal is shorter than one CHROM window.")
        for s in starts:
            seg = x[s : s + win]
            norm = seg / seg.mean(axis=0) - 1.0
            xs = 3.0 * norm[:, 0] - 2.0 * norm[:, 1]
            ys = 1.5 * norm[:, 0] + norm[:, 1] - 1.5 * norm[:, 2]
            xf = sps.sosfiltfilt(sos, xs)
            yf = sps.sosfiltfilt(sos, ys)
            sy = yf.std()
            alpha = xf.std() / sy if sy > EPS else 0.0
            out[s : s + win] += (xf - alpha * yf) * hann
        valid_start = half
        valid_stop = starts[-1] + half
        return AlgorithmOutput(validate_output(out, n), valid_start, valid_stop)
