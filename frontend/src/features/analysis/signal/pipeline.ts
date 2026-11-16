/**
 * In-browser rPPG extraction pipeline — mirrors backend/app/signal/pipeline.py.
 *
 *   samples → valid segment → uniform resampling → motion mask →
 *   illumination compensation (GREEN, ICA) → algorithm → zero-phase band-pass →
 *   sign orientation (peaks = blood-volume maxima) → z-score
 *
 * Outputs are arbitrary-unit waveforms; no physiological value is derived.
 */
import { ALGORITHM_IDS, ALGORITHMS, type AlgorithmId } from './algorithms'
import { DEFAULT_BAND, DEFAULT_ORDER, bandpass } from './filters'
import { detectMotionArtifacts } from './motion'
import {
  compensateIllumination,
  FLAT_STD,
  luma,
  MAX_GAP_MS,
  resampleUniform,
  splitSegments,
  zscore,
} from './preprocessing'
import { mean, SignalValidationError, validateBand, validateFs, validateTimestamps, type Rgb } from './validation'

export const ENGINE_NAME = 'bvp-signal'
export const ENGINE_VERSION = '0.4.0'

export interface PipelineConfig {
  fs: number
  band: [number, number]
  filterOrder: number
  maxGapMs: number
  minDurationS: number
  segment: 'longest' | 'latest'
  illuminationCompensation: readonly AlgorithmId[]
}

export const DEFAULT_PIPELINE_CONFIG: PipelineConfig = {
  fs: 30,
  band: DEFAULT_BAND,
  filterOrder: DEFAULT_ORDER,
  maxGapMs: MAX_GAP_MS,
  minDurationS: 4,
  segment: 'longest',
  illuminationCompensation: ['GREEN', 'ICA'],
}

export interface PipelineInput {
  tMs: ArrayLike<number>
  rgb: Rgb
  background?: Rgb
  valid?: ArrayLike<boolean>
  center?: { x: ArrayLike<number>; y: ArrayLike<number> }
  faceWidth?: ArrayLike<number>
}

export interface AlgorithmResult {
  algorithm: AlgorithmId
  tMs: Float64Array
  signal: Float64Array
  flat: boolean
  illuminationCompensated: boolean
}

export interface PipelineResult {
  fs: number
  band: [number, number]
  segmentStartMs: number
  segmentEndMs: number
  tMs: Float64Array
  rgb: Rgb
  motionMask: Uint8Array
  results: Partial<Record<AlgorithmId, AlgorithmResult>>
  /** Algorithms that could not process this segment; the others still succeed. */
  errors: Partial<Record<AlgorithmId, { code: string; message: string }>>
}

function selectSegment(t: ArrayLike<number>, segments: [number, number][], mode: PipelineConfig['segment']) {
  if (mode === 'latest') return segments[segments.length - 1]
  let best = segments[segments.length - 1]
  for (let i = segments.length - 2; i >= 0; i--) {
    const s = segments[i]
    if (t[s[1] - 1] - t[s[0]] > t[best[1] - 1] - t[best[0]]) best = s
  }
  return best
}

export function extractPulseSignals(
  input: PipelineInput,
  algorithms: readonly AlgorithmId[] = ALGORITHM_IDS,
  overrides: Partial<PipelineConfig> = {},
): PipelineResult {
  const config = { ...DEFAULT_PIPELINE_CONFIG, ...overrides }
  const fs = validateFs(config.fs)
  const band = validateBand(config.band, fs)
  const t = input.tMs
  validateTimestamps(t)
  const n = t.length
  if (input.rgb.some((ch) => ch.length !== n || !ch.every(Number.isFinite))) {
    throw new SignalValidationError('shape', 'RGB samples must be finite and match the timestamps.')
  }
  if (algorithms.length === 0 || algorithms.some((a) => !(a in ALGORITHMS))) {
    throw new SignalValidationError('algorithm', 'Unknown algorithm.')
  }

  const columns: ArrayLike<number>[] = [...input.rgb]
  if (input.background) {
    if (input.background.some((ch) => ch.length !== n || !ch.every(Number.isFinite))) {
      throw new SignalValidationError('shape', 'Background samples must match the RGB samples.')
    }
    columns.push(...input.background)
  }
  const withHead = !!(input.center && input.faceWidth)
  if (withHead) columns.push(input.center!.x, input.center!.y, input.faceWidth!)

  const valid = input.valid ?? Array.from({ length: n }, () => true)
  const segments = splitSegments(t, valid, config.maxGapMs)
  if (segments.length === 0) throw new SignalValidationError('no_valid_segment', 'No valid samples to analyse.')
  const [start, stop] = selectSegment(t, segments, config.segment)
  if ((t[stop - 1] - t[start]) / 1000 < config.minDurationS) {
    throw new SignalValidationError(
      'too_short',
      `At least ${config.minDurationS} s of continuous face tracking is required.`,
    )
  }

  const segmentT = Array.prototype.slice.call(t, start, stop) as number[]
  const segmentColumns = columns.map((col) => Array.prototype.slice.call(col, start, stop) as number[])
  const { grid, columns: u } = resampleUniform(segmentT, segmentColumns, fs)
  const rgbU: Rgb = [u[0], u[1], u[2]]
  let col = 3
  let bgU: Rgb | undefined
  if (input.background) {
    bgU = [u[3], u[4], u[5]]
    col = 6
  }
  const motionMask = withHead
    ? detectMotionArtifacts(luma(rgbU), fs, { x: u[col], y: u[col + 1] }, u[col + 2])
    : detectMotionArtifacts(luma(rgbU), fs)

  const g = rgbU[1]
  const gMean = mean(g)
  const reference = bandpass(
    g.map((v) => -(v / gMean - 1)),
    fs,
    band,
    config.filterOrder,
  )

  const results: PipelineResult['results'] = {}
  const errors: PipelineResult['errors'] = {}
  for (const id of algorithms) {
    const compensate = config.illuminationCompensation.includes(id) && !!bgU
    const source = compensate ? compensateIllumination(rgbU, bgU!) : rgbU
    let out
    try {
      out = ALGORITHMS[id].extract(source, fs, band)
    } catch (error) {
      if (!(error instanceof SignalValidationError)) throw error
      errors[id] = { code: error.code, message: error.message }
      continue
    }
    let s = bandpass(out.signal.subarray(out.validStart, out.validStop), fs, band, config.filterOrder)
    const ref = reference.subarray(out.validStart, out.validStop)
    const sm = mean(s)
    const rm = mean(ref)
    let dot = 0
    for (let i = 0; i < s.length; i++) dot += (s[i] - sm) * (ref[i] - rm)
    if (dot < 0) s = s.map((v) => -v)
    const { signal, flat } = zscore(s, FLAT_STD)
    results[id] = {
      algorithm: id,
      tMs: grid.slice(out.validStart, out.validStop),
      signal,
      flat,
      illuminationCompensated: compensate,
    }
  }

  return {
    fs,
    band,
    segmentStartMs: t[start],
    segmentEndMs: t[stop - 1],
    tMs: grid,
    rgb: rgbU,
    motionMask,
    results,
    errors,
  }
}
