/**
 * Camera acquisition: permission state, device enumeration and opening a
 * stream with typed, user-explainable errors. Video is only ever attached to a
 * local <video> element; it is never recorded or transmitted.
 */

export type CameraErrorCode =
  | 'unsupported'
  | 'insecure-context'
  | 'permission-denied'
  | 'no-camera'
  | 'camera-in-use'
  | 'camera-lost'
  | 'unknown'

export class CameraError extends Error {
  readonly code: CameraErrorCode

  constructor(code: CameraErrorCode, message?: string) {
    super(message ?? code)
    this.name = 'CameraError'
    this.code = code
  }
}

export type CameraPermission = 'granted' | 'denied' | 'prompt' | 'unknown'

export interface CameraDevice {
  deviceId: string
  label: string
}

export interface CameraSettings {
  width: number
  height: number
  frameRate: number | null
  deviceId: string
}

export interface CameraHandle {
  stream: MediaStream
  track: MediaStreamTrack
  settings: CameraSettings
  label: string
  stop(): void
}

/**
 * Requested capture format. rPPG does not benefit from high resolution: a
 * 640×480 face region is ample, and smaller frames keep per-frame processing
 * fast enough to sample every frame. 30 fps is requested; ≥ 15 is required.
 */
export const VIDEO_CONSTRAINTS: MediaTrackConstraints = {
  width: { ideal: 640 },
  height: { ideal: 480 },
  frameRate: { ideal: 30, max: 30 },
  facingMode: 'user',
}

type MediaDevicesLike = Pick<MediaDevices, 'getUserMedia' | 'enumerateDevices'>

function mediaDevices(): MediaDevicesLike | undefined {
  return typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined
}

export function mapCameraError(error: unknown): CameraError {
  if (error instanceof CameraError) return error
  const name = (error as { name?: string } | null)?.name
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return new CameraError('permission-denied', 'Camera access was denied.')
    case 'NotFoundError':
    case 'DevicesNotFoundError':
    case 'OverconstrainedError':
      return new CameraError('no-camera', 'No suitable camera was found.')
    case 'NotSupportedError':
      // e.g. an embedding iframe without allow="camera", or no permission UI.
      return new CameraError('unsupported', 'Camera access is not available in this browser context.')
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return new CameraError('camera-in-use', 'The camera could not be started. It may be in use by another application.')
    default:
      return new CameraError('unknown', error instanceof Error ? error.message : 'The camera could not be started.')
  }
}

export async function queryCameraPermission(): Promise<CameraPermission> {
  try {
    const status = await navigator.permissions.query({ name: 'camera' as PermissionName })
    return status.state as CameraPermission
  } catch {
    // Not every browser exposes the camera permission (e.g. older Firefox/Safari).
    return 'unknown'
  }
}

export async function listCameras(devices: MediaDevicesLike | undefined = mediaDevices()): Promise<CameraDevice[]> {
  if (!devices?.enumerateDevices) return []
  const all = await devices.enumerateDevices()
  return all
    .filter((d) => d.kind === 'videoinput')
    .map((d, i) => ({ deviceId: d.deviceId, label: d.label || `Camera ${i + 1}` }))
}

export async function openCamera(
  deviceId?: string,
  devices: MediaDevicesLike | undefined = mediaDevices(),
  secureContext: boolean = typeof window === 'undefined' ? true : window.isSecureContext,
  permission: () => Promise<CameraPermission> = queryCameraPermission,
): Promise<CameraHandle> {
  // Browsers report a blocked camera inconsistently (NotAllowedError,
  // NotSupportedError, SecurityError…). If the permission is denied, that is
  // the cause the person needs to fix, whatever the error name.
  const explain = async (error: unknown): Promise<CameraError> => {
    const mapped = mapCameraError(error)
    if (mapped.code === 'permission-denied') return mapped
    return (await permission().catch(() => 'unknown')) === 'denied'
      ? new CameraError('permission-denied', 'Camera access was denied.')
      : mapped
  }

  if (!secureContext) {
    throw new CameraError('insecure-context', 'Camera access requires a secure (HTTPS) connection.')
  }
  if (!devices?.getUserMedia) {
    throw new CameraError('unsupported', 'This browser does not support camera access.')
  }

  const preferred: MediaStreamConstraints = {
    audio: false,
    video: deviceId ? { ...VIDEO_CONSTRAINTS, facingMode: undefined, deviceId: { exact: deviceId } } : VIDEO_CONSTRAINTS,
  }
  let stream: MediaStream
  try {
    stream = await devices.getUserMedia(preferred)
  } catch (error) {
    // Some cameras reject the preferred format; retry with defaults unless the
    // failure is about permission or an explicitly chosen device.
    const name = (error as { name?: string } | null)?.name
    if (name !== 'OverconstrainedError' || deviceId) throw await explain(error)
    try {
      stream = await devices.getUserMedia({ audio: false, video: true })
    } catch (retryError) {
      throw await explain(retryError)
    }
  }

  const track = stream.getVideoTracks()[0]
  if (!track) {
    stream.getTracks().forEach((t) => t.stop())
    throw new CameraError('no-camera', 'The camera did not provide a video track.')
  }
  const s = track.getSettings()
  return {
    stream,
    track,
    label: track.label || 'Camera',
    settings: {
      width: s.width ?? 640,
      height: s.height ?? 480,
      frameRate: s.frameRate ?? null,
      deviceId: s.deviceId ?? deviceId ?? '',
    },
    stop() {
      stream.getTracks().forEach((t) => t.stop())
    },
  }
}
