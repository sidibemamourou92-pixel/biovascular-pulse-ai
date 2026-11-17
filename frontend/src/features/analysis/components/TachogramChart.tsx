import { BarChart3, Table2 } from 'lucide-react'
import { useState } from 'react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts'

import { formatNumber } from '@/lib/format'

import type { BeatSeries, IntervalStatus } from '../signal/prv'

// Chart tokens (docs/DESIGN_SYSTEM.md): one series in brand cyan.
const SERIES = '#00D4FF'
const SURFACE = '#0D1F35'
const GRID = '#1E3553'
const AXIS_TEXT = '#91A4B7'

export const INTERVAL_STATUS_LABEL: Record<IntervalStatus, string> = {
  accepted: 'Accepted',
  motion: 'Rejected · movement',
  out_of_range: 'Rejected · out of range',
  outlier: 'Rejected · irregular detection',
}

interface Row {
  t: number
  /** Only accepted intervals are plotted; rejected ones leave a gap. */
  ibi: number | null
  rawIbi: number
  status: IntervalStatus
}

function IntervalTooltip({ active, payload }: TooltipContentProps<number, string>) {
  if (!active || !payload?.length) return null
  const row = payload[0].payload as Row
  return (
    <div className="rounded-xl border border-line-strong bg-canvas/95 px-3 py-2.5 text-sm shadow-xl">
      <p className="text-xs text-muted">Beat at {formatNumber(row.t, 1)} s</p>
      <p className="mt-1 flex items-center gap-2">
        <span className="h-0.5 w-3 rounded-full" style={{ background: SERIES }} aria-hidden="true" />
        <span className="font-semibold text-ink">{formatNumber(row.rawIbi, 0)} ms</span>
      </p>
      <p className="mt-0.5 pl-5 text-xs text-muted">{INTERVAL_STATUS_LABEL[row.status]}</p>
    </div>
  )
}

/** Inter-beat intervals over time (tachogram). `offsetS` maps beat times onto the session time axis. */
export function TachogramChart({ series, offsetS }: { series: BeatSeries; offsetS: number }) {
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const rows: Row[] = series.intervals.map((i) => ({
    t: i.endS + offsetS,
    ibi: i.status === 'accepted' ? i.ibiS * 1000 : null,
    rawIbi: i.ibiS * 1000,
    status: i.status,
  }))
  const accepted = rows.filter((r) => r.ibi !== null).length
  const shown = accepted === 0 ? 'table' : view

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">
          Interval between beats · {accepted} of {rows.length} intervals accepted
        </p>
        {accepted > 0 && (
          <button
            type="button"
            onClick={() => setView((v) => (v === 'chart' ? 'table' : 'chart'))}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted hover:bg-raised hover:text-ink"
            aria-pressed={view === 'table'}
          >
            {view === 'chart' ? <Table2 className="h-3.5 w-3.5" /> : <BarChart3 className="h-3.5 w-3.5" />}
            {view === 'chart' ? 'Show as table' : 'Show as chart'}
          </button>
        )}
      </div>
      {shown === 'chart' ? (
        <figure aria-label="Interval between beats over time" className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows} margin={{ top: 8, right: 12, bottom: 4, left: 4 }}>
              <CartesianGrid stroke={GRID} strokeWidth={1} vertical={false} />
              <XAxis
                dataKey="t"
                type="number"
                domain={['dataMin', 'dataMax']}
                tickFormatter={(v: number) => `${Math.round(v)} s`}
                tick={{ fill: AXIS_TEXT, fontSize: 12 }}
                axisLine={{ stroke: GRID }}
                tickLine={false}
                minTickGap={24}
              />
              <YAxis
                domain={[
                  (min: number) => Math.floor((min - 20) / 10) * 10,
                  (max: number) => Math.ceil((max + 20) / 10) * 10,
                ]}
                allowDecimals={false}
                tick={{ fill: AXIS_TEXT, fontSize: 12 }}
                axisLine={false}
                tickLine={false}
                width={44}
                tickFormatter={(v: number) => `${v}`}
                label={{ value: 'ms', position: 'insideTopLeft', fill: AXIS_TEXT, fontSize: 11, dy: -4 }}
              />
              <Tooltip
                content={(props) => <IntervalTooltip {...(props as TooltipContentProps<number, string>)} />}
                cursor={{ stroke: AXIS_TEXT, strokeWidth: 1 }}
                isAnimationActive={false}
              />
              <Line
                dataKey="ibi"
                type="linear"
                stroke={SERIES}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                connectNulls={false}
                dot={{ r: 2.5, fill: SERIES, stroke: SURFACE, strokeWidth: 1.5 }}
                activeDot={{ r: 5, fill: SERIES, stroke: SURFACE, strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </figure>
      ) : (
        <div className="max-h-64 overflow-y-auto rounded-xl border border-line">
          <table className="w-full text-sm">
            <caption className="sr-only">Interval between beats</caption>
            <thead className="sticky top-0 bg-raised text-left text-xs text-muted">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  Beat at
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Status
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Interval (ms)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line tabular-nums">
              {rows.map((r) => (
                <tr key={r.t}>
                  <td className="px-3 py-2">{formatNumber(r.t, 1)} s</td>
                  <td className="px-3 py-2 text-muted">{INTERVAL_STATUS_LABEL[r.status]}</td>
                  <td className={r.ibi === null ? 'px-3 py-2 text-right text-muted' : 'px-3 py-2 text-right'}>
                    {formatNumber(r.rawIbi, 0)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
