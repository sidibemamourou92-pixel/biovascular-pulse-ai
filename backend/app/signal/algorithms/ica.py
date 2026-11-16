"""ICA — Poh, McDuff & Picard, "Non-contact, automated cardiac pulse
measurements using video imaging and blind source separation", Optics Express
18(10), 2010; component selection as in Poh et al., IEEE TBME 58(1), 2011.

Steps: smoothness-priors detrending of each colour trace, z-score
normalisation, independent component analysis into three sources, and
selection of the source whose power spectrum has the most prominent peak
inside the physiological band.

ICA here is FastICA (Hyvärinen, 1999) with a tanh non-linearity, symmetric
decorrelation, **ZCA whitening** and an **identity initial matrix**, which
makes the result deterministic and independent of eigenvector sign
conventions, so the browser and server implementations agree exactly.
(Poh et al. used JADE; any consistent ICA estimator is admissible.)

Convergence: when the colour traces contain only one non-Gaussian source
(the pulse) plus Gaussian noise, the noise components are not identifiable and
symmetric FastICA never settles; tiny rounding differences then change the
output. The iteration therefore runs to a tight per-component fixed point, and
the *selected* component must have converged — otherwise ICA reports
``not_converged`` instead of returning a non-reproducible waveform.

Limitations: component selection can be ambiguous when noise has a stronger
periodic peak than the pulse; needs longer windows than POS/CHROM; may not
converge on noisy recordings.
"""

from __future__ import annotations

import numpy as np

from app.signal.algorithms.base import AlgorithmInfo, AlgorithmOutput
from app.signal.preprocessing import detrend_smoothness_priors, smoothness_priors_lambda
from app.signal.validation import EPS, SignalValidationError, validate_output, validate_rgb

MAX_ITER = 500
# Per-component convergence: 1 - |cos| between successive unmixing vectors
# (≈ 1.4e-6 rad of rotation per iteration).
TOL = 1e-12
# A channel varying by less than this fraction of its mean carries no
# information (only floating-point residue after detrending). Normalising it
# to unit variance would amplify round-off noise into a fabricated signal.
MIN_RELATIVE_STD = 1e-9

INFO = AlgorithmInfo(
    id="ICA",
    name="Independent component analysis (ICA)",
    reference="Poh et al., Optics Express 2010; IEEE TBME 2011",
    version="1.0.0",
    min_duration_s=5.0,
    summary="Blind source separation of the colour traces.",
    limitations="Component selection can be ambiguous; needs longer windows.",
)


def _inv_sqrt_sym(m: np.ndarray) -> np.ndarray:
    values, vectors = np.linalg.eigh(m)
    if values.min() <= 1e-12 * max(values.max(), 1e-300):
        raise SignalValidationError("degenerate", "Colour traces are linearly dependent; ICA is undefined.")
    return (vectors * (1.0 / np.sqrt(values))) @ vectors.T


def fastica(x: np.ndarray, max_iter: int = MAX_ITER, tol: float = TOL) -> tuple[np.ndarray, int, np.ndarray]:
    """Deterministic FastICA. ``x`` has shape (m, n) and zero-mean rows.

    Returns the sources (m, n), the number of iterations performed and, per
    component, the last change (1 - |cos|) of its unmixing vector.
    """
    m, n = x.shape
    whitening = _inv_sqrt_sym(x @ x.T / n)  # ZCA: sign- and order-invariant
    z = whitening @ x
    w = np.eye(m)
    iterations = 0
    change = np.full(m, np.inf)
    for iterations in range(1, max_iter + 1):  # noqa: B007 - used after the loop
        wz = w @ z
        g = np.tanh(wz)
        g_prime = 1.0 - g * g
        w_new = (g @ z.T) / n - g_prime.mean(axis=1)[:, None] * w
        w_new = _inv_sqrt_sym(w_new @ w_new.T) @ w_new
        change = np.abs(np.abs(np.einsum("ij,ij->i", w_new, w)) - 1.0)
        w = w_new
        if change.max() < tol:
            break
    return w @ z, iterations, change


def band_peak_prominence(s: np.ndarray, fs: float, band: tuple[float, float]) -> float:
    """Largest in-band periodogram bin divided by total (non-DC) power."""
    spectrum = np.abs(np.fft.rfft(s - s.mean())) ** 2
    freqs = np.fft.rfftfreq(s.size, d=1.0 / fs)
    total = spectrum[1:].sum()
    if total < EPS:
        return 0.0
    in_band = (freqs >= band[0]) & (freqs <= band[1])
    return float(spectrum[in_band].max() / total) if in_band.any() else 0.0


class Ica:
    info = INFO

    def extract(self, rgb: np.ndarray, fs: float, band: tuple[float, float]) -> AlgorithmOutput:
        x = validate_rgb(rgb, fs, min_duration_s=INFO.min_duration_s)
        n = x.shape[0]
        lam = smoothness_priors_lambda(fs)
        rows = []
        for c in range(3):
            d = detrend_smoothness_priors(x[:, c], lam)
            sd = d.std()
            if sd < MIN_RELATIVE_STD * abs(x[:, c].mean()):
                rows.append(np.zeros(n))
            else:
                rows.append((d - d.mean()) / sd)
        if not any(r.any() for r in rows):
            # Constant input: there is no signal to separate.
            return AlgorithmOutput(np.zeros(n), 0, n)
        sources, _, change = fastica(np.vstack(rows))
        scores = [band_peak_prominence(s, fs, band) for s in sources]
        best = int(np.argmax(scores))
        if not change[best] < TOL:
            raise SignalValidationError(
                "not_converged",
                "ICA did not converge for the pulse component, so its output would not be reproducible.",
            )
        return AlgorithmOutput(validate_output(sources[best], x.shape[0]), 0, x.shape[0])
