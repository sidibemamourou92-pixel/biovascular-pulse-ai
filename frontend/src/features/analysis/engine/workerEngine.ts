/**
 * Main-thread client for the face-tracking worker.
 *
 * Processing architecture: acquisition, face tracking and region statistics
 * always run on the device (`browser` mode). Later phases add pulse-signal
 * extraction, which can run in the browser or — when a workspace enables
 * `server` mode — on the backend using *derived colour traces only*. Raw video
 * frames never leave the device in either mode.
 */
import type { EngineInfo, FrameAnalysis, FromWorkerMessage, ToWorkerMessage } from '../types'

export interface VisionEngine {
  init(): Promise<EngineInfo>
  /** Called when the engine changes delegate after benchmarking. */
  onInfo?: (info: EngineInfo) => void
  /** Process one frame. Ownership of `bitmap` is transferred to the engine. */
  process(bitmap: ImageBitmap, timestampMs: number): Promise<FrameAnalysis>
  dispose(): void
}

export class EngineError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'EngineError'
  }
}

export interface WorkerEngineOptions {
  wasmBaseUrl?: string
  modelUrl?: string
  preferGpu?: boolean
}

export function createWorkerVisionEngine(options: WorkerEngineOptions = {}): VisionEngine {
  const origin = globalThis.location?.origin ?? ''
  const wasmBaseUrl = options.wasmBaseUrl ?? `${origin}/vision/wasm`
  const modelUrl = options.modelUrl ?? `${origin}/vision/face_landmarker.task`

  let worker: Worker | null = null
  let initPromise: Promise<EngineInfo> | null = null
  let nextId = 1
  const pending = new Map<number, { resolve: (a: FrameAnalysis) => void; reject: (e: Error) => void }>()

  const failAll = (error: Error) => {
    for (const { reject } of pending.values()) reject(error)
    pending.clear()
  }

  const engine: VisionEngine = {
    init() {
      if (initPromise) return initPromise
      initPromise = new Promise<EngineInfo>((resolve, reject) => {
        try {
          worker = new Worker(new URL('./vision.worker.ts', import.meta.url), { type: 'module', name: 'bvp-vision' })
        } catch (error) {
          reject(new EngineError(`Web Workers are unavailable: ${String(error)}`))
          return
        }
        worker.onmessage = (event: MessageEvent<FromWorkerMessage>) => {
          const message = event.data
          if (message.type === 'ready') resolve(message.info)
          else if (message.type === 'engine-info') engine.onInfo?.(message.info)
          else if (message.type === 'init-error') reject(new EngineError(message.message))
          else if (message.type === 'result') {
            pending.get(message.id)?.resolve(message.analysis)
            pending.delete(message.id)
          } else if (message.type === 'frame-error') {
            pending.get(message.id)?.reject(new EngineError(message.message))
            pending.delete(message.id)
          }
        }
        worker.onerror = (event) => {
          const error = new EngineError(event.message || 'The face-tracking worker crashed.')
          reject(error)
          failAll(error)
        }
        const message: ToWorkerMessage = { type: 'init', wasmBaseUrl, modelUrl, preferGpu: options.preferGpu ?? true }
        worker.postMessage(message)
      })
      return initPromise
    },

    process(bitmap, timestampMs) {
      if (!worker) {
        bitmap.close()
        return Promise.reject(new EngineError('Engine not initialised'))
      }
      const id = nextId++
      return new Promise<FrameAnalysis>((resolve, reject) => {
        pending.set(id, { resolve, reject })
        const message: ToWorkerMessage = { type: 'frame', id, bitmap, timestampMs }
        worker!.postMessage(message, [bitmap])
      })
    },

    dispose() {
      if (worker) {
        worker.postMessage({ type: 'close' } satisfies ToWorkerMessage)
        worker.terminate()
      }
      worker = null
      initPromise = null
      failAll(new EngineError('Engine disposed'))
    },
  }
  return engine
}
