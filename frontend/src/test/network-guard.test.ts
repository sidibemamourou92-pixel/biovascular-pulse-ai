import { describe, expect, it, vi } from 'vitest'

import { restrictFetchToSameOrigin } from '@/features/analysis/engine/networkGuard'

function fakeScope() {
  const original = vi.fn(async () => new Response('ok'))
  const scope = {
    fetch: original as unknown as typeof fetch,
    location: { href: 'https://app.example/assets/w.js', origin: 'https://app.example' },
  }
  restrictFetchToSameOrigin(scope)
  return { scope, original }
}

describe('vision worker network guard', () => {
  it('allows the self-hosted runtime and model', async () => {
    const { scope, original } = fakeScope()
    await scope.fetch('/vision/face_landmarker.task')
    await scope.fetch(new URL('https://app.example/vision/vision_wasm_internal.wasm'))
    await scope.fetch('blob:https://app.example/1234')
    expect(original).toHaveBeenCalledTimes(3)
  })

  it('blocks third-party requests such as the runtime usage logger', async () => {
    const { scope, original } = fakeScope()
    await expect(scope.fetch('https://odml.pa.googleapis.com/v1/log', { method: 'POST', body: 'x' })).rejects.toThrow(
      /Blocked request to https:\/\/odml\.pa\.googleapis\.com/,
    )
    await expect(scope.fetch(new Request('https://cdn.example.org/x.wasm'))).rejects.toThrow(TypeError)
    expect(original).not.toHaveBeenCalled()
  })
})
