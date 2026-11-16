/**
 * Server reference check: the person may send the *derived* colour samples of
 * a finished session (never video) to the backend's Python reference engine,
 * which processes them in memory without storing them. The returned signals
 * are compared with the ones computed in the browser.
 */
import { api } from '@/lib/api'

import { ALGORITHM_IDS, type AlgorithmId } from './signal/algorithms'
import type { PipelineResult } from './signal/pipeline'
import type { TraceSample } from './traces'

interface ServerAlgorithmResult {
  t_ms: number[]
  signal: number[]
  flat: boolean
  illumination_compensated: boolean
}

export interface RppgResponse {
  engine: { name: string; version: string }
  fs: number
  band_hz: [number, number]
  segment: { start_ms: number; end_ms: number }
  results: Partial<Record<AlgorithmId, ServerAlgorithmResult>>
  errors: Partial<Record<AlgorithmId, { code: string; message: string }>>
}

export interface Comparison {
  algorithm: AlgorithmId
  correlation: number | null
  maxAbsDifference: number | null
  note: string | null
}

export interface ReferenceCheck {
  engine: string
  comparisons: Comparison[]
}

export function buildRppgRequest(samples: readonly TraceSample[], browser: PipelineResult) {
  const t0 = samples[0].t
  return {
    consent: true,
    fs: browser.fs,
    band_hz: browser.band,
    algorithms: ALGORITHM_IDS,
    samples: {
      t_ms: samples.map((s) => s.t - t0),
      rgb: samples.map((s) => [s.r, s.g, s.b]),
      background_rgb: samples.map((s) => [s.bgR, s.bgG, s.bgB]),
      valid: samples.map((s) => s.valid),
      center_xy: samples.map((s) => [s.cx, s.cy]),
      face_width: samples.map((s) => s.width),
    },
  }
}

function pearson(a: ArrayLike<number>, b: ArrayLike<number>, n: number): number {
  let ma = 0
  let mb = 0
  for (let i = 0; i < n; i++) {
    ma += a[i]
    mb += b[i]
  }
  ma /= n
  mb /= n
  let sab = 0
  let saa = 0
  let sbb = 0
  for (let i = 0; i < n; i++) {
    sab += (a[i] - ma) * (b[i] - mb)
    saa += (a[i] - ma) ** 2
    sbb += (b[i] - mb) ** 2
  }
  return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : 1
}

export function compareResults(browser: PipelineResult, server: RppgResponse, t0: number): ReferenceCheck {
  const comparisons = ALGORITHM_IDS.map((algorithm): Comparison => {
    const ours = browser.results[algorithm]
    const theirs = server.results[algorithm]
    if (!ours || !theirs) {
      const reason = server.errors[algorithm]?.message ?? browser.errors[algorithm]?.message ?? 'Not computed.'
      const bothFailed = !ours && !theirs
      return {
        algorithm,
        correlation: null,
        maxAbsDifference: null,
        note: bothFailed ? `Unavailable in both engines: ${reason}` : `Only one engine produced a result: ${reason}`,
      }
    }
    // Both engines resample from the same first sample at the same rate.
    const offset = Math.round(((ours.tMs[0] - t0 - theirs.t_ms[0]) * browser.fs) / 1000)
    const a = offset >= 0 ? ours.signal.subarray(0) : ours.signal.subarray(-offset)
    const b = offset >= 0 ? theirs.signal.slice(offset) : theirs.signal
    const n = Math.min(a.length, b.length)
    let maxDiff = 0
    for (let i = 0; i < n; i++) maxDiff = Math.max(maxDiff, Math.abs(a[i] - b[i]))
    return { algorithm, correlation: pearson(a, b, n), maxAbsDifference: maxDiff, note: null }
  })
  return { engine: `${server.engine.name} ${server.engine.version}`, comparisons }
}

export async function runReferenceCheck(samples: readonly TraceSample[], browser: PipelineResult): Promise<ReferenceCheck> {
  const response = await api.post<RppgResponse>('/analysis/rppg', buildRppgRequest(samples, browser))
  return compareResults(browser, response, samples[0].t)
}
