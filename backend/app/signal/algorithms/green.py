"""GREEN — Verkruysse, Svaasand & Nelson, "Remote plethysmographic imaging
using ambient light", Optics Express 16(26), 2008.

The green channel carries the strongest pulsatile component because
oxyhaemoglobin absorbs strongly around 540 nm. The method is the temporally
normalised green trace, negated so that peaks correspond to blood-volume
maxima (more blood → more absorption → less reflected green light).

Limitations: no separation of pulse from intensity changes, so illumination
changes and motion appear directly in the signal. The pipeline can apply
background-referenced illumination compensation to mitigate the former.
"""

from __future__ import annotations

import numpy as np

from app.signal.algorithms.base import AlgorithmInfo, AlgorithmOutput
from app.signal.validation import validate_output, validate_rgb

INFO = AlgorithmInfo(
    id="GREEN",
    name="Green channel",
    reference="Verkruysse et al., Optics Express 2008",
    version="1.0.0",
    min_duration_s=2.0,
    summary="Normalised green-channel intensity.",
    limitations="Sensitive to illumination changes and motion.",
)


class Green:
    info = INFO

    def extract(self, rgb: np.ndarray, fs: float, band: tuple[float, float]) -> AlgorithmOutput:
        x = validate_rgb(rgb, fs, min_duration_s=INFO.min_duration_s)
        g = x[:, 1]
        signal = -(g / g.mean() - 1.0)
        return AlgorithmOutput(validate_output(signal, x.shape[0]), 0, x.shape[0])
