/**
 * Pixel statistics over polygonal regions of RGBA image data.
 *
 * Uses scanline filling (pixel centres inside the polygon), so cost is
 * proportional to the region's area rather than its bounding box.
 *
 * Skin-pixel filtering: colour means are computed over *skin* pixels only.
 * A pixel is excluded when
 *   - its luma is clipped (≥ 245: specular highlight, carries no pulse) or very
 *     dark (≤ 20: hair, eyebrows, deep shadow), or
 *   - its normalised chromaticity (r, g) = (R, G)/(R+G+B) lies further than
 *     `maxChromaDistance` from the person's skin reference (hair or glasses of a
 *     different hue). Chromaticity is independent of brightness, so the filter
 *     treats all skin tones alike; the reference adapts to each person.
 * Clipped/dark fractions are reported over *all* region pixels, because they
 * describe the lighting rather than the skin.
 */
import type { PixelStats, Point } from './types'

export const CLIP_LUMA = 250
export const DARK_LUMA = 25
export const SKIN_MIN_LUMA = 20
export const SKIN_MAX_LUMA = 245
export const MAX_CHROMA_DISTANCE = 0.06

export interface SkinFilter {
  /** Reference skin chromaticity; null disables the chromaticity test. */
  chroma: { r: number; g: number } | null
  maxChromaDistance?: number
}

export const EMPTY_STATS: PixelStats = {
  pixelCount: 0,
  totalCount: 0,
  meanR: 0,
  meanG: 0,
  meanB: 0,
  meanLuma: 0,
  clippedFraction: 0,
  darkFraction: 0,
}

export const luma = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b

/**
 * @param polygon vertices in *pixel* coordinates of `data`.
 * @param filter  skin filter; omit to average every pixel in the region.
 */
export function polygonPixelStats(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  polygon: readonly Point[],
  filter?: SkinFilter,
): PixelStats {
  if (polygon.length < 3) return EMPTY_STATS
  let minY = Infinity
  let maxY = -Infinity
  for (const p of polygon) {
    minY = Math.min(minY, p.y)
    maxY = Math.max(maxY, p.y)
  }
  const y0 = Math.max(0, Math.floor(minY))
  const y1 = Math.min(height - 1, Math.ceil(maxY))
  const ref = filter?.chroma ?? null
  const maxDist2 = (filter?.maxChromaDistance ?? MAX_CHROMA_DISTANCE) ** 2

  let total = 0
  let kept = 0
  let sumR = 0
  let sumG = 0
  let sumB = 0
  let sumL = 0
  let clipped = 0
  let dark = 0
  const xs: number[] = []

  for (let y = y0; y <= y1; y++) {
    const cy = y + 0.5
    xs.length = 0
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const a = polygon[i]
      const b = polygon[j]
      if (a.y > cy !== b.y > cy) xs.push(a.x + ((cy - a.y) * (b.x - a.x)) / (b.y - a.y))
    }
    xs.sort((m, n) => m - n)
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xStart = Math.max(0, Math.ceil(xs[k] - 0.5))
      const xEnd = Math.min(width - 1, Math.floor(xs[k + 1] - 0.5))
      for (let x = xStart; x <= xEnd; x++) {
        const o = (y * width + x) * 4
        const r = data[o]
        const g = data[o + 1]
        const b = data[o + 2]
        const l = luma(r, g, b)
        total++
        if (l >= CLIP_LUMA) clipped++
        if (l <= DARK_LUMA) dark++
        if (filter) {
          if (l < SKIN_MIN_LUMA || l > SKIN_MAX_LUMA) continue
          if (ref) {
            const sum = r + g + b
            const dr = r / sum - ref.r
            const dg = g / sum - ref.g
            if (dr * dr + dg * dg > maxDist2) continue
          }
        }
        sumR += r
        sumG += g
        sumB += b
        sumL += l
        kept++
      }
    }
  }
  if (total === 0) return EMPTY_STATS
  return {
    pixelCount: kept,
    totalCount: total,
    meanR: kept ? sumR / kept : 0,
    meanG: kept ? sumG / kept : 0,
    meanB: kept ? sumB / kept : 0,
    meanLuma: kept ? sumL / kept : 0,
    clippedFraction: clipped / total,
    darkFraction: dark / total,
  }
}

/** Mean luma of a whole image, sampling every `step`-th pixel in each direction. */
export function meanLuma(data: Uint8ClampedArray, width: number, height: number, step = 1): number {
  let sum = 0
  let n = 0
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const o = (y * width + x) * 4
      sum += luma(data[o], data[o + 1], data[o + 2])
      n++
    }
  }
  return n ? sum / n : 0
}

/**
 * Mean RGB of the pixels outside an excluded rectangle (the face) — the
 * background reference used for illumination compensation. Falls back to the
 * whole image when the rectangle covers everything.
 */
export function backgroundRgb(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  exclude: { x0: number; y0: number; x1: number; y1: number } | null,
): [number, number, number] {
  let r = 0
  let g = 0
  let b = 0
  let n = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (exclude && x >= exclude.x0 && x < exclude.x1 && y >= exclude.y0 && y < exclude.y1) continue
      const o = (y * width + x) * 4
      r += data[o]
      g += data[o + 1]
      b += data[o + 2]
      n++
    }
  }
  if (n === 0) return exclude ? backgroundRgb(data, width, height, null) : [0, 0, 0]
  return [r / n, g / n, b / n]
}

/** Combine several regions: colour means weighted by kept pixels, lighting fractions by all pixels. */
export function combineStats(stats: readonly PixelStats[]): PixelStats {
  const kept = stats.reduce((acc, s) => acc + s.pixelCount, 0)
  const total = stats.reduce((acc, s) => acc + s.totalCount, 0)
  if (total === 0) return EMPTY_STATS
  const byKept = (f: (s: PixelStats) => number) =>
    kept ? stats.reduce((acc, s) => acc + f(s) * s.pixelCount, 0) / kept : 0
  const byTotal = (f: (s: PixelStats) => number) => stats.reduce((acc, s) => acc + f(s) * s.totalCount, 0) / total
  return {
    pixelCount: kept,
    totalCount: total,
    meanR: byKept((s) => s.meanR),
    meanG: byKept((s) => s.meanG),
    meanB: byKept((s) => s.meanB),
    meanLuma: byKept((s) => s.meanLuma),
    clippedFraction: byTotal((s) => s.clippedFraction),
    darkFraction: byTotal((s) => s.darkFraction),
  }
}
