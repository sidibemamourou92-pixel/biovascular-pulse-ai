import '@testing-library/jest-dom/vitest'

import { cleanup, configure } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

import { setCurrentLocale } from '@/i18n/core'
import { setAccessToken } from '@/lib/api'

// The first render of a lazily loaded page also compiles its translation catalogue; give it time.
configure({ asyncUtilTimeout: 30_000 })

afterEach(() => {
  cleanup()
  setAccessToken(null)
  vi.unstubAllGlobals()
  // Each test starts in English, whatever language a previous test switched to.
  try {
    localStorage.removeItem('bvp.locale')
  } catch {
    // ignore
  }
  setCurrentLocale('en')
  document.documentElement.lang = 'en'
  document.documentElement.dir = 'ltr'
})

// jsdom does not implement canvas rendering or media playback.
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext
HTMLMediaElement.prototype.play = () => Promise.resolve()

// jsdom does not implement layout/scrolling APIs.
window.scrollTo = vi.fn() as unknown as typeof window.scrollTo
Element.prototype.scrollIntoView = vi.fn()

// Recharts' ResponsiveContainer relies on ResizeObserver, absent in jsdom.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver
