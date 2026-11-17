/**
 * Fakes for capture tests. Every FrameAnalysis built here is a SYNTHETIC
 * software-test fixture — not derived from any real camera or person.
 */
import { vi } from 'vitest'

import type { CameraHandle } from '@/features/analysis/camera'
import type { CaptureDeps } from '@/features/analysis/controller'
import type { VisionEngine } from '@/features/analysis/engine/workerEngine'
import type { FrameTick } from '@/features/analysis/frameSource'
import type { FrameAnalysis, PixelStats } from '@/features/analysis/types'

export function stats(meanLuma: number, overrides: Partial<PixelStats> = {}): PixelStats {
  return {
    pixelCount: 1000,
    totalCount: 1000,
    meanR: meanLuma,
    meanG: meanLuma,
    meanB: meanLuma,
    meanLuma,
    clippedFraction: 0,
    darkFraction: 0,
    ...overrides,
  }
}

export function syntheticAnalysis(overrides: Partial<FrameAnalysis> = {}, timestampMs = 0): FrameAnalysis {
  return {
    timestampMs,
    frameWidth: 640,
    frameHeight: 480,
    faceCount: 1,
    landmarks: new Float32Array(478 * 2).fill(0.5),
    geometry: {
      bbox: { x: 0.35, y: 0.2, width: 0.3, height: 0.5 },
      center: { x: 0.5, y: 0.45 },
      faceWidth: 0.3,
      pose: { yawDeg: 0, pitchDeg: 0, rollDeg: 0 },
      fullyVisible: true,
    },
    rois: {
      forehead: [
        { x: 0.45, y: 0.25 },
        { x: 0.55, y: 0.25 },
        { x: 0.55, y: 0.3 },
      ],
      cheekLeft: [
        { x: 0.55, y: 0.45 },
        { x: 0.6, y: 0.45 },
        { x: 0.6, y: 0.5 },
      ],
      cheekRight: [
        { x: 0.4, y: 0.45 },
        { x: 0.45, y: 0.45 },
        { x: 0.45, y: 0.5 },
      ],
    },
    roiStats: { forehead: stats(140), cheekLeft: stats(135), cheekRight: stats(138) },
    frameLuma: 110,
    backgroundRgb: [110, 110, 110],
    landmarksFresh: true,
    inferenceMs: 8,
    processingMs: 10,
    ...overrides,
  }
}

export const noFace = (t = 0) =>
  syntheticAnalysis({ faceCount: 0, landmarks: null, geometry: null, rois: null, roiStats: null }, t)

export function fakeCamera(): CameraHandle & { track: MediaStreamTrack & EventTarget } {
  const track = Object.assign(new EventTarget(), { stop: vi.fn(), kind: 'video', label: 'Fake camera' })
  return {
    stream: { getTracks: () => [track] } as unknown as MediaStream,
    track: track as unknown as MediaStreamTrack & EventTarget,
    label: 'Fake camera',
    settings: { width: 640, height: 480, frameRate: 30, deviceId: 'fake-1' },
    stop: vi.fn(),
  }
}

export interface FakeEnv {
  deps: CaptureDeps
  camera: ReturnType<typeof fakeCamera>
  engine: VisionEngine & { process: ReturnType<typeof vi.fn> }
  /** Emit a camera frame at time `t`; the engine answers with `analysis(t)`. */
  frame(t: number): void
  setAnalysis(fn: (t: number) => FrameAnalysis): void
  setNow(t: number): void
  setHidden(hidden: boolean): void
}

export function createFakeEnv(options: { openCamera?: () => Promise<CameraHandle>; engineInit?: () => Promise<never> } = {}): FakeEnv {
  let now = 0
  let hidden = false
  let visibilityListener: (() => void) | null = null
  let onFrame: ((tick: FrameTick) => void) | null = null
  let analysisFor: (t: number) => FrameAnalysis = (t) => syntheticAnalysis({}, t)
  const camera = fakeCamera()

  const engine = {
    init: vi.fn(
      options.engineInit ??
        (async () => ({ delegate: 'CPU' as const, runtime: 'fake-runtime', model: 'fake-model', initMs: 1 })),
    ),
    process: vi.fn(async (_bitmap: ImageBitmap, ts: number) => analysisFor(ts)),
    dispose: vi.fn(),
  }

  const deps: CaptureDeps = {
    openCamera: vi.fn(options.openCamera ?? (async () => camera)),
    listCameras: vi.fn(async () => [{ deviceId: 'fake-1', label: 'Fake camera' }]),
    createEngine: () => engine,
    createFrameSource: () => ({
      start: (cb) => {
        onFrame = cb
      },
      stop: () => {
        onFrame = null
      },
    }),
    grabFrame: async () => ({ close: vi.fn() }) as unknown as ImageBitmap,
    now: () => now,
    visibility: {
      isHidden: () => hidden,
      subscribe: (cb) => {
        visibilityListener = cb
        return () => {
          visibilityListener = null
        }
      },
    },
  }

  return {
    deps,
    camera,
    engine,
    frame(t) {
      now = t
      onFrame?.({ timestampMs: t })
    },
    setAnalysis(fn) {
      analysisFor = fn
    },
    setNow(t) {
      now = t
    },
    setHidden(value) {
      hidden = value
      visibilityListener?.()
    },
  }
}

export const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

/** Emit frames at `fps` from `from` to `to` (ms), letting each one be processed. */
export async function runFrames(env: FakeEnv, from: number, to: number, fps = 30) {
  const step = 1000 / fps
  for (let t = from; t <= to; t += step) {
    env.frame(t)
    await flush()
  }
}

export function fakeVideo(): HTMLVideoElement {
  const video = document.createElement('video')
  Object.defineProperty(video, 'play', { value: vi.fn().mockResolvedValue(undefined) })
  return video
}

/** SYNTHETIC analysis whose skin colour carries a pulse at `bpm` (test fixture only). */
/** Deterministic pseudo-random number in [0, 1) for an integer key (mulberry32 step). */
function hashNoise(key: number): number {
  let x = (key + 0x6d2b79f5) | 0
  x = Math.imul(x ^ (x >>> 15), x | 1)
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296
}

/**
 * SYNTHETIC pulse with breathing: respiratory sinus arrhythmia (heart-rate
 * modulation of ±rsaBpm at the breathing rate) and respiratory amplitude
 * modulation. Software-test fixture only.
 */
export function breathingAnalysis(t: number, bpm = 72, breathsPerMin = 15, rsaBpm = 5, am = 0.15): FrameAnalysis {
  const s = t / 1000
  const fr = breathsPerMin / 60
  const phase = 2 * Math.PI * ((bpm / 60) * s - (rsaBpm / 60 / (2 * Math.PI * fr)) * Math.cos(2 * Math.PI * fr * s))
  const p = Math.sin(phase) * (1 + am * Math.sin(2 * Math.PI * fr * s))
  // Seeded white noise: periodic test noise can beat with the pulse and mimic breathing.
  const noise = (channel: number) => 0.03 * (hashNoise(Math.round(t * 10) * 7 + channel) - 0.5)
  const skin = (k: number) =>
    stats(140, {
      meanR: 180 * (1 - 0.006 * 0.33 * p) + k + noise(1),
      meanG: 130 * (1 - 0.006 * 0.77 * p) + k + noise(2),
      meanB: 110 * (1 - 0.006 * 0.53 * p) + k + noise(3),
    })
  return syntheticAnalysis({ roiStats: { forehead: skin(0), cheekLeft: skin(1), cheekRight: skin(-1) } }, t)
}

export function pulsingAnalysis(t: number, bpm = 72): FrameAnalysis {
  const p = Math.sin((2 * Math.PI * bpm * t) / 60_000)
  // Deterministic per-channel sensor noise: real channels never vary in lockstep.
  const noise = (channel: number) => 0.05 * Math.sin(t * (0.37 + channel * 0.11) + channel)
  const skin = (k: number) =>
    stats(140, {
      meanR: 180 * (1 - 0.006 * 0.33 * p) + k + noise(1),
      meanG: 130 * (1 - 0.006 * 0.77 * p) + k + noise(2),
      meanB: 110 * (1 - 0.006 * 0.53 * p) + k + noise(3),
    })
  return syntheticAnalysis({ roiStats: { forehead: skin(0), cheekLeft: skin(1), cheekRight: skin(-1) } }, t)
}
