/** Behaviour of the browser heart-rate module on SYNTHETIC signals (never real measurements). */
import { describe, expect, it } from 'vitest'

import {
  analyzeHeartRate,
  DEFAULT_HEART_RATE_CONFIG,
  estimateHeartRate,
  latestWindowEstimate,
  median,
} from '@/features/analysis/signal/heartRate'
import type { PipelineResult } from '@/features/analysis/signal/pipeline'

const FS = 30
const BAND: [number, number] = [0.7, 4]

function tone(freqHz: number, seconds: number, phase = 0.3): Float64Array {
  return Float64Array.from({ length: Math.round(seconds * FS) }, (_, i) =>
    Math.sin(2 * Math.PI * freqHz * (i / FS) + phase),
  )
}

const times = (n: number, startMs = 0) => Float64Array.from({ length: n }, (_, i) => startMs + (i * 1000) / FS)

function resultOf(signal: Float64Array, motion?: Uint8Array, flat = false): PipelineResult {
  const n = signal.length
  return {
    fs: FS,
    band: BAND,
    segmentStartMs: 0,
    segmentEndMs: ((n - 1) * 1000) / FS,
    tMs: times(n),
    rgb: [new Float64Array(n), new Float64Array(n), new Float64Array(n)],
    motionMask: motion ?? new Uint8Array(n),
    results: { POS: { algorithm: 'POS', tMs: times(n), signal, flat, illuminationCompensated: false } },
    errors: {},
  }
}

describe('heart-rate estimate', () => {
  it('median handles odd and even lengths', () => {
    expect(median([3, 1, 2])).toBe(2)
    expect(median([4, 1, 3, 2])).toBe(2.5)
  })

  it.each([50, 72, 96, 140])('recovers %d bpm from a clean pulse', (bpm) => {
    const x = tone(bpm / 60, 30)
    const est = estimateHeartRate(x, times(x.length), FS, BAND, new Uint8Array(x.length), { algorithm: 'POS' })
    expect(est.status).toBe('ok')
    expect(est.heartRateBpm).toBeCloseTo(bpm, 0)
    expect(est.failureReason).toBeNull()
    expect(est.peakAgreement).toBe(true)
  })

  it('reports no value for a flat signal', () => {
    const est = analyzeHeartRate(resultOf(new Float64Array(900), undefined, true)).POS!
    expect(est).toMatchObject({
      status: 'failed',
      failureReason: 'no_signal',
      heartRateBpm: null,
      qualityClass: 'UNUSABLE',
    })
  })

  it('requires the minimum duration', () => {
    const x = tone(1.2, 12)
    const est = estimateHeartRate(x, times(x.length), FS, BAND, new Uint8Array(x.length), { algorithm: 'POS' })
    expect(est.failureReason).toBe('insufficient_duration')
    expect(est.heartRateBpm).toBeNull()
  })

  it('reports excessive motion when most windows move', () => {
    const x = tone(1.2, 30)
    const motion = Uint8Array.from({ length: x.length }, (_, i) => (i % 20 < 3 ? 1 : 0))
    const est = estimateHeartRate(x, times(x.length), FS, BAND, motion, { algorithm: 'POS' })
    expect(est.failureReason).toBe('excessive_motion')
    expect(est.heartRateBpm).toBeNull()
  })
})

describe('live window', () => {
  it('reports how long to wait until a full window exists', () => {
    const live = latestWindowEstimate(resultOf(tone(1.2, 6)), 'POS')
    expect(live).toEqual({ state: 'collecting', secondsNeeded: expect.closeTo(4, 1) })
  })

  it('evaluates the most recent window only', () => {
    const x = Float64Array.from([...tone(1.0, 10), ...tone(1.5, 10)])
    const live = latestWindowEstimate(resultOf(x), 'POS')
    expect(live?.state).toBe('window')
    if (live?.state !== 'window') return
    expect(live.window.status).toBe('valid')
    expect(live.window.heartRateBpm).toBeCloseTo(90, 0)
    expect(live.window.startMs).toBeCloseTo(10000, 6)
  })

  it('marks a live window with movement as motion', () => {
    const x = tone(1.2, 12)
    const motion = new Uint8Array(x.length)
    motion.fill(1, x.length - 60)
    const live = latestWindowEstimate(resultOf(x, motion), 'POS', DEFAULT_HEART_RATE_CONFIG)
    expect(live?.state === 'window' && live.window.status).toBe('motion')
  })

  it('returns null for an algorithm that produced no result', () => {
    expect(latestWindowEstimate(resultOf(tone(1.2, 12)), 'CHROM')).toBeNull()
  })
})
