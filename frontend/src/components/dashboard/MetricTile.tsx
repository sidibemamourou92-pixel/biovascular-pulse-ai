import type { ReactNode } from 'react'

import { ValueStatusBadge } from '@/components/ui/StatusBadges'
import { useT } from '@/i18n'
import { commonMessages } from '@/i18n/common'
import { formatNumber } from '@/lib/format'
import type { MetricValue } from '@/types/api'

/**
 * Stat tile for one physiological metric. A missing or UNAVAILABLE metric
 * renders an explicit "Unavailable" state — never a placeholder number.
 */
export function MetricTile({
  label,
  metric,
  fractionDigits = 0,
  emptyReason,
  footnote,
}: {
  label: string
  metric: MetricValue | null | undefined
  fractionDigits?: number
  emptyReason: string
  footnote?: ReactNode
}) {
  const t = useT(commonMessages)
  const hasValue = metric && metric.value_status !== 'UNAVAILABLE' && metric.value !== null
  return (
    <div className="flex flex-col rounded-2xl border border-line bg-surface p-5">
      <p className="text-sm text-muted">{label}</p>
      {hasValue ? (
        <p className="mt-2 flex items-baseline gap-1.5">
          <span className="text-3xl font-semibold text-ink">{formatNumber(metric.value!, fractionDigits)}</span>
          <span className="text-sm text-muted">{metric.unit}</span>
        </p>
      ) : (
        <p className="mt-2 text-3xl font-semibold text-muted" aria-label={t('ui.noValue')}>
          —
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <ValueStatusBadge status={hasValue ? metric.value_status : 'UNAVAILABLE'} />
        {hasValue && metric.confidence !== null && (
          <span className="text-xs text-muted">
            {t('metric.confidence', { value: Math.round(metric.confidence * 100) })}
          </span>
        )}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted">
        {hasValue ? footnote ?? t('metric.algorithm', { name: metric.algorithm }) : emptyReason}
      </p>
    </div>
  )
}
