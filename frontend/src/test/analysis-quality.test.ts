import { describe, expect, it } from 'vitest'

import { AcquisitionRecorder } from '@/features/analysis/acquisition'
import {
  assessFrameRate,
  assessLighting,
  assessMotion,
  assessPosition,
  evaluateReadiness,
  LiveQualityTracker,
  StatusDebouncer,
  type Assessment,
  type MotionSample,
} from '@/features/analysis/quality'
import type { FaceGeometry } from '@/features/analysis/types'

import { noFace, stats, syntheticAnalysis } from './analysisFakes'

const geometry = (overrides: Partial<FaceGeometry> = {}): FaceGeometry => ({
  ...syntheticAnalysis().geometry!,
  ...overrides,
})

describe('face position', () => {
  it.each([
    ['no-face', { faceCount: 0, geometry: null }],
    ['multiple-faces', { faceCount: 2, geometry: geometry() }],
    ['partial', { faceCount: 1, geometry: geometry({ fullyVisible: false }) }],
    ['too-far', { faceCount: 1, geometry: geometry({ faceWidth: 0.12 }) }],
    ['too-close', { faceCount: 1, geometry: geometry({ faceWidth: 0.7 }) }],
    ['off-center', { faceCount: 1, geometry: geometry({ center: { x: 0.8, y: 0.45 } }) }],
    ['turned', { faceCount: 1, geometry: geometry({ pose: { yawDeg: 35, pitchDeg: 0, rollDeg: 0 } }) }],
    ['good', { faceCount: 1, geometry: geometry() }],
  ] as const)('%s', (status, input) => {
    expect(assessPosition(input).status).toBe(status)
  })
})

describe('lighting', () => {
  const roi = (forehead: number, left = forehead, right = forehead, extra = {}) => ({
    forehead: stats(forehead, extra),
    cheekLeft: stats(left, extra),
    cheekRight: stats(right, extra),
  })

  it.each([
    ['too-dark', roi(40), 40, 'poor'],
    ['too-bright', roi(230), 200, 'poor'],
    ['too-bright', roi(180, 180, 180, { clippedFraction: 0.12 }), 150, 'poor'],
    ['backlit', roi(110), 190, 'fair'],
    ['uneven', roi(140, 150, 90), 120, 'fair'],
    ['dim', roi(70), 60, 'fair'],
    ['glare', roi(160, 160, 160, { clippedFraction: 0.04 }), 140, 'fair'],
    ['good', roi(140), 120, 'good'],
  ] as const)('%s', (status, roiStats, frameLuma, level) => {
    const result = assessLighting({ roiStats, frameLuma })
    expect(result.status).toBe(status)
    expect(result.level).toBe(level)
  })

  it('is unknown without a face or with too few skin pixels', () => {
    expect(assessLighting({ roiStats: null, frameLuma: 100 }).status).toBe('unknown')
    const tiny = { forehead: stats(140, { pixelCount: 50 }), cheekLeft: stats(140, { pixelCount: 50 }), cheekRight: stats(140, { pixelCount: 50 }) }
    expect(assessLighting({ roiStats: tiny, frameLuma: 100 }).status).toBe('unknown')
  })
})

describe('movement', () => {
  const samples = (offset: (i: number) => number, n = 30): MotionSample[] =>
    Array.from({ length: n }, (_, i) => ({ t: i * 33, cx: 320 + offset(i), cy: 220, width: 180 }))

  it('needs a few samples before judging', () => {
    expect(assessMotion(samples(() => 0, 2), 66).status).toBe('unknown')
  })

  it('treats detector jitter as stable', () => {
    expect(assessMotion(samples((i) => (i % 2 ? 0.5 : -0.5)), 990).status).toBe('stable')
  })

  it('detects head movement', () => {
    expect(assessMotion(samples((i) => 30 * Math.sin(i / 3)), 990).status).toBe('moving')
    expect(assessMotion(samples((i) => 4 * Math.sin(i / 3)), 990).status).toBe('slight')
  })

  it('ignores samples older than the window', () => {
    const old = samples((i) => 40 * Math.sin(i))
    const recent = Array.from({ length: 10 }, (_, i) => ({ t: 5000 + i * 33, cx: 320, cy: 220, width: 180 }))
    expect(assessMotion([...old, ...recent], 5300).status).toBe('stable')
  })
})

describe('frame rate', () => {
  it.each([
    [null, null, 'unknown'],
    [10, 10, 'low'],
    [30, 9, 'limited'],
    [20, 20, 'fair'],
    [30, 25, 'good'],
  ] as const)('camera %s fps, analysis %s fps → %s', (camera, analysis, status) => {
    expect(assessFrameRate(camera, analysis).status).toBe(status)
  })
})

describe('readiness', () => {
  const good = <S extends string>(status: S): Assessment<S> => ({ status, level: 'good', score: 1, message: status })

  it('is ready only when every check passes', () => {
    const all = {
      position: good('good' as const),
      lighting: good('good' as const),
      motion: good('stable' as const),
      frameRate: good('good' as const),
    }
    expect(evaluateReadiness(all)).toMatchObject({ ready: true, blockers: [] })
    const dark = { ...all, lighting: { status: 'too-dark' as const, level: 'poor' as const, score: 0, message: 'Too dark' } }
    expect(evaluateReadiness(dark)).toMatchObject({ ready: false, blockers: ['lighting'], guidance: 'Too dark' })
  })

  it('asks to fix position before anything else', () => {
    const result = evaluateReadiness({
      position: { status: 'no-face', level: 'poor', score: 0, message: 'No face' },
      lighting: { status: 'too-dark', level: 'poor', score: 0, message: 'Too dark' },
      motion: { status: 'unknown', level: 'unknown', score: null, message: '' },
      frameRate: good('good' as const),
    })
    expect(result.guidance).toBe('No face')
    expect(result.blockers).toEqual(['position', 'lighting', 'motion'])
  })
})

describe('debouncing and tracking', () => {
  const a = (status: string): Assessment => ({ status, level: 'good', score: 1, message: status })

  it('leaves the unknown placeholder immediately', () => {
    const d = new StatusDebouncer(300)
    d.update({ status: 'unknown', level: 'unknown', score: null, message: '' }, 0)
    expect(d.update(a('stable'), 10).status).toBe('stable')
  })

  it('ignores flicker shorter than the hold time', () => {
    const d = new StatusDebouncer(300)
    expect(d.update(a('good'), 0).status).toBe('good')
    expect(d.update(a('dim'), 100).status).toBe('good')
    expect(d.update(a('good'), 200).status).toBe('good')
    expect(d.update(a('dim'), 300).status).toBe('good')
    expect(d.update(a('dim'), 650).status).toBe('dim')
  })

  it('judges analysis speed only while a face is tracked', () => {
    const tracker = new LiveQualityTracker()
    const output = tracker.update(noFace(0), 30, 8)
    expect(output.raw.frameRate.status).toBe('good')
    expect(tracker.update(syntheticAnalysis({}, 33), 30, 8).raw.frameRate.status).toBe('limited')
  })

  it('becomes ready after a short steady stream of good frames', () => {
    const tracker = new LiveQualityTracker()
    let last
    for (let t = 0; t <= 400; t += 33) last = tracker.update(syntheticAnalysis({}, t), 30, 30)
    expect(last!.readiness.ready).toBe(true)
  })
})

describe('acquisition recorder', () => {
  function record(validFraction: number, options: { fps?: number; durationMs?: number; reason?: 'completed' | 'stopped' } = {}) {
    const { fps = 30, durationMs = 30_000, reason = 'completed' } = options
    const recorder = new AcquisitionRecorder(30_000, 0)
    const n = Math.round((durationMs / 1000) * fps)
    for (let i = 0; i <= n; i++) {
      const t = (i * 1000) / fps
      recorder.addCameraFrame(t)
      const ok = i < Math.round(validFraction * (n + 1))
      recorder.addSample({ t, faceDetected: true, positionOk: true, lightingOk: ok, motionOk: true })
    }
    return recorder.finish(durationMs, reason)
  }

  it('rates a clean, complete session as suitable', () => {
    const summary = record(1)
    expect(summary.verdict).toBe('suitable')
    expect(summary.ratios.valid).toBe(1)
    expect(summary.meanCameraFps).toBeCloseTo(30, 0)
    expect(summary.frameIntervalJitterMs).toBeCloseTo(0, 3)
    expect(summary.reasons).toEqual([])
  })

  it('grades partial validity as marginal or unsuitable with reasons', () => {
    expect(record(0.7).verdict).toBe('marginal')
    const poor = record(0.4)
    expect(poor.verdict).toBe('unsuitable')
    expect(poor.reasons.join(' ')).toMatch(/Lighting was insufficient in 60% of frames/)
  })

  it('never rates an incomplete or low-frame-rate session as suitable', () => {
    const stopped = record(1, { durationMs: 10_000, reason: 'stopped' })
    expect(stopped.verdict).toBe('unsuitable')
    expect(stopped.reasons[0]).toMatch(/stopped before the target duration/)
    const slow = record(1, { fps: 10 })
    expect(slow.verdict).toBe('unsuitable')
    expect(slow.reasons.join(' ')).toMatch(/frame rate was too low/)
  })

  it('tracks how long the face has been missing', () => {
    const recorder = new AcquisitionRecorder(30_000, 0)
    recorder.addSample({ t: 1000, faceDetected: true, positionOk: true, lightingOk: true, motionOk: true })
    recorder.addSample({ t: 2000, faceDetected: false, positionOk: false, lightingOk: false, motionOk: false })
    expect(recorder.faceLostFor(4000)).toBe(3000)
  })
})
