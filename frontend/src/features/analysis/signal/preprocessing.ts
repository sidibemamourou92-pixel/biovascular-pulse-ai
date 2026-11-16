/**
 * Trace preparation. Mirrors backend/app/signal/preprocessing.py.
 */
import { EPS, mean, SignalValidationError, std, validateTimestamps, type Rgb } from './validation'

export const MAX_GAP_MS = 250

/** Contiguous runs of valid samples whose gaps are <= maxGapMs; [start, stop) pairs. */
export function splitSegments(
  t: ArrayLike<number>,
  valid: ArrayLike<boolean>,
  maxGapMs = MAX_GAP_MS,
): [number, number][] {
  const segments: [number, number][] = []
  let start: number | null = null
  for (let i = 0; i < t.length; i++) {
    if (!valid[i]) {
      if (start !== null) {
        segments.push([start, i])
        start = null
      }
      continue
    }
    if (start === null) start = i
    else if (t[i] - t[i - 1] > maxGapMs) {
      segments.push([start, i])
      start = i
    }
  }
  if (start !== null) segments.push([start, t.length])
  return segments
}

export function uniformGrid(t: ArrayLike<number>, fs: number): Float64Array {
  validateTimestamps(t)
  const step = 1000 / fs
  const n = Math.floor((t[t.length - 1] - t[0]) / step + 1e-9) + 1
  const grid = new Float64Array(n)
  for (let i = 0; i < n; i++) grid[i] = t[0] + i * step
  return grid
}

/** Linear interpolation (numpy.interp semantics) of each column onto a uniform grid. */
export function resampleUniform(
  t: ArrayLike<number>,
  columns: readonly ArrayLike<number>[],
  fs: number,
): { grid: Float64Array; columns: Float64Array[] } {
  const grid = uniformGrid(t, fs)
  for (const col of columns) {
    if (col.length !== t.length) throw new SignalValidationError('shape', 'Timestamps and values must match.')
  }
  const out = columns.map(() => new Float64Array(grid.length))
  let j = 0
  for (let i = 0; i < grid.length; i++) {
    const g = grid[i]
    while (j < t.length - 2 && t[j + 1] < g) j++
    const t0 = t[j]
    const t1 = t[j + 1]
    const w = g <= t0 ? 0 : g >= t1 ? 1 : (g - t0) / (t1 - t0)
    for (let c = 0; c < columns.length; c++) out[c][i] = columns[c][j] + w * (columns[c][j + 1] - columns[c][j])
  }
  return { grid, columns: out }
}

export function smoothnessPriorsLambda(fs: number, cutoffHz = 0.4): number {
  return 1 / (2 - 2 * Math.cos((2 * Math.PI * cutoffHz) / fs))
}

/**
 * Smoothness-priors detrending (Tarvainen et al., IEEE TBME 2002): solve
 * (I + λ²D₂ᵀD₂) z = x for the trend z and return x − z. The pentadiagonal SPD
 * system is solved in O(n) by banded Cholesky factorisation.
 */
export function detrendSmoothnessPriors(x: ArrayLike<number>, lambda: number): Float64Array {
  const n = x.length
  if (n < 4) throw new SignalValidationError('too_short', 'At least 4 samples are required to detrend.')
  const l2 = lambda * lambda
  const diag = (i: number) => 1 + l2 * (i === 0 || i === n - 1 ? 1 : i === 1 || i === n - 2 ? 5 : 6)
  const sub1 = (i: number) => l2 * (i === 1 || i === n - 1 ? -2 : -4) // A[i][i-1]
  const sub2 = l2 // A[i][i-2]

  const d = new Float64Array(n) // L[i][i]
  const e = new Float64Array(n) // L[i][i-1]
  const f = new Float64Array(n) // L[i][i-2]
  for (let i = 0; i < n; i++) {
    if (i >= 2) f[i] = sub2 / d[i - 2]
    if (i >= 1) e[i] = (sub1(i) - (i >= 2 ? f[i] * e[i - 1] : 0)) / d[i - 1]
    d[i] = Math.sqrt(diag(i) - e[i] * e[i] - f[i] * f[i])
  }
  const y = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    y[i] = (x[i] - (i >= 1 ? e[i] * y[i - 1] : 0) - (i >= 2 ? f[i] * y[i - 2] : 0)) / d[i]
  }
  const trend = new Float64Array(n)
  for (let i = n - 1; i >= 0; i--) {
    trend[i] =
      (y[i] - (i + 1 < n ? e[i + 1] * trend[i + 1] : 0) - (i + 2 < n ? f[i + 2] * trend[i + 2] : 0)) / d[i]
  }
  const out = new Float64Array(n)
  for (let i = 0; i < n; i++) out[i] = x[i] - trend[i]
  return out
}

/**
 * Pulse signals from the algorithms are in relative (normalised) units; even a
 * small face region quantised to 8 bits resolves ~1e-5, so anything below this
 * is floating-point residue, not signal.
 */
export const FLAT_STD = 1e-10

/** Zero mean, unit variance; `flat` when the signal has no variance. */
export function zscore(x: ArrayLike<number>, minStd = EPS): { signal: Float64Array; flat: boolean } {
  const m = mean(x)
  const out = new Float64Array(x.length)
  for (let i = 0; i < x.length; i++) out[i] = x[i] - m
  const sd = std(out)
  if (sd < Math.max(minStd, EPS)) return { signal: new Float64Array(x.length), flat: true }
  for (let i = 0; i < out.length; i++) out[i] /= sd
  return { signal: out, flat: false }
}

/**
 * Remove the background-correlated part of each normalised skin trace
 * (windowed least-squares variant of Li et al., CVPR 2014).
 */
export function compensateIllumination(rgb: Rgb, background: Rgb): Rgb {
  const n = rgb[0].length
  if (background.some((ch) => ch.length !== n)) {
    throw new SignalValidationError('shape', 'Background traces must match the skin traces.')
  }
  const out = rgb.map((channel, c) => {
    const meanC = mean(channel)
    const f = new Float64Array(n)
    for (let i = 0; i < n; i++) f[i] = channel[i] / meanC - 1
    const mf = mean(f)
    for (let i = 0; i < n; i++) f[i] -= mf
    const bMean = mean(background[c])
    const b = new Float64Array(n)
    if (bMean > EPS) for (let i = 0; i < n; i++) b[i] = background[c][i] / bMean - 1
    const mb = mean(b)
    let bb = 0
    let fb = 0
    for (let i = 0; i < n; i++) {
      b[i] -= mb
      bb += b[i] * b[i]
      fb += f[i] * b[i]
    }
    const beta = bb > EPS ? fb / bb : 0
    const result = new Float64Array(n)
    for (let i = 0; i < n; i++) result[i] = (1 + f[i] - beta * b[i]) * meanC
    return result
  })
  return [out[0], out[1], out[2]]
}

export function luma(rgb: Rgb): Float64Array {
  const out = new Float64Array(rgb[0].length)
  for (let i = 0; i < out.length; i++) out[i] = 0.299 * rgb[0][i] + 0.587 * rgb[1][i] + 0.114 * rgb[2][i]
  return out
}
