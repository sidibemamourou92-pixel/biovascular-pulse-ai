/**
 * Draws face landmarks and skin regions on the preview canvas. Coordinates are
 * normalised to the unmirrored frame; the canvas is mirrored with CSS together
 * with the video, so drawing needs no flipping.
 */
import { ROI_NAMES, type FrameAnalysis } from './types'

export interface OverlayOptions {
  showLandmarks: boolean
  showRois: boolean
}

const ROI_FILL = 'rgba(0, 212, 255, 0.22)'
const ROI_STROKE = 'rgba(0, 212, 255, 0.95)'
const LANDMARK = 'rgba(255, 255, 255, 0.6)'

export function drawOverlay(canvas: HTMLCanvasElement, analysis: FrameAnalysis | null, options: OverlayOptions): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const dpr = globalThis.devicePixelRatio || 1
  const width = Math.round(canvas.clientWidth * dpr)
  const height = Math.round(canvas.clientHeight * dpr)
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  ctx.clearRect(0, 0, width, height)
  if (!analysis?.landmarks) return

  if (options.showRois && analysis.rois) {
    ctx.lineWidth = 1.5 * dpr
    ctx.lineJoin = 'round'
    for (const name of ROI_NAMES) {
      const poly = analysis.rois[name]
      if (poly.length < 3) continue
      ctx.beginPath()
      poly.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x * width, p.y * height) : ctx.lineTo(p.x * width, p.y * height)))
      ctx.closePath()
      ctx.fillStyle = ROI_FILL
      ctx.fill()
      ctx.strokeStyle = ROI_STROKE
      ctx.stroke()
    }
  }

  if (options.showLandmarks) {
    const lm = analysis.landmarks
    const size = Math.max(1.5, 1.6 * dpr)
    ctx.fillStyle = LANDMARK
    for (let i = 0; i < lm.length; i += 2) {
      ctx.fillRect(lm[i] * width - size / 2, lm[i + 1] * height - size / 2, size, size)
    }
  }
}

export function clearOverlay(canvas: HTMLCanvasElement | null): void {
  const ctx = canvas?.getContext('2d')
  if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height)
}
