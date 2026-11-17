/**
 * PRV and breathing rate in the browser must reproduce the Python reference
 * on shared fixtures (backend/scripts/generate_signal_fixtures.py) — SYNTHETIC data only.
 */
import { describe, expect, it } from 'vitest'

import reference from '@/features/analysis/signal/__fixtures__/reference.json'
import { estimatePrv, timeDomainIndices, type BeatInterval } from '@/features/analysis/signal/prv'
import { estimateRespiration, linearDetrend } from '@/features/analysis/signal/respiration'

const FS = reference.fs
const BAND = reference.band as [number, number]
const CASES = reference.variability.cases

function close(actual: number | null | undefined, expected: number | null | undefined, tol = 1e-9) {
  if (expected === null || expected === undefined) {
    expect(actual ?? null).toBeNull()
    return
  }
  expect(actual).not.toBeNull()
  expect(Math.abs((actual as number) - expected)).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(expected)))
}

describe.each(CASES.map((c) => [c.name, c] as const))('%s', (_, c) => {
  const heartRate = {
    algorithm: 'POS' as const,
    status: c.heart_rate.status as 'ok' | 'failed',
    heartRateBpm: c.heart_rate.heart_rate_bpm,
  }
  const prv = estimatePrv(c.signal, FS, BAND, c.motion, heartRate, { sourceFps: c.source_fps })

  it('detects the same beats and classifies the same intervals', () => {
    expect(prv.beatSeries?.peaks ?? null).toEqual(c.prv.peaks)
    if (c.prv.times_s) {
      const times = prv.beatSeries!.timesS
      c.prv.times_s.forEach((t, i) => close(times[i], t, 1e-10))
    }
    expect(prv.beatSeries?.intervals.map((i) => i.status) ?? null).toEqual(c.prv.interval_status)
  })

  it('reports the same PRV outcome and indices', () => {
    const e = c.prv
    expect(prv.status).toBe(e.status)
    expect(prv.failureReason).toBe(e.failure_reason)
    expect(prv.beats).toBe(e.beats)
    expect(prv.intervalsTotal).toBe(e.intervals_total)
    expect(prv.intervalsAccepted).toBe(e.intervals_accepted)
    expect(prv.successiveDifferences).toBe(e.successive_differences)
    close(prv.artifactFraction, e.artifact_fraction)
    close(prv.timingNoiseMs, e.timing_noise_ms, 1e-8)
    close(prv.rmssdNoiseFloorMs, e.rmssd_noise_floor_ms, 1e-8)
    close(prv.meanIbiMs, e.mean_ibi_ms)
    close(prv.meanHrBpm, e.mean_hr_bpm)
    close(prv.sdnnMs, e.sdnn_ms, 1e-8)
    close(prv.rmssdMs, e.rmssd_ms, 1e-8)
    close(prv.pnn50Pct, e.pnn50_pct)
    expect(prv.sdnnNote).toBe(e.sdnn_note)
  })

  it('reports the same breathing-rate outcome', () => {
    const r = estimateRespiration(prv.beatSeries, FS, heartRate.status === 'ok' ? heartRate.heartRateBpm : null, {
      algorithm: 'POS',
      timingNoiseMs: prv.timingNoiseMs,
    })
    const e = c.respiration
    expect(r.status).toBe(e.status)
    expect(r.failureReason).toBe(e.failure_reason)
    close(r.ratePerMin, e.rate_per_min, 1e-8)
    if (e.band_per_min) {
      close(r.bandPerMin![0], e.band_per_min[0])
      close(r.bandPerMin![1], e.band_per_min[1])
    }
    expect(r.modulations).toHaveLength(e.modulations.length)
    r.modulations.forEach((m, i) => {
      const em = e.modulations[i]
      expect(m.kind).toBe(em.kind)
      expect(m.valid).toBe(em.valid)
      expect(m.atBandEdge).toBe(em.at_band_edge)
      close(m.ratePerMin, em.rate_per_min, 1e-8)
      close(m.concentration, em.concentration, 1e-8)
      close(m.depth, em.depth, 1e-8)
      close(m.noiseFloor, em.noise_floor, 1e-8)
    })
  })
})

describe('fixture coverage', () => {
  it('exercises success, the timing-noise refusal, motion rejection and the no-breathing refusal', () => {
    const outcomes = CASES.map((c) => `${c.prv.failure_reason ?? 'ok'}/${c.respiration.failure_reason ?? 'ok'}`)
    expect(outcomes).toEqual(['ok/ok', 'timing_noise_too_high/ok', 'ok/ok', 'ok/no_respiratory_modulation'])
    expect(CASES[2].prv.interval_status).toContain('motion')
  })
})

describe('definitions', () => {
  const iv = (ibiS: number, status: BeatInterval['status'] = 'accepted'): BeatInterval => ({
    startS: 0,
    endS: ibiS,
    ibiS,
    status,
  })
  it('computes successive differences only between adjacent accepted intervals', () => {
    const idx = timeDomainIndices([iv(0.8), iv(0.82), iv(1.4, 'outlier'), iv(0.84), iv(0.86)])
    expect(idx.accepted).toBe(4)
    expect(idx.successiveDifferences).toBe(2)
    expect(idx.rmssdS).toBeCloseTo(0.02, 12)
  })
  it('removes a straight line exactly', () => {
    const x = Array.from({ length: 40 }, (_, i) => 2 + 0.3 * i)
    linearDetrend(x).forEach((v) => expect(Math.abs(v)).toBeLessThan(1e-12))
  })
})
