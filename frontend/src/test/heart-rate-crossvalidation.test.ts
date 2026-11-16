/**
 * Heart-rate stages (spectrum, peaks, windowed estimate, gates) must reproduce
 * the Python reference (SciPy find_peaks, NumPy FFT) on shared fixtures.
 * Fixtures: backend/scripts/generate_signal_fixtures.py — SYNTHETIC data only.
 */
import { describe, expect, it } from 'vitest'

import reference from '@/features/analysis/signal/__fixtures__/reference.json'
import type { AlgorithmId } from '@/features/analysis/signal/algorithms'
import { estimateHeartRate, type HeartRateEstimate } from '@/features/analysis/signal/heartRate'
import { beatIntervals, detectPeaks, refinePeakTimes } from '@/features/analysis/signal/peaks'
import { bandSpectrum, snrDb, spectralPeak } from '@/features/analysis/signal/spectrum'

const FS = reference.fs
const BAND = reference.band as [number, number]
const HR = reference.heart_rate

function maxRelError(actual: ArrayLike<number>, expected: ArrayLike<number>): number {
  expect(actual.length).toBe(expected.length)
  let diff = 0
  let scale = 1e-12
  for (let i = 0; i < expected.length; i++) {
    diff = Math.max(diff, Math.abs(actual[i] - expected[i]))
    scale = Math.max(scale, Math.abs(expected[i]))
  }
  return diff / scale
}

function close(actual: number | null, expected: number | null, tol = 1e-9) {
  if (expected === null) expect(actual).toBeNull()
  else {
    expect(actual).not.toBeNull()
    expect(Math.abs((actual as number) - expected)).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(expected)))
  }
}

describe('spectrum vs NumPy', () => {
  const s = HR.spectrum
  const spec = bandSpectrum(s.x, FS, BAND)

  it('evaluates the same bins with the same power', () => {
    expect(maxRelError(spec.freqs, s.freqs)).toBe(0)
    expect(maxRelError(spec.power, s.power)).toBeLessThan(1e-12)
    close(spec.guardMax, s.guard_max, 1e-12)
    expect(spec.binHz).toBe(s.bin_hz)
  })

  it('finds the same peak and SNR', () => {
    const peak = spectralPeak(spec)
    expect(peak.atBandEdge).toBe(s.at_band_edge)
    close(peak.frequencyHz, s.peak_hz, 1e-12)
    close(snrDb(spec, peak.frequencyHz), s.snr_db, 1e-10)
  })

  it('flags out-of-band leakage the same way', () => {
    const t = Array.from({ length: 300 }, (_, i) => Math.sin(2 * Math.PI * 0.45 * (i / FS)))
    const leak = bandSpectrum(t, FS, BAND)
    close(leak.guardMax, s.leakage.guard_max, 1e-12)
    expect(spectralPeak(leak).atBandEdge).toBe(s.leakage.at_band_edge)
  })
})

describe('peak detection vs scipy.signal.find_peaks', () => {
  const p = HR.peaks
  it('selects exactly the same peaks', () => {
    expect(detectPeaks(p.x, FS, BAND[1])).toEqual(p.peaks)
  })
  it('refines times and builds intervals identically', () => {
    expect(maxRelError(refinePeakTimes(p.x, p.peaks, FS), p.times_s)).toBeLessThan(1e-14)
    const beats = beatIntervals(p.x, FS, BAND, p.motion)
    expect(maxRelError(beats.intervalsS, p.intervals_s)).toBeLessThan(1e-12)
  })
})

type Expected = (typeof HR.cases)[number]['expected']

function compareEstimate(actual: HeartRateEstimate, expected: Expected) {
  expect(actual.status).toBe(expected.status)
  expect(actual.failureReason).toBe(expected.failure_reason)
  expect(actual.qualityClass).toBe(expected.quality_class)
  close(actual.heartRateBpm, expected.heart_rate_bpm)
  close(actual.confidence, expected.confidence)
  close(actual.durationS, expected.duration_s)
  close(actual.snrDb, expected.snr_db)
  close(actual.coverage, expected.coverage)
  close(actual.stability, expected.stability)
  close(actual.peakHeartRateBpm, expected.peak_heart_rate_bpm)
  expect(actual.peakAgreement).toBe(expected.peak_agreement)
  expect(actual.beats).toBe(expected.beats)
  expect(actual.windows).toHaveLength(expected.windows.length)
  actual.windows.forEach((w, i) => {
    const e = expected.windows[i]
    expect(w.status).toBe(e.status)
    close(w.startMs, e.start_ms, 1e-12)
    close(w.endMs, e.end_ms, 1e-12)
    close(w.heartRateBpm, e.heart_rate_bpm)
    close(w.snrDb, e.snr_db)
    expect(w.motionFraction).toBe(e.motion_fraction)
  })
}

describe('heart-rate estimate vs Python', () => {
  it.each(HR.cases.map((c) => [c.name, c] as const))('%s', (_, c) => {
    const actual = estimateHeartRate(c.signal, c.t_ms, FS, BAND, c.motion, {
      algorithm: c.algorithm as AlgorithmId,
      flat: c.flat,
    })
    compareEstimate(actual, c.expected)
  })

  it('covers success and each failure path exercised by the fixtures', () => {
    const outcomes = new Set(HR.cases.map((c) => c.expected.failure_reason ?? 'ok'))
    expect(outcomes).toEqual(new Set(['ok', 'excessive_motion', 'low_signal_quality', 'unstable_estimate']))
  })
})
