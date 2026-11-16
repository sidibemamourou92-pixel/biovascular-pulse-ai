import { describe, expect, it, vi } from 'vitest'

import { CameraError, listCameras, mapCameraError, openCamera } from '@/features/analysis/camera'

const domError = (name: string) => Object.assign(new Error(name), { name })

function fakeStream() {
  const track = {
    stop: vi.fn(),
    label: 'Integrated Camera',
    getSettings: () => ({ width: 640, height: 480, frameRate: 30, deviceId: 'cam-1' }),
  }
  return { stream: { getVideoTracks: () => [track], getTracks: () => [track] } as unknown as MediaStream, track }
}

describe('camera errors', () => {
  it.each([
    ['NotAllowedError', 'permission-denied'],
    ['SecurityError', 'permission-denied'],
    ['NotFoundError', 'no-camera'],
    ['OverconstrainedError', 'no-camera'],
    ['NotReadableError', 'camera-in-use'],
    ['AbortError', 'camera-in-use'],
    ['NotSupportedError', 'unsupported'],
    ['WeirdError', 'unknown'],
  ])('%s → %s', (name, code) => {
    expect(mapCameraError(domError(name)).code).toBe(code)
  })
})

describe('openCamera', () => {
  it('requires a secure context and getUserMedia', async () => {
    await expect(openCamera(undefined, { getUserMedia: vi.fn(), enumerateDevices: vi.fn() }, false)).rejects.toMatchObject({
      code: 'insecure-context',
    })
    await expect(openCamera(undefined, undefined, true)).rejects.toMatchObject({ code: 'unsupported' })
  })

  it('maps a denied prompt to permission-denied', async () => {
    const devices = { getUserMedia: vi.fn().mockRejectedValue(domError('NotAllowedError')), enumerateDevices: vi.fn() }
    await expect(openCamera(undefined, devices, true, async () => 'prompt')).rejects.toMatchObject({
      code: 'permission-denied',
    })
  })

  it('reports a denied permission even when the browser uses another error name', async () => {
    const devices = { getUserMedia: vi.fn().mockRejectedValue(domError('NotSupportedError')), enumerateDevices: vi.fn() }
    await expect(openCamera(undefined, devices, true, async () => 'denied')).rejects.toMatchObject({
      code: 'permission-denied',
    })
    await expect(openCamera(undefined, devices, true, async () => 'prompt')).rejects.toMatchObject({ code: 'unsupported' })
  })

  it('retries with default constraints when the preferred format is rejected', async () => {
    const { stream } = fakeStream()
    const getUserMedia = vi.fn().mockRejectedValueOnce(domError('OverconstrainedError')).mockResolvedValueOnce(stream)
    const handle = await openCamera(undefined, { getUserMedia, enumerateDevices: vi.fn() }, true)
    expect(getUserMedia).toHaveBeenLastCalledWith({ audio: false, video: true })
    expect(handle.settings).toEqual({ width: 640, height: 480, frameRate: 30, deviceId: 'cam-1' })
    expect(handle.label).toBe('Integrated Camera')
  })

  it('never requests audio and stops every track on stop()', async () => {
    const { stream, track } = fakeStream()
    const getUserMedia = vi.fn().mockResolvedValue(stream)
    const handle = await openCamera('cam-1', { getUserMedia, enumerateDevices: vi.fn() }, true)
    expect(getUserMedia.mock.calls[0][0]).toMatchObject({ audio: false, video: { deviceId: { exact: 'cam-1' } } })
    handle.stop()
    expect(track.stop).toHaveBeenCalled()
  })

  it('lists only video inputs, with fallback labels', async () => {
    const enumerateDevices = vi.fn().mockResolvedValue([
      { kind: 'audioinput', deviceId: 'mic', label: 'Mic' },
      { kind: 'videoinput', deviceId: 'a', label: '' },
      { kind: 'videoinput', deviceId: 'b', label: 'USB Camera' },
    ])
    expect(await listCameras({ getUserMedia: vi.fn(), enumerateDevices })).toEqual([
      { deviceId: 'a', label: 'Camera 1' },
      { deviceId: 'b', label: 'USB Camera' },
    ])
  })

  it('keeps CameraError instances unchanged', () => {
    const original = new CameraError('camera-lost')
    expect(mapCameraError(original)).toBe(original)
  })
})
