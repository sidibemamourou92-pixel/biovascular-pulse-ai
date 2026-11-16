/**
 * Per-frame colour samples feeding the pulse-signal pipeline. A sample holds
 * only derived numbers (mean skin colour, background colour, head position) —
 * never pixels — and lives in memory on this device.
 */
import { combineStats } from './pixelStats'
import type { PipelineInput } from './signal/pipeline'
import type { FrameAnalysis } from './types'

/** Minimum skin pixels for a sample to count as valid. */
export const MIN_SKIN_PIXELS = 200

export interface TraceSample {
  /** Capture timestamp (performance.now() time base), ms. */
  t: number
  /** Exactly one face tracked with enough skin pixels. */
  valid: boolean
  r: number
  g: number
  b: number
  bgR: number
  bgG: number
  bgB: number
  /** Face centre and width in pixels (motion-artifact detection). */
  cx: number
  cy: number
  width: number
  /** Landmarks inferred on this frame (otherwise reused from a recent frame). */
  fresh: boolean
}

export function sampleFromAnalysis(a: FrameAnalysis): TraceSample {
  const [bgR, bgG, bgB] = a.backgroundRgb
  const base = { t: a.timestampMs, bgR, bgG, bgB, fresh: a.landmarksFresh }
  if (!a.roiStats || !a.geometry || a.faceCount !== 1) {
    return { ...base, valid: false, r: 0, g: 0, b: 0, cx: 0, cy: 0, width: 0 }
  }
  const skin = combineStats(Object.values(a.roiStats))
  return {
    ...base,
    valid: skin.pixelCount >= MIN_SKIN_PIXELS && skin.meanR > 0 && skin.meanG > 0 && skin.meanB > 0,
    r: skin.meanR,
    g: skin.meanG,
    b: skin.meanB,
    cx: a.geometry.center.x * a.frameWidth,
    cy: a.geometry.center.y * a.frameHeight,
    width: a.geometry.faceWidth * a.frameWidth,
  }
}

/** Append-only buffer that can drop samples older than `maxAgeMs`. */
export class TraceBuffer {
  private items: TraceSample[] = []
  private readonly maxAgeMs: number

  constructor(maxAgeMs = Infinity) {
    this.maxAgeMs = maxAgeMs
  }

  push(sample: TraceSample): void {
    const last = this.items[this.items.length - 1]
    if (last && sample.t <= last.t) return // timestamps must strictly increase
    this.items.push(sample)
    if (Number.isFinite(this.maxAgeMs)) {
      const cutoff = sample.t - this.maxAgeMs
      let drop = 0
      while (drop < this.items.length && this.items[drop].t < cutoff) drop++
      if (drop) this.items.splice(0, drop)
    }
  }

  since(tMs: number): TraceSample[] {
    return this.items.filter((s) => s.t >= tMs)
  }

  all(): TraceSample[] {
    return [...this.items]
  }

  get last(): TraceSample | undefined {
    return this.items[this.items.length - 1]
  }

  get length(): number {
    return this.items.length
  }

  clear(): void {
    this.items = []
  }
}

export function toPipelineInput(samples: readonly TraceSample[]): PipelineInput {
  const col = (f: (s: TraceSample) => number) => Float64Array.from(samples, f)
  return {
    tMs: col((s) => s.t),
    rgb: [col((s) => s.r), col((s) => s.g), col((s) => s.b)],
    background: [col((s) => s.bgR), col((s) => s.bgG), col((s) => s.bgB)],
    valid: samples.map((s) => s.valid),
    center: { x: col((s) => s.cx), y: col((s) => s.cy) },
    faceWidth: col((s) => s.width),
  }
}
