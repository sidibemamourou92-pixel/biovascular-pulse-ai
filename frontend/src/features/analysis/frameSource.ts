/**
 * Frame scheduling for a live <video>. Uses requestVideoFrameCallback so the
 * callback fires once per *new camera frame* with its capture timestamp,
 * which is what camera-FPS monitoring and (later) signal sampling need. Falls
 * back to requestAnimationFrame where unsupported.
 */

export interface FrameTick {
  /** Capture (or presentation) time in the performance.now() time base, ms. */
  timestampMs: number
}

export interface FrameSource {
  start(onFrame: (tick: FrameTick) => void): void
  stop(): void
}

interface VideoFrameMetadataLike {
  captureTime?: number
  expectedDisplayTime?: number
}

type VideoWithRvfc = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: (now: number, metadata: VideoFrameMetadataLike) => void) => number
  cancelVideoFrameCallback?: (handle: number) => void
}

export function createVideoFrameSource(video: HTMLVideoElement): FrameSource {
  const v = video as VideoWithRvfc
  let handle: number | null = null
  let running = false
  let lastTime = -1

  return {
    start(onFrame) {
      running = true
      if (typeof v.requestVideoFrameCallback === 'function') {
        const loop = (now: number, metadata: VideoFrameMetadataLike) => {
          if (!running) return
          onFrame({ timestampMs: metadata.captureTime ?? now })
          handle = v.requestVideoFrameCallback!(loop)
        }
        handle = v.requestVideoFrameCallback(loop)
      } else {
        // Fallback: emit when the video's current time advances.
        const loop = (now: number) => {
          if (!running) return
          if (video.currentTime !== lastTime) {
            lastTime = video.currentTime
            onFrame({ timestampMs: now })
          }
          handle = requestAnimationFrame(loop)
        }
        handle = requestAnimationFrame(loop)
      }
    },
    stop() {
      running = false
      if (handle === null) return
      if (typeof v.cancelVideoFrameCallback === 'function') v.cancelVideoFrameCallback(handle)
      else cancelAnimationFrame(handle)
      handle = null
    },
  }
}

/** Events-per-second over a sliding window. */
export class RateMeter {
  private readonly times: number[] = []
  private readonly windowMs: number

  constructor(windowMs = 2000) {
    this.windowMs = windowMs
  }

  add(t: number): void {
    this.times.push(t)
    this.trim(t)
  }

  /** Rate in Hz, or null until at least two events span the window. */
  rate(now: number): number | null {
    this.trim(now)
    if (this.times.length < 2) return null
    const span = this.times[this.times.length - 1] - this.times[0]
    return span > 0 ? ((this.times.length - 1) * 1000) / span : null
  }

  reset(): void {
    this.times.length = 0
  }

  private trim(now: number): void {
    while (this.times.length && now - this.times[0] > this.windowMs) this.times.shift()
  }
}
