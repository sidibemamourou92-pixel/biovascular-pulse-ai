import { CalendarRange } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/cn'
import {
  customRange,
  PRESET_LABELS,
  presetRange,
  toDateInputValue,
  type DateRange,
  type RangePreset,
} from '@/lib/dateRange'

const PRESETS = Object.keys(PRESET_LABELS) as Exclude<RangePreset, 'custom'>[]
const SHORT_LABELS: Record<Exclude<RangePreset, 'custom'>, string> = {
  today: 'Today',
  '7d': '7 days',
  '30d': '30 days',
  '90d': '90 days',
}

export function DateRangeFilter({ value, onChange }: { value: DateRange; onChange: (range: DateRange) => void }) {
  const [customOpen, setCustomOpen] = useState(value.preset === 'custom')
  const today = toDateInputValue(new Date())
  const [from, setFrom] = useState(() => toDateInputValue(new Date(value.start)))
  const [to, setTo] = useState(() => toDateInputValue(new Date(new Date(value.end).getTime() - 1)))
  const [error, setError] = useState<string | null>(null)

  function applyCustom(event: FormEvent) {
    event.preventDefault()
    const range = customRange(from, to)
    if (!range) {
      setError('Choose a start date on or before the end date.')
      return
    }
    if (new Date(range.end).getTime() - new Date(range.start).getTime() > 366 * 86_400_000) {
      setError('Custom ranges can cover at most one year.')
      return
    }
    setError(null)
    onChange(range)
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div role="radiogroup" aria-label="Date range" className="inline-flex flex-wrap rounded-xl border border-line bg-surface p-1">
          {PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              role="radio"
              aria-checked={value.preset === preset}
              aria-label={PRESET_LABELS[preset]}
              onClick={() => {
                setCustomOpen(false)
                onChange(presetRange(preset))
              }}
              className={cn(
                'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                value.preset === preset ? 'bg-raised text-ink' : 'text-muted hover:text-ink',
              )}
            >
              {SHORT_LABELS[preset]}
            </button>
          ))}
          <button
            type="button"
            role="radio"
            aria-checked={value.preset === 'custom'}
            onClick={() => setCustomOpen(true)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
              value.preset === 'custom' || customOpen ? 'bg-raised text-ink' : 'text-muted hover:text-ink',
            )}
          >
            <CalendarRange className="h-3.5 w-3.5" aria-hidden="true" />
            Custom
          </button>
        </div>
      </div>
      {customOpen && (
        <form onSubmit={applyCustom} className="flex flex-wrap items-end gap-3" aria-label="Custom date range">
          <label className="space-y-1 text-sm">
            <span className="block text-muted">From</span>
            <input
              type="date"
              value={from}
              max={today}
              onChange={(e) => setFrom(e.target.value)}
              className="h-9 rounded-lg border border-line-strong bg-canvas px-2 text-sm text-ink focus:border-cyan focus:outline-none"
              required
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="block text-muted">To</span>
            <input
              type="date"
              value={to}
              max={today}
              onChange={(e) => setTo(e.target.value)}
              className="h-9 rounded-lg border border-line-strong bg-canvas px-2 text-sm text-ink focus:border-cyan focus:outline-none"
              required
            />
          </label>
          <Button type="submit" variant="secondary" size="sm">
            Apply
          </Button>
          {error && (
            <p role="alert" className="w-full text-sm text-danger">
              {error}
            </p>
          )}
        </form>
      )}
    </div>
  )
}
