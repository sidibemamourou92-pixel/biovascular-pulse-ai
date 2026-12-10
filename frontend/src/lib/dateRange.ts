import { commonMessages } from '@/i18n/common'
import { translate } from '@/i18n/core'

export type RangePreset = 'today' | '7d' | '30d' | '90d' | 'custom'

export interface DateRange {
  preset: RangePreset
  /** Inclusive start (ISO 8601, UTC). */
  start: string
  /** Exclusive end (ISO 8601, UTC). */
  end: string
}

export const RANGE_PRESETS = ['today', '7d', '30d', '90d'] as const satisfies readonly Exclude<RangePreset, 'custom'>[]

/** Long label of a preset (e.g. "Last 7 days") in the interface language. */
export function presetLabel(preset: Exclude<RangePreset, 'custom'>): string {
  return translate(commonMessages, `dateRange.presets.${preset}`)
}

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function addDays(date: Date, days: number): Date {
  const copy = new Date(date)
  copy.setDate(copy.getDate() + days)
  return copy
}

/** Ranges are aligned to local calendar days so "Last 7 days" includes today. */
export function presetRange(preset: Exclude<RangePreset, 'custom'>, now = new Date()): DateRange {
  const tomorrow = addDays(startOfLocalDay(now), 1)
  const days = { today: 1, '7d': 7, '30d': 30, '90d': 90 }[preset]
  return { preset, start: addDays(tomorrow, -days).toISOString(), end: tomorrow.toISOString() }
}

/** Build a custom range from two YYYY-MM-DD inputs (both days inclusive). */
export function customRange(from: string, to: string): DateRange | null {
  if (!from || !to) return null
  const [fy, fm, fd] = from.split('-').map(Number)
  const [ty, tm, td] = to.split('-').map(Number)
  const start = new Date(fy, fm - 1, fd)
  const end = addDays(new Date(ty, tm - 1, td), 1)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) return null
  return { preset: 'custom', start: start.toISOString(), end: end.toISOString() }
}

export function toDateInputValue(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}
