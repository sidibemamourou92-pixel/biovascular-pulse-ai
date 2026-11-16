import { QualityBadge, SessionStatusBadge, ValueStatusBadge } from '@/components/ui/StatusBadges'
import { describeFailureReason, formatDateTime, formatDuration, formatNumber } from '@/lib/format'
import type { SessionSummary } from '@/types/api'

export function SessionTable({ sessions }: { sessions: SessionSummary[] }) {
  return (
    <div className="overflow-hidden rounded-xl border border-line">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Measurement sessions</caption>
        <thead className="bg-raised text-xs text-muted">
          <tr>
            <th scope="col" className="px-3 py-2.5 font-medium">Date</th>
            <th scope="col" className="px-3 py-2.5 font-medium">Status</th>
            <th scope="col" className="px-3 py-2.5 font-medium">Heart rate</th>
            <th scope="col" className="hidden px-3 py-2.5 font-medium md:table-cell">Signal quality</th>
            <th scope="col" className="hidden px-3 py-2.5 font-medium lg:table-cell">Algorithm</th>
            <th scope="col" className="hidden px-3 py-2.5 text-right font-medium sm:table-cell">Duration</th>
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
                <td className="hidden px-3 py-3 text-right whitespace-nowrap text-muted tabular-nums sm:table-cell">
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
