/**
 * Heart-rate estimation, signal quality and the explicit-failure rule —
 * mirrors backend/app/signal/heart_rate.py (see that module for the method).
 *
 * Sliding windows → per-window spectral heart rate and blind SNR → median of
 * valid windows → gates (duration, flat, coverage, stability, confidence).
 * Any failed gate yields NO value and a failure reason. Peak-interval rate is
 * a cross-check; disagreement lowers confidence. Thresholds are provisional.
 * Accepted values are ESTIMATED: MEASURED is reserved until the engine has
 * been validated against a reference device.
 */
import { beatIntervals, DEFAULT_MIN_PROMINENCE } from './peaks'
import type { AlgorithmId } from './algorithms'
import type { PipelineResult } from './pipeline'
import {
  bandSpectrum,
  DEFAULT_RESOLUTION_HZ,
  FUNDAMENTAL_HALFWIDTH_HZ,
  HARMONIC_HALFWIDTH_HZ,
  snrDb,
  spectralPeak,
} from './spectrum'

export type WindowStatus = 'valid' | 'flat' | 'motion' | 'band_edge' | 'low_snr'
export type FailureReason =
  | 'insufficient_duration'
  | 'no_signal'
  | 'excessive_motion'
  | 'low_signal_quality'
  | 'unstable_estimate'
export type QualityClass = 'EXCELLENT' | 'GOOD' | 'FAIR' | 'POOR' | 'UNUSABLE'

export const FAILURE_MESSAGES: Record<FailureReason, string> = {
  insufficient_duration: 'The recording was too short for a heart-rate estimate.',
  no_signal: 'No pulse signal was found in the skin colour.',
  excessive_motion: 'There was too much movement during the recording.',
  low_signal_quality: 'The pulse signal was too weak or too noisy.',
  unstable_estimate: 'The estimates varied too much across the recording to be reliable.',
}

export interface HeartRateConfig {
  windowS: number
  stepS: number
  resolutionHz: number
  fundamentalHalfwidthHz: number
  harmonicHalfwidthHz: number
  maxMotionFraction: number
  /** Provisional: above the 99.9th percentile of window SNRs on noise-only input. */
  minWindowSnrDb: number
  goodSnrDb: number
  minDurationS: number
  minCoverage: number
  stabilityToleranceBpm: number
  minStability: number
  minConfidence: number
  minProminence: number
  minIntervals: number
  peakToleranceBpm: number
  peakToleranceRatio: number
  peakDisagreementPenalty: number
}

export const DEFAULT_HEART_RATE_CONFIG: HeartRateConfig = {
  windowS: 10,
  stepS: 1,
  resolutionHz: DEFAULT_RESOLUTION_HZ,
  fundamentalHalfwidthHz: FUNDAMENTAL_HALFWIDTH_HZ,
  harmonicHalfwidthHz: HARMONIC_HALFWIDTH_HZ,
  maxMotionFraction: 0.1,
  minWindowSnrDb: 1.5,
  goodSnrDb: 6,
  minDurationS: 15,
  minCoverage: 0.5,
  stabilityToleranceBpm: 7,
  minStability: 0.6,
  minConfidence: 0.5,
  minProminence: DEFAULT_MIN_PROMINENCE,
  minIntervals: 5,
  peakToleranceBpm: 5,
  peakToleranceRatio: 0.05,
  peakDisagreementPenalty: 0.8,
}

export interface HeartRateWindow {
  startMs: number
  endMs: number
  status: WindowStatus
  heartRateBpm: number | null
  snrDb: number | null
  motionFraction: number
}

export interface HeartRateEstimate {
  algorithm: AlgorithmId
  status: 'ok' | 'failed'
  failureReason: FailureReason | null
  heartRateBpm: number | null
  confidence: number
  qualityClass: QualityClass
  durationS: number
  snrDb: number | null
  coverage: number
  stability: number | null
  peakHeartRateBpm: number | null
  peakAgreement: boolean | null
  beats: number
  windows: HeartRateWindow[]
}

export function median(values: ArrayLike<number>): number {
  const s = Float64Array.from(values).sort()
  const mid = s.length >> 1
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

export function evaluateWindow(
  x: ArrayLike<number>,
  fs: number,
  band: readonly [number, number],
  motion: ArrayLike<number | boolean>,
  opts: { flat: boolean; startMs: number; config?: HeartRateConfig },
): HeartRateWindow {
  const c = opts.config ?? DEFAULT_HEART_RATE_CONFIG
  const endMs = opts.startMs + (1000 * (x.length - 1)) / fs
  let moving = 0
  for (let i = 0; i < motion.length; i++) if (motion[i]) moving++
  const motionFraction = motion.length ? moving / motion.length : 0
  let lo = Infinity
  let hi = -Infinity
  for (let i = 0; i < x.length; i++) {
    lo = Math.min(lo, x[i])
    hi = Math.max(hi, x[i])
  }
  if (opts.flat || hi - lo === 0) {
    return {
      startMs: opts.startMs,
      endMs,
      status: 'flat',
      heartRateBpm: null,
      snrDb: null,
      motionFraction,
    }
  }
  const spec = bandSpectrum(x, fs, band, c.resolutionHz)
  const peak = spectralPeak(spec)
  const snr = snrDb(spec, peak.frequencyHz, c.fundamentalHalfwidthHz, c.harmonicHalfwidthHz)
  let status: WindowStatus = 'valid'
  if (motionFraction > c.maxMotionFraction) status = 'motion'
  else if (peak.atBandEdge) status = 'band_edge'
  else if (snr < c.minWindowSnrDb) status = 'low_snr'
  return {
    startMs: opts.startMs,
    endMs,
    status,
    heartRateBpm: 60 * peak.frequencyHz,
    snrDb: snr,
    motionFraction,
  }
}

function qualityClass(confidence: number): QualityClass {
  if (confidence >= 0.9) return 'EXCELLENT'
  if (confidence >= 0.75) return 'GOOD'
  return 'FAIR'
}

export function estimateHeartRate(
  signal: ArrayLike<number>,
  tMs: ArrayLike<number>,
  fs: number,
  band: readonly [number, number],
  motion: ArrayLike<number | boolean>,
  opts: { algorithm: AlgorithmId; flat?: boolean; config?: HeartRateConfig },
): HeartRateEstimate {
  const c = opts.config ?? DEFAULT_HEART_RATE_CONFIG
  const flat = opts.flat ?? false
  const n = signal.length
  if (motion.length !== n || tMs.length !== n) throw new Error('signal, tMs and motion must have the same length')
  const durationS = n ? (n - 1) / fs : 0
  const length = Math.round(c.windowS * fs)
  const step = Math.max(1, Math.round(c.stepS * fs))
  const slice = <T extends ArrayLike<number | boolean>>(a: T, s: number) =>
    Array.prototype.slice.call(a, s, s + length) as (T extends ArrayLike<infer U> ? U : never)[]

  const windows: HeartRateWindow[] = []
  for (let s = 0; s + length <= n; s += step) {
    windows.push(
      evaluateWindow(slice(signal, s) as number[], fs, band, slice(motion, s), {
        flat,
        startMs: tMs[s],
        config: c,
      }),
    )
  }

  const failed = (reason: FailureReason, extra: Partial<HeartRateEstimate> = {}): HeartRateEstimate => ({
    algorithm: opts.algorithm,
    status: 'failed',
    failureReason: reason,
    heartRateBpm: null,
    qualityClass: reason === 'no_signal' || reason === 'insufficient_duration' ? 'UNUSABLE' : 'POOR',
    durationS,
    windows,
    snrDb: null,
    coverage: 0,
    stability: null,
    peakHeartRateBpm: null,
    peakAgreement: null,
    beats: 0,
    confidence: 0,
    ...extra,
  })

  if (durationS < c.minDurationS || windows.length === 0) return failed('insufficient_duration')
  if (flat || windows.every((w) => w.status === 'flat')) return failed('no_signal')

  const valid = windows.filter((w) => w.status === 'valid')
  const coverage = valid.length / windows.length
  if (coverage < c.minCoverage) {
    const motionCount = windows.filter((w) => w.status === 'motion').length
    const otherCount = windows.length - valid.length - motionCount
    return failed(motionCount >= otherCount ? 'excessive_motion' : 'low_signal_quality', {
      coverage,
      snrDb: valid.length ? median(valid.map((w) => w.snrDb as number)) : null,
    })
  }

  const rates = valid.map((w) => w.heartRateBpm as number)
  const hr = median(rates)
  const medianSnr = median(valid.map((w) => w.snrDb as number))
  const stability = rates.filter((r) => Math.abs(r - hr) <= c.stabilityToleranceBpm).length / rates.length

  const beats = beatIntervals(signal, fs, band, motion, c.minProminence)
  let peakHr: number | null = null
  let agreement: boolean | null = null
  if (beats.intervalsS.length >= c.minIntervals) {
    peakHr = 60 / median(beats.intervalsS)
    agreement = Math.abs(peakHr - hr) <= Math.max(c.peakToleranceBpm, c.peakToleranceRatio * hr)
  }

  const snrScore = Math.min(1, Math.max(0, (medianSnr - c.minWindowSnrDb) / (c.goodSnrDb - c.minWindowSnrDb)))
  let confidence = 0.4 * snrScore + 0.3 * coverage + 0.3 * stability
  if (!agreement) confidence *= c.peakDisagreementPenalty

  const common = {
    snrDb: medianSnr,
    coverage,
    stability,
    peakHeartRateBpm: peakHr,
    peakAgreement: agreement,
    beats: beats.peakTimesS.length,
    confidence,
  }
  if (stability < c.minStability) return failed('unstable_estimate', common)
  if (confidence < c.minConfidence) return failed('low_signal_quality', common)
  return {
    algorithm: opts.algorithm,
    status: 'ok',
    failureReason: null,
    heartRateBpm: hr,
    qualityClass: qualityClass(confidence),
    durationS,
    windows,
    ...common,
  }
}

/** Motion mask aligned with one algorithm's (possibly cropped) output. */
export function alignedMotion(result: PipelineResult, algorithm: AlgorithmId): Uint8Array {
  const r = result.results[algorithm]
  if (!r || r.tMs.length === 0) return new Uint8Array(0)
  const offset = Math.round((r.tMs[0] - result.tMs[0]) / (1000 / result.fs))
  return result.motionMask.subarray(offset, offset + r.signal.length)
}

export function analyzeHeartRate(
  result: PipelineResult,
  config?: HeartRateConfig,
): Partial<Record<AlgorithmId, HeartRateEstimate>> {
  const out: Partial<Record<AlgorithmId, HeartRateEstimate>> = {}
  for (const [name, r] of Object.entries(result.results) as [
    AlgorithmId,
    NonNullable<PipelineResult['results'][AlgorithmId]>,
  ][]) {
    out[name] = estimateHeartRate(r.signal, r.tMs, result.fs, result.band, alignedMotion(result, name), {
      algorithm: name,
      flat: r.flat,
      config,
    })
  }
  return out
}

export type LiveHeartRate =
  | { state: 'collecting'; secondsNeeded: number }
  | { state: 'window'; window: HeartRateWindow }

/** Single most recent window, for the live display (no session gates). */
export function latestWindowEstimate(
  result: PipelineResult,
  algorithm: AlgorithmId,
  config: HeartRateConfig = DEFAULT_HEART_RATE_CONFIG,
): LiveHeartRate | null {
  const r = result.results[algorithm]
  if (!r) return null
  const length = Math.round(config.windowS * result.fs)
  if (r.signal.length < length) {
    return {
      state: 'collecting',
      secondsNeeded: (length - r.signal.length) / result.fs,
    }
  }
  const start = r.signal.length - length
  const motion = alignedMotion(result, algorithm)
  return {
    state: 'window',
    window: evaluateWindow(r.signal.subarray(start), result.fs, result.band, motion.subarray(start), {
      flat: r.flat,
      startMs: r.tMs[start],
      config,
    }),
  }
}
