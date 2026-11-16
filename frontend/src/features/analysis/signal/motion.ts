/**
 * Motion-artifact detection — mirrors backend/app/signal/motion.py.
 * Flags samples where the head moves fast (landmark tracker) or skin luma
 * jumps abruptly (robust z-score of first differences), dilated by 0.25 s.
 */

export const SPEED_THRESHOLD = 0.25 // face widths per second
export const JUMP_Z = 6
export const MIN_JUMP_LUMA = 0.5
export const DILATE_S = 0.25

function median(values: Float64Array): number {
  const s = Float64Array.from(values).sort()
  const mid = s.length >> 1
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

export function detectMotionArtifacts(
  luma: ArrayLike<number>,
  fs: number,
  center?: { x: ArrayLike<number>; y: ArrayLike<number> },
  faceWidth?: ArrayLike<number>,
): Uint8Array {
  const n = luma.length
  const mask = new Uint8Array(n)
  if (n < 3) return mask

  if (center && faceWidth) {
    for (let i = 1; i < n; i++) {
      const step = Math.hypot(center.x[i] - center.x[i - 1], center.y[i] - center.y[i - 1])
      if ((step / Math.max(faceWidth[i], 1e-6)) * fs > SPEED_THRESHOLD) mask[i] = 1
    }
  }

  const d = new Float64Array(n - 1)
  for (let i = 1; i < n; i++) d[i - 1] = luma[i] - luma[i - 1]
  const med = median(d)
  const mad = median(d.map((v) => Math.abs(v - med))) * 1.4826
  for (let i = 0; i < d.length; i++) {
    const z = Math.abs(d[i] - med) / (mad + 1e-9)
    if (z > JUMP_Z && Math.abs(d[i]) > MIN_JUMP_LUMA) mask[i + 1] = 1
  }

  const radius = Math.round(DILATE_S * fs)
  if (radius <= 0 || !mask.includes(1)) return mask
  const out = Uint8Array.from(mask)
  for (let i = 0; i < n; i++) {
    if (!mask[i]) continue
    for (let k = Math.max(0, i - radius); k <= Math.min(n - 1, i + radius); k++) out[k] = 1
  }
  return out
}
