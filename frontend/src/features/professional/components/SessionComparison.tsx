import { useQueries } from '@tanstack/react-query'

import { Alert } from '@/components/ui/Alert'
import { Spinner } from '@/components/ui/Spinner'
import { ValueStatusBadge } from '@/components/ui/StatusBadges'
import { errorMessage } from '@/lib/api'
import { formatDateTime, formatNumber } from '@/lib/format'
import type { MetricType, MetricValue, SessionDetail } from '@/types/api'

import { getParticipantSession } from '../api'

const ROWS: { metric: MetricType; label: string; digits: number }[] = [
  { metric: 'HEART_RATE', label: 'Heart rate', digits: 1 },
  { metric: 'PRV_RMSSD', label: 'PRV · RMSSD', digits: 1 },
  { metric: 'PRV_SDNN', label: 'PRV · SDNN', digits: 1 },
  { metric: 'PRV_PNN50', label: 'PRV · pNN50', digits: 1 },
  { metric: 'PRV_MEAN_IBI', label: 'PRV · mean interval', digits: 0 },
  { metric: 'RESPIRATORY_RATE', label: 'Breathing rate', digits: 1 },
]

function value(m: MetricValue | undefined) {
  return m && m.value_status !== 'UNAVAILABLE' && m.value !== null ? m.value : null
}

function Cell({ m, digits }: { m: MetricValue | undefined; digits: number }) {
  const v = value(m)
  if (!m) return <span className="text-muted">Not measured</span>
  return (
    <span className="flex flex-wrap items-center gap-2">
      <span className="tabular-nums">{v === null ? '—' : `${formatNumber(v, digits)} ${m.unit}`}</span>
      <ValueStatusBadge status={v === null ? 'UNAVAILABLE' : m.value_status} />
    </span>
  )
}

/** Side-by-side comparison of two sessions of the same participant. */
export function SessionComparison({
  participantId,
  sessionIds,
}: {
  participantId: string
  sessionIds: [string, string]
}) {
  const results = useQueries({
    queries: sessionIds.map((sid) => ({
      queryKey: ['participants', participantId, 'sessions', sid],
      queryFn: () => getParticipantSession(participantId, sid),
    })),
  })
  if (results.some((r) => r.isPending)) return <Spinner label="Loading sessions…" />
  const failed = results.find((r) => r.isError)
  if (failed) return <Alert tone="danger">{errorMessage(failed.error)}</Alert>
  const [a, b] = results.map((r) => r.data as SessionDetail).sort((x, y) => x.started_at.localeCompare(y.started_at))
  const metric = (s: SessionDetail, t: MetricType) => s.measurements.find((m) => m.metric_type === t)

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Comparison of two sessions</caption>
          <thead className="bg-raised text-xs text-muted">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">
                Measure
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                {formatDateTime(a.started_at)}
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                {formatDateTime(b.started_at)}
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                Change
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {ROWS.map(({ metric: t, label, digits }) => {
              const ma = metric(a, t)
              const mb = metric(b, t)
              const va = value(ma)
              const vb = value(mb)
              return (
                <tr key={t}>
                  <th scope="row" className="px-3 py-2 font-medium">
                    {label}
                  </th>
                  <td className="px-3 py-2">
                    <Cell m={ma} digits={digits} />
                  </td>
                  <td className="px-3 py-2">
                    <Cell m={mb} digits={digits} />
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-muted">
                    {va !== null && vb !== null ? `${vb - va >= 0 ? '+' : ''}${formatNumber(vb - va, digits)}` : '—'}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs leading-relaxed text-muted">
        Changes are differences between camera-based estimates. Heart rate is an estimate; pulse-rate variability and
        breathing rate are experimental — small changes are within measurement uncertainty and should not be
        interpreted.
      </p>
    </div>
  )
}
