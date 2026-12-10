/**
 * Capture session state machine:
 *
 *   idle ──start()──▶ starting ──▶ preview ──startRecording()──▶ recording ──▶ finished
 *     ▲                  │            │  ▲                           │             │
 *     └──stopCamera()────┴── error ◀──┘  └──────── newRecording() ◀──┴─────────────┘
 *
 * The controller owns the camera, the frame loop, the vision engine and the
 * colour traces, and exposes an immutable snapshot for React
 * (useSyncExternalStore) plus a per-frame stream for the overlay canvas.
 * Pulse-signal extraction runs on the traces: continuously for the live
 * waveform and live heart-rate window, and for every algorithm (signal and
 * heart-rate estimate) at the end of a recording. All processing
 * stays on the device.
 */
import { AcquisitionRecorder, RECORDING_RULES, type AcquisitionSummary, type StopReason } from './acquisition'
import {
  CameraError,
  listCameras,
  mapCameraError,
  openCamera,
  type CameraDevice,
  type CameraErrorCode,
  type CameraHandle,
} from './camera'
import { EngineError, createWorkerVisionEngine, type VisionEngine } from './engine/workerEngine'
import { createVideoFrameSource, RateMeter, type FrameSource, type FrameTick } from './frameSource'
import {
  frameValidity,
  LiveQualityTracker,
  type LiveAssessments,
  type Readiness,
  type TrackerOutput,
} from './quality'
import { type AlgorithmId } from './signal/algorithms'
import {
  analyzeHeartRate,
  latestWindowEstimate,
  type HeartRateEstimate,
  type LiveHeartRate,
} from './signal/heartRate'
import { extractPulseSignals, type PipelineResult } from './signal/pipeline'
import { analyzeVariability, type VariabilityResult } from './signal/variability'
import { rememberRecording } from '../research/lastRecording'
import { SignalValidationError } from './signal/validation'
import { sampleFromAnalysis, toPipelineInput, TraceBuffer, type TraceSample } from './traces'
import type { EngineInfo, FrameAnalysis } from './types'

export type CapturePhase = 'idle' | 'starting' | 'preview' | 'recording' | 'finished' | 'error'
export type CaptureErrorCode = CameraErrorCode | 'engine-failed'

export interface CaptureError {
  code: CaptureErrorCode
  message: string
}

export interface LiveSnapshot {
  assessments: LiveAssessments
  readiness: Readiness
  cameraFps: number | null
  /** Frames whose skin colour was sampled, per second. */
  analysisFps: number | null
  /** Frames with freshly inferred landmarks, per second. */
  trackingFps: number | null
  inferenceMs: number | null
  /** Share of region pixels accepted by the skin filter. */
  skinPixelRatio: number | null
}

export interface LiveSignal {
  status: 'collecting' | 'ready' | 'unavailable'
  algorithm: AlgorithmId
  message: string
  /** Continuous, valid signal currently available, seconds. */
  collectedS: number
  /** Sample times in seconds relative to the newest sample (≤ 0). */
  t: number[]
  values: number[]
  motion: boolean[]
  flat: boolean
  /** Most recent heart-rate window (needs a full window of continuous signal). */
  heartRate: LiveHeartRate | null
}

export interface RecordingSignal {
  status: 'processing' | 'ready' | 'error'
  result: PipelineResult | null
  heartRate: Partial<Record<AlgorithmId, HeartRateEstimate>> | null
  /** Pulse-rate variability and breathing rate (experimental), per algorithm. */
  variability: Partial<Record<AlgorithmId, VariabilityResult>> | null
  /** Mean camera frame rate of the recording (beat timing for PRV needs ≥ 25 fps). */
  sourceFps: number | null
  error: string | null
  samples: TraceSample[]
  /** Wall-clock start and end of the recording (ISO 8601). */
  startedAt: string
  endedAt: string
}

export interface CaptureSnapshot {
  phase: CapturePhase
  startingStep: 'camera' | 'engine' | null
  error: CaptureError | null
  camera: { label: string; width: number; height: number; deviceId: string } | null
  devices: CameraDevice[]
  engine: EngineInfo | null
  live: LiveSnapshot | null
  targetMs: number
  recording: { elapsedMs: number; validRatio: number } | null
  summary: AcquisitionSummary | null
  /** Algorithm shown in the live waveform. */
  algorithm: AlgorithmId
  signal: LiveSignal | null
  recordingSignal: RecordingSignal | null
}

export interface VisibilitySource {
  isHidden(): boolean
  subscribe(callback: () => void): () => void
}

export interface CaptureDeps {
  openCamera(deviceId?: string): Promise<CameraHandle>
  listCameras(): Promise<CameraDevice[]>
  createEngine(): VisionEngine
  createFrameSource(video: HTMLVideoElement): FrameSource
  grabFrame(video: HTMLVideoElement): Promise<ImageBitmap>
  now(): number
  visibility: VisibilitySource
}

export const DURATION_OPTIONS_MS = [30_000, 60_000, 90_000] as const
export const DEFAULT_DURATION_MS = 60_000
const SNAPSHOT_INTERVAL_MS = 200
const MAX_CONSECUTIVE_FRAME_ERRORS = 5
/** Frames queued to the worker at once: keeps it busy without adding latency. */
const MAX_IN_FLIGHT = 2
export const LIVE_WINDOW_MS = 10_000
/**
 * Samples analysed for the live view: more than the displayed window so that
 * the band-pass filter's edge effects stay outside the heart-rate window.
 */
const LIVE_ANALYSIS_MS = 15_000
/** Minimum continuous signal before the live waveform is computed (ICA needs 5 s). */
export const LIVE_MIN_S = 5
const LIVE_SIGNAL_INTERVAL_MS = 500
const LIVE_BUFFER_MS = 30_000

export function documentVisibility(): VisibilitySource {
  return {
    isHidden: () => typeof document !== 'undefined' && document.visibilityState === 'hidden',
    subscribe(callback) {
      document.addEventListener('visibilitychange', callback)
      return () => document.removeEventListener('visibilitychange', callback)
    },
  }
}

export function defaultCaptureDeps(): CaptureDeps {
  return {
    openCamera: (deviceId) => openCamera(deviceId),
    listCameras: () => listCameras(),
    createEngine: () => createWorkerVisionEngine(),
    createFrameSource: (video) => createVideoFrameSource(video),
    grabFrame: (video) => createImageBitmap(video),
    now: () => performance.now(),
    visibility: documentVisibility(),
  }
}

const INITIAL: CaptureSnapshot = {
  phase: 'idle',
  startingStep: null,
  error: null,
  camera: null,
  devices: [],
  engine: null,
  live: null,
  targetMs: DEFAULT_DURATION_MS,
  recording: null,
  summary: null,
  algorithm: 'POS',
  signal: null,
  recordingSignal: null,
}

export type FrameListener = (analysis: FrameAnalysis, quality: TrackerOutput) => void

export class CaptureController {
  private snapshot: CaptureSnapshot = INITIAL
  private readonly listeners = new Set<() => void>()
  private readonly frameListeners = new Set<FrameListener>()
  private readonly deps: CaptureDeps

  private camera: CameraHandle | null = null
  private engine: VisionEngine | null = null
  private source: FrameSource | null = null
  private video: HTMLVideoElement | null = null
  private recorder: AcquisitionRecorder | null = null
  private recordingTimer: ReturnType<typeof setInterval> | null = null
  private unsubscribeVisibility: (() => void) | null = null

  private readonly tracker = new LiveQualityTracker()
  private readonly cameraMeter = new RateMeter(2000)
  private readonly analysisMeter = new RateMeter(2000)
  private readonly trackingMeter = new RateMeter(2000)
  private readonly liveTraces = new TraceBuffer(LIVE_BUFFER_MS)
  private recordingTraces: TraceSample[] | null = null
  private recordingStartedAt = 0
  private signalTimer: ReturnType<typeof setInterval> | null = null
  private lastSkinRatio: number | null = null
  private generation = 0
  private inFlight = 0
  private lastTimestamp = 0
  private lastTick = 0
  private lastEmit = -Infinity
  private consecutiveErrors = 0
  private lastInferenceMs: number | null = null

  constructor(deps: CaptureDeps) {
    this.deps = deps
  }

  // -------------------------------------------------------- subscriptions

  getSnapshot = (): CaptureSnapshot => this.snapshot

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  onFrame(listener: FrameListener): () => void {
    this.frameListeners.add(listener)
    return () => this.frameListeners.delete(listener)
  }

  private set(patch: Partial<CaptureSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch }
    this.listeners.forEach((l) => l())
  }

  // -------------------------------------------------------------- control

  async start(video: HTMLVideoElement, deviceId?: string): Promise<void> {
    if (this.snapshot.phase === 'starting' || this.snapshot.phase === 'recording') return
    this.stopStreaming()
    const generation = ++this.generation
    this.video = video
    this.set({ phase: 'starting', startingStep: 'camera', error: null, live: null })

    try {
      const camera = await this.deps.openCamera(deviceId)
      if (generation !== this.generation) {
        camera.stop()
        return
      }
      this.camera = camera
      camera.track.addEventListener('ended', this.handleTrackEnded)
      video.srcObject = camera.stream
      video.muted = true
      video.playsInline = true
      await video.play()
      const devices = await this.deps.listCameras().catch(() => [])
      if (generation !== this.generation) return
      this.set({
        startingStep: 'engine',
        devices,
        camera: {
          label: camera.label,
          width: camera.settings.width,
          height: camera.settings.height,
          deviceId: camera.settings.deviceId,
        },
      })

      if (!this.engine) {
        this.engine = this.deps.createEngine()
        this.engine.onInfo = (info) => this.set({ engine: info })
      }
      const info = await this.engine.init()
      if (generation !== this.generation) return

      this.tracker.reset()
      this.cameraMeter.reset()
      this.analysisMeter.reset()
      this.trackingMeter.reset()
      this.liveTraces.clear()
      this.consecutiveErrors = 0
      this.unsubscribeVisibility ??= this.deps.visibility.subscribe(this.handleVisibility)
      this.source = this.deps.createFrameSource(video)
      this.source.start(this.handleTick)
      this.signalTimer = setInterval(this.computeLiveSignal, LIVE_SIGNAL_INTERVAL_MS)
      this.set({ phase: 'preview', startingStep: null, engine: info, signal: null })
    } catch (error) {
      if (generation !== this.generation) return
      this.stopStreaming()
      let captureError: CaptureError
      if (error instanceof EngineError) {
        this.disposeEngine()
        captureError = { code: 'engine-failed', message: error.message }
      } else {
        const cameraError = error instanceof CameraError ? error : mapCameraError(error)
        captureError = { code: cameraError.code, message: cameraError.message }
      }
      this.set({ phase: 'error', startingStep: null, error: captureError, live: null })
    }
  }

  async switchCamera(deviceId: string): Promise<void> {
    if (!this.video || this.snapshot.phase === 'recording' || this.snapshot.phase === 'starting') return
    const video = this.video
    this.stopStreaming()
    this.set({ phase: 'idle' })
    await this.start(video, deviceId)
  }

  setTargetDuration(ms: number): void {
    if (this.snapshot.phase === 'recording') return
    this.set({ targetMs: ms })
  }

  /** Choose the algorithm shown in the live waveform. */
  setAlgorithm(algorithm: AlgorithmId): void {
    this.set({ algorithm })
    this.computeLiveSignal()
  }

  /** Begin a recording. Only allowed when the live checks report "ready". */
  startRecording(): boolean {
    const { phase, live, targetMs } = this.snapshot
    if (phase !== 'preview' || !live?.readiness.ready) return false
    this.recorder = new AcquisitionRecorder(targetMs, this.deps.now())
    this.recordingTraces = []
    this.recordingStartedAt = Date.now()
    this.recordingTimer = setInterval(this.checkRecording, 250)
    this.set({ phase: 'recording', recording: { elapsedMs: 0, validRatio: 0 }, summary: null, recordingSignal: null })
    return true
  }

  stopRecording(reason: StopReason = 'stopped'): void {
    if (!this.recorder) return
    const summary = this.recorder.finish(this.deps.now(), reason)
    this.recorder = null
    if (this.recordingTimer) clearInterval(this.recordingTimer)
    this.recordingTimer = null
    const cameraRunning = this.snapshot.phase === 'recording'
    const samples = this.recordingTraces ?? []
    this.recordingTraces = null
    this.set({
      phase: cameraRunning ? 'finished' : this.snapshot.phase,
      recording: null,
      summary,
      recordingSignal: {
        status: 'processing',
        result: null,
        heartRate: null,
        variability: null,
        sourceFps: summary.meanCameraFps,
        error: null,
        samples,
        startedAt: new Date(this.recordingStartedAt).toISOString(),
        endedAt: new Date().toISOString(),
      },
    })
    // Extract every algorithm after the summary has rendered.
    setTimeout(() => this.processRecording(samples), 0)
  }

  private processRecording(samples: TraceSample[]): void {
    const current = this.snapshot.recordingSignal
    if (current?.samples !== samples) return
    let next: RecordingSignal
    try {
      if (samples.length < 2) throw new SignalValidationError('too_short', 'No signal was recorded.')
      const result = extractPulseSignals(toPipelineInput(samples))
      const heartRate = analyzeHeartRate(result)
      const variability = analyzeVariability(result, heartRate, { sourceFps: current.sourceFps })
      next = { ...current, status: 'ready', result, heartRate, variability, error: null }
      // Kept in memory only, for re-analysis in the research workspace.
      rememberRecording({ samples, sourceFps: current.sourceFps, recordedAt: current.endedAt })
    } catch (error) {
      next = {
        ...current,
        status: 'error',
        result: null,
        heartRate: null,
        variability: null,
        error: error instanceof SignalValidationError ? error.message : 'Signal processing failed.',
      }
    }
    if (this.snapshot.recordingSignal?.samples === samples) this.set({ recordingSignal: next })
  }

  /** Return to the live preview after a recording to try again. */
  newRecording(): void {
    if (this.snapshot.phase === 'finished') this.set({ phase: 'preview', summary: null, recordingSignal: null })
  }

  /** Turn the camera off. The engine stays loaded for a quick restart. */
  stopCamera(): void {
    if (this.recorder) this.stopRecording('stopped')
    this.stopStreaming()
    this.set({
      phase: 'idle',
      startingStep: null,
      live: null,
      recording: null,
      camera: null,
      error: null,
      signal: null,
    })
  }

  /** Release every resource. The controller can be started again afterwards. */
  dispose(): void {
    this.stopCamera()
    this.disposeEngine()
    this.unsubscribeVisibility?.()
    this.unsubscribeVisibility = null
  }

  // ------------------------------------------------------------ internals

  private stopStreaming(): void {
    this.generation++
    this.source?.stop()
    this.source = null
    if (this.camera) {
      this.camera.track.removeEventListener('ended', this.handleTrackEnded)
      this.camera.stop()
      this.camera = null
    }
    if (this.video) this.video.srcObject = null
    if (this.signalTimer) clearInterval(this.signalTimer)
    this.signalTimer = null
    this.liveTraces.clear()
    this.inFlight = 0
  }

  private disposeEngine(): void {
    this.engine?.dispose()
    this.engine = null
  }

  private handleTick = (tick: FrameTick): void => {
    const video = this.video
    const engine = this.engine
    if (!video || !engine) return
    this.lastTick = tick.timestampMs
    this.cameraMeter.add(tick.timestampMs)
    this.recorder?.addCameraFrame(tick.timestampMs)
    if (this.inFlight >= MAX_IN_FLIGHT) return // drop frames while the worker is saturated

    this.inFlight += 1
    const generation = this.generation
    // MediaPipe requires strictly increasing timestamps in VIDEO mode.
    const timestamp = Math.max(tick.timestampMs, this.lastTimestamp + 1)
    this.lastTimestamp = timestamp
    this.deps
      .grabFrame(video)
      .then((bitmap) => {
        if (generation !== this.generation) {
          bitmap.close()
          return null
        }
        return engine.process(bitmap, timestamp)
      })
      .then((analysis) => {
        if (analysis && generation === this.generation) this.handleAnalysis(analysis)
      })
      .catch((error: unknown) => {
        if (generation === this.generation) this.handleFrameError(error)
      })
      .finally(() => {
        if (generation === this.generation) this.inFlight = Math.max(0, this.inFlight - 1)
      })
  }

  private handleAnalysis(analysis: FrameAnalysis): void {
    const now = this.deps.now()
    this.consecutiveErrors = 0
    this.analysisMeter.add(now)
    if (analysis.landmarksFresh) {
      this.trackingMeter.add(now)
      this.lastInferenceMs = analysis.inferenceMs
    }
    const cameraFps = this.cameraMeter.rate(this.lastTick)
    const analysisFps = this.analysisMeter.rate(now)
    const quality = this.tracker.update(analysis, cameraFps, analysisFps)
    this.frameListeners.forEach((l) => l(analysis, quality))

    const sample = sampleFromAnalysis(analysis)
    this.liveTraces.push(sample)
    this.recordingTraces?.push(sample)
    if (analysis.roiStats) {
      const stats = Object.values(analysis.roiStats)
      const total = stats.reduce((a, st) => a + st.totalCount, 0)
      this.lastSkinRatio = total ? stats.reduce((a, st) => a + st.pixelCount, 0) / total : null
    }

    if (this.recorder) {
      this.recorder.addSample({ t: now, faceDetected: analysis.faceCount > 0, ...frameValidity(quality.raw) })
      if (this.checkRecording()) return
    }
    if (now - this.lastEmit >= SNAPSHOT_INTERVAL_MS) {
      this.lastEmit = now
      this.set({
        live: {
          assessments: quality.shown,
          readiness: quality.readiness,
          cameraFps,
          analysisFps,
          trackingFps: this.trackingMeter.rate(now),
          inferenceMs: this.lastInferenceMs,
          skinPixelRatio: this.lastSkinRatio,
        },
        recording: this.recorder
          ? { elapsedMs: this.recorder.elapsed(now), validRatio: this.recorder.validRatio() }
          : this.snapshot.recording,
      })
    }
  }

  /** Live waveform (last LIVE_WINDOW_MS) and heart-rate window from the recent samples. */
  private computeLiveSignal = (): void => {
    const last = this.liveTraces.last
    if (!last) return
    const algorithm = this.snapshot.algorithm
    const window = this.liveTraces.since(last.t - LIVE_ANALYSIS_MS)
    // Continuous valid signal ending at the newest sample.
    let first = window.length - 1
    while (first > 0 && window[first - 1].valid && window[first].t - window[first - 1].t <= 250) first--
    const collectedS = window[window.length - 1].valid ? (last.t - window[first].t) / 1000 : 0
    const base = { algorithm, collectedS, t: [], values: [], motion: [], flat: false, heartRate: null }
    if (collectedS < LIVE_MIN_S) {
      this.set({
        signal: {
          ...base,
          status: 'collecting',
          message: `Collecting signal: ${collectedS.toFixed(1)} of ${LIVE_MIN_S} s of continuous face tracking.`,
        },
      })
      return
    }
    try {
      const result = extractPulseSignals(toPipelineInput(window), [algorithm], {
        segment: 'latest',
        minDurationS: LIVE_MIN_S,
      })
      const r = result.results[algorithm]
      if (!r) {
        this.set({ signal: { ...base, status: 'unavailable', message: result.errors[algorithm]?.message ?? '' } })
        return
      }
      const offset = Math.round(((r.tMs[0] - result.tMs[0]) * result.fs) / 1000)
      const t: number[] = []
      const values: number[] = []
      const motion: boolean[] = []
      for (let i = 0; i < r.signal.length; i++) {
        const rel = (r.tMs[i] - last.t) / 1000
        if (rel < -LIVE_WINDOW_MS / 1000) continue
        t.push(rel)
        values.push(r.signal[i])
        motion.push(result.motionMask[offset + i] === 1)
      }
      this.set({
        signal: {
          ...base,
          status: 'ready',
          message: '',
          t,
          values,
          motion,
          flat: r.flat,
          heartRate: latestWindowEstimate(result, algorithm),
        },
      })
    } catch (error) {
      const message = error instanceof SignalValidationError ? error.message : 'Signal processing failed.'
      this.set({ signal: { ...base, status: 'unavailable', message } })
    }
  }

  /** Completion and face-loss checks; also driven by a timer so a stalled camera cannot freeze a recording. */
  private checkRecording = (): boolean => {
    if (!this.recorder) return false
    const now = this.deps.now()
    if (this.recorder.isComplete(now)) {
      this.stopRecording('completed')
      return true
    }
    if (this.recorder.faceLostFor(now) >= RECORDING_RULES.faceLostStopMs) {
      this.stopRecording('face-lost')
      return true
    }
    return false
  }

  private handleFrameError(error: unknown): void {
    this.consecutiveErrors += 1
    if (this.consecutiveErrors < MAX_CONSECUTIVE_FRAME_ERRORS) return
    if (this.recorder) this.stopRecording('engine-error')
    this.stopStreaming()
    this.disposeEngine()
    this.set({
      phase: 'error',
      live: null,
      error: { code: 'engine-failed', message: error instanceof Error ? error.message : 'Face tracking failed.' },
    })
  }

  private handleTrackEnded = (): void => {
    if (this.recorder) this.stopRecording('camera-lost')
    this.stopStreaming()
    this.set({
      phase: 'error',
      live: null,
      camera: null,
      error: { code: 'camera-lost', message: 'The camera was disconnected or turned off.' },
    })
  }

  private handleVisibility = (): void => {
    if (this.deps.visibility.isHidden() && this.recorder) this.stopRecording('interrupted')
  }
}
