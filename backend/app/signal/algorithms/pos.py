"""POS — Wang, den Brinker, Stuijk & de Haan, "Algorithmic principles of
remote PPG", IEEE Transactions on Biomedical Engineering 64(7), 2017.

For every window of 1.6 s the temporally normalised colour traces ``Cn`` are
projected onto the plane orthogonal to the skin tone:

    S = P · Cn,   P = [[0, 1, −1], [−2, 1, 1]]
    h = S₁ + (σ(S₁)/σ(S₂)) · S₂

and the zero-mean ``h`` is overlap-added with a step of one sample
(Algorithm 1 of the paper). Deviation from the paper: the overlap-added
signal is divided by the number of windows covering each sample, so the first
and last 1.6 s have the same scale as the interior instead of ramping up.

Limitations: large head movements and very low light still degrade the
signal; the window length bounds the lowest resolvable pulse rate.
"""

from __future__ import annotations

import math

import numpy as np

from app.signal.algorithms.base import AlgorithmInfo, AlgorithmOutput
from app.signal.validation import EPS, validate_output, validate_rgb

WINDOW_S = 1.6
PROJECTION = np.array([[0.0, 1.0, -1.0], [-2.0, 1.0, 1.0]])

INFO = AlgorithmInfo(
    id="POS",
    name="Plane-orthogonal-to-skin (POS)",
    reference="Wang et al., IEEE TBME 2017",
    version="1.0.0",
    min_duration_s=3.2,
    summary="Projection onto the plane orthogonal to the skin tone.",
    limitations="Degraded by large head movements and very low light.",
)


class Pos:
    info = INFO

    def extract(self, rgb: np.ndarray, fs: float, band: tuple[float, float]) -> AlgorithmOutput:
        x = validate_rgb(rgb, fs, min_duration_s=INFO.min_duration_s)
        n = x.shape[0]
        win = math.ceil(WINDOW_S * fs)
        acc = np.zeros(n)
        counts = np.zeros(n)
        for end in range(win, n + 1):
            seg = x[end - win : end]
            cn = seg / seg.mean(axis=0)
            s = cn @ PROJECTION.T
            s1, s2 = s[:, 0], s[:, 1]
            sd2 = s2.std()
            alpha = s1.std() / sd2 if sd2 > EPS else 0.0
            h = s1 + alpha * s2
            acc[end - win : end] += h - h.mean()
            counts[end - win : end] += 1.0
        signal = acc / counts
        return AlgorithmOutput(validate_output(signal, n), 0, n)
