import { describe, expect, it } from 'vitest'

import {
  convexHull,
  faceGeometry,
  headPose,
  LANDMARK,
  pointInPolygon,
  polygonArea,
  ROI_LANDMARKS,
  roiPolygons,
} from '@/features/analysis/geometry'
import { combineStats, meanLuma, polygonPixelStats } from '@/features/analysis/pixelStats'

import { stats } from './analysisFakes'

const N = 478

function landmarks(fill: (i: number) => [number, number]): Float32Array {
  const xy = new Float32Array(N * 2)
  for (let i = 0; i < N; i++) {
    const [x, y] = fill(i)
    xy[i * 2] = x
    xy[i * 2 + 1] = y
  }
  return xy
}

describe('polygon helpers', () => {
  it('computes a convex hull without interior points', () => {
    const hull = convexHull([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
      { x: 0.5, y: 0.5 },
      { x: 0.5, y: 0 }, // collinear edge point is dropped
    ])
    expect(hull).toHaveLength(4)
    expect(polygonArea(hull)).toBeCloseTo(1)
  })

  it('tests points against a polygon', () => {
    const square = [
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 2, y: 2 },
      { x: 0, y: 2 },
    ]
    expect(pointInPolygon(1, 1, square)).toBe(true)
    expect(pointInPolygon(3, 1, square)).toBe(false)
  })

  it('defines symmetric cheek regions over valid landmark indices', () => {
    expect(ROI_LANDMARKS.cheekLeft).toHaveLength(ROI_LANDMARKS.cheekRight.length)
    for (const indices of Object.values(ROI_LANDMARKS)) {
      for (const i of indices) expect(i).toBeLessThan(N)
    }
  })

  it('builds non-degenerate region polygons from landmarks', () => {
    // Scatter landmarks deterministically so each region has spread.
    const xy = landmarks((i) => [0.3 + ((i * 37) % 100) / 250, 0.2 + ((i * 53) % 100) / 200])
    const rois = roiPolygons(xy)
    for (const poly of Object.values(rois)) {
      expect(poly.length).toBeGreaterThanOrEqual(3)
      expect(polygonArea(poly)).toBeGreaterThan(0)
    }
  })
})

describe('head pose', () => {
  const frontal = () => {
    const xy = landmarks(() => [0.5, 0.5])
    const set = (i: number, x: number, y: number) => {
      xy[i * 2] = x
      xy[i * 2 + 1] = y
    }
    set(LANDMARK.eyeOuterRight, 0.4, 0.4)
    set(LANDMARK.eyeOuterLeft, 0.6, 0.4)
    set(LANDMARK.noseBridge, 0.5, 0.42)
    set(LANDMARK.chin, 0.5, 0.7)
    set(LANDMARK.faceEdgeRight, 0.35, 0.45)
    set(LANDMARK.faceEdgeLeft, 0.65, 0.45)
    return xy
  }

  it('is near zero for a level, frontal face', () => {
    const pose = headPose(frontal(), new Float32Array(N), 640, 480)
    expect(Math.abs(pose.yawDeg)).toBeLessThan(0.5)
    expect(Math.abs(pose.rollDeg)).toBeLessThan(0.5)
    expect(Math.abs(pose.pitchDeg)).toBeLessThan(0.5)
  })

  it('detects roll from the eye line and yaw from eye depth', () => {
    const xy = frontal()
    xy[LANDMARK.eyeOuterLeft * 2 + 1] = 0.4 + (0.2 * 640) / 480 // 45° in pixel space
    expect(headPose(xy, null, 640, 480).rollDeg).toBeCloseTo(45, 0)

    const z = new Float32Array(N)
    z[LANDMARK.eyeOuterLeft] = 0.2 // left eye 0.2 frame-widths further away
    expect(headPose(frontal(), z, 640, 480).yawDeg).toBeCloseTo(45, 0)
  })

  it('flags faces that touch the frame edge as partially visible', () => {
    const xy = frontal()
    expect(faceGeometry(xy, null, 640, 480).fullyVisible).toBe(true)
    xy[0] = 0 // landmark 0 on the left border
    expect(faceGeometry(xy, null, 640, 480).fullyVisible).toBe(false)
  })
})

describe('pixel statistics', () => {
  function image(width: number, height: number, value: (x: number, y: number) => number) {
    const data = new Uint8ClampedArray(width * height * 4)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const o = (y * width + x) * 4
        data[o] = data[o + 1] = data[o + 2] = value(x, y)
        data[o + 3] = 255
      }
    }
    return data
  }

  it('averages exactly the pixels inside a polygon', () => {
    const data = image(10, 10, () => 100)
    const square = [
      { x: 2, y: 2 },
      { x: 8, y: 2 },
      { x: 8, y: 8 },
      { x: 2, y: 8 },
    ]
    const s = polygonPixelStats(data, 10, 10, square)
    expect(s.pixelCount).toBe(36)
    expect(s.meanLuma).toBeCloseTo(100)
    expect(s.clippedFraction).toBe(0)
  })

  it('reports clipped and dark fractions', () => {
    const data = image(10, 10, (x) => (x < 5 ? 255 : 10))
    const whole = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ]
    const s = polygonPixelStats(data, 10, 10, whole)
    expect(s.clippedFraction).toBeCloseTo(0.5)
    expect(s.darkFraction).toBeCloseTo(0.5)
    expect(meanLuma(data, 10, 10)).toBeCloseTo((255 + 10) / 2, 0)
  })

  it('handles empty and out-of-frame polygons', () => {
    const data = image(4, 4, () => 50)
    expect(polygonPixelStats(data, 4, 4, []).pixelCount).toBe(0)
    const outside = [
      { x: 10, y: 10 },
      { x: 12, y: 10 },
      { x: 12, y: 12 },
    ]
    expect(polygonPixelStats(data, 4, 4, outside).pixelCount).toBe(0)
  })

  it('weights combined statistics by pixel count', () => {
    const combined = combineStats([stats(100, { pixelCount: 300 }), stats(200, { pixelCount: 100 })])
    expect(combined.pixelCount).toBe(400)
    expect(combined.meanLuma).toBeCloseTo(125)
  })
})
