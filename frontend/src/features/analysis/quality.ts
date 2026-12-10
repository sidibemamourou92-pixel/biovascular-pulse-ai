/**
 * Acquisition-quality assessment: face position, lighting, movement and frame
 * rate. These checks decide whether a recording *could* support pulse
 * analysis; they do not measure anything physiological.
 *
 * Thresholds are provisional engineering values chosen from rPPG literature
 * and bench testing. They will be calibrated against reference data in the
 * validation work of phase 5 and are kept in one place for that reason.
 */
import { combineStats } from './pixelStats'
import type { FrameAnalysis, PixelStats, RoiName } from './types'

export const QUALITY_THRESHOLDS = {
  /** Face width as a fraction of frame width. */
  minFaceWidth: 0.2,
  maxFaceWidth: 0.6,
  maxCenterOffsetX: 0.15,
  maxCenterOffsetY: 0.2,
  maxYawDeg: 20,
  maxPitchDeg: 25,
  maxRollDeg: 15,
  /** Mean skin luma (0–255) over the regions of interest. */
  darkLuma: 55,
  dimLuma: 80,
  brightLuma: 210,
  /** Fraction of clipped (saturated) skin pixels. */
  maxClipped: 0.08,
  warnClipped: 0.02,
  /** Frame brighter than the face by this much luma → backlit. */
  backlightDelta: 45,
  /** Relative luma difference between cheeks. */
  unevenRatio: 0.25,
  /** Face-position spread over the window, as a fraction of face width. */
  motionStable: 0.012,
  motionSlight: 0.035,
  motionWindowMs: 1000,
  motionMinSamples: 4,
  fpsGood: 24,
  fpsMin: 15,
  minRoiPixels: 200,
} as const

export type Level = 'good' | 'fair' | 'poor' | 'unknown'

export interface Assessment<S extends string = string> {
  status: S
  level: Level
  /** 0–1 for meters; null when unknown. */
  score: number | null
  message: string
  /** Numbers quoted in the message, for translated renderings. */
  vars?: Record<string, number>
}

export type PositionStatus =
  | 'no-face'
  | 'multiple-faces'
  | 'partial'
  | 'too-far'
  | 'too-close'
  | 'off-center'
  | 'turned'
  | 'good'
export type LightingStatus = 'unknown' | 'too-dark' | 'too-bright' | 'backlit' | 'uneven' | 'dim' | 'glare' | 'good'
export type MotionStatus = 'unknown' | 'moving' | 'slight' | 'stable'
export type FrameRateStatus = 'unknown' | 'low' | 'limited' | 'fair' | 'good'

const T = QUALITY_THRESHOLDS
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

// ----------------------------------------------------------------- position

export function assessPosition(a: Pick<FrameAnalysis, 'faceCount' | 'geometry'>): Assessment<PositionStatus> {
  const g = a.geometry
  if (a.faceCount === 0 || !g) {
    return { status: 'no-face', level: 'poor', score: 0, message: 'No face detected. Position your face inside the guide.' }
  }
  if (a.faceCount > 1) {
    return {
      status: 'multiple-faces',
      level: 'poor',
      score: 0.1,
      message: 'More than one face is visible. Only one person should be in view.',
    }
  }
  if (!g.fullyVisible) {
    return {
      status: 'partial',
      level: 'poor',
      score: 0.2,
      message: 'Part of your face is outside the frame. Move back into the guide.',
    }
  }
  if (g.faceWidth < T.minFaceWidth) {
    return { status: 'too-far', level: 'fair', score: 0.5, message: 'Move closer to the camera.' }
  }
  if (g.faceWidth > T.maxFaceWidth) {
    return { status: 'too-close', level: 'fair', score: 0.5, message: 'Move a little further from the camera.' }
  }
  if (Math.abs(g.center.x - 0.5) > T.maxCenterOffsetX || Math.abs(g.center.y - 0.5) > T.maxCenterOffsetY) {
    return { status: 'off-center', level: 'fair', score: 0.6, message: 'Centre your face in the guide.' }
  }
  const { yawDeg, pitchDeg, rollDeg } = g.pose
  if (Math.abs(yawDeg) > T.maxYawDeg || Math.abs(pitchDeg) > T.maxPitchDeg || Math.abs(rollDeg) > T.maxRollDeg) {
    return {
      status: 'turned',
      level: 'fair',
      score: 0.6,
      message: 'Face the camera directly and keep your head level.',
    }
  }
  return { status: 'good', level: 'good', score: 1, message: 'Face well positioned.' }
}

// ----------------------------------------------------------------- lighting

export interface LightingInput {
  roiStats: Record<RoiName, PixelStats> | null
  frameLuma: number
}

export function assessLighting({ roiStats, frameLuma }: LightingInput): Assessment<LightingStatus> {
  if (!roiStats) {
    return { status: 'unknown', level: 'unknown', score: null, message: 'Waiting for a face to assess lighting.' }
  }
  const combined = combineStats(Object.values(roiStats))
  if (combined.pixelCount < T.minRoiPixels) {
    return { status: 'unknown', level: 'unknown', score: null, message: 'Face too small to assess lighting.' }
  }
  const L = combined.meanLuma
  // Score peaks inside the comfortable 100–170 band and falls off outside it.
  const distance = L < 100 ? 100 - L : L > 170 ? L - 170 : 0
  const score = clamp01(1 - distance / 70 - combined.clippedFraction * 4)

  if (L < T.darkLuma) {
    return {
      status: 'too-dark',
      level: 'poor',
      score,
      message: 'Too dark. Face a window or a lamp so light falls on your face.',
    }
  }
  if (L > T.brightLuma || combined.clippedFraction > T.maxClipped) {
    return {
      status: 'too-bright',
      level: 'poor',
      score,
      message: 'Too bright: your skin is overexposed. Reduce direct light on your face.',
    }
  }
  if (frameLuma - L > T.backlightDelta) {
    return {
      status: 'backlit',
      level: 'fair',
      score,
      message: 'Bright light behind you. Turn so the light source is in front of you.',
    }
  }
  const left = roiStats.cheekLeft
  const right = roiStats.cheekRight
  if (left.pixelCount > 50 && right.pixelCount > 50) {
    const asymmetry = Math.abs(left.meanLuma - right.meanLuma) / Math.max(left.meanLuma, right.meanLuma, 1)
    if (asymmetry > T.unevenRatio) {
      return {
        status: 'uneven',
        level: 'fair',
        score,
        message: 'Lighting is uneven across your face. Soft light from the front works best.',
      }
    }
  }
  if (L < T.dimLuma) {
    return { status: 'dim', level: 'fair', score, message: 'Lighting is dim. More light on your face will help.' }
  }
  if (combined.clippedFraction > T.warnClipped) {
    return { status: 'glare', level: 'fair', score, message: 'Some highlights on your skin are overexposed.' }
  }
  return { status: 'good', level: 'good', score, message: 'Lighting is good.' }
}

// ------------------------------------------------------------------- motion

export interface MotionSample {
  t: number
  /** Face centre and width in pixels. */
  cx: number
  cy: number
  width: number
}

function std(values: number[]): number {
  const mean = values.reduce((a, b) => a + b, 0) / values.length
  return Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length)
}

export function assessMotion(samples: readonly MotionSample[], now: number): Assessment<MotionStatus> {
  const recent = samples.filter((s) => now - s.t <= T.motionWindowMs)
  if (recent.length < T.motionMinSamples) {
    return { status: 'unknown', level: 'unknown', score: null, message: 'Measuring movement…' }
  }
  const meanWidth = recent.reduce((a, s) => a + s.width, 0) / recent.length
  const spread = Math.hypot(std(recent.map((s) => s.cx)), std(recent.map((s) => s.cy))) / meanWidth
  const scaleChange = std(recent.map((s) => s.width)) / meanWidth
  const metric = Math.max(spread, scaleChange)
  const score = clamp01(1 - metric / (2 * T.motionSlight))
  if (metric < T.motionStable) return { status: 'stable', level: 'good', score, message: 'You are holding still.' }
  if (metric < T.motionSlight) {
    return { status: 'slight', level: 'fair', score, message: 'Slight movement. Try to keep your head still.' }
  }
  return { status: 'moving', level: 'poor', score, message: 'Too much movement. Keep your head still.' }
}

// --------------------------------------------------------------- frame rate

export function assessFrameRate(cameraFps: number | null, processingFps: number | null): Assessment<FrameRateStatus> {
  if (cameraFps === null) {
    return { status: 'unknown', level: 'unknown', score: null, message: 'Measuring frame rate…' }
  }
  const fps = Math.round(cameraFps)
  const score = clamp01(cameraFps / 30)
  if (cameraFps < T.fpsMin) {
    return {
      status: 'low',
      level: 'poor',
      score,
      message: `The camera delivers ${fps} frames/s; at least ${T.fpsMin} are needed. Many webcams slow down in dim light.`,
      vars: { fps, min: T.fpsMin },
    }
  }
  if (processingFps !== null && processingFps < T.fpsMin) {
    return {
      status: 'limited',
      level: 'poor',
      score: clamp01(processingFps / 30),
      message: `This device analyses ${Math.round(processingFps)} frames/s; at least ${T.fpsMin} are needed. Close other tabs or apps.`,
      vars: { fps: Math.round(processingFps), min: T.fpsMin },
    }
  }
  if (cameraFps < T.fpsGood) {
    return { status: 'fair', level: 'fair', score, message: `Acceptable frame rate (${fps} frames/s).`, vars: { fps } }
  }
  return { status: 'good', level: 'good', score, message: `Smooth video (${fps} frames/s).`, vars: { fps } }
}

// ---------------------------------------------------------------- readiness

export interface LiveAssessments {
  position: Assessment<PositionStatus>
  lighting: Assessment<LightingStatus>
  motion: Assessment<MotionStatus>
  frameRate: Assessment<FrameRateStatus>
}

export type Indicator = keyof LiveAssessments

export interface Readiness {
  ready: boolean
  /** The single most useful instruction right now. */
  guidance: string
  /** Where the guidance comes from, so the interface can phrase it in the user's language. */
  guidanceSource: GuidanceSource
  blockers: Indicator[]
}

export type GuidanceSource =
  | { kind: 'assessment'; indicator: Indicator }
  | { kind: 'checking' }
  | { kind: 'ready'; tip?: 'lighting' | 'motion' }

export function evaluateReadiness(a: LiveAssessments): Readiness {
  const blockers: Indicator[] = []
  if (a.position.status !== 'good') blockers.push('position')
  if (a.lighting.level === 'poor' || a.lighting.level === 'unknown') blockers.push('lighting')
  if (a.motion.status === 'moving' || a.motion.status === 'unknown') blockers.push('motion')
  if (a.frameRate.level === 'poor' || a.frameRate.level === 'unknown') blockers.push('frameRate')

  // Priority: what the person must fix first.
  let guidanceSource: GuidanceSource
  if (a.position.status !== 'good') guidanceSource = { kind: 'assessment', indicator: 'position' }
  else if (a.lighting.level === 'poor') guidanceSource = { kind: 'assessment', indicator: 'lighting' }
  else if (a.motion.status === 'moving') guidanceSource = { kind: 'assessment', indicator: 'motion' }
  else if (a.frameRate.level === 'poor') guidanceSource = { kind: 'assessment', indicator: 'frameRate' }
  else if (blockers.length > 0) guidanceSource = { kind: 'checking' }
  else if (a.lighting.level === 'fair') guidanceSource = { kind: 'ready', tip: 'lighting' }
  else if (a.motion.status === 'slight') guidanceSource = { kind: 'ready', tip: 'motion' }
  else guidanceSource = { kind: 'ready' }

  let guidance: string
  if (guidanceSource.kind === 'assessment') guidance = a[guidanceSource.indicator].message
  else if (guidanceSource.kind === 'checking') guidance = 'Checking conditions… hold still for a moment.'
  else if (guidanceSource.tip === 'lighting') guidance = `Ready. Tip: ${a.lighting.message}`
  else if (guidanceSource.tip === 'motion') guidance = `Ready. ${a.motion.message}`
  else guidance = 'Ready. Press Start and keep still, breathing normally.'

  return { ready: blockers.length === 0, guidance, guidanceSource, blockers }
}

/** Per-frame validity used by the acquisition recorder (no debouncing). */
export function frameValidity(a: LiveAssessments) {
  return {
    positionOk: a.position.status === 'good',
    lightingOk: a.lighting.level === 'good' || a.lighting.level === 'fair',
    motionOk: a.motion.status === 'stable' || a.motion.status === 'slight',
  }
}

// ------------------------------------------------------------------ tracker

/**
 * Debounces a status so the display does not flicker at threshold
 * boundaries: a new status replaces the shown one only after it has been
 * observed continuously for `holdMs`.
 */
export class StatusDebouncer<A extends Assessment> {
  private shown: A | null = null
  private candidate: { value: A; since: number } | null = null
  private readonly holdMs: number

  constructor(holdMs = 300) {
    this.holdMs = holdMs
  }

  update(next: A, now: number): A {
    // Leaving the "unknown" placeholder cannot flicker, so it is immediate.
    if (!this.shown || this.shown.status === next.status || this.shown.level === 'unknown') {
      this.shown = next
      this.candidate = null
      return next
    }
    if (!this.candidate || this.candidate.value.status !== next.status) this.candidate = { value: next, since: now }
    else this.candidate.value = next
    if (now - this.candidate.since >= this.holdMs) {
      this.shown = next
      this.candidate = null
    }
    return this.shown
  }

  reset(): void {
    this.shown = null
    this.candidate = null
  }
}

export interface TrackerOutput {
  /** Raw per-frame assessments (for recording statistics). */
  raw: LiveAssessments
  /** Debounced assessments and readiness (for display and the start gate). */
  shown: LiveAssessments
  readiness: Readiness
}

export class LiveQualityTracker {
  private motionSamples: MotionSample[] = []
  private readonly debounce = {
    position: new StatusDebouncer<Assessment<PositionStatus>>(),
    lighting: new StatusDebouncer<Assessment<LightingStatus>>(),
    motion: new StatusDebouncer<Assessment<MotionStatus>>(),
    frameRate: new StatusDebouncer<Assessment<FrameRateStatus>>(600),
  }

  update(a: FrameAnalysis, cameraFps: number | null, processingFps: number | null): TrackerOutput {
    const now = a.timestampMs
    if (a.geometry && a.faceCount === 1) {
      // Movement is measured from freshly inferred landmarks only; frames that
      // reuse the previous landmarks would look artificially still.
      if (!a.landmarksFresh) return this.finish(a, cameraFps, processingFps)
      const g = a.geometry
      this.motionSamples.push({
        t: now,
        cx: g.center.x * a.frameWidth,
        cy: g.center.y * a.frameHeight,
        width: g.faceWidth * a.frameWidth,
      })
      while (this.motionSamples.length && now - this.motionSamples[0].t > QUALITY_THRESHOLDS.motionWindowMs) {
        this.motionSamples.shift()
      }
    } else {
      this.motionSamples = []
    }
    return this.finish(a, cameraFps, processingFps)
  }

  private finish(a: FrameAnalysis, cameraFps: number | null, processingFps: number | null): TrackerOutput {
    const now = a.timestampMs
    const raw: LiveAssessments = {
      position: assessPosition(a),
      lighting: assessLighting(a),
      motion: assessMotion(this.motionSamples, now),
      // Without a face the tracker runs full detection on every frame, which is
      // slower than tracking; the analysis rate only matters while a face is tracked.
      frameRate: assessFrameRate(cameraFps, a.faceCount === 1 ? processingFps : null),
    }
    const shown: LiveAssessments = {
      position: this.debounce.position.update(raw.position, now),
      lighting: this.debounce.lighting.update(raw.lighting, now),
      motion: this.debounce.motion.update(raw.motion, now),
      frameRate: this.debounce.frameRate.update(raw.frameRate, now),
    }
    return { raw, shown, readiness: evaluateReadiness(shown) }
  }

  reset(): void {
    this.motionSamples = []
    Object.values(this.debounce).forEach((d) => d.reset())
  }
}
