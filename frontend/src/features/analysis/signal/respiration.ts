/**
 * Respiratory rate from respiratory modulation of the pulse — EXPERIMENTAL.
 * Mirrors backend/app/signal/respiration.py (method, calibration and
 * limitations are documented there): amplitude (AM) and interval (FM)
 * modulation series from accepted beats, resampled to 4 Hz, linearly
 * detrended, band spectrum from 8 /min up to min(36 /min, 0.45 × heart rate);
 * reported only when both are valid — including a breathing component at least
 * `minDepthToNoise` × the noise that beat timing alone would produce — and agree
 * within 4 /min.
 */
import { resampleUniform } from './preprocessing'
import { TIMING_NOISE_CALIBRATION, type BeatSeries } from './prv'
import { bandSpectrum, DEFAULT_RESOLUTION_HZ, spectralPeak } from './spectrum'

export type RespirationFailureReason =
  | 'heart_rate_unavailable'
  | 'insufficient_duration'
  | 'too_few_beats'
  | 'no_respiratory_modulation'
  | 'modulations_disagree'

export const RESPIRATION_FAILURE_MESSAGES: Record<RespirationFailureReason, string> = {
  heart_rate_unavailable: 'Breathing rate needs a heart-rate estimate that passed every check.',
  insufficient_duration: 'The recording was too short to estimate a breathing rate.',
  too_few_beats: 'Too few clean beats were detected to follow breathing.',
  no_respiratory_modulation: 'No clear breathing rhythm was found in the pulse.',
  modulations_disagree: 'The two breathing indicators in the pulse disagreed.',
}

export interface RespirationConfig {
  resampleHz: number
  bandLowHz: number
  bandHighHz: number
  nyquistFraction: number
  guardHz: number
  peakHalfwidthHz: number
  minConcentration: number
  minDepthToNoise: number
  maxDisagreementPerMin: number
  minDurationS: number
  minBeats: number
}

export const DEFAULT_RESPIRATION_CONFIG: RespirationConfig = {
  resampleHz: 4,
  bandLowHz: 8 / 60,
  bandHighHz: 0.6,
  nyquistFraction: 0.45,
  guardHz: 0.05,
  peakHalfwidthHz: 0.05,
  minConcentration: 0.5,
  minDepthToNoise: 1.5,
  maxDisagreementPerMin: 4,
  minDurationS: 30,
  minBeats: 20,
}

export interface ModulationEstimate {
  kind: 'AM' | 'FM'
  valid: boolean
  ratePerMin: number | null
  concentration: number
  atBandEdge: boolean
  /** RMS of the breathing component (FM: seconds; AM: fraction of mean amplitude). */
  depth: number
  noiseFloor: number | null
}

export interface RespirationEstimate {
  algorithm: string
  status: 'ok' | 'failed'
  failureReason: RespirationFailureReason | null
  ratePerMin: number | null
  bandPerMin: [number, number] | null
  modulations: ModulationEstimate[]
}

/** Remove the least-squares line (closed form, identical to the Python reference). */
export function linearDetrend(x: ArrayLike<number>): Float64Array {
  const n = x.length
  const tm = (n - 1) / 2
  let xm = 0
  for (let i = 0; i < n; i++) xm += x[i]
  xm /= n
  let num = 0
  let den = 0
  for (let i = 0; i < n; i++) {
    num += (i - tm) * (x[i] - xm)
    den += (i - tm) ** 2
  }
  const slope = num / den
  return Float64Array.from({ length: n }, (_, i) => x[i] - (xm + slope * (i - tm)))
}

export function modulationEstimate(
  timesS: number[],
  values: number[],
  kind: 'AM' | 'FM',
  band: readonly [number, number],
  c: RespirationConfig = DEFAULT_RESPIRATION_CONFIG,
  noiseFloor: number | null = null,
): ModulationEstimate {
  const { columns } = resampleUniform(
    timesS.map((t) => t * 1000),
    [values],
    c.resampleHz,
  )
  let series = linearDetrend(columns[0])
  if (kind === 'AM') {
    let m = 0
    for (const v of values) m += v
    m /= values.length
    series = series.map((v) => v / m)
  }
  const spec = bandSpectrum(series, c.resampleHz, band, DEFAULT_RESOLUTION_HZ, c.guardHz)
  const peak = spectralPeak(spec)
  let total = 0
  let near = 0
  for (let j = 0; j < spec.freqs.length; j++) {
    total += spec.power[j]
    if (Math.abs(spec.freqs[j] - peak.frequencyHz) <= c.peakHalfwidthHz) near += spec.power[j]
  }
  const concentration = total > 0 ? near / total : 0
  let ss = 0
  for (const v of series) ss += v * v
  const depth = Math.sqrt((ss / series.length) * concentration)
  const deepEnough = noiseFloor !== null && depth >= c.minDepthToNoise * noiseFloor
  return {
    kind,
    valid: !peak.atBandEdge && concentration >= c.minConcentration && deepEnough,
    ratePerMin: 60 * peak.frequencyHz,
    concentration,
    atBandEdge: peak.atBandEdge,
    depth,
    noiseFloor,
  }
}

export function estimateRespiration(
  beats: BeatSeries | null,
  fs: number,
  heartRateBpm: number | null,
  opts: { algorithm: string; timingNoiseMs?: number | null; config?: RespirationConfig },
): RespirationEstimate {
  const c = opts.config ?? DEFAULT_RESPIRATION_CONFIG
  const failed = (
    reason: RespirationFailureReason,
    modulations: ModulationEstimate[] = [],
    band: [number, number] | null = null,
  ): RespirationEstimate => ({
    algorithm: opts.algorithm,
    status: 'failed',
    failureReason: reason,
    ratePerMin: null,
    bandPerMin: band,
    modulations,
  })
  if (heartRateBpm === null || !beats) return failed('heart_rate_unavailable')
  const x = beats.signal
  if ((x.length - 1) / fs + 1 / fs < c.minDurationS) return failed('insufficient_duration')

  const high = Math.min(c.bandHighHz, (c.nyquistFraction * heartRateBpm) / 60)
  const band: [number, number] = [c.bandLowHz, high]
  const bandPerMin: [number, number] = [60 * band[0], 60 * band[1]]

  const t: number[] = []
  const am: number[] = []
  const fm: number[] = []
  beats.intervals.forEach((interval, j) => {
    if (interval.status !== 'accepted') return
    const start = beats.peaks[j]
    const end = beats.peaks[j + 1]
    let trough = Infinity
    for (let i = start; i <= end; i++) trough = Math.min(trough, x[i])
    t.push(beats.timesS[j + 1])
    am.push(x[end] - trough)
    fm.push(interval.ibiS)
  })
  if (t.length < c.minBeats || t[t.length - 1] - t[0] + 1 / fs < c.minDurationS * 0.8) {
    return failed('too_few_beats', [], bandPerMin)
  }
  // FM floor from the calibrated timing noise (√2: an interval spans two beats); AM floor σₙ/A = σₜ·ω.
  const sigma = opts.timingNoiseMs == null ? null : opts.timingNoiseMs / 1000
  const fmFloor = sigma === null ? null : Math.SQRT2 * TIMING_NOISE_CALIBRATION * sigma
  const amFloor = sigma === null ? null : Math.SQRT2 * sigma * ((2 * Math.PI * heartRateBpm) / 60)
  const modulations = [
    modulationEstimate(t, am, 'AM', band, c, amFloor),
    modulationEstimate(t, fm, 'FM', band, c, fmFloor),
  ]
  const valid = modulations.filter((m) => m.valid)
  if (valid.length < 2) return failed('no_respiratory_modulation', modulations, bandPerMin)
  const [a, b] = valid
  if (Math.abs(a.ratePerMin! - b.ratePerMin!) > c.maxDisagreementPerMin) {
    return failed('modulations_disagree', modulations, bandPerMin)
  }
  return {
    algorithm: opts.algorithm,
    status: 'ok',
    failureReason: null,
    ratePerMin: (a.ratePerMin! + b.ratePerMin!) / 2,
    bandPerMin,
    modulations,
  }
}
