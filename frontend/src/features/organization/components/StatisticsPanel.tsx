import { useMutation, useQuery } from '@tanstack/react-query'
import { EyeOff, FileDown, Info, Users } from 'lucide-react'
import { useState } from 'react'

import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { PageLoader } from '@/components/ui/Spinner'
import { ValueStatusBadge } from '@/components/ui/StatusBadges'
import { useT } from '@/i18n'
import { downloadFile, errorMessage } from '@/lib/api'
import { cn } from '@/lib/cn'
import { formatNumber } from '@/lib/format'

import { getStatistics, orgKeys, type Distribution, type GroupStatistics, type StatisticsDays } from '../api'
import { organizationMessages } from '../i18n'
import { WeeklyTrendChart } from './WeeklyTrendChart'

const WINDOWS = [
  { days: 30, key: 'd30' },
  { days: 90, key: 'd90' },
  { days: 365, key: 'd365' },
] as const satisfies readonly { days: StatisticsDays; key: string }[]

const METRICS = [
  { key: 'heart_rate_bpm', unit: 'bpm', status: 'ESTIMATED' },
  { key: 'rmssd_ms', unit: 'ms', status: 'EXPERIMENTAL' },
  { key: 'breathing_per_min', unit: '/min', status: 'EXPERIMENTAL' },
] as const

function MetricTile({
  label,
  unit,
  status,
  value,
  minimum,
}: {
  label: string
  unit: string
  status: 'ESTIMATED' | 'EXPERIMENTAL'
  value: Distribution | null
  minimum: number
}) {
  const t = useT(organizationMessages)
  return (
    <div className="rounded-xl border border-line bg-canvas/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">{label}</p>
        <ValueStatusBadge status={status} />
      </div>
      {value ? (
        <>
          <p className="mt-2 font-display text-3xl font-semibold tabular-nums">
            {formatNumber(value.median, unit === 'bpm' ? 0 : 1)}
            <span className="ms-1 text-base font-normal text-muted">{unit}</span>
          </p>
          <p className="mt-1 text-xs text-muted tabular-nums">
            {t('stats.medianLine', {
              p25: formatNumber(value.p25, 1),
              p75: formatNumber(value.p75, 1),
              unit,
              band: value.contributors_band,
            })}
          </p>
        </>
      ) : (
        <p className="mt-2 flex gap-2 text-sm text-muted">
          <EyeOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {t('stats.notShownMetric', { min: minimum })}
        </p>
      )}
    </div>
  )
}

function range(d: Distribution | null, digits = 1) {
  return d ? `${formatNumber(d.median, digits)} (${formatNumber(d.p25, digits)}–${formatNumber(d.p75, digits)})` : null
}

function DepartmentList({ groups, minimum }: { groups: GroupStatistics[]; minimum: number }) {
  const t = useT(organizationMessages)
  const cells = (g: GroupStatistics) =>
    [
      [t('stats.heartRate'), 'bpm', g.heart_rate_bpm],
      [t('stats.rmssd'), 'ms', g.rmssd_ms],
      [t('stats.breathing'), '/min', g.breathing_per_min],
    ] as const
  return (
    <ul className="divide-y divide-line rounded-xl border border-line sm:hidden">
      {groups.map((g) => (
        <li key={g.label} className="space-y-1 px-4 py-3 text-sm">
          <p className="font-medium">{g.label}</p>
          {g.suppressed ? (
            <p className="text-muted">{t('stats.fewer', { min: minimum })}</p>
          ) : (
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs tabular-nums">
              <dt className="text-muted">{t('stats.contributors')}</dt>
              <dd>{g.contributors_band}</dd>
              {cells(g).map(([label, unit, d]) => (
                <div key={label} className="contents">
                  <dt className="text-muted">{label}</dt>
                  <dd className={cn(!d && 'text-muted')}>{d ? `${range(d)} ${unit}` : t('stats.notShown')}</dd>
                </div>
              ))}
            </dl>
          )}
        </li>
      ))}
    </ul>
  )
}

function DepartmentTable({ groups, minimum }: { groups: GroupStatistics[]; minimum: number }) {
  const t = useT(organizationMessages)
  return (
    <div className="hidden overflow-x-auto rounded-xl border border-line sm:block">
      <table className="w-full text-sm">
        <caption className="sr-only">{t('stats.caption')}</caption>
        <thead className="bg-raised text-start text-xs text-muted">
          <tr>
            <th scope="col" className="px-3 py-2.5 text-start font-medium">
              {t('stats.department')}
            </th>
            <th scope="col" className="px-3 py-2.5 text-start font-medium">
              {t('stats.contributors')}
            </th>
            <th scope="col" className="px-3 py-2.5 text-end font-medium">
              {t('stats.hrColumn')}
            </th>
            <th scope="col" className="px-3 py-2.5 text-end font-medium">
              {t('stats.rmssdColumn')}
            </th>
            <th scope="col" className="px-3 py-2.5 text-end font-medium">
              {t('stats.breathingColumn')}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line tabular-nums">
          {groups.map((g) => (
            <tr key={g.label}>
              <th scope="row" className="px-3 py-2.5 text-start font-medium">
                {g.label}
              </th>
              {g.suppressed ? (
                <td colSpan={4} className="px-3 py-2.5 text-muted">
                  {t('stats.fewer', { min: minimum })}
                </td>
              ) : (
                <>
                  <td className="px-3 py-2.5 text-muted">{g.contributors_band}</td>
                  {[g.heart_rate_bpm, g.rmssd_ms, g.breathing_per_min].map((d, i) => (
                    <td key={i} className={cn('px-3 py-2.5 text-end', !d && 'text-muted')}>
                      {range(d) ?? t('stats.notShown')}
                    </td>
                  ))}
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function StatisticsPanel({ organizationId, pdfReports }: { organizationId: string; pdfReports: boolean }) {
  const t = useT(organizationMessages)
  const [days, setDays] = useState<StatisticsDays>(90)
  const stats = useQuery({
    queryKey: orgKeys.statistics(organizationId, days),
    queryFn: () => getStatistics(organizationId, days),
  })
  const download = useMutation({
    mutationFn: () =>
      downloadFile(`/reports/organizations/${organizationId}/statistics.pdf`, `statistics-${days}-days.pdf`, { days }),
  })

  return (
    <Card>
      <CardHeader
        title={t('stats.title')}
        description={t('stats.description')}
        actions={
          <div role="group" aria-label={t('stats.period')} className="flex rounded-lg border border-line p-0.5">
            {WINDOWS.map((w) => (
              <button
                key={w.days}
                type="button"
                aria-pressed={days === w.days}
                onClick={() => setDays(w.days)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium',
                  days === w.days ? 'bg-raised text-ink' : 'text-muted hover:text-ink',
                )}
              >
                {t(`stats.windows.${w.key}`)}
              </button>
            ))}
          </div>
        }
      />
      <CardBody className="space-y-5">
        {stats.isPending ? (
          <PageLoader />
        ) : stats.isError ? (
          <Alert tone="danger">{errorMessage(stats.error)}</Alert>
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-muted">{t('stats.activeMembers')}</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums">{stats.data.active_members}</dd>
              </div>
              <div>
                <dt className="text-muted">{t('stats.contributors')}</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums">
                  {stats.data.contributors_band ?? t('stats.fewerThan', { min: stats.data.minimum_group_size })}
                </dd>
              </div>
              <div>
                <dt className="text-muted">{t('stats.sessions')}</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums">{stats.data.sessions_band ?? '—'}</dd>
              </div>
            </dl>

            {stats.data.overall.suppressed ? (
              <Alert tone="info" title={t('stats.notEnoughTitle')}>
                <span className="inline-flex gap-2">
                  <Users className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  {t('stats.notEnoughText', { min: stats.data.minimum_group_size })}
                </span>
              </Alert>
            ) : (
              <>
                <div className="grid gap-4 md:grid-cols-3">
                  {METRICS.map((m) => (
                    <MetricTile
                      key={m.key}
                      label={t(`stats.metrics.${m.key}`)}
                      unit={m.unit}
                      status={m.status}
                      value={stats.data.overall[m.key]}
                      minimum={stats.data.minimum_group_size}
                    />
                  ))}
                </div>
                <section aria-labelledby="trend-title" className="space-y-2">
                  <h3 id="trend-title" className="text-sm font-semibold">
                    {t('stats.byWeek')}
                  </h3>
                  <WeeklyTrendChart points={stats.data.weekly_heart_rate} minimum={stats.data.minimum_group_size} />
                </section>
              </>
            )}

            {stats.data.departments.length > 0 && (
              <section aria-labelledby="departments-title" className="space-y-2">
                <h3 id="departments-title" className="text-sm font-semibold">
                  {t('stats.byDepartment')}
                </h3>
                <p className="text-xs text-muted">{t('stats.medianNote')}</p>
                <DepartmentTable groups={stats.data.departments} minimum={stats.data.minimum_group_size} />
                <DepartmentList groups={stats.data.departments} minimum={stats.data.minimum_group_size} />
              </section>
            )}

            <div className="flex flex-wrap items-center gap-3">
              {pdfReports ? (
                <Button variant="secondary" size="sm" loading={download.isPending} onClick={() => download.mutate()}>
                  <FileDown className="h-4 w-4" aria-hidden="true" />
                  {t('stats.download')}
                </Button>
              ) : (
                <p className="text-xs text-muted">{t('stats.pdfPlans')}</p>
              )}
              {download.isError && <span className="text-xs text-danger">{errorMessage(download.error)}</span>}
            </div>

            {/* Methodology notes are generated by the server alongside the statistics. */}
            <ul className="space-y-1.5 rounded-xl border border-line bg-canvas/40 p-4" lang="en">
              {stats.data.notes.map((n) => (
                <li key={n} className="flex gap-2 text-xs leading-relaxed text-muted">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{n}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardBody>
    </Card>
  )
}
