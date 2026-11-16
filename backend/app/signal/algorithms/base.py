"""Common interface for rPPG extraction algorithms.

Every algorithm:
  * receives uniformly sampled skin-colour traces ``rgb`` of shape (n, 3),
    the sampling rate ``fs`` and the physiological pass band;
  * validates its input (shape, finiteness, duration, positive means);
  * returns a raw pulse signal of length n plus the index range over which it
    is valid (window-based methods cannot reconstruct the edges);
  * validates its output (finite, correct length).

Band-pass filtering, sign orientation and scaling are applied afterwards by
the pipeline, identically for every algorithm, so outputs are comparable.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol

import numpy as np


@dataclass(frozen=True)
class AlgorithmInfo:
    id: str
    name: str
    reference: str
    version: str
    min_duration_s: float
    summary: str
    limitations: str


@dataclass(frozen=True)
class AlgorithmOutput:
    signal: np.ndarray
    valid_start: int
    valid_stop: int  # exclusive


class RppgAlgorithm(Protocol):
    info: AlgorithmInfo

    def extract(self, rgb: np.ndarray, fs: float, band: tuple[float, float]) -> AlgorithmOutput: ...
