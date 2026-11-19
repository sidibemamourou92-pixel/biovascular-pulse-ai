import { BarChart3, Table2 } from 'lucide-react'
import { useState } from 'react'
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts'

import { useT } from '@/i18n'
import { commonMessages } from '@/i18n/common'
import { formatCalendarDate, formatNumber } from '@/lib/format'

import type { WeeklyPoint } from '../api'
import { organizationMessages } from '../i18n'

// Chart tokens (docs/DESIGN_SYSTEM.md): one series in brand cyan, its interquartile band in the same hue.
const SERIES = '#00D4FF'
const SURFACE = '#0D1F35'
const GRID = '#1E3553'
const AXIS_TEXT = '#91A4B7'

interface Row extends WeeklyPoint {
  /** Interquartile band; null leaves a gap for weeks below the minimum group size. */
  band: [number, number] | null
}

function WeekTooltip({ active, payload, minimum }: TooltipContentProps<number, string> & { minimum: number }) {
  const t = useT(organizationMessages)
  if (!active || !payload?.length) return null
  const row = payload[0].payload as Row
  return (
    <div className="rounded-xl border border-line-strong bg-canvas/95 px-3 py-2.5 text-sm shadow-xl">
      <p className="text-xs text-muted">{t('weekly.weekOf', { date: formatCalendarDate(row.week_start, 'medium') })}</p>
      {row.suppressed || row.median === null ? (
        <p className="mt-1 text-muted">{t('stats.fewer', { min: minimum })}</p>
      ) : (
        <>
          <p className="mt-1 flex items-center gap-2">
            <span className="h-0.5 w-3 rounded-full" style={{ background: SERIES }} aria-hidden="true" />
            <span className="font-semibold text-ink">{t('weekly.median', { value: formatNumber(row.median, 1) })}</span>
          </p>
          <p className="mt-0.5 ps-5 text-xs text-muted">
            {t('weekly.middle', {
              p25: formatNumber(row.p25 ?? 0, 1),
              p75: formatNumber(row.p75 ?? 0, 1),
              band: row.contributors_band ?? '—',
            })}
          </p>
        </>
      )}
    </div>
  )
}

/** Weekly median heart rate across contributors, with the 25th–75th percentile band. */
export function WeeklyTrendChart({ points, minimum }: { points: WeeklyPoint[]; minimum: number }) {
  const t = useT(organizationMessages)
  const tc = useT(commonMessages)
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const rows: Row[] = points.map((p) => ({
    ...p,
    band: p.p25 !== null && p.p75 !== null && !p.suppressed ? [p.p25, p.p75] : null,
  }))
  const reported = rows.filter((r) => !r.suppressed).length
  // A trend needs at least two reported weeks; until then the table says more than a lone point.
  const chartable = reported >= 2
  const shown = chartable ? view : 'table'

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
          <span>{t('weekly.reported', { reported, total: rows.length })}</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded-full" style={{ background: SERIES }} aria-hidden="true" />
            {t('weekly.legendMedian')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-sm" style={{ background: SERIES, opacity: 0.2 }} aria-hidden="true" />
            {t('weekly.legendBand')}
          </span>
        </p>
        {chartable && (
          <button
            type="button"
            onClick={() => setView((v) => (v === 'chart' ? 'table' : 'chart'))}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted hover:bg-raised hover:text-ink"
            aria-pressed={view === 'table'}
          >
            {view === 'chart' ? <Table2 className="h-3.5 w-3.5" /> : <BarChart3 className="h-3.5 w-3.5" />}
            {view === 'chart' ? tc('trend.showTable') : tc('trend.showChart')}
          </button>
        )}
      </div>
      {shown === 'chart' ? (
        <figure aria-label={t('weekly.chartLabel')} className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rows} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
              <CartesianGrid stroke={GRID} strokeWidth={1} vertical={false} />
              <XAxis
                dataKey="week_start"
                tickFormatter={(v: string) => formatCalendarDate(v)}
                tick={{ fill: AXIS_TEXT, fontSize: 12 }}
                axisLine={{ stroke: GRID }}
                tickLine={false}
                minTickGap={24}
                padding={{ left: 8, right: 8 }}
              />
              <YAxis
                domain={[(min: number) => Math.floor(min - 5), (max: number) => Math.ceil(max + 5)]}
                allowDecimals={false}
                tick={{ fill: AXIS_TEXT, fontSize: 12 }}
                axisLine={false}
                tickLine={false}
                width={36}
              />
              <Tooltip
                content={(props) => (
                  <WeekTooltip {...(props as TooltipContentProps<number, string>)} minimum={minimum} />
                )}
                cursor={{ stroke: AXIS_TEXT, strokeWidth: 1 }}
                isAnimationActive={false}
              />
              <Area
                dataKey="band"
                type="linear"
                stroke="none"
                fill={SERIES}
                fillOpacity={0.15}
                connectNulls={false}
                isAnimationActive={false}
                activeDot={false}
              />
              <Line
                dataKey="median"
                type="linear"
                stroke={SERIES}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                connectNulls={false}
                dot={{ r: 3, fill: SERIES, stroke: SURFACE, strokeWidth: 2 }}
                activeDot={{ r: 5, fill: SERIES, stroke: SURFACE, strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </figure>
      ) : (
        <div className="space-y-2">
          {!chartable && (
            <p className="text-xs text-muted">{t('weekly.needTwo')}</p>
          )}
          <div className="max-h-72 overflow-y-auto rounded-xl border border-line">
            <table className="w-full text-sm">
              <caption className="sr-only">{t('weekly.chartLabel')}</caption>
              <thead className="sticky top-0 bg-raised text-start text-xs text-muted">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">
                    {t('weekly.weekOfColumn')}
                  </th>
                  <th scope="col" className="px-3 py-2 text-end font-medium">
                    {t('weekly.medianColumn')}
                  </th>
                  <th scope="col" className="px-3 py-2 text-end font-medium">
                    {t('weekly.middleColumn')}
                  </th>
                  <th scope="col" className="px-3 py-2 text-end font-medium">
                    {t('weekly.contributorsColumn')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line tabular-nums">
                {rows.map((r) => (
                  <tr key={r.week_start}>
                    <td className="px-3 py-2">{formatCalendarDate(r.week_start, 'medium')}</td>
                    {r.suppressed || r.median === null ? (
                      <td colSpan={3} className="px-3 py-2 text-end text-muted">
                        {t('stats.fewer', { min: minimum })}
                      </td>
                    ) : (
                      <>
                        <td className="px-3 py-2 text-end">{formatNumber(r.median, 1)}</td>
                        <td className="px-3 py-2 text-end text-muted">
                          {formatNumber(r.p25 ?? 0, 1)}–{formatNumber(r.p75 ?? 0, 1)}
                        </td>
                        <td className="px-3 py-2 text-end text-muted">{r.contributors_band}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
