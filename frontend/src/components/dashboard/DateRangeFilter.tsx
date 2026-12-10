import { CalendarRange } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { Button } from '@/components/ui/Button'
import { useT } from '@/i18n'
import { commonMessages } from '@/i18n/common'
import { cn } from '@/lib/cn'
import { customRange, presetRange, RANGE_PRESETS, toDateInputValue, type DateRange } from '@/lib/dateRange'

export function DateRangeFilter({ value, onChange }: { value: DateRange; onChange: (range: DateRange) => void }) {
  const t = useT(commonMessages)
  const [customOpen, setCustomOpen] = useState(value.preset === 'custom')
  const today = toDateInputValue(new Date())
  const [from, setFrom] = useState(() => toDateInputValue(new Date(value.start)))
  const [to, setTo] = useState(() => toDateInputValue(new Date(new Date(value.end).getTime() - 1)))
  const [error, setError] = useState<string | null>(null)

  function applyCustom(event: FormEvent) {
    event.preventDefault()
    const range = customRange(from, to)
    if (!range) {
      setError(t('dateRange.errorOrder'))
      return
    }
    if (new Date(range.end).getTime() - new Date(range.start).getTime() > 366 * 86_400_000) {
      setError(t('dateRange.errorYear'))
      return
    }
    setError(null)
    onChange(range)
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div
          role="radiogroup"
          aria-label={t('dateRange.label')}
          className="inline-flex flex-wrap rounded-xl border border-line bg-surface p-1"
        >
          {RANGE_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              role="radio"
              aria-checked={value.preset === preset}
              aria-label={t(`dateRange.presets.${preset}`)}
              onClick={() => {
                setCustomOpen(false)
                onChange(presetRange(preset))
              }}
              className={cn(
                'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                value.preset === preset ? 'bg-raised text-ink' : 'text-muted hover:text-ink',
              )}
            >
              {t(`dateRange.short.${preset}`)}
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
            {t('dateRange.custom')}
          </button>
        </div>
      </div>
      {customOpen && (
        <form onSubmit={applyCustom} className="flex flex-wrap items-end gap-3" aria-label={t('dateRange.customLabel')}>
          <label className="space-y-1 text-sm">
            <span className="block text-muted">{t('dateRange.from')}</span>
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
            <span className="block text-muted">{t('dateRange.to')}</span>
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
            {t('dateRange.apply')}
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
