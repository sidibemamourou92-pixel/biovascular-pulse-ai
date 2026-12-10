/**
 * Band-limited power spectrum, spectral peak and blind SNR — mirrors
 * backend/app/signal/spectrum.py.
 *
 * - Spectrum: Hann-windowed periodogram, zero-padded so bins are at most
 *   `resolutionHz` apart, evaluated (direct DFT) only on in-band bins and on
 *   guard bins `LEAKAGE_GUARD_HZ` either side of the band.
 * - Peak: highest in-band bin, parabolic interpolation. Flagged when it sits on
 *   a band edge or a guard bin is stronger (the dominant component is outside
 *   the physiological range and the in-band maximum is its leakage).
 * - SNR (de Haan & Jeanne, IEEE TBME 2013): power within ±0.1 Hz of the peak and
 *   ±0.2 Hz of its first harmonic over the remaining in-band power, in dB.
 */
import { EPS, SignalValidationError } from './validation'

export const DEFAULT_RESOLUTION_HZ = 0.005
export const FUNDAMENTAL_HALFWIDTH_HZ = 0.1
export const HARMONIC_HALFWIDTH_HZ = 0.2
export const LEAKAGE_GUARD_HZ = 0.3

/** Smallest power of two ≥ n giving bins at most `resolutionHz` apart. */
export function fftLength(n: number, fs: number, resolutionHz = DEFAULT_RESOLUTION_HZ): number {
  const target = Math.max(n, Math.ceil(fs / resolutionHz))
  let p = 1
  while (p < target) p *= 2
  return p
}

/** numpy.hanning: symmetric Hann window. */
export function hanning(n: number): Float64Array {
  const w = new Float64Array(n)
  if (n === 1) {
    w[0] = 1
    return w
  }
  for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1))
  return w
}

const twiddleCache = new Map<number, { cos: Float64Array; sin: Float64Array }>()

function twiddles(nfft: number) {
  let t = twiddleCache.get(nfft)
  if (!t) {
    const cos = new Float64Array(nfft)
    const sin = new Float64Array(nfft)
    for (let j = 0; j < nfft; j++) {
      cos[j] = Math.cos((2 * Math.PI * j) / nfft)
      sin[j] = Math.sin((2 * Math.PI * j) / nfft)
    }
    t = { cos, sin }
    if (twiddleCache.size > 8) twiddleCache.clear()
    twiddleCache.set(nfft, t)
  }
  return t
}

export interface BandSpectrum {
  freqs: Float64Array
  power: Float64Array
  binHz: number
  /** Strongest bin in the guard bands outside the pass band (0 when none). */
  guardMax: number
}

export function bandSpectrum(
  x: ArrayLike<number>,
  fs: number,
  band: readonly [number, number],
  resolutionHz = DEFAULT_RESOLUTION_HZ,
  guardHz = LEAKAGE_GUARD_HZ,
): BandSpectrum {
  const n = x.length
  let finite = true
  for (let i = 0; i < n; i++) if (!Number.isFinite(x[i])) finite = false
  if (n < 8 || !finite) {
    throw new SignalValidationError('invalid_window', 'A spectrum needs at least 8 finite samples.')
  }
  const nfft = fftLength(n, fs, resolutionHz)
  const w = hanning(n)
  let m = 0
  for (let i = 0; i < n; i++) m += x[i]
  m /= n
  const xw = new Float64Array(n)
  let norm = 0
  for (let i = 0; i < n; i++) {
    xw[i] = (x[i] - m) * w[i]
    norm += w[i] * w[i]
  }
  const { cos, sin } = twiddles(nfft)
  const powerAt = (k: number) => {
    let re = 0
    let im = 0
    let idx = 0
    for (let i = 0; i < n; i++) {
      re += xw[i] * cos[idx]
      im -= xw[i] * sin[idx]
      idx += k
      if (idx >= nfft) idx -= nfft
    }
    return (re * re + im * im) / norm
  }

  const kLo = Math.ceil((band[0] * nfft) / fs)
  const kHi = Math.floor((band[1] * nfft) / fs)
  const count = Math.max(0, kHi - kLo + 1)
  const freqs = new Float64Array(count)
  const power = new Float64Array(count)
  for (let j = 0; j < count; j++) {
    const k = kLo + j
    freqs[j] = (k * fs) / nfft
    power[j] = powerAt(k)
  }
  const gLo = Math.max(1, Math.ceil(((band[0] - guardHz) * nfft) / fs))
  const gHi = Math.min(nfft / 2, Math.floor(((band[1] + guardHz) * nfft) / fs))
  let guardMax = 0
  for (let k = gLo; k < kLo; k++) guardMax = Math.max(guardMax, powerAt(k))
  for (let k = kHi + 1; k <= gHi; k++) guardMax = Math.max(guardMax, powerAt(k))
  return { freqs, power, binHz: fs / nfft, guardMax }
}

export interface SpectralPeak {
  frequencyHz: number
  atBandEdge: boolean
}

export function spectralPeak(spec: BandSpectrum): SpectralPeak {
  const p = spec.power
  let i = 0
  for (let j = 1; j < p.length; j++) if (p[j] > p[i]) i = j
  if (i === 0 || i === p.length - 1 || spec.guardMax > p[i]) {
    return { frequencyHz: spec.freqs[i], atBandEdge: true }
  }
  const a = p[i - 1]
  const b = p[i]
  const c = p[i + 1]
  const denom = a - 2 * b + c
  const delta = denom < 0 ? (0.5 * (a - c)) / denom : 0
  return { frequencyHz: spec.freqs[i] + delta * spec.binHz, atBandEdge: false }
}

export function snrDb(
  spec: BandSpectrum,
  f0: number,
  fundamentalHalfwidthHz = FUNDAMENTAL_HALFWIDTH_HZ,
  harmonicHalfwidthHz = HARMONIC_HALFWIDTH_HZ,
): number {
  let signal = 0
  let noise = 0
  for (let j = 0; j < spec.freqs.length; j++) {
    const f = spec.freqs[j]
    const inTemplate = Math.abs(f - f0) <= fundamentalHalfwidthHz || Math.abs(f - 2 * f0) <= harmonicHalfwidthHz
    if (inTemplate) signal += spec.power[j]
    else noise += spec.power[j]
  }
  return 10 * Math.log10(Math.max(signal, EPS) / Math.max(noise, EPS))
}
