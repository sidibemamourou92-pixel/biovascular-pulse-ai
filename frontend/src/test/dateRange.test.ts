import { describe, expect, it } from 'vitest'

import { customRange, presetRange } from '@/lib/dateRange'

describe('date ranges', () => {
  const now = new Date(2026, 10, 16, 15, 30) // 16 Nov 2026, local time

  it('aligns presets to local calendar days, including today', () => {
    const range = presetRange('7d', now)
    expect(new Date(range.end)).toEqual(new Date(2026, 10, 17))
    expect(new Date(range.start)).toEqual(new Date(2026, 10, 10))
    expect(presetRange('today', now).start).toBe(new Date(2026, 10, 16).toISOString())
  })

  it('builds inclusive custom ranges and rejects inverted ones', () => {
    const range = customRange('2026-11-01', '2026-11-03')
    expect(range && new Date(range.start)).toEqual(new Date(2026, 10, 1))
    expect(range && new Date(range.end)).toEqual(new Date(2026, 10, 4))
    expect(customRange('2026-11-05', '2026-11-01')).toBeNull()
    expect(customRange('', '2026-11-01')).toBeNull()
  })
})
