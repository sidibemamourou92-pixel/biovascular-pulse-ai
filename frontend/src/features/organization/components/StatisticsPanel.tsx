import { useMutation, useQuery } from '@tanstack/react-query'
import { EyeOff, FileDown, Info, Users } from 'lucide-react'
import { useState } from 'react'

import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { PageLoader } from '@/components/ui/Spinner'
import { ValueStatusBadge } from '@/components/ui/StatusBadges'
import { downloadFile, errorMessage } from '@/lib/api'
import { cn } from '@/lib/cn'
import { formatNumber } from '@/lib/format'

import { getStatistics, orgKeys, type Distribution, type GroupStatistics, type StatisticsDays } from '../api'
import { WeeklyTrendChart } from './WeeklyTrendChart'

const WINDOWS: { days: StatisticsDays; label: string }[] = [
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
  { days: 365, label: '12 months' },
]

const METRICS = [
  { key: 'heart_rate_bpm', label: 'Heart rate', unit: 'bpm', status: 'ESTIMATED' },
  { key: 'rmssd_ms', label: 'Pulse-rate variability (RMSSD)', unit: 'ms', status: 'EXPERIMENTAL' },
  { key: 'breathing_per_min', label: 'Breathing rate', unit: '/min', status: 'EXPERIMENTAL' },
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
            <span className="ml-1 text-base font-normal text-muted">{unit}</span>
          </p>
          <p className="mt-1 text-xs text-muted tabular-nums">
            Median · middle half {formatNumber(value.p25, 1)}–{formatNumber(value.p75, 1)} {unit} ·{' '}
            {value.contributors_band} contributors
          </p>
        </>
      ) : (
        <p className="mt-2 flex gap-2 text-sm text-muted">
          <EyeOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          Not shown: fewer than {minimum} contributors have this value.
        </p>
      )}
    </div>
  )
}

function range(d: Distribution | null, digits = 1) {
  return d ? `${formatNumber(d.median, digits)} (${formatNumber(d.p25, digits)}–${formatNumber(d.p75, digits)})` : null
}

function DepartmentList({ groups, minimum }: { groups: GroupStatistics[]; minimum: number }) {
  const cells = (g: GroupStatistics) =>
    [
      ['Heart rate', 'bpm', g.heart_rate_bpm],
      ['RMSSD', 'ms', g.rmssd_ms],
      ['Breathing', '/min', g.breathing_per_min],
    ] as const
  return (
    <ul className="divide-y divide-line rounded-xl border border-line sm:hidden">
      {groups.map((g) => (
        <li key={g.label} className="space-y-1 px-4 py-3 text-sm">
          <p className="font-medium">{g.label}</p>
          {g.suppressed ? (
            <p className="text-muted">Fewer than {minimum} contributors — not shown</p>
          ) : (
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs tabular-nums">
              <dt className="text-muted">Contributors</dt>
              <dd>{g.contributors_band}</dd>
              {cells(g).map(([label, unit, d]) => (
                <div key={label} className="contents">
                  <dt className="text-muted">{label}</dt>
                  <dd className={cn(!d && 'text-muted')}>{d ? `${range(d)} ${unit}` : 'not shown'}</dd>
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
  return (
    <div className="hidden overflow-x-auto rounded-xl border border-line sm:block">
      <table className="w-full text-sm">
        <caption className="sr-only">Statistics by department</caption>
        <thead className="bg-raised text-left text-xs text-muted">
          <tr>
            <th scope="col" className="px-3 py-2.5 font-medium">
              Department
            </th>
            <th scope="col" className="px-3 py-2.5 font-medium">
              Contributors
            </th>
            <th scope="col" className="px-3 py-2.5 text-right font-medium">
              Heart rate (bpm)
            </th>
            <th scope="col" className="px-3 py-2.5 text-right font-medium">
              RMSSD (ms)
            </th>
            <th scope="col" className="px-3 py-2.5 text-right font-medium">
              Breathing (/min)
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line tabular-nums">
          {groups.map((g) => (
            <tr key={g.label}>
              <th scope="row" className="px-3 py-2.5 text-left font-medium">
                {g.label}
              </th>
              {g.suppressed ? (
                <td colSpan={4} className="px-3 py-2.5 text-muted">
                  Fewer than {minimum} contributors — not shown
                </td>
              ) : (
                <>
                  <td className="px-3 py-2.5 text-muted">{g.contributors_band}</td>
                  {[g.heart_rate_bpm, g.rmssd_ms, g.breathing_per_min].map((d, i) => (
                    <td key={i} className={cn('px-3 py-2.5 text-right', !d && 'text-muted')}>
                      {range(d) ?? 'not shown'}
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
        title="Anonymised statistics"
        description="Group figures from members who chose to contribute. No individual results are shown, to anyone."
        actions={
          <div role="group" aria-label="Period" className="flex rounded-lg border border-line p-0.5">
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
                {w.label}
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
                <dt className="text-muted">Active members</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums">{stats.data.active_members}</dd>
              </div>
              <div>
                <dt className="text-muted">Contributors</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums">
                  {stats.data.contributors_band ?? `fewer than ${stats.data.minimum_group_size}`}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Sessions in period</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums">{stats.data.sessions_band ?? '—'}</dd>
              </div>
            </dl>

            {stats.data.overall.suppressed ? (
              <Alert tone="info" title="Not enough contributors yet">
                <span className="inline-flex gap-2">
                  <Users className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  Statistics appear once at least {stats.data.minimum_group_size} members have chosen to contribute and
                  have saved a measurement in this period. Smaller groups are never shown, so that no one&apos;s results
                  can be singled out.
                </span>
              </Alert>
            ) : (
              <>
                <div className="grid gap-4 md:grid-cols-3">
                  {METRICS.map((m) => (
                    <MetricTile
                      key={m.key}
                      label={m.label}
                      unit={m.unit}
                      status={m.status}
                      value={stats.data.overall[m.key]}
                      minimum={stats.data.minimum_group_size}
                    />
                  ))}
                </div>
                <section aria-labelledby="trend-title" className="space-y-2">
                  <h3 id="trend-title" className="text-sm font-semibold">
                    Heart rate by week
                  </h3>
                  <WeeklyTrendChart points={stats.data.weekly_heart_rate} minimum={stats.data.minimum_group_size} />
                </section>
              </>
            )}

            {stats.data.departments.length > 0 && (
              <section aria-labelledby="departments-title" className="space-y-2">
                <h3 id="departments-title" className="text-sm font-semibold">
                  By department
                </h3>
                <p className="text-xs text-muted">Median, with the middle half (25th–75th percentile) in brackets.</p>
                <DepartmentTable groups={stats.data.departments} minimum={stats.data.minimum_group_size} />
                <DepartmentList groups={stats.data.departments} minimum={stats.data.minimum_group_size} />
              </section>
            )}

            <div className="flex flex-wrap items-center gap-3">
              {pdfReports ? (
                <Button variant="secondary" size="sm" loading={download.isPending} onClick={() => download.mutate()}>
                  <FileDown className="h-4 w-4" aria-hidden="true" />
                  Download PDF report
                </Button>
              ) : (
                <p className="text-xs text-muted">Branded PDF reports come with the Team and Enterprise plans.</p>
              )}
              {download.isError && <span className="text-xs text-danger">{errorMessage(download.error)}</span>}
            </div>

            <ul className="space-y-1.5 rounded-xl border border-line bg-canvas/40 p-4">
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
