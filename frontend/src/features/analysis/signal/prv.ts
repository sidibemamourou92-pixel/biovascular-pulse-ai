/**
 * Pulse-rate variability (PRV) from camera-detected beats — EXPERIMENTAL.
 * Mirrors backend/app/signal/prv.py (see that module for the method and its
 * known biases). Camera PRV is not ECG-derived heart-rate variability (HRV).
 *
 * Beats are timed on the pulse signal band-passed to ±0.6 Hz around the heart
 * rate; a spectral estimate of beat-timing noise gates the result; intervals
 * overlapping motion, outside the pass band or far from their local median are
 * rejected; mean IBI, SDNN, RMSSD and pNN50 are computed over accepted
 * intervals (successive differences only between adjacent accepted ones).
 */
import { bandpass } from './filters'
import type { HeartRateEstimate } from './heartRate'
import { median } from './heartRate'
import { DEFAULT_MIN_PROMINENCE, findPeaks, refinePeakTimes } from './peaks'
import { bandSpectrum, DEFAULT_RESOLUTION_HZ } from './spectrum'

export type IntervalStatus = 'accepted' | 'motion' | 'out_of_range' | 'outlier'
export type PrvFailureReason =
  | 'heart_rate_unavailable'
  | 'frame_rate_too_low'
  | 'insufficient_duration'
  | 'timing_noise_too_high'
  | 'too_many_artifacts'
  | 'too_few_beats'

/**
 * The spectral estimate underestimates the beat-timing noise measured against
 * ground truth by this factor (median on synthetic recordings); used for the
 * reported noise floors.
 */
export const TIMING_NOISE_CALIBRATION = 1.7

export const PRV_FAILURE_MESSAGES: Record<PrvFailureReason, string> = {
  heart_rate_unavailable: 'Pulse-rate variability needs a heart-rate estimate that passed every check.',
  frame_rate_too_low: 'The camera frame rate was too low to time individual beats.',
  insufficient_duration: 'The recording was too short for pulse-rate variability.',
  timing_noise_too_high: 'The signal was too noisy to time individual beats precisely enough.',
  too_many_artifacts: 'Too many beats were affected by movement or irregular detection.',
  too_few_beats: 'Too few clean consecutive beats were detected.',
}

export interface PrvConfig {
  narrowbandHz: number
  coreHz: number
  filterOrder: number
  maxTimingNoiseMs: number
  refractoryFraction: number
  minProminence: number
  localWindow: number
  maxDeviationRatio: number
  minSourceFps: number
  minDurationS: number
  minDurationSdnnS: number
  maxArtifactFraction: number
  minIntervals: number
  minSuccessiveDifferences: number
  nn50ThresholdS: number
}

export const DEFAULT_PRV_CONFIG: PrvConfig = {
  narrowbandHz: 0.6,
  coreHz: 0.4,
  filterOrder: 2,
  maxTimingNoiseMs: 4,
  refractoryFraction: 0.5,
  minProminence: DEFAULT_MIN_PROMINENCE,
  localWindow: 7,
  maxDeviationRatio: 0.2,
  minSourceFps: 25,
  minDurationS: 25,
  minDurationSdnnS: 58,
  maxArtifactFraction: 0.2,
  minIntervals: 25,
  minSuccessiveDifferences: 20,
  nn50ThresholdS: 0.05,
}

export interface BeatInterval {
  startS: number
  endS: number
  ibiS: number
  status: IntervalStatus
}

export interface BeatSeries {
  /** Narrow-band beat-timing signal the beats were found in. */
  signal: Float64Array
  peaks: number[]
  timesS: Float64Array
  intervals: BeatInterval[]
}

export interface PrvEstimate {
  algorithm: HeartRateEstimate['algorithm']
  status: 'ok' | 'failed'
  failureReason: PrvFailureReason | null
  durationS: number
  beats: number
  intervalsTotal: number
  intervalsAccepted: number
  artifactFraction: number
  successiveDifferences: number
  timingNoiseMs: number | null
  /** RMSSD that timing noise alone would produce (√6 × calibrated timing noise). */
  rmssdNoiseFloorMs: number | null
  meanIbiMs: number | null
  meanHrBpm: number | null
  sdnnMs: number | null
  rmssdMs: number | null
  pnn50Pct: number | null
  sdnnNote: string | null
  beatSeries: BeatSeries | null
}

export function narrowband(heartRateBpm: number, fs: number, c: PrvConfig = DEFAULT_PRV_CONFIG): [number, number] {
  const f0 = heartRateBpm / 60
  return [Math.max(0.1, f0 - c.narrowbandHz), Math.min(0.45 * fs, f0 + c.narrowbandHz)]
}

export function beatTimingSignal(
  x: ArrayLike<number>,
  fs: number,
  heartRateBpm: number,
  c: PrvConfig = DEFAULT_PRV_CONFIG,
): Float64Array {
  return bandpass(x, fs, narrowband(heartRateBpm, fs, c), c.filterOrder)
}

/** Predicted beat-timing noise (s) from the noise floor around the cardiac peak. */
export function timingNoiseS(
  x: ArrayLike<number>,
  fs: number,
  heartRateBpm: number,
  c: PrvConfig = DEFAULT_PRV_CONFIG,
): number {
  const f0 = heartRateBpm / 60
  const spec = bandSpectrum(x, fs, narrowband(heartRateBpm, fs, c), DEFAULT_RESOLUTION_HZ, 0)
  const flank: number[] = []
  let total = 0
  for (let j = 0; j < spec.freqs.length; j++) {
    total += spec.power[j]
    if (Math.abs(spec.freqs[j] - f0) >= c.coreHz) flank.push(spec.power[j])
  }
  if (flank.length === 0) return Infinity
  // Median: robust to physiological sidebands; for noise power it is ln 2 × the mean.
  const noise = (median(flank) / Math.LN2) * spec.power.length
  const signal = total - noise
  if (signal <= 0) return Infinity
  return Math.sqrt(noise / (2 * signal)) / (2 * Math.PI * f0)
}

export function detectBeats(
  x: Float64Array,
  fs: number,
  band: readonly [number, number],
  motion: ArrayLike<number | boolean>,
  heartRateBpm: number,
  c: PrvConfig = DEFAULT_PRV_CONFIG,
): BeatSeries {
  const distance = Math.max(Math.ceil(fs / band[1]), Math.ceil((c.refractoryFraction * fs * 60) / heartRateBpm))
  const peaks = findPeaks(x, distance, c.minProminence)
  const times = refinePeakTimes(x, peaks, fs)
  const ibis = Array.from({ length: Math.max(0, peaks.length - 1) }, (_, j) => times[j + 1] - times[j])
  const inRange = ibis.map((v) => v >= 1 / band[1] && v <= 1 / band[0])
  const candidates = ibis.filter((_, j) => inRange[j])
  const half = Math.floor(c.localWindow / 2)
  const intervals: BeatInterval[] = []
  let k = 0
  for (let j = 0; j < ibis.length; j++) {
    let status: IntervalStatus
    if (!inRange[j]) status = 'out_of_range'
    else {
      const lo = Math.max(0, k - half)
      const hi = Math.min(candidates.length, k + half + 1)
      const reference = median(candidates.slice(lo, hi))
      k++
      let moving = false
      for (let i = peaks[j]; i <= peaks[j + 1]; i++) if (motion[i]) moving = true
      if (moving) status = 'motion'
      else if (Math.abs(ibis[j] - reference) > c.maxDeviationRatio * reference) status = 'outlier'
      else status = 'accepted'
    }
    intervals.push({ startS: times[j], endS: times[j + 1], ibiS: ibis[j], status })
  }
  return { signal: x, peaks, timesS: times, intervals }
}

export interface TimeDomainIndices {
  accepted: number
  successiveDifferences: number
  meanIbiS: number | null
  sdnnS: number | null
  rmssdS: number | null
  pnn50: number | null
}

export function timeDomainIndices(intervals: readonly BeatInterval[], nn50ThresholdS = 0.05): TimeDomainIndices {
  const accepted = intervals.filter((i) => i.status === 'accepted').map((i) => i.ibiS)
  const diffs: number[] = []
  for (let j = 1; j < intervals.length; j++) {
    if (intervals[j - 1].status === 'accepted' && intervals[j].status === 'accepted') {
      diffs.push(intervals[j].ibiS - intervals[j - 1].ibiS)
    }
  }
  const n = accepted.length
  const meanIbi = n ? accepted.reduce((a, b) => a + b, 0) / n : null
  let sdnn: number | null = null
  if (n > 1 && meanIbi !== null) {
    let ss = 0
    for (const v of accepted) ss += (v - meanIbi) ** 2
    sdnn = Math.sqrt(ss / (n - 1))
  }
  return {
    accepted: n,
    successiveDifferences: diffs.length,
    meanIbiS: meanIbi,
    sdnnS: sdnn,
    rmssdS: diffs.length ? Math.sqrt(diffs.reduce((a, d) => a + d * d, 0) / diffs.length) : null,
    pnn50: diffs.length ? diffs.filter((d) => Math.abs(d) > nn50ThresholdS).length / diffs.length : null,
  }
}

export function estimatePrv(
  signal: ArrayLike<number>,
  fs: number,
  band: readonly [number, number],
  motion: ArrayLike<number | boolean>,
  heartRate: Pick<HeartRateEstimate, 'algorithm' | 'status' | 'heartRateBpm'>,
  opts: { sourceFps?: number | null; config?: PrvConfig } = {},
): PrvEstimate {
  const c = opts.config ?? DEFAULT_PRV_CONFIG
  const durationS = signal.length ? (signal.length - 1) / fs : 0
  const empty = {
    algorithm: heartRate.algorithm,
    durationS,
    beats: 0,
    intervalsTotal: 0,
    intervalsAccepted: 0,
    artifactFraction: 0,
    successiveDifferences: 0,
    timingNoiseMs: null,
    rmssdNoiseFloorMs: null,
    meanIbiMs: null,
    meanHrBpm: null,
    sdnnMs: null,
    rmssdMs: null,
    pnn50Pct: null,
    sdnnNote: null,
    beatSeries: null,
  }
  const failed = (reason: PrvFailureReason, extra: Partial<PrvEstimate> = {}): PrvEstimate => ({
    ...empty,
    ...extra,
    status: 'failed',
    failureReason: reason,
  })

  if (heartRate.status !== 'ok' || heartRate.heartRateBpm === null) return failed('heart_rate_unavailable')
  const hr = heartRate.heartRateBpm
  // Beats are always detected once a heart rate exists: breathing rate uses them.
  const series = detectBeats(beatTimingSignal(signal, fs, hr, c), fs, band, motion, hr, c)
  const idx = timeDomainIndices(series.intervals, c.nn50ThresholdS)
  const total = series.intervals.length
  const artifact = total ? (total - idx.accepted) / total : 1
  const sigmaMs = 1000 * timingNoiseS(signal, fs, hr, c)
  const counts: Partial<PrvEstimate> = {
    beats: series.peaks.length,
    intervalsTotal: total,
    intervalsAccepted: idx.accepted,
    artifactFraction: artifact,
    successiveDifferences: idx.successiveDifferences,
    timingNoiseMs: Number.isFinite(sigmaMs) ? sigmaMs : null,
    rmssdNoiseFloorMs: Number.isFinite(sigmaMs) ? Math.sqrt(6) * TIMING_NOISE_CALIBRATION * sigmaMs : null,
    beatSeries: series,
  }
  if (opts.sourceFps != null && opts.sourceFps < c.minSourceFps) return failed('frame_rate_too_low', counts)
  if (durationS + 1 / fs < c.minDurationS) return failed('insufficient_duration', counts)
  if (!(sigmaMs <= c.maxTimingNoiseMs)) return failed('timing_noise_too_high', counts)
  if (artifact > c.maxArtifactFraction) return failed('too_many_artifacts', counts)
  if (idx.accepted < c.minIntervals || idx.successiveDifferences < c.minSuccessiveDifferences) {
    return failed('too_few_beats', counts)
  }
  const sdnnOk = durationS + 1 / fs >= c.minDurationSdnnS
  return {
    ...empty,
    ...counts,
    status: 'ok',
    failureReason: null,
    meanIbiMs: 1000 * idx.meanIbiS!,
    meanHrBpm: 60 / idx.meanIbiS!,
    sdnnMs: sdnnOk ? 1000 * idx.sdnnS! : null,
    rmssdMs: 1000 * idx.rmssdS!,
    pnn50Pct: 100 * idx.pnn50!,
    sdnnNote: sdnnOk ? null : 'SDNN needs about one minute of recording.',
  }
}
