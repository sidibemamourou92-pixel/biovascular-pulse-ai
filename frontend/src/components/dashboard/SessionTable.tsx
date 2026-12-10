import { QualityBadge, SessionStatusBadge, ValueStatusBadge } from '@/components/ui/StatusBadges'
import { useT } from '@/i18n'
import { commonMessages } from '@/i18n/common'
import { describeFailureReason, formatDateTime, formatDuration, formatNumber } from '@/lib/format'
import type { SessionSummary } from '@/types/api'

export function SessionTable({ sessions }: { sessions: SessionSummary[] }) {
  const t = useT(commonMessages)
  return (
    <div className="overflow-hidden rounded-xl border border-line">
      <table className="w-full text-start text-sm">
        <caption className="sr-only">{t('sessionTable.caption')}</caption>
        <thead className="bg-raised text-xs text-muted">
          <tr>
            <th scope="col" className="px-3 py-2.5 font-medium">{t('sessionTable.date')}</th>
            <th scope="col" className="px-3 py-2.5 font-medium">{t('sessionTable.status')}</th>
            <th scope="col" className="px-3 py-2.5 font-medium">{t('sessionTable.heartRate')}</th>
            <th scope="col" className="hidden px-3 py-2.5 font-medium md:table-cell">{t('sessionTable.quality')}</th>
            <th scope="col" className="hidden px-3 py-2.5 font-medium lg:table-cell">{t('sessionTable.algorithm')}</th>
            <th scope="col" className="hidden px-3 py-2.5 text-end font-medium sm:table-cell">{t('sessionTable.duration')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {sessions.map((s) => {
            const hr = s.heart_rate
            const hasHr = hr && hr.value_status !== 'UNAVAILABLE' && hr.value !== null
            return (
              <tr key={s.id} className="align-top">
                <td className="px-3 py-3 whitespace-nowrap">{formatDateTime(s.started_at)}</td>
                <td className="px-3 py-3">
                  <SessionStatusBadge status={s.status} />
                  {s.failure_reason && <p className="mt-1 text-xs text-muted">{describeFailureReason(s.failure_reason)}</p>}
                </td>
                <td className="px-3 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {hasHr && (
                      <span className="font-semibold tabular-nums">{formatNumber(hr.value!, 0)} bpm</span>
                    )}
                    <ValueStatusBadge status={hasHr ? hr.value_status : 'UNAVAILABLE'} />
                  </div>
                </td>
                <td className="hidden px-3 py-3 md:table-cell">
                  <QualityBadge quality={s.quality_class} />
                </td>
                <td className="hidden px-3 py-3 text-muted lg:table-cell">
                  {s.algorithm} <span className="text-xs">v{s.algorithm_version}</span>
                </td>
                <td className="hidden px-3 py-3 text-end whitespace-nowrap text-muted tabular-nums sm:table-cell">
                  {formatDuration(s.duration_seconds)}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
