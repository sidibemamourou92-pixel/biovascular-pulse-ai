import { commonMessages } from '@/i18n/common'
import { intlLocale, translate } from '@/i18n/core'

// Formatters follow the interface language; they are cached per locale.
const cache = new Map<string, Intl.DateTimeFormat | Intl.NumberFormat>()

function dateTimeFormat(name: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const locale = intlLocale()
  const key = `${locale}|${name}`
  let formatter = cache.get(key) as Intl.DateTimeFormat | undefined
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, options)
    cache.set(key, formatter)
  }
  return formatter
}

const dateTimeFormatter = () => dateTimeFormat('datetime', { dateStyle: 'medium', timeStyle: 'short' })
const dateFormatter = () => dateTimeFormat('date', { dateStyle: 'medium' })
const shortDateFormatter = () => dateTimeFormat('short', { month: 'short', day: 'numeric' })

export function formatDateTime(iso: string | null | undefined): string {
  return iso ? dateTimeFormatter().format(new Date(iso)) : '—'
}

export function formatDate(iso: string | null | undefined): string {
  return iso ? dateFormatter().format(new Date(iso)) : '—'
}

/** Format a calendar date (YYYY-MM-DD) without timezone shifting. */
export function formatCalendarDate(day: string, style: 'short' | 'medium' = 'short'): string {
  const [y, m, d] = day.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return style === 'short' ? shortDateFormatter().format(date) : dateFormatter().format(date)
}

/** Free-form date/time formatting in the interface language. */
export function formatDateWith(value: Date | string | number, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(intlLocale(), options).format(new Date(value))
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return '—'
  const total = Math.round(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) return `${h} h ${String(m).padStart(2, '0')} min`
  if (m > 0) return `${m} min ${String(s).padStart(2, '0')} s`
  return `${s} s`
}

export function formatNumber(value: number, fractionDigits = 0): string {
  return value.toLocaleString(intlLocale(), {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  })
}

export function formatPrice(cents: number, currency: string): string {
  return new Intl.NumberFormat(intlLocale(), {
    style: 'currency',
    currency,
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100)
}

export function describeUserAgent(ua: string | null): string {
  if (!ua) return translate(commonMessages, 'device.unknown')
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Firefox\//.test(ua)
      ? 'Firefox'
      : /Chrome\//.test(ua)
        ? 'Chrome'
        : /Safari\//.test(ua)
          ? 'Safari'
          : translate(commonMessages, 'device.browser')
  const os = /Windows/.test(ua)
    ? 'Windows'
    : /Android/.test(ua)
      ? 'Android'
      : /iPhone|iPad/.test(ua)
        ? 'iOS'
        : /Mac OS X/.test(ua)
          ? 'macOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : null
  return os ? translate(commonMessages, 'device.browserOn', { browser, os }) : browser
}

const FAILURE_REASONS = [
  'insufficient_duration',
  'no_signal',
  'excessive_motion',
  'low_signal_quality',
  'unstable_estimate',
] as const

/** Human-readable failure reason for a stored session (codes from the heart-rate module). */
export function describeFailureReason(reason: string | null | undefined): string | null {
  if (!reason) return null
  return (FAILURE_REASONS as readonly string[]).includes(reason)
    ? translate(commonMessages, `failureReason.${reason as (typeof FAILURE_REASONS)[number]}`)
    : reason
}
