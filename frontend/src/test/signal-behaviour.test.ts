/** Behavioural tests of the browser signal library on SYNTHETIC traces only. */
import { describe, expect, it } from 'vitest'

import { ALGORITHM_IDS, ALGORITHMS } from '@/features/analysis/signal/algorithms'
import { extractPulseSignals } from '@/features/analysis/signal/pipeline'
import { SignalValidationError, type Rgb } from '@/features/analysis/signal/validation'

const FS = 30

/** Synthetic skin traces: C_k = c_k·(1 − a·pbv_k·p(t)) + small deterministic noise. */
function synthetic(seconds: number, bpm: number): { t: number[]; rgb: Rgb } {
  const n = Math.round(seconds * FS)
  const skin = [180, 130, 110]
  const pbv = [0.33, 0.77, 0.53]
  const t: number[] = []
  const rgb: Rgb = [new Float64Array(n), new Float64Array(n), new Float64Array(n)]
  let seed = 7
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.1
  for (let i = 0; i < n; i++) {
    const time = i / FS
    t.push(time * 1000)
    const phase = 2 * Math.PI * (bpm / 60) * time
    const p = Math.sin(phase) + 0.35 * Math.sin(2 * phase + 0.7)
    for (let k = 0; k < 3; k++) rgb[k][i] = skin[k] * (1 - 0.006 * pbv[k] * p) + noise()
  }
  return { t, rgb }
}

function dominantBpm(signal: Float64Array): number {
  let best = 0
  let bestPower = -1
  for (let bpm = 42; bpm <= 240; bpm += 0.25) {
    let re = 0
    let im = 0
    for (let i = 0; i < signal.length; i++) {
      const a = (2 * Math.PI * (bpm / 60) * i) / FS
      re += signal[i] * Math.cos(a)
      im += signal[i] * Math.sin(a)
    }
    if (re * re + im * im > bestPower) {
      bestPower = re * re + im * im
      best = bpm
    }
  }
  return best
}

describe('signal algorithms', () => {
  const { t, rgb } = synthetic(15, 78)
  const result = extractPulseSignals({ tMs: t, rgb })

  it.each(ALGORITHM_IDS)('%s recovers the synthetic pulse rate', (id) => {
    expect(Math.abs(dominantBpm(result.results[id]!.signal) - 78)).toBeLessThan(1.5)
  })

  it.each(ALGORITHM_IDS)('%s rejects invalid input', (id) => {
    const algorithm = ALGORITHMS[id]
    const short: Rgb = [rgb[0].subarray(0, 20), rgb[1].subarray(0, 20), rgb[2].subarray(0, 20)]
    expect(() => algorithm.extract(short, FS, [0.7, 4])).toThrow(SignalValidationError)
    const nan: Rgb = [Float64Array.from(rgb[0]), rgb[1], rgb[2]]
    nan[0][10] = Number.NaN
    expect(() => algorithm.extract(nan, FS, [0.7, 4])).toThrow(/NaN/)
    const negative: Rgb = [rgb[0].map((v) => -v), rgb[1], rgb[2]]
    expect(() => algorithm.extract(negative, FS, [0.7, 4])).toThrow(/positive mean/)
    expect(() => algorithm.extract(rgb, 4, [0.7, 4])).toThrow(/Sampling rate/)
  })

  it('never fabricates a pulse from a constant signal (all four algorithms)', () => {
    // Regression: ICA used to normalise detrending residue into a "signal".
    const n = 300
    const fill = (v: number) => new Float64Array(n).fill(v)
    const flat: Rgb = [fill(218.79), fill(162.79), fill(132.82)]
    const out = extractPulseSignals({
      tMs: Array.from({ length: n }, (_, i) => (i * 1000) / FS),
      rgb: flat,
      background: [fill(75), fill(75.7), fill(80)],
    })
    expect(Object.keys(out.results).sort()).toEqual(['CHROM', 'GREEN', 'ICA', 'POS'])
    for (const r of Object.values(out.results)) {
      expect(r!.flat).toBe(true)
      expect(r!.signal.every((v) => v === 0)).toBe(true)
    }
  })

  it('refuses ICA on linearly dependent channels without failing the others', () => {
    const n = 300
    const g = Float64Array.from({ length: n }, (_, i) => 120 + Math.sin(i / 5))
    expect(() => ALGORITHMS.ICA.extract([g, g, g], FS, [0.7, 4])).toThrow(/linearly dependent/)
    const out = extractPulseSignals({ tMs: Array.from({ length: n }, (_, i) => (i * 1000) / FS), rgb: [g, g, g] }, [
      'ICA',
      'GREEN',
    ])
    expect(out.errors.ICA?.code).toBe('degenerate')
    expect(out.results.GREEN).toBeDefined()
  })

  it('requires enough continuous tracking', () => {
    const { t: t2, rgb: rgb2 } = synthetic(3, 70)
    expect(() => extractPulseSignals({ tMs: t2, rgb: rgb2 })).toThrow(/continuous face tracking/)
  })
})
