/**
 * Face geometry from MediaPipe Face Landmarker output (478-point topology).
 *
 * Landmarks are passed as flat arrays. `xy` holds [x0, y0, x1, y1, …]
 * normalised to the frame; `z` (optional) holds depth with roughly the same
 * scale as x, as produced by the model.
 */
import type { FaceGeometry, HeadPose, Point, RoiName } from './types'

export const LANDMARK = {
  noseTip: 1,
  noseBridge: 168,
  foreheadTop: 10,
  chin: 152,
  /** Subject's right face edge (image left in an unmirrored frame). */
  faceEdgeRight: 234,
  faceEdgeLeft: 454,
  eyeOuterRight: 33,
  eyeOuterLeft: 263,
} as const

/**
 * Skin regions of interest. Forehead above the brows, and both cheeks below
 * the eyes and lateral to the nose — the regions most used in rPPG literature
 * because they are well perfused and rarely covered by hair or beard.
 * Each polygon is the convex hull of these landmarks.
 */
export const ROI_LANDMARKS: Record<RoiName, readonly number[]> = {
  forehead: [107, 66, 69, 109, 10, 338, 299, 296, 336, 9],
  cheekRight: [118, 119, 100, 126, 209, 49, 129, 203, 205, 50, 123, 187],
  cheekLeft: [347, 348, 329, 355, 429, 279, 358, 423, 425, 280, 352, 411],
}

export function landmarkAt(xy: ArrayLike<number>, index: number): Point {
  return { x: xy[index * 2], y: xy[index * 2 + 1] }
}

/** Andrew's monotone-chain convex hull (counter-clockwise, no duplicate end point). */
export function convexHull(points: readonly Point[]): Point[] {
  const pts = [...points].sort((a, b) => a.x - b.x || a.y - b.y)
  if (pts.length <= 2) return pts
  const cross = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
  const lower: Point[] = []
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop()
    lower.push(p)
  }
  const upper: Point[] = []
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i]
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop()
    upper.push(p)
  }
  upper.pop()
  lower.pop()
  return lower.concat(upper)
}

export function polygonArea(poly: readonly Point[]): number {
  let area = 0
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    area += (poly[j].x + poly[i].x) * (poly[j].y - poly[i].y)
  }
  return Math.abs(area) / 2
}

export function pointInPolygon(x: number, y: number, poly: readonly Point[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

export function roiPolygons(xy: ArrayLike<number>): Record<RoiName, Point[]> {
  const build = (indices: readonly number[]) => convexHull(indices.map((i) => landmarkAt(xy, i)))
  return {
    forehead: build(ROI_LANDMARKS.forehead),
    cheekLeft: build(ROI_LANDMARKS.cheekLeft),
    cheekRight: build(ROI_LANDMARKS.cheekRight),
  }
}

export function boundingBox(xy: ArrayLike<number>) {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (let i = 0; i < xy.length; i += 2) {
    const x = xy[i]
    const y = xy[i + 1]
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}

const toDeg = (rad: number) => (rad * 180) / Math.PI

/**
 * Approximate head pose from 3D landmarks. Pixel aspect ratio is restored
 * (x and z scale with frame width, y with frame height) before measuring angles.
 * `pitchOffsetDeg` compensates the forehead–chin slope of a neutral face.
 */
export const NEUTRAL_PITCH_OFFSET_DEG = 0

export function headPose(
  xy: ArrayLike<number>,
  z: ArrayLike<number> | null,
  frameWidth: number,
  frameHeight: number,
): HeadPose {
  const px = (i: number) => xy[i * 2] * frameWidth
  const py = (i: number) => xy[i * 2 + 1] * frameHeight
  const pz = (i: number) => (z ? z[i] * frameWidth : 0)

  const ex = px(LANDMARK.eyeOuterLeft) - px(LANDMARK.eyeOuterRight)
  const ey = py(LANDMARK.eyeOuterLeft) - py(LANDMARK.eyeOuterRight)
  const ez = pz(LANDMARK.eyeOuterLeft) - pz(LANDMARK.eyeOuterRight)
  const rollDeg = toDeg(Math.atan2(ey, ex))
  const yawDeg = toDeg(Math.atan2(ez, Math.hypot(ex, ey)))

  const vy = py(LANDMARK.chin) - py(LANDMARK.noseBridge)
  const vx = px(LANDMARK.chin) - px(LANDMARK.noseBridge)
  const vz = pz(LANDMARK.chin) - pz(LANDMARK.noseBridge)
  const pitchDeg = toDeg(Math.atan2(vz, Math.hypot(vx, vy))) - NEUTRAL_PITCH_OFFSET_DEG

  return { yawDeg, pitchDeg, rollDeg }
}

export function faceGeometry(
  xy: ArrayLike<number>,
  z: ArrayLike<number> | null,
  frameWidth: number,
  frameHeight: number,
): FaceGeometry {
  const bbox = boundingBox(xy)
  const right = landmarkAt(xy, LANDMARK.faceEdgeRight)
  const left = landmarkAt(xy, LANDMARK.faceEdgeLeft)
  const margin = 0.005
  return {
    bbox,
    center: { x: bbox.x + bbox.width / 2, y: bbox.y + bbox.height / 2 },
    faceWidth: Math.hypot(left.x - right.x, ((left.y - right.y) * frameHeight) / frameWidth),
    pose: headPose(xy, z, frameWidth, frameHeight),
    fullyVisible:
      bbox.x >= margin && bbox.y >= margin && bbox.x + bbox.width <= 1 - margin && bbox.y + bbox.height <= 1 - margin,
  }
}
