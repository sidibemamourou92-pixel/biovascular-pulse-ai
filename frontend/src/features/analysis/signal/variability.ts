/**
 * Pulse-rate variability and breathing rate for every algorithm of a pipeline
 * result — EXPERIMENTAL; only where the heart-rate estimate passed every gate.
 * Mirrors backend/app/signal/variability.py.
 */
import type { AlgorithmId } from './algorithms'
import { alignedMotion, type HeartRateEstimate } from './heartRate'
import type { PipelineResult } from './pipeline'
import { estimatePrv, type PrvConfig, type PrvEstimate } from './prv'
import { estimateRespiration, type RespirationConfig, type RespirationEstimate } from './respiration'

export interface VariabilityResult {
  prv: PrvEstimate
  respiration: RespirationEstimate
}

export function analyzeVariability(
  result: PipelineResult,
  heartRates: Partial<Record<AlgorithmId, HeartRateEstimate>>,
  opts: { sourceFps?: number | null; prvConfig?: PrvConfig; respirationConfig?: RespirationConfig } = {},
): Partial<Record<AlgorithmId, VariabilityResult>> {
  const out: Partial<Record<AlgorithmId, VariabilityResult>> = {}
  for (const name of Object.keys(result.results) as AlgorithmId[]) {
    const r = result.results[name]!
    const hr = heartRates[name]
    if (!hr) continue
    const prv = estimatePrv(r.signal, result.fs, result.band, alignedMotion(result, name), hr, {
      sourceFps: opts.sourceFps,
      config: opts.prvConfig,
    })
    const respiration = estimateRespiration(prv.beatSeries, result.fs, hr.status === 'ok' ? hr.heartRateBpm : null, {
      algorithm: name,
      timingNoiseMs: prv.timingNoiseMs,
      config: opts.respirationConfig,
    })
    out[name] = { prv, respiration }
  }
  return out
}
