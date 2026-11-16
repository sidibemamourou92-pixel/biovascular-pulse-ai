/**
 * Types shared by the main thread and the vision worker.
 *
 * Coordinates are normalised to the *unmirrored* camera frame: x and y in
 * [0, 1] relative to frame width and height. The preview mirrors the image
 * with CSS only, so nothing here depends on the display orientation.
 */

export interface Point {
  x: number
  y: number
}

/** Skin regions of interest, named from the subject's perspective. */
export type RoiName = 'forehead' | 'cheekLeft' | 'cheekRight'
export const ROI_NAMES: readonly RoiName[] = ['forehead', 'cheekLeft', 'cheekRight']

export interface PixelStats {
  /** Skin pixels kept by the filter (colour means are over these). */
  pixelCount: number
  /** All pixels inside the region. */
  totalCount: number
  meanR: number
  meanG: number
  meanB: number
  /** Rec. 601 luma, 0–255. */
  meanLuma: number
  /** Fraction of all region pixels with luma >= 250 (sensor clipping). */
  clippedFraction: number
  /** Fraction of all region pixels with luma <= 25. */
  darkFraction: number
}

export interface HeadPose {
  /** Rotation about the vertical axis, degrees (0 = facing the camera). */
  yawDeg: number
  /** Rotation about the horizontal axis, degrees (approximate). */
  pitchDeg: number
  /** In-plane tilt, degrees. */
  rollDeg: number
}

export interface FaceGeometry {
  bbox: { x: number; y: number; width: number; height: number }
  center: Point
  /** Face width as a fraction of frame width. */
  faceWidth: number
  pose: HeadPose
  /** False when part of the face lies outside the frame. */
  fullyVisible: boolean
}

export interface FrameAnalysis {
  timestampMs: number
  frameWidth: number
  frameHeight: number
  /** Number of faces detected (the tracker is configured for up to two). */
  faceCount: number
  /** First face's 478 landmarks as [x0, y0, x1, y1, …], normalised. */
  landmarks: Float32Array | null
  geometry: FaceGeometry | null
  rois: Record<RoiName, Point[]> | null
  roiStats: Record<RoiName, PixelStats> | null
  /** Mean luma of the whole frame (0–255), used to detect backlighting. */
  frameLuma: number
  /** Mean RGB outside the face: the illumination reference. */
  backgroundRgb: [number, number, number]
  /**
   * True when landmarks were inferred on this frame. Otherwise the regions are
   * those of the most recent inference (colour is still sampled every frame).
   */
  landmarksFresh: boolean
  inferenceMs: number
  processingMs: number
}

export interface EngineInfo {
  delegate: 'GPU' | 'CPU'
  runtime: string
  model: string
  initMs: number
}

// ------------------------------------------------------- worker protocol

export interface InitMessage {
  type: 'init'
  wasmBaseUrl: string
  modelUrl: string
  preferGpu: boolean
}
export interface FrameMessage {
  type: 'frame'
  id: number
  bitmap: ImageBitmap
  timestampMs: number
}
export interface CloseMessage {
  type: 'close'
}
export type ToWorkerMessage = InitMessage | FrameMessage | CloseMessage

export type FromWorkerMessage =
  | { type: 'ready'; info: EngineInfo }
  /** Sent when adaptive delegate selection settles on a different delegate. */
  | { type: 'engine-info'; info: EngineInfo }
  | { type: 'init-error'; message: string }
  | { type: 'result'; id: number; analysis: FrameAnalysis }
  | { type: 'frame-error'; id: number; message: string }
