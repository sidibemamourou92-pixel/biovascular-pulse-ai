/** Re-analysis with adjustable parameters for the research workspace (runs in the browser). */
import type { AlgorithmId } from '../analysis/signal/algorithms'
import { DEFAULT_BAND, DEFAULT_ORDER } from '../analysis/signal/filters'
import { analyzeHeartRate, DEFAULT_HEART_RATE_CONFIG, type HeartRateEstimate } from '../analysis/signal/heartRate'
import { DEFAULT_PIPELINE_CONFIG, extractPulseSignals, type PipelineResult } from '../analysis/signal/pipeline'
import { DEFAULT_PRV_CONFIG } from '../analysis/signal/prv'
import { DEFAULT_RESPIRATION_CONFIG } from '../analysis/signal/respiration'
import { bandSpectrum } from '../analysis/signal/spectrum'
import { analyzeVariability, type VariabilityResult } from '../analysis/signal/variability'
import { toPipelineInput, type TraceSample } from '../analysis/traces'

export interface ResearchParameters {
  bandLowHz: number
  bandHighHz: number
  filterOrder: number
  windowS: number
  minWindowSnrDb: number
  maxTimingNoiseMs: number
  minDepthToNoise: number
}

export const DEFAULT_RESEARCH_PARAMETERS: ResearchParameters = {
  bandLowHz: DEFAULT_BAND[0],
  bandHighHz: DEFAULT_BAND[1],
  filterOrder: DEFAULT_ORDER,
  windowS: DEFAULT_HEART_RATE_CONFIG.windowS,
  minWindowSnrDb: DEFAULT_HEART_RATE_CONFIG.minWindowSnrDb,
  maxTimingNoiseMs: DEFAULT_PRV_CONFIG.maxTimingNoiseMs,
  minDepthToNoise: DEFAULT_RESPIRATION_CONFIG.minDepthToNoise,
}

/** Allowed ranges; values outside them are rejected before analysis. */
export const PARAMETER_LIMITS: Record<keyof ResearchParameters, [number, number]> = {
  bandLowHz: [0.3, 1.5],
  bandHighHz: [2, 6],
  filterOrder: [1, 4],
  windowS: [5, 30],
  minWindowSnrDb: [-5, 10],
  maxTimingNoiseMs: [1, 20],
  minDepthToNoise: [0.5, 5],
}

export const PARAMETER_LABELS: Record<keyof ResearchParameters, string> = {
  bandLowHz: 'Pass band from (Hz)',
  bandHighHz: 'Pass band to (Hz)',
  filterOrder: 'Filter order',
  windowS: 'Heart-rate window (s)',
  minWindowSnrDb: 'Minimum window SNR (dB)',
  maxTimingNoiseMs: 'PRV timing-noise limit (ms)',
  minDepthToNoise: 'Breathing size ÷ noise (×)',
}

export function isDefault(p: ResearchParameters): boolean {
  return (Object.keys(DEFAULT_RESEARCH_PARAMETERS) as (keyof ResearchParameters)[]).every(
    (k) => p[k] === DEFAULT_RESEARCH_PARAMETERS[k],
  )
}

export type ParameterProblem =
  | { code: 'range'; key: keyof ResearchParameters; lo: number; hi: number }
  | { code: 'integer' }
  | { code: 'band' }

/** The first problem with a parameter set, as a code the interface can translate. */
export function parameterProblem(p: ResearchParameters): ParameterProblem | null {
  for (const [key, [lo, hi]] of Object.entries(PARAMETER_LIMITS) as [keyof ResearchParameters, [number, number]][]) {
    if (!Number.isFinite(p[key]) || p[key] < lo || p[key] > hi) return { code: 'range', key, lo, hi }
  }
  if (!Number.isInteger(p.filterOrder)) return { code: 'integer' }
  if (p.bandLowHz >= p.bandHighHz) return { code: 'band' }
  return null
}

/** English description of the first problem (see `parameterProblem`). */
export function validateParameters(p: ResearchParameters): string | null {
  const problem = parameterProblem(p)
  if (!problem) return null
  if (problem.code === 'range') return `${PARAMETER_LABELS[problem.key]} must be between ${problem.lo} and ${problem.hi}.`
  return problem.code === 'integer' ? 'The filter order must be a whole number.' : 'The pass band must start below its end.'
}

export interface SpectrumSeries {
  bpm: number[]
  /** Power normalised to the largest bin (unitless). */
  power: number[]
}

export interface ResearchResult {
  parameters: ResearchParameters
  pipeline: PipelineResult
  heartRate: Partial<Record<AlgorithmId, HeartRateEstimate>>
  variability: Partial<Record<AlgorithmId, VariabilityResult>>
  spectra: Partial<Record<AlgorithmId, SpectrumSeries>>
  durationS: number
  samples: number
}

export function runResearchAnalysis(
  samples: readonly TraceSample[],
  parameters: ResearchParameters,
  sourceFps: number | null,
): ResearchResult {
  const band: [number, number] = [parameters.bandLowHz, parameters.bandHighHz]
  const pipeline = extractPulseSignals(toPipelineInput(samples), undefined, {
    ...DEFAULT_PIPELINE_CONFIG,
    band,
    filterOrder: parameters.filterOrder,
  })
  const heartRate = analyzeHeartRate(pipeline, {
    ...DEFAULT_HEART_RATE_CONFIG,
    windowS: parameters.windowS,
    minWindowSnrDb: parameters.minWindowSnrDb,
  })
  const variability = analyzeVariability(pipeline, heartRate, {
    sourceFps,
    prvConfig: { ...DEFAULT_PRV_CONFIG, maxTimingNoiseMs: parameters.maxTimingNoiseMs },
    respirationConfig: { ...DEFAULT_RESPIRATION_CONFIG, minDepthToNoise: parameters.minDepthToNoise },
  })
  const spectra: Partial<Record<AlgorithmId, SpectrumSeries>> = {}
  for (const [id, r] of Object.entries(pipeline.results) as [
    AlgorithmId,
    NonNullable<PipelineResult['results'][AlgorithmId]>,
  ][]) {
    if (r.flat) continue
    const spec = bandSpectrum(r.signal, pipeline.fs, band, 0.01, 0)
    let max = 0
    for (const v of spec.power) max = Math.max(max, v)
    spectra[id] = {
      bpm: Array.from(spec.freqs, (f) => f * 60),
      power: Array.from(spec.power, (v) => (max > 0 ? v / max : 0)),
    }
  }
  return {
    parameters,
    pipeline,
    heartRate,
    variability,
    spectra,
    durationS: (samples[samples.length - 1].t - samples[0].t) / 1000,
    samples: samples.length,
  }
}
