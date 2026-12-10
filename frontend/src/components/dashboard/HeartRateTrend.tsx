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
import type { DailyMetricPoint } from '@/types/api'

// Chart tokens (see docs/DESIGN_SYSTEM.md). A single series uses brand cyan;
// green is reserved for "good" status and never used as a series color.
const SERIES = '#00D4FF'
const SURFACE = '#0D1F35'
const GRID = '#1E3553'
const AXIS_TEXT = '#91A4B7'

interface Row extends DailyMetricPoint {
  range: [number, number]
}

function TrendTooltip({ active, payload }: TooltipContentProps<number, string>) {
  const t = useT(commonMessages)
  if (!active || !payload?.length) return null
  const row = payload[0].payload as Row
  return (
    <div className="rounded-xl border border-line-strong bg-canvas/95 px-3 py-2.5 text-sm shadow-xl">
      <p className="text-xs text-muted">{formatCalendarDate(row.date, 'medium')}</p>
      <p className="mt-1 flex items-center gap-2">
        <span className="h-0.5 w-3 rounded-full" style={{ background: SERIES }} aria-hidden="true" />
        <span className="font-semibold text-ink">{formatNumber(row.mean, 1)} bpm</span>
        <span className="text-muted">{t('trend.dailyMean')}</span>
      </p>
      <p className="mt-0.5 ps-5 text-xs text-muted">
        {t('trend.range', { min: formatNumber(row.min, 0), max: formatNumber(row.max, 0) })} ·{' '}
        {t('trend.sessions', { count: row.sessions })}
      </p>
    </div>
  )
}

export function HeartRateTrend({ points }: { points: DailyMetricPoint[] }) {
  const t = useT(commonMessages)
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const rows: Row[] = points.map((p) => ({ ...p, range: [p.min, p.max] }))

  return (
    <div>
      <div className="mb-3 flex justify-end">
        <button
          type="button"
          onClick={() => setView((v) => (v === 'chart' ? 'table' : 'chart'))}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted hover:bg-raised hover:text-ink"
          aria-pressed={view === 'table'}
        >
          {view === 'chart' ? <Table2 className="h-3.5 w-3.5" /> : <BarChart3 className="h-3.5 w-3.5" />}
          {view === 'chart' ? t('trend.showTable') : t('trend.showChart')}
        </button>
      </div>
      {view === 'chart' ? (
        <figure aria-label={t('trend.chartLabel')} className="h-64 w-full sm:h-72">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rows} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
              <CartesianGrid stroke={GRID} strokeWidth={1} vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={(d: string) => formatCalendarDate(d)}
                tick={{ fill: AXIS_TEXT, fontSize: 12 }}
                axisLine={{ stroke: GRID }}
                tickLine={false}
                minTickGap={24}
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
                content={(props) => <TrendTooltip {...(props as TooltipContentProps<number, string>)} />}
                cursor={{ stroke: AXIS_TEXT, strokeWidth: 1 }}
                isAnimationActive={false}
              />
              <Area
                dataKey="range"
                type="monotone"
                fill={SERIES}
                fillOpacity={0.1}
                stroke="none"
                isAnimationActive={false}
                activeDot={false}
              />
              <Line
                dataKey="mean"
                type="monotone"
                stroke={SERIES}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                dot={{ r: 4, fill: SERIES, stroke: SURFACE, strokeWidth: 2 }}
                activeDot={{ r: 6, fill: SERIES, stroke: SURFACE, strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </figure>
      ) : (
        <div className="max-h-72 overflow-y-auto rounded-xl border border-line">
          <table className="w-full text-sm">
            <caption className="sr-only">{t('trend.tableCaption')}</caption>
            <thead className="sticky top-0 bg-raised text-start text-xs text-muted">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">{t('trend.date')}</th>
                <th scope="col" className="px-3 py-2 text-end font-medium">{t('trend.mean')}</th>
                <th scope="col" className="px-3 py-2 text-end font-medium">{t('trend.min')}</th>
                <th scope="col" className="px-3 py-2 text-end font-medium">{t('trend.max')}</th>
                <th scope="col" className="px-3 py-2 text-end font-medium">{t('trend.sessionsColumn')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line tabular-nums">
              {points.map((p) => (
                <tr key={p.date}>
                  <td className="px-3 py-2">{formatCalendarDate(p.date, 'medium')}</td>
                  <td className="px-3 py-2 text-end">{formatNumber(p.mean, 1)}</td>
                  <td className="px-3 py-2 text-end text-muted">{formatNumber(p.min, 0)}</td>
                  <td className="px-3 py-2 text-end text-muted">{formatNumber(p.max, 0)}</td>
                  <td className="px-3 py-2 text-end text-muted">{p.sessions}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
