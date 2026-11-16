/**
 * Face-tracking and colour-sampling worker. Runs entirely on the user's device:
 *   - MediaPipe Face Landmarker (WASM, GPU delegate with CPU fallback)
 *   - skin-filtered colour statistics of the regions of interest on *every*
 *     frame, plus a background reference for illumination compensation
 * Landmark inference is the expensive step, so it runs only as often as the
 * device allows (see `inferenceDue`); colour is sampled on every camera frame
 * with the most recent landmarks, keeping the pulse signal at the full frame
 * rate. Frames arrive as transferred ImageBitmaps and are released immediately.
 * Nothing is stored and no network request is made apart from loading the
 * self-hosted runtime and model once; `restrictFetchToSameOrigin` blocks the
 * runtime's built-in usage logging to a third-party endpoint.
 */
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision'

import { faceGeometry, roiPolygons } from '../geometry'
import { backgroundRgb, combineStats, meanLuma, polygonPixelStats } from '../pixelStats'
import { restrictFetchToSameOrigin } from './networkGuard'
import {
  ROI_NAMES,
  type EngineInfo,
  type FaceGeometry,
  type FrameAnalysis,
  type FromWorkerMessage,
  type PixelStats,
  type Point,
  type RoiName,
  type ToWorkerMessage,
} from '../types'

// Minimal typing of the dedicated-worker scope (the app tsconfig uses the DOM lib).
const scope = self as unknown as {
  postMessage(message: unknown, transfer: Transferable[]): void
  onmessage: ((event: MessageEvent<ToWorkerMessage>) => void) | null
  close(): void
}

restrictFetchToSameOrigin(self as unknown as Parameters<typeof restrictFetchToSameOrigin>[0])

const RUNTIME = '@mediapipe/tasks-vision 1.1.1'
const MODEL = 'face_landmarker (float16, v1)'
const THUMB_W = 64
const THUMB_H = 48

let landmarker: FaceLandmarker | null = null
let delegate: EngineInfo['delegate'] = 'CPU'
let config: { wasmBaseUrl: string; modelUrl: string } | null = null
let initMs = 0

/*
 * Adaptive delegate selection. The GPU delegate is fastest on machines with
 * hardware acceleration, but on GPU-less devices (VMs, some laptops) WebGL is
 * emulated and the CPU (XNNPACK) delegate can be several times faster. After a
 * short warm-up we measure the GPU, trial the CPU if the GPU is slow, and keep
 * the faster one. This happens during the preview, never while recording.
 */
const WARMUP_FRAMES = 3
const BENCHMARK_FRAMES = 12
const SLOW_GPU_MS = 45
type Selection =
  | { stage: 'measuring-gpu'; seen: number; samples: number[] }
  | { stage: 'measuring-cpu'; seen: number; samples: number[]; gpu: FaceLandmarker; gpuMedian: number }
  | { stage: 'settled' }
let selection: Selection = { stage: 'settled' }

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

function info(): EngineInfo {
  return { delegate, runtime: RUNTIME, model: MODEL, initMs }
}

async function recordInference(ms: number) {
  if (selection.stage === 'settled' || !config) return
  selection.seen += 1
  if (selection.seen <= WARMUP_FRAMES) return
  selection.samples.push(ms)
  if (selection.samples.length < BENCHMARK_FRAMES) return

  const measured = median(selection.samples)
  if (selection.stage === 'measuring-gpu') {
    if (measured <= SLOW_GPU_MS) {
      selection = { stage: 'settled' }
      return
    }
    const gpu = landmarker!
    selection = { stage: 'settled' } // pause measuring while the CPU instance loads
    try {
      landmarker = await createLandmarker(config.wasmBaseUrl, config.modelUrl, 'CPU')
      delegate = 'CPU'
      selection = { stage: 'measuring-cpu', seen: 0, samples: [], gpu, gpuMedian: measured }
    } catch (error) {
      console.warn('[vision] CPU delegate trial failed', error)
      landmarker = gpu
    }
  } else {
    const { gpu, gpuMedian } = selection
    if (measured < gpuMedian * 0.8) {
      gpu.close()
    } else {
      landmarker?.close()
      landmarker = gpu
      delegate = 'GPU'
    }
    selection = { stage: 'settled' }
    post({ type: 'engine-info', info: info() })
  }
}
let canvas: OffscreenCanvas | null = null
let ctx: OffscreenCanvasRenderingContext2D | null = null
let thumb: OffscreenCanvas | null = null
let thumbCtx: OffscreenCanvasRenderingContext2D | null = null

function post(message: FromWorkerMessage, transfer: Transferable[] = []) {
  scope.postMessage(message, transfer)
}

let instanceCount = 0

async function createLandmarker(wasmBaseUrl: string, modelUrl: string, delegate: 'GPU' | 'CPU') {
  const fileset = await FilesetResolver.forVisionTasks(wasmBaseUrl, true)
  // The WASM loader registers its module factory once per evaluation and
  // dynamic imports are cached, so each additional instance in this worker
  // (used by delegate benchmarking) needs a distinct loader URL.
  instanceCount += 1
  if (instanceCount > 1) fileset.wasmLoaderPath = `${fileset.wasmLoaderPath}?instance=${instanceCount}`
  return FaceLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: modelUrl, delegate },
    runningMode: 'VIDEO',
    // Two faces so the UI can ask that only one person is in view.
    numFaces: 2,
    minFaceDetectionConfidence: 0.5,
    minFacePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
    outputFaceBlendshapes: false,
    outputFacialTransformationMatrixes: false,
  })
}

async function init(message: Extract<ToWorkerMessage, { type: 'init' }>) {
  const started = performance.now()
  config = { wasmBaseUrl: message.wasmBaseUrl, modelUrl: message.modelUrl }
  delegate = message.preferGpu && typeof OffscreenCanvas !== 'undefined' ? 'GPU' : 'CPU'
  try {
    try {
      landmarker = await createLandmarker(message.wasmBaseUrl, message.modelUrl, delegate)
    } catch (gpuError) {
      if (delegate !== 'GPU') throw gpuError
      delegate = 'CPU'
      landmarker = await createLandmarker(message.wasmBaseUrl, message.modelUrl, delegate)
    }
    initMs = performance.now() - started
    selection = delegate === 'GPU' ? { stage: 'measuring-gpu', seen: 0, samples: [] } : { stage: 'settled' }
    post({ type: 'ready', info: info() })
  } catch (error) {
    post({ type: 'init-error', message: error instanceof Error ? error.message : String(error) })
  }
}

function ensureCanvas(width: number, height: number) {
  if (!canvas || canvas.width !== width || canvas.height !== height) {
    canvas = new OffscreenCanvas(width, height)
    ctx = canvas.getContext('2d', { willReadFrequently: true })
  }
  if (!thumb) {
    thumb = new OffscreenCanvas(THUMB_W, THUMB_H)
    thumbCtx = thumb.getContext('2d', { willReadFrequently: true })
  }
}

/*
 * Inference scheduling. Landmark inference may use at most ~60 % of the time
 * (the rest is colour sampling and messaging), so on a device where inference
 * takes 25 ms it runs every other frame at 30 fps; with a fast GPU it runs on
 * every frame. Without a tracked face it runs on every frame to find one.
 */
const INFERENCE_DUTY = 0.6
let inferenceEma = 0
let lastInferenceAt = -Infinity

interface TrackedFace {
  faceCount: number
  landmarks: Float32Array
  geometry: FaceGeometry
  rois: Record<RoiName, Point[]>
}
let tracked: TrackedFace | null = null

function inferenceDue(timestampMs: number): boolean {
  if (!tracked || selection.stage !== 'settled') return true
  return timestampMs - lastInferenceAt >= inferenceEma / INFERENCE_DUTY
}

/*
 * Skin chromaticity reference, learned slowly from the cheeks (the regions
 * least likely to contain hair) so the set of accepted pixels stays stable.
 */
const CHROMA_SMOOTHING = 0.05
let skinChroma: { r: number; g: number } | null = null

function updateSkinChroma(stats: Record<RoiName, PixelStats>) {
  const cheeks = combineStats([stats.cheekLeft, stats.cheekRight])
  const sum = cheeks.meanR + cheeks.meanG + cheeks.meanB
  if (cheeks.pixelCount < 100 || sum <= 0) return
  const current = { r: cheeks.meanR / sum, g: cheeks.meanG / sum }
  skinChroma = skinChroma
    ? {
        r: skinChroma.r + CHROMA_SMOOTHING * (current.r - skinChroma.r),
        g: skinChroma.g + CHROMA_SMOOTHING * (current.g - skinChroma.g),
      }
    : current
}

function runInference(bitmap: ImageBitmap, timestampMs: number): number {
  const width = bitmap.width
  const height = bitmap.height
  const started = performance.now()
  const result = landmarker!.detectForVideo(bitmap, timestampMs)
  const inferenceMs = performance.now() - started
  inferenceEma = inferenceEma === 0 ? inferenceMs : inferenceEma + 0.2 * (inferenceMs - inferenceEma)
  lastInferenceAt = timestampMs

  const faces = result.faceLandmarks ?? []
  if (faces.length === 0) {
    tracked = null
    skinChroma = null // a different person may appear next
    return inferenceMs
  }
  const face = faces[0]
  const landmarks = new Float32Array(face.length * 2)
  const depth = new Float32Array(face.length)
  face.forEach((p, i) => {
    landmarks[i * 2] = p.x
    landmarks[i * 2 + 1] = p.y
    depth[i] = p.z
  })
  tracked = {
    faceCount: faces.length,
    landmarks,
    geometry: faceGeometry(landmarks, depth, width, height),
    rois: roiPolygons(landmarks),
  }
  return inferenceMs
}

function processFrame(message: Extract<ToWorkerMessage, { type: 'frame' }>) {
  const { bitmap, timestampMs, id } = message
  const started = performance.now()
  try {
    if (!landmarker) throw new Error('Face tracker is not initialised')
    const width = bitmap.width
    const height = bitmap.height

    const fresh = inferenceDue(timestampMs)
    const inferenceMs = fresh ? runInference(bitmap, timestampMs) : 0

    ensureCanvas(width, height)
    thumbCtx!.drawImage(bitmap, 0, 0, THUMB_W, THUMB_H)
    const thumbData = thumbCtx!.getImageData(0, 0, THUMB_W, THUMB_H).data
    const frameLuma = meanLuma(thumbData, THUMB_W, THUMB_H)

    let analysis: FrameAnalysis = {
      timestampMs,
      frameWidth: width,
      frameHeight: height,
      faceCount: 0,
      landmarks: null,
      geometry: null,
      rois: null,
      roiStats: null,
      frameLuma,
      backgroundRgb: backgroundRgb(thumbData, THUMB_W, THUMB_H, null),
      landmarksFresh: fresh,
      inferenceMs,
      processingMs: 0,
    }

    let transfer: Transferable[] = []
    if (tracked) {
      const { geometry, rois } = tracked
      const box = geometry.bbox
      analysis.backgroundRgb = backgroundRgb(thumbData, THUMB_W, THUMB_H, {
        x0: Math.floor((box.x - 0.05) * THUMB_W),
        y0: Math.floor((box.y - 0.05) * THUMB_H),
        x1: Math.ceil((box.x + box.width + 0.05) * THUMB_W),
        y1: Math.ceil((box.y + box.height + 0.05) * THUMB_H),
      })

      // Read only the face's bounding box (plus margin) from the frame.
      const bx = Math.max(0, Math.floor((box.x - 0.02) * width))
      const by = Math.max(0, Math.floor((box.y - 0.02) * height))
      const bw = Math.min(width, Math.ceil((box.x + box.width + 0.02) * width)) - bx
      const bh = Math.min(height, Math.ceil((box.y + box.height + 0.02) * height)) - by
      let roiStats: Record<RoiName, PixelStats> | null = null
      if (bw > 0 && bh > 0) {
        ctx!.drawImage(bitmap, bx, by, bw, bh, bx, by, bw, bh)
        const crop = ctx!.getImageData(bx, by, bw, bh)
        roiStats = {} as Record<RoiName, PixelStats>
        for (const name of ROI_NAMES) {
          const polygon = rois[name].map((p) => ({ x: p.x * width - bx, y: p.y * height - by }))
          roiStats[name] = polygonPixelStats(crop.data, bw, bh, polygon, { chroma: skinChroma })
        }
        updateSkinChroma(roiStats)
      }
      // Landmarks are copied so the tracked set stays valid after transfer.
      const landmarks = tracked.landmarks.slice()
      transfer = [landmarks.buffer]
      analysis = { ...analysis, faceCount: tracked.faceCount, landmarks, geometry, rois, roiStats }
    }

    analysis.processingMs = performance.now() - started
    post({ type: 'result', id, analysis }, transfer)
    if (fresh) void recordInference(inferenceMs)
  } catch (error) {
    post({ type: 'frame-error', id, message: error instanceof Error ? error.message : String(error) })
  } finally {
    bitmap.close()
  }
}

scope.onmessage = (event: MessageEvent<ToWorkerMessage>) => {
  const message = event.data
  switch (message.type) {
    case 'init':
      void init(message)
      break
    case 'frame':
      processFrame(message)
      break
    case 'close':
      if (selection.stage === 'measuring-cpu') selection.gpu.close()
      landmarker?.close()
      landmarker = null
      scope.close()
      break
  }
}
