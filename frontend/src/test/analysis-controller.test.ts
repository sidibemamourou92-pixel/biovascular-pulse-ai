/** Capture state machine with fake camera, frames and engine (synthetic data only). */
import { afterEach, describe, expect, it } from 'vitest'

import { CameraError } from '@/features/analysis/camera'
import { CaptureController } from '@/features/analysis/controller'
import { EngineError } from '@/features/analysis/engine/workerEngine'

import { createFakeEnv, fakeVideo, flush, noFace, pulsingAnalysis, runFrames, syntheticAnalysis } from './analysisFakes'

let controller: CaptureController | null = null
afterEach(() => controller?.dispose())

async function startPreview(env = createFakeEnv()) {
  controller = new CaptureController(env.deps)
  await controller.start(fakeVideo())
  return { env, controller }
}

describe('CaptureController', () => {
  it('starts the camera and engine, then previews', async () => {
    const { controller } = await startPreview()
    const s = controller.getSnapshot()
    expect(s.phase).toBe('preview')
    expect(s.camera).toMatchObject({ width: 640, height: 480, label: 'Fake camera' })
    expect(s.engine?.delegate).toBe('CPU')
  })

  it('reports camera errors', async () => {
    const env = createFakeEnv({ openCamera: () => Promise.reject(new CameraError('permission-denied', 'denied')) })
    controller = new CaptureController(env.deps)
    await controller.start(fakeVideo())
    expect(controller.getSnapshot()).toMatchObject({ phase: 'error', error: { code: 'permission-denied' } })
  })

  it('reports engine failures and releases the camera', async () => {
    const env = createFakeEnv({ engineInit: () => Promise.reject(new EngineError('no wasm')) })
    controller = new CaptureController(env.deps)
    await controller.start(fakeVideo())
    expect(controller.getSnapshot()).toMatchObject({ phase: 'error', error: { code: 'engine-failed', message: 'no wasm' } })
    expect(env.camera.stop).toHaveBeenCalled()
  })

  it('refuses to record until conditions are ready', async () => {
    const { env, controller } = await startPreview()
    env.setAnalysis((t) => noFace(t))
    await runFrames(env, 0, 1000)
    expect(controller.getSnapshot().live?.readiness.ready).toBe(false)
    expect(controller.startRecording()).toBe(false)
    expect(controller.getSnapshot().phase).toBe('preview')
  })

  it('records for the target duration and produces a summary', async () => {
    const { env, controller } = await startPreview()
    await runFrames(env, 0, 1000)
    expect(controller.getSnapshot().live?.readiness.ready).toBe(true)
    controller.setTargetDuration(2000)
    expect(controller.startRecording()).toBe(true)
    expect(controller.getSnapshot().phase).toBe('recording')
    await runFrames(env, 1033, 3200)
    const s = controller.getSnapshot()
    expect(s.phase).toBe('finished')
    expect(s.summary).toMatchObject({ stopReason: 'completed', completed: true, verdict: 'suitable' })
    expect(s.summary!.ratios.valid).toBe(1)
  })

  it('stops when the face is lost for five seconds', async () => {
    const { env, controller } = await startPreview()
    await runFrames(env, 0, 1000)
    controller.startRecording()
    env.setAnalysis((t) => noFace(t))
    await runFrames(env, 1033, 6200, 10)
    expect(controller.getSnapshot().summary).toMatchObject({ stopReason: 'face-lost', verdict: 'unsuitable' })
  })

  it('interrupts the recording when the page is hidden', async () => {
    const { env, controller } = await startPreview()
    await runFrames(env, 0, 1000)
    controller.startRecording()
    await runFrames(env, 1033, 1500)
    env.setHidden(true)
    expect(controller.getSnapshot().summary?.stopReason).toBe('interrupted')
  })

  it('handles the camera being disconnected', async () => {
    const { env, controller } = await startPreview()
    await runFrames(env, 0, 1000)
    controller.startRecording()
    env.camera.track.dispatchEvent(new Event('ended'))
    const s = controller.getSnapshot()
    expect(s).toMatchObject({ phase: 'error', error: { code: 'camera-lost' } })
    expect(s.summary?.stopReason).toBe('camera-lost')
  })

  it('turns the camera off and ignores frames afterwards', async () => {
    const { env, controller } = await startPreview()
    await runFrames(env, 0, 300)
    const calls = env.engine.process.mock.calls.length
    controller.stopCamera()
    expect(controller.getSnapshot().phase).toBe('idle')
    expect(env.camera.stop).toHaveBeenCalled()
    env.frame(400)
    await flush()
    expect(env.engine.process.mock.calls.length).toBe(calls)
  })

  it('releases a camera that resolves after the session was stopped', async () => {
    let resolveCamera: (value: unknown) => void = () => {}
    const env = createFakeEnv({ openCamera: () => new Promise((r) => (resolveCamera = r)) as never })
    controller = new CaptureController(env.deps)
    const starting = controller.start(fakeVideo())
    controller.stopCamera()
    resolveCamera(env.camera)
    await starting
    expect(env.camera.stop).toHaveBeenCalled()
    expect(controller.getSnapshot().phase).toBe('idle')
  })

  it('queues at most two frames to the worker and drops the rest while it is busy', async () => {
    const { env } = await startPreview()
    const releases: (() => void)[] = []
    const hold = (_b: ImageBitmap, t: number) =>
      new Promise<ReturnType<typeof syntheticAnalysis>>((r) => releases.push(() => r(syntheticAnalysis({}, t))))
    env.engine.process.mockImplementationOnce(hold).mockImplementationOnce(hold)
    env.frame(0)
    env.frame(33)
    await flush()
    env.frame(66) // dropped: two frames already in flight
    await flush()
    expect(env.engine.process).toHaveBeenCalledTimes(2)
    releases.forEach((release) => release())
    await flush()
    env.frame(100)
    await flush()
    expect(env.engine.process).toHaveBeenCalledTimes(3)
  })


  it('collects signal before showing a live waveform, then extracts it', async () => {
    const { env, controller } = await startPreview()
    env.setAnalysis((t) => pulsingAnalysis(t))
    await runFrames(env, 0, 3000)
    controller.setAlgorithm('POS')
    expect(controller.getSnapshot().signal).toMatchObject({ status: 'collecting', algorithm: 'POS' })
    await runFrames(env, 3033, 7000)
    controller.setAlgorithm('CHROM')
    const signal = controller.getSnapshot().signal!
    expect(signal.status).toBe('ready')
    expect(signal.algorithm).toBe('CHROM')
    expect(signal.values.length).toBeGreaterThan(100)
    expect(Math.max(...signal.t)).toBeLessThanOrEqual(0)
    expect(Math.min(...signal.t)).toBeGreaterThanOrEqual(-10)
  })

  it('extracts every algorithm from a finished recording', async () => {
    const { env, controller } = await startPreview()
    env.setAnalysis((t) => pulsingAnalysis(t))
    await runFrames(env, 0, 1000)
    controller.setTargetDuration(6000)
    controller.startRecording()
    await runFrames(env, 1033, 7200)
    await flush()
    const recording = controller.getSnapshot().recordingSignal!
    expect(recording.status).toBe('ready')
    expect(Object.keys(recording.result!.results).sort()).toEqual(['CHROM', 'GREEN', 'ICA', 'POS'])
    expect(recording.samples.length).toBeGreaterThan(150)
  })
})
