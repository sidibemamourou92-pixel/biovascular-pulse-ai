/**
 * The browser signal library must reproduce the Python/SciPy reference engine.
 * Fixtures: backend/scripts/generate_signal_fixtures.py (SYNTHETIC data only).
 */
import { describe, expect, it } from 'vitest'

import reference from '@/features/analysis/signal/__fixtures__/reference.json'
import { ALGORITHMS, type AlgorithmId } from '@/features/analysis/signal/algorithms'
import { butterBandpassSos, sosfiltfilt, sosMagnitude } from '@/features/analysis/signal/filters'
import { detectMotionArtifacts } from '@/features/analysis/signal/motion'
import { extractPulseSignals } from '@/features/analysis/signal/pipeline'
import {
  compensateIllumination,
  detrendSmoothnessPriors,
  luma,
  resampleUniform,
  smoothnessPriorsLambda,
} from '@/features/analysis/signal/preprocessing'
import type { Rgb } from '@/features/analysis/signal/validation'

const FS = reference.fs
const BAND = reference.band as [number, number]

const columns = (rows: number[][]): Rgb => [
  Float64Array.from(rows, (r) => r[0]),
  Float64Array.from(rows, (r) => r[1]),
  Float64Array.from(rows, (r) => r[2]),
]

/** Largest absolute difference, relative to the reference's largest magnitude. */
function relError(actual: ArrayLike<number>, expected: ArrayLike<number>): number {
  expect(actual.length).toBe(expected.length)
  let maxDiff = 0
  let scale = 1e-12
  for (let i = 0; i < expected.length; i++) {
    maxDiff = Math.max(maxDiff, Math.abs(actual[i] - expected[i]))
    scale = Math.max(scale, Math.abs(expected[i]))
  }
  return maxDiff / scale
}

describe('filters match SciPy', () => {
  it.each(reference.butter)('Butterworth order $order magnitude response', ({ order, freqs, magnitude }) => {
    const sos = butterBandpassSos(BAND[0], BAND[1], FS, order)
    const ours = freqs.map((f) => sosMagnitude(sos, f, FS))
    expect(relError(ours, magnitude)).toBeLessThan(1e-12)
  })

  it.each(Object.entries(reference.sosfiltfilt))('sosfiltfilt order %s', (order, { x, y }) => {
    const out = sosfiltfilt(butterBandpassSos(BAND[0], BAND[1], FS, Number(order)), x)
    expect(relError(out, y)).toBeLessThan(1e-12)
  })

  it('smoothness-priors detrending', () => {
    const { lambda, x, y } = reference.detrend
    expect(lambda).toBeCloseTo(smoothnessPriorsLambda(FS), 10)
    expect(relError(detrendSmoothnessPriors(x, lambda), y)).toBeLessThan(1e-9)
  })
})

describe('preprocessing matches the reference engine', () => {
  const input = reference.input
  const rgb = columns(input.rgb)
  const background = columns(input.background)

  it('resamples onto the same uniform grid', () => {
    const { grid, columns: u } = resampleUniform(input.t_ms, [...rgb, ...background], FS)
    expect(relError(grid, reference.uniform.t_ms)).toBeLessThan(1e-12)
    const expected = columns(reference.uniform.rgb)
    for (let c = 0; c < 3; c++) expect(relError(u[c], expected[c])).toBeLessThan(1e-12)
  })

  it('compensates illumination identically', () => {
    const uniform = columns(reference.uniform.rgb)
    const out = compensateIllumination(uniform, columns(reference.uniform.background))
    const expected = columns(reference.uniform.compensated)
    for (let c = 0; c < 3; c++) expect(relError(out[c], expected[c])).toBeLessThan(1e-12)
  })

  it('flags the same motion artifacts', () => {
    const mask = detectMotionArtifacts(luma(columns(reference.uniform.rgb)), FS)
    expect(Array.from(mask, Boolean)).toEqual(reference.uniform.motion_mask)
  })
})

describe('algorithms match the reference engine', () => {
  const uniform = columns(reference.uniform.rgb)
  it.each(Object.keys(reference.algorithms) as AlgorithmId[])('%s', (id) => {
    const expected = reference.algorithms[id as keyof typeof reference.algorithms] as
      | { signal: number[]; valid: [number, number] }
      | { error: string }
    if ('error' in expected) {
      // Both engines must refuse the same input (e.g. ICA without a converged pulse component).
      expect(() => ALGORITHMS[id].extract(uniform, FS, BAND)).toThrow(
        expect.objectContaining({ code: expected.error }) as unknown as Error,
      )
      return
    }
    const out = ALGORITHMS[id].extract(uniform, FS, BAND)
    expect([out.validStart, out.validStop]).toEqual(expected.valid)
    // ICA is iterative; its convergence tolerance bounds the agreement.
    expect(relError(out.signal, expected.signal)).toBeLessThan(id === 'ICA' ? 1e-8 : 1e-12)
  })

  it('exercises the ICA refusal path', () => {
    expect(reference.algorithms.ICA).toEqual({ error: 'not_converged' })
  })
})

describe('full pipeline matches the reference engine', () => {
  const input = reference.input
  const result = extractPulseSignals({
    tMs: input.t_ms,
    rgb: columns(input.rgb),
    background: columns(input.background),
    valid: input.valid,
    center: { x: input.center.map((c) => c[0]), y: input.center.map((c) => c[1]) },
    faceWidth: input.width,
  })

  it('selects the same segment and motion mask', () => {
    expect(result.segmentStartMs).toBeCloseTo(reference.pipeline.segment[0], 9)
    expect(result.segmentEndMs).toBeCloseTo(reference.pipeline.segment[1], 9)
    expect(Array.from(result.motionMask, Boolean)).toEqual(reference.pipeline.motion_mask)
  })

  it.each(Object.keys(reference.pipeline.results) as AlgorithmId[])('%s signal', (id) => {
    const expected = reference.pipeline.results[id as keyof typeof reference.pipeline.results]
    const ours = result.results[id]!
    expect(ours.flat).toBe(expected.flat)
    expect(ours.illuminationCompensated).toBe(expected.compensated)
    expect(relError(ours.tMs, expected.t_ms)).toBeLessThan(1e-12)
    expect(relError(ours.signal, expected.signal)).toBeLessThan(id === 'ICA' ? 1e-8 : 1e-12)
  })
})
