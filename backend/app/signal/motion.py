"""Motion-artifact detection on uniformly sampled traces.

Two independent cues mark a sample as artifact-affected:

* **Head speed** — face-centre displacement per second, in face widths, from
  the landmark tracker. Fast movement shifts the skin regions and changes the
  light reflected from the face.
* **Intensity jumps** — first differences of skin luma whose robust z-score
  (median / MAD) is extreme, which catches sudden shadows and specular flashes
  even when the tracker reports no movement.

Flags are dilated by a short margin because artifacts outlast their trigger.
Thresholds are provisional and will be calibrated with reference data.
"""

from __future__ import annotations

import numpy as np

SPEED_THRESHOLD = 0.25  # face widths per second
JUMP_Z = 6.0
MIN_JUMP_LUMA = 0.5
DILATE_S = 0.25


def _dilate(mask: np.ndarray, radius: int) -> np.ndarray:
    if radius <= 0 or not mask.any():
        return mask
    out = mask.copy()
    for i in np.flatnonzero(mask):
        out[max(0, i - radius) : i + radius + 1] = True
    return out


def detect_motion_artifacts(
    luma: np.ndarray,
    fs: float,
    center_xy: np.ndarray | None = None,
    face_width: np.ndarray | None = None,
) -> np.ndarray:
    """Boolean mask (True = artifact) for each uniform sample."""
    lum = np.asarray(luma, dtype=float)
    n = lum.size
    mask = np.zeros(n, dtype=bool)
    if n < 3:
        return mask

    if center_xy is not None and face_width is not None:
        c = np.asarray(center_xy, dtype=float)
        w = np.asarray(face_width, dtype=float)
        step = np.hypot(np.diff(c[:, 0]), np.diff(c[:, 1]))
        speed = step / np.maximum(w[1:], 1e-6) * fs
        mask[1:] |= speed > SPEED_THRESHOLD

    d = np.diff(lum)
    med = np.median(d)
    mad = np.median(np.abs(d - med)) * 1.4826
    z = np.abs(d - med) / (mad + 1e-9)
    mask[1:] |= (z > JUMP_Z) & (np.abs(d) > MIN_JUMP_LUMA)

    return _dilate(mask, round(DILATE_S * fs))
