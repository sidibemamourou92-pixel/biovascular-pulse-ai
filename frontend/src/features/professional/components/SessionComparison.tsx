import { useQueries } from '@tanstack/react-query'

import { Alert } from '@/components/ui/Alert'
import { Spinner } from '@/components/ui/Spinner'
import { ValueStatusBadge } from '@/components/ui/StatusBadges'
import { useT } from '@/i18n'
import { errorMessage } from '@/lib/api'
import { formatDateTime, formatNumber } from '@/lib/format'
import type { MetricType, MetricValue, SessionDetail } from '@/types/api'

import { getParticipantSession } from '../api'
import { professionalMessages } from '../i18n'

const ROWS = [
  { metric: 'HEART_RATE', digits: 1 },
  { metric: 'PRV_RMSSD', digits: 1 },
  { metric: 'PRV_SDNN', digits: 1 },
  { metric: 'PRV_PNN50', digits: 1 },
  { metric: 'PRV_MEAN_IBI', digits: 0 },
  { metric: 'RESPIRATORY_RATE', digits: 1 },
] as const satisfies readonly { metric: MetricType; digits: number }[]

function value(m: MetricValue | undefined) {
  return m && m.value_status !== 'UNAVAILABLE' && m.value !== null ? m.value : null
}

function Cell({ m, digits }: { m: MetricValue | undefined; digits: number }) {
  const t = useT(professionalMessages)
  const v = value(m)
  if (!m) return <span className="text-muted">{t('compare.notMeasured')}</span>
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
  const t = useT(professionalMessages)
  const results = useQueries({
    queries: sessionIds.map((sid) => ({
      queryKey: ['participants', participantId, 'sessions', sid],
      queryFn: () => getParticipantSession(participantId, sid),
    })),
  })
  if (results.some((r) => r.isPending)) return <Spinner label={t('compare.loading')} />
  const failed = results.find((r) => r.isError)
  if (failed) return <Alert tone="danger">{errorMessage(failed.error)}</Alert>
  const [a, b] = results.map((r) => r.data as SessionDetail).sort((x, y) => x.started_at.localeCompare(y.started_at))
  const metric = (s: SessionDetail, t: MetricType) => s.measurements.find((m) => m.metric_type === t)

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full text-start text-sm">
          <caption className="sr-only">{t('compare.caption')}</caption>
          <thead className="bg-raised text-xs text-muted">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">
                {t('compare.measure')}
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                {formatDateTime(a.started_at)}
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                {formatDateTime(b.started_at)}
              </th>
              <th scope="col" className="px-3 py-2 text-end font-medium">
                {t('compare.change')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {ROWS.map(({ metric: type, digits }) => {
              const ma = metric(a, type)
              const mb = metric(b, type)
              const va = value(ma)
              const vb = value(mb)
              return (
                <tr key={type}>
                  <th scope="row" className="px-3 py-2 font-medium">
                    {t(`compare.rows.${type}`)}
                  </th>
                  <td className="px-3 py-2">
                    <Cell m={ma} digits={digits} />
                  </td>
                  <td className="px-3 py-2">
                    <Cell m={mb} digits={digits} />
                  </td>
                  <td className="px-3 py-2 text-end tabular-nums text-muted">
                    {va !== null && vb !== null ? `${vb - va >= 0 ? '+' : ''}${formatNumber(vb - va, digits)}` : '—'}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs leading-relaxed text-muted">{t('compare.note')}</p>
    </div>
  )
}
