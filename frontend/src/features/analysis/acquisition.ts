/**
 * Recording statistics and the acquisition-quality verdict.
 *
 * A recording in this release checks whether the capture conditions would
 * support pulse analysis. It computes no physiological values and stores
 * nothing: the summary lives only in memory on this device.
 */
import { QUALITY_THRESHOLDS } from './quality'

export type StopReason = 'completed' | 'stopped' | 'face-lost' | 'interrupted' | 'camera-lost' | 'engine-error'
export type Verdict = 'suitable' | 'marginal' | 'unsuitable'

export const RECORDING_RULES = {
  /** Stop automatically when no face has been seen for this long. */
  faceLostStopMs: 5000,
  suitableValidRatio: 0.85,
  marginalValidRatio: 0.6,
  /** Per-criterion ratio below which the criterion is listed as a reason. */
  reasonThreshold: 0.85,
} as const

export interface FrameQualitySample {
  t: number
  faceDetected: boolean
  positionOk: boolean
  lightingOk: boolean
  motionOk: boolean
}

export interface AcquisitionSummary {
  stopReason: StopReason
  completed: boolean
  targetMs: number
  durationMs: number
  cameraFrames: number
  analysedFrames: number
  meanCameraFps: number | null
  meanAnalysisFps: number | null
  /** Standard deviation of camera frame intervals (timing regularity). */
  frameIntervalJitterMs: number | null
  ratios: { face: number; position: number; lighting: number; motion: number; valid: number }
  verdict: Verdict
  reasons: string[]
}

const pct = (ratio: number) => `${Math.round(ratio * 100)}%`

export class AcquisitionRecorder {
  readonly targetMs: number
  readonly startMs: number
  private cameraTimes: number[] = []
  private samples: FrameQualitySample[] = []
  private lastFaceMs: number

  constructor(targetMs: number, startMs: number) {
    this.targetMs = targetMs
    this.startMs = startMs
    this.lastFaceMs = startMs
  }

  addCameraFrame(t: number): void {
    this.cameraTimes.push(t)
  }

  addSample(sample: FrameQualitySample): void {
    this.samples.push(sample)
    if (sample.faceDetected) this.lastFaceMs = sample.t
  }

  elapsed(now: number): number {
    return Math.max(0, now - this.startMs)
  }

  isComplete(now: number): boolean {
    return this.elapsed(now) >= this.targetMs
  }

  faceLostFor(now: number): number {
    return now - this.lastFaceMs
  }

  validRatio(): number {
    if (this.samples.length === 0) return 0
    return this.samples.filter((s) => s.faceDetected && s.positionOk && s.lightingOk && s.motionOk).length / this.samples.length
  }

  finish(endMs: number, reason: StopReason): AcquisitionSummary {
    const durationMs = this.elapsed(endMs)
    const completed = reason === 'completed'
    const n = this.samples.length
    const ratio = (f: (s: FrameQualitySample) => boolean) => (n ? this.samples.filter(f).length / n : 0)
    const ratios = {
      face: ratio((s) => s.faceDetected),
      position: ratio((s) => s.positionOk),
      lighting: ratio((s) => s.lightingOk),
      motion: ratio((s) => s.motionOk),
      valid: this.validRatio(),
    }

    const seconds = durationMs / 1000
    const meanCameraFps = seconds > 0 && this.cameraTimes.length > 1 ? (this.cameraTimes.length - 1) / seconds : null
    const meanAnalysisFps = seconds > 0 && n > 1 ? (n - 1) / seconds : null
    let frameIntervalJitterMs: number | null = null
    if (this.cameraTimes.length > 2) {
      const intervals = this.cameraTimes.slice(1).map((t, i) => t - this.cameraTimes[i])
      const mean = intervals.reduce((a, b) => a + b, 0) / intervals.length
      frameIntervalJitterMs = Math.sqrt(intervals.reduce((a, b) => a + (b - mean) ** 2, 0) / intervals.length)
    }

    const reasons: string[] = []
    const stopMessages: Partial<Record<StopReason, string>> = {
      stopped: 'Recording was stopped before the target duration.',
      'face-lost': `Your face was not detected for ${RECORDING_RULES.faceLostStopMs / 1000} seconds, so recording stopped.`,
      interrupted: 'Recording was interrupted because the page was hidden or the window lost focus.',
      'camera-lost': 'The camera was disconnected during recording.',
      'engine-error': 'Face tracking stopped unexpectedly during recording.',
    }
    if (stopMessages[reason]) reasons.push(stopMessages[reason]!)
    if (meanCameraFps !== null && meanCameraFps < QUALITY_THRESHOLDS.fpsMin) {
      reasons.push(
        `Camera frame rate was too low (${Math.round(meanCameraFps)} frames/s; at least ${QUALITY_THRESHOLDS.fpsMin} needed).`,
      )
    }
    if (meanAnalysisFps !== null && meanAnalysisFps < QUALITY_THRESHOLDS.fpsMin) {
      reasons.push(`This device analysed only ${Math.round(meanAnalysisFps)} frames/s.`)
    }
    const t = RECORDING_RULES.reasonThreshold
    if (ratios.face < t) reasons.push(`Face not detected in ${pct(1 - ratios.face)} of frames.`)
    else if (ratios.position < t) reasons.push(`Face position needed adjusting in ${pct(1 - ratios.position)} of frames.`)
    if (ratios.lighting < t) reasons.push(`Lighting was insufficient in ${pct(1 - ratios.lighting)} of frames.`)
    if (ratios.motion < t) reasons.push(`Movement was detected in ${pct(1 - ratios.motion)} of frames.`)

    let verdict: Verdict
    const fpsTooLow =
      (meanCameraFps !== null && meanCameraFps < QUALITY_THRESHOLDS.fpsMin) ||
      (meanAnalysisFps !== null && meanAnalysisFps < QUALITY_THRESHOLDS.fpsMin)
    if (!completed || fpsTooLow || n === 0) verdict = 'unsuitable'
    else if (ratios.valid >= RECORDING_RULES.suitableValidRatio) verdict = 'suitable'
    else if (ratios.valid >= RECORDING_RULES.marginalValidRatio) verdict = 'marginal'
    else verdict = 'unsuitable'

    return {
      stopReason: reason,
      completed,
      targetMs: this.targetMs,
      durationMs,
      cameraFrames: this.cameraTimes.length,
      analysedFrames: n,
      meanCameraFps,
      meanAnalysisFps,
      frameIntervalJitterMs,
      ratios,
      verdict,
      reasons,
    }
  }
}
