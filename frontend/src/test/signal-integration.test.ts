/** Trace buffering, CSV export and server comparison (SYNTHETIC data only). */
import { describe, expect, it } from 'vitest'

import { samplesCsv, signalsCsv } from '@/features/analysis/exportCsv'
import { buildRppgRequest, compareResults, type RppgResponse } from '@/features/analysis/serverReference'
import { extractPulseSignals } from '@/features/analysis/signal/pipeline'
import { sampleFromAnalysis, toPipelineInput, TraceBuffer, type TraceSample } from '@/features/analysis/traces'

import { noFace, pulsingAnalysis, stats, syntheticAnalysis } from './analysisFakes'

function recording(seconds: number): TraceSample[] {
  const out: TraceSample[] = []
  for (let t = 1000; t <= 1000 + seconds * 1000; t += 1000 / 30) out.push(sampleFromAnalysis(pulsingAnalysis(t)))
  return out
}

describe('trace samples', () => {
  it('marks frames without a usable face as invalid', () => {
    expect(sampleFromAnalysis(noFace(10)).valid).toBe(false)
    const tiny = syntheticAnalysis({
      roiStats: { forehead: stats(140, { pixelCount: 50 }), cheekLeft: stats(140, { pixelCount: 50 }), cheekRight: stats(140, { pixelCount: 50 }) },
    })
    expect(sampleFromAnalysis(tiny).valid).toBe(false)
    expect(sampleFromAnalysis(pulsingAnalysis(10)).valid).toBe(true)
  })

  it('keeps timestamps strictly increasing and drops old samples', () => {
    const buffer = new TraceBuffer(1000)
    for (const t of [0, 100, 100, 50, 900, 1500]) buffer.push(sampleFromAnalysis(pulsingAnalysis(t)))
    expect(buffer.all().map((s) => s.t)).toEqual([900, 1500])
  })
})

describe('CSV export', () => {
  const samples = recording(8)
  const result = extractPulseSignals(toPipelineInput(samples))

  it('writes one row per uniform sample with every algorithm', () => {
    const csv = signalsCsv(result, new Date('2026-11-16T00:00:00Z'))
    const lines = csv.trim().split('\n')
    const header = lines.find((l) => l.startsWith('t_s,'))!
    expect(header).toBe('t_s,r,g,b,motion_artifact,GREEN,CHROM,POS,ICA')
    expect(csv).toMatch(/Not a medical measurement/)
    const rows = lines.slice(lines.indexOf(header) + 1)
    expect(rows).toHaveLength(result.tMs.length)
    expect(rows[0].split(',')[6]).toBe('') // CHROM: first half-window is not valid
    expect(rows[rows.length >> 1].split(',')).toHaveLength(9)
  })

  it('exports raw samples with relative timestamps', () => {
    const lines = samplesCsv(samples).trim().split('\n')
    const header = lines.findIndex((l) => l.startsWith('t_ms,'))
    expect(lines.length - header - 1).toBe(samples.length)
    expect(lines[header + 1].startsWith('0.000,1,')).toBe(true)
  })
})

describe('server reference comparison', () => {
  const samples = recording(8)
  const browser = extractPulseSignals(toPipelineInput(samples))

  it('sends only derived values with relative timestamps and explicit consent', () => {
    const request = buildRppgRequest(samples, browser)
    expect(request.consent).toBe(true)
    expect(request.samples.t_ms[0]).toBe(0)
    expect(Object.keys(request.samples).sort()).toEqual(['background_rgb', 'center_xy', 'face_width', 'rgb', 't_ms', 'valid'])
  })

  it('reports perfect agreement for identical results and explains missing ones', () => {
    const t0 = samples[0].t
    const server: RppgResponse = {
      engine: { name: 'bvp-signal', version: '0.4.0' },
      fs: 30,
      band_hz: [0.7, 4],
      segment: { start_ms: 0, end_ms: 8000 },
      results: Object.fromEntries(
        (['GREEN', 'CHROM', 'POS'] as const).map((id) => [
          id,
          {
            t_ms: Array.from(browser.results[id]!.tMs, (t) => t - t0),
            signal: Array.from(browser.results[id]!.signal),
            flat: false,
            illumination_compensated: false,
          },
        ]),
      ),
      errors: { ICA: { code: 'degenerate', message: 'Colour traces are linearly dependent.' } },
      heart_rate: {
        POS: { status: 'ok', failure_reason: null, heart_rate_bpm: 70.5, confidence: 0.9 },
        CHROM: { status: 'failed', failure_reason: 'low_signal_quality', heart_rate_bpm: null, confidence: 0 },
      },
    }
    const browserHr = {
      POS: { status: 'ok', failureReason: null, heartRateBpm: 70.5 },
      CHROM: { status: 'ok', failureReason: null, heartRateBpm: 71 },
    } as unknown as Parameters<typeof compareResults>[3]
    server.prv = { POS: { status: 'ok', failure_reason: null, rmssd_ms: 41.2 } }
    server.respiration = { POS: { status: 'failed', failure_reason: 'no_respiratory_modulation', rate_per_min: null } }
    const browserVariability = {
      POS: { prv: { rmssdMs: 41.2 }, respiration: { ratePerMin: null } },
    } as unknown as Parameters<typeof compareResults>[4]
    const withHr = compareResults(browser, server, t0, browserHr, browserVariability)
    expect(withHr.comparisons.find((c) => c.algorithm === 'POS')).toMatchObject({
      browserRmssd: 41.2,
      serverRmssd: 41.2,
      browserBreathing: null,
      serverBreathing: null,
    })
    expect(withHr.comparisons.find((c) => c.algorithm === 'POS')).toMatchObject({
      browserHeartRate: 70.5,
      serverHeartRate: 70.5,
      sameOutcome: true,
    })
    expect(withHr.comparisons.find((c) => c.algorithm === 'CHROM')).toMatchObject({
      browserHeartRate: 71,
      serverHeartRate: null,
      sameOutcome: false,
    })
    const check = compareResults(browser, server, t0)
    const pos = check.comparisons.find((c) => c.algorithm === 'POS')!
    expect(pos.correlation).toBeCloseTo(1, 12)
    expect(pos.maxAbsDifference).toBe(0)
    expect(check.comparisons.find((c) => c.algorithm === 'ICA')!.note).toMatch(/linearly dependent/)
  })
})
