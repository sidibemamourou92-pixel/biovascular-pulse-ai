/**
 * rPPG extraction algorithms — independent modules mirroring
 * backend/app/signal/algorithms/*.py (see those files for derivations).
 *
 * Contract: input uniformly sampled RGB traces, validate them, return a raw
 * pulse signal of the same length plus its valid index range, validate it.
 * Band-pass, orientation and scaling are applied by the pipeline.
 */
import { DEFAULT_ORDER, butterBandpassSos, padlen, sosfiltfilt } from './filters'
import { invSqrtSymmetric, matMul, transpose, type Matrix } from './linalg'
import { detrendSmoothnessPriors, smoothnessPriorsLambda } from './preprocessing'
import { EPS, mean, SignalValidationError, std, validateOutput, validateRgb, type Rgb } from './validation'

export type AlgorithmId = 'GREEN' | 'CHROM' | 'POS' | 'ICA'
export const ALGORITHM_IDS: AlgorithmId[] = ['GREEN', 'CHROM', 'POS', 'ICA']

export interface AlgorithmInfo {
  id: AlgorithmId
  name: string
  reference: string
  version: string
  minDurationS: number
  summary: string
  limitations: string
}

export interface AlgorithmOutput {
  signal: Float64Array
  validStart: number
  validStop: number
}

export interface RppgAlgorithm {
  info: AlgorithmInfo
  extract(rgb: Rgb, fs: number, band: readonly [number, number]): AlgorithmOutput
}

const WINDOW_S = 1.6

// ------------------------------------------------------------------ GREEN

export const green: RppgAlgorithm = {
  info: {
    id: 'GREEN',
    name: 'Green channel',
    reference: 'Verkruysse et al., Optics Express 2008',
    version: '1.0.0',
    minDurationS: 2,
    summary: 'Normalised green-channel intensity.',
    limitations: 'Sensitive to illumination changes and motion.',
  },
  extract(rgb, fs) {
    validateRgb(rgb, fs, this.info.minDurationS)
    const g = rgb[1]
    const m = mean(g)
    const signal = new Float64Array(g.length)
    for (let i = 0; i < g.length; i++) signal[i] = -(g[i] / m - 1)
    return { signal: validateOutput(signal, g.length), validStart: 0, validStop: g.length }
  },
}

// ------------------------------------------------------------------ CHROM

export function chromWindowLength(fs: number): number {
  const win = Math.ceil(WINDOW_S * fs)
  return win % 2 ? win + 1 : win
}

export const chrom: RppgAlgorithm = {
  info: {
    id: 'CHROM',
    name: 'Chrominance (CHROM)',
    reference: 'de Haan & Jeanne, IEEE TBME 2013',
    version: '1.0.0',
    minDurationS: 3.2,
    summary: 'Chrominance projection cancelling specular reflection.',
    limitations: 'Assumes white-balanced illumination.',
  },
  extract(rgb, fs, band) {
    validateRgb(rgb, fs, this.info.minDurationS)
    const n = rgb[0].length
    const win = chromWindowLength(fs)
    const half = win / 2
    const sos = butterBandpassSos(band[0], band[1], fs, DEFAULT_ORDER)
    if (win <= padlen(sos)) throw new SignalValidationError('sampling_rate', 'Sampling rate too low for CHROM windows.')
    const hann = new Float64Array(win)
    for (let i = 0; i < win; i++) hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / win) // periodic
    const out = new Float64Array(n)
    const starts: number[] = []
    for (let s = 0; s + win <= n; s += half) starts.push(s)
    if (starts.length === 0) throw new SignalValidationError('too_short', 'Signal is shorter than one CHROM window.')
    const xs = new Float64Array(win)
    const ys = new Float64Array(win)
    for (const s of starts) {
      const means = rgb.map((ch) => mean(ch.subarray(s, s + win)))
      for (let i = 0; i < win; i++) {
        const r = rgb[0][s + i] / means[0] - 1
        const g = rgb[1][s + i] / means[1] - 1
        const b = rgb[2][s + i] / means[2] - 1
        xs[i] = 3 * r - 2 * g
        ys[i] = 1.5 * r + g - 1.5 * b
      }
      const xf = sosfiltfilt(sos, xs)
      const yf = sosfiltfilt(sos, ys)
      const sy = std(yf)
      const alpha = sy > EPS ? std(xf) / sy : 0
      for (let i = 0; i < win; i++) out[s + i] += (xf[i] - alpha * yf[i]) * hann[i]
    }
    return { signal: validateOutput(out, n), validStart: half, validStop: starts[starts.length - 1] + half }
  },
}

// -------------------------------------------------------------------- POS

export const pos: RppgAlgorithm = {
  info: {
    id: 'POS',
    name: 'Plane-orthogonal-to-skin (POS)',
    reference: 'Wang et al., IEEE TBME 2017',
    version: '1.0.0',
    minDurationS: 3.2,
    summary: 'Projection onto the plane orthogonal to the skin tone.',
    limitations: 'Degraded by large head movements and very low light.',
  },
  extract(rgb, fs) {
    validateRgb(rgb, fs, this.info.minDurationS)
    const n = rgb[0].length
    const win = Math.ceil(WINDOW_S * fs)
    const acc = new Float64Array(n)
    const counts = new Float64Array(n)
    const s1 = new Float64Array(win)
    const s2 = new Float64Array(win)
    for (let end = win; end <= n; end++) {
      const start = end - win
      const means = rgb.map((ch) => mean(ch.subarray(start, end)))
      for (let i = 0; i < win; i++) {
        const r = rgb[0][start + i] / means[0]
        const g = rgb[1][start + i] / means[1]
        const b = rgb[2][start + i] / means[2]
        s1[i] = g - b
        s2[i] = -2 * r + g + b
      }
      const sd2 = std(s2)
      const alpha = sd2 > EPS ? std(s1) / sd2 : 0
      let hMean = 0
      for (let i = 0; i < win; i++) hMean += s1[i] + alpha * s2[i]
      hMean /= win
      for (let i = 0; i < win; i++) {
        acc[start + i] += s1[i] + alpha * s2[i] - hMean
        counts[start + i] += 1
      }
    }
    const signal = new Float64Array(n)
    for (let i = 0; i < n; i++) signal[i] = acc[i] / counts[i]
    return { signal: validateOutput(signal, n), validStart: 0, validStop: n }
  },
}

// -------------------------------------------------------------------- ICA

export const ICA_MAX_ITER = 500
/** Per-component convergence: 1 − |cos| between successive unmixing vectors. */
export const ICA_TOL = 1e-12
/**
 * A channel varying by less than this fraction of its mean carries no
 * information (floating-point residue after detrending); normalising it would
 * amplify round-off noise into a fabricated signal.
 */
export const ICA_MIN_RELATIVE_STD = 1e-9

/**
 * Deterministic FastICA (tanh, symmetric decorrelation, ZCA whitening, identity init).
 * `change` is, per component, the last 1 − |cos| between successive unmixing vectors.
 */
export function fastica(x: Float64Array[]): { sources: Float64Array[]; iterations: number; change: number[] } {
  const m = x.length
  const n = x[0].length
  const cov: Matrix = Array.from({ length: m }, (_, i) =>
    Array.from({ length: m }, (_, j) => {
      let s = 0
      for (let k = 0; k < n; k++) s += x[i][k] * x[j][k]
      return s / n
    }),
  )
  const whitening = invSqrtSymmetric(cov)
  if (!whitening) throw new SignalValidationError('degenerate', 'Colour traces are linearly dependent; ICA is undefined.')
  const z = whitening.map((row) => {
    const out = new Float64Array(n)
    for (let k = 0; k < n; k++) {
      let s = 0
      for (let j = 0; j < m; j++) s += row[j] * x[j][k]
      out[k] = s
    }
    return out
  })

  let w: Matrix = Array.from({ length: m }, (_, i) => Array.from({ length: m }, (_, j) => (i === j ? 1 : 0)))
  let iterations: number
  let change = new Array<number>(m).fill(Infinity)
  for (iterations = 1; iterations <= ICA_MAX_ITER; iterations++) {
    const next: Matrix = Array.from({ length: m }, () => new Array<number>(m).fill(0))
    for (let i = 0; i < m; i++) {
      let gpMean = 0
      const gz = new Array<number>(m).fill(0)
      for (let k = 0; k < n; k++) {
        let wz = 0
        for (let j = 0; j < m; j++) wz += w[i][j] * z[j][k]
        const g = Math.tanh(wz)
        gpMean += 1 - g * g
        for (let j = 0; j < m; j++) gz[j] += g * z[j][k]
      }
      gpMean /= n
      for (let j = 0; j < m; j++) next[i][j] = gz[j] / n - gpMean * w[i][j]
    }
    const decorrelate = invSqrtSymmetric(matMul(next, transpose(next)))
    if (!decorrelate) throw new SignalValidationError('degenerate', 'ICA did not converge to a valid unmixing matrix.')
    const wNew = matMul(decorrelate, next)
    change = wNew.map((row, i) => {
      let dot = 0
      for (let j = 0; j < m; j++) dot += row[j] * w[i][j]
      return Math.abs(Math.abs(dot) - 1)
    })
    w = wNew
    if (Math.max(...change) < ICA_TOL) break
  }
  iterations = Math.min(iterations, ICA_MAX_ITER)
  const sources = w.map((row) => {
    const out = new Float64Array(n)
    for (let k = 0; k < n; k++) {
      let s = 0
      for (let j = 0; j < m; j++) s += row[j] * z[j][k]
      out[k] = s
    }
    return out
  })
  return { sources, iterations, change }
}

/** Largest in-band periodogram bin divided by total non-DC power (numpy.fft.rfft bins). */
export function bandPeakProminence(s: Float64Array, fs: number, band: readonly [number, number]): number {
  const n = s.length
  const m = mean(s)
  const x = s.map((v) => v - m)
  const bins = Math.floor(n / 2)
  let energy = 0
  for (let i = 0; i < n; i++) energy += x[i] * x[i]
  // Parseval: Σ_{k=1}^{n-1}|X_k|² = n·Σx² (X_0 = 0 after centring); the
  // rfft bins 1..⌊n/2⌋ hold half of it, plus the unpaired Nyquist bin.
  const dft = (k: number) => {
    let re = 0
    let im = 0
    for (let i = 0; i < n; i++) {
      const a = (-2 * Math.PI * k * i) / n
      re += x[i] * Math.cos(a)
      im += x[i] * Math.sin(a)
    }
    return re * re + im * im
  }
  const nyquist = n % 2 === 0 ? dft(n / 2) : 0
  const total = (n * energy + nyquist) / 2
  if (total < EPS) return 0
  let peak = -1
  for (let k = 0; k <= bins; k++) {
    const f = (k * fs) / n
    if (f >= band[0] && f <= band[1]) peak = Math.max(peak, dft(k))
  }
  return peak < 0 ? 0 : peak / total
}

export const ica: RppgAlgorithm = {
  info: {
    id: 'ICA',
    name: 'Independent component analysis (ICA)',
    reference: 'Poh et al., Optics Express 2010; IEEE TBME 2011',
    version: '1.0.0',
    minDurationS: 5,
    summary: 'Blind source separation of the colour traces.',
    limitations: 'Component selection can be ambiguous; needs longer windows.',
  },
  extract(rgb, fs, band) {
    validateRgb(rgb, fs, this.info.minDurationS)
    const n = rgb[0].length
    const lambda = smoothnessPriorsLambda(fs)
    const rows = rgb.map((channel) => {
      const d = detrendSmoothnessPriors(channel, lambda)
      const m = mean(d)
      const sd = std(d)
      if (sd < ICA_MIN_RELATIVE_STD * Math.abs(mean(channel))) return new Float64Array(n)
      return d.map((v) => (v - m) / sd)
    })
    if (rows.every((r) => r.every((v) => v === 0))) {
      // Constant input: there is no signal to separate.
      return { signal: new Float64Array(n), validStart: 0, validStop: n }
    }
    const { sources, change } = fastica(rows)
    const scores = sources.map((s) => bandPeakProminence(s, fs, band))
    let best = 0
    for (let i = 1; i < scores.length; i++) if (scores[i] > scores[best]) best = i
    if (!(change[best] < ICA_TOL)) {
      throw new SignalValidationError(
        'not_converged',
        'ICA did not converge for the pulse component, so its output would not be reproducible.',
      )
    }
    return { signal: validateOutput(sources[best], n), validStart: 0, validStop: n }
  },
}

export const ALGORITHMS: Record<AlgorithmId, RppgAlgorithm> = { GREEN: green, CHROM: chrom, POS: pos, ICA: ica }
