/**
 * Butterworth band-pass design and zero-phase filtering, reproducing
 * scipy.signal.butter(output="sos") and scipy.signal.sosfiltfilt.
 *
 * Design: analogue Butterworth prototype → low-pass-to-band-pass transform →
 * bilinear transform (with SciPy's frequency pre-warping) → second-order
 * sections. Section pairing differs from SciPy's, but the overall transfer
 * function — and therefore every filtered output — is identical.
 */
import { SignalValidationError, validateBand } from './validation'

export const DEFAULT_BAND: [number, number] = [0.7, 4.0]
export const DEFAULT_ORDER = 2

/** Second-order sections [b0, b1, b2, a0, a1, a2] with a0 = 1. */
export type Sos = number[][]

// ------------------------------------------------------- complex helpers

type C = { re: number; im: number }
const c = (re: number, im = 0): C => ({ re, im })
const add = (a: C, b: C): C => c(a.re + b.re, a.im + b.im)
const sub = (a: C, b: C): C => c(a.re - b.re, a.im - b.im)
const mul = (a: C, b: C): C => c(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re)
const div = (a: C, b: C): C => {
  const d = b.re * b.re + b.im * b.im
  return c((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d)
}
const scale = (a: C, s: number): C => c(a.re * s, a.im * s)
function csqrt(a: C): C {
  const r = Math.hypot(a.re, a.im)
  const re = Math.sqrt((r + a.re) / 2)
  const im = Math.sign(a.im || 1) * Math.sqrt(Math.max(0, (r - a.re) / 2))
  return c(re, a.im === 0 && a.re >= 0 ? 0 : im)
}

export function butterBandpassSos(lowHz: number, highHz: number, fs: number, order = DEFAULT_ORDER): Sos {
  validateBand([lowHz, highHz], fs)
  if (!Number.isInteger(order) || order < 1 || order > 8) {
    throw new SignalValidationError('band', 'Filter order must be an integer between 1 and 8.')
  }
  // Pre-warp exactly as SciPy (normalised frequencies, internal fs = 2).
  const wn = [lowHz / (fs / 2), highHz / (fs / 2)]
  const warped = wn.map((w) => 4 * Math.tan((Math.PI * w) / 2))
  const bw = warped[1] - warped[0]
  const wo2 = warped[0] * warped[1]

  // Analogue prototype poles: −exp(jπm/2N), m = −N+1, −N+3, …, N−1.
  const lpPoles: C[] = []
  for (let m = -order + 1; m < order; m += 2) {
    const angle = (Math.PI * m) / (2 * order)
    lpPoles.push(c(-Math.cos(angle), -Math.sin(angle)))
  }
  // Low-pass → band-pass: each pole p yields p·bw/2 ± sqrt((p·bw/2)² − wo²).
  const bpPoles: C[] = []
  for (const p of lpPoles) {
    const pl = scale(p, bw / 2)
    const root = csqrt(sub(mul(pl, pl), c(wo2)))
    bpPoles.push(add(pl, root), sub(pl, root))
  }
  const kAnalog = bw ** order
  // Bilinear transform (fs2 = 4). N analogue zeros at 0 map to +1; N at ∞ to −1.
  const fs2 = c(4)
  const zPoles = bpPoles.map((p) => div(add(fs2, p), sub(fs2, p)))
  let denominator = c(1)
  for (const p of bpPoles) denominator = mul(denominator, sub(fs2, p))
  const gain = kAnalog * div(c(4 ** order), denominator).re

  // Pair complex-conjugate poles; pair remaining real poles together.
  const complexPoles = zPoles.filter((p) => p.im > 1e-12)
  const realPoles = zPoles.filter((p) => Math.abs(p.im) <= 1e-12).map((p) => p.re)
  const sections: Sos = complexPoles.map((p) => [1, 0, -1, 1, -2 * p.re, p.re * p.re + p.im * p.im])
  for (let i = 0; i + 1 < realPoles.length; i += 2) {
    sections.push([1, 0, -1, 1, -(realPoles[i] + realPoles[i + 1]), realPoles[i] * realPoles[i + 1]])
  }
  if (sections.length !== order) throw new Error('Unexpected Butterworth pole configuration')
  sections[0] = [gain, 0, -gain, ...sections[0].slice(3)]
  return sections
}

/** Magnitude response |H(f)| (for tests and documentation). */
export function sosMagnitude(sos: Sos, freqHz: number, fs: number): number {
  const w = (2 * Math.PI * freqHz) / fs
  const z1 = c(Math.cos(w), -Math.sin(w))
  const z2 = mul(z1, z1)
  let h = c(1)
  for (const [b0, b1, b2, , a1, a2] of sos) {
    const num = add(add(c(b0), scale(z1, b1)), scale(z2, b2))
    const den = add(add(c(1), scale(z1, a1)), scale(z2, a2))
    h = mul(h, div(num, den))
  }
  return Math.hypot(h.re, h.im)
}

export function padlen(sos: Sos): number {
  const zeroB2 = sos.filter((s) => s[2] === 0).length
  const zeroA2 = sos.filter((s) => s[5] === 0).length
  return 3 * (2 * sos.length + 1 - Math.min(zeroB2, zeroA2))
}

/** Steady-state initial conditions for a step input (scipy.signal.sosfilt_zi). */
export function sosfiltZi(sos: Sos): number[][] {
  let scaleFactor = 1
  return sos.map(([b0, b1, b2, , a1, a2]) => {
    const det = 1 + a1 + a2
    const B0 = b1 - a1 * b0
    const B1 = b2 - a2 * b0
    const zi = [(scaleFactor * (B0 + B1)) / det, (scaleFactor * ((1 + a1) * B1 - a2 * B0)) / det]
    scaleFactor *= (b0 + b1 + b2) / (1 + a1 + a2)
    return zi
  })
}

/** Cascade of transposed direct-form-II sections. */
export function sosfilt(sos: Sos, x: ArrayLike<number>, zi?: number[][]): Float64Array {
  const y = Float64Array.from(x)
  sos.forEach(([b0, b1, b2, , a1, a2], s) => {
    let z0 = zi ? zi[s][0] : 0
    let z1 = zi ? zi[s][1] : 0
    for (let i = 0; i < y.length; i++) {
      const xi = y[i]
      const yi = b0 * xi + z0
      z0 = b1 * xi - a1 * yi + z1
      z1 = b2 * xi - a2 * yi
      y[i] = yi
    }
  })
  return y
}

/** Zero-phase forward-backward filtering with odd extension (scipy.signal.sosfiltfilt). */
export function sosfiltfilt(sos: Sos, x: ArrayLike<number>): Float64Array {
  const n = x.length
  const edge = padlen(sos)
  if (n <= edge) throw new SignalValidationError('too_short', 'Signal is too short to filter.')
  const ext = new Float64Array(n + 2 * edge)
  for (let i = 0; i < edge; i++) ext[i] = 2 * x[0] - x[edge - i]
  for (let i = 0; i < n; i++) ext[edge + i] = x[i]
  for (let i = 0; i < edge; i++) ext[edge + n + i] = 2 * x[n - 1] - x[n - 2 - i]

  const zi = sosfiltZi(sos)
  const forward = sosfilt(sos, ext, zi.map((z) => z.map((v) => v * ext[0])))
  forward.reverse()
  const backward = sosfilt(sos, forward, zi.map((z) => z.map((v) => v * forward[0])))
  backward.reverse()
  return backward.slice(edge, edge + n)
}

export function bandpass(
  x: ArrayLike<number>,
  fs: number,
  band: readonly [number, number] = DEFAULT_BAND,
  order = DEFAULT_ORDER,
): Float64Array {
  return sosfiltfilt(butterBandpassSos(band[0], band[1], fs, order), x)
}
