import { BarChart3, Table2 } from 'lucide-react'
import { useState } from 'react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts'

import { useT } from '@/i18n'
import { commonMessages } from '@/i18n/common'
import { formatNumber } from '@/lib/format'

import { analysisMessages } from '../i18n'
import type { HeartRateEstimate, WindowStatus } from '../signal/heartRate'

// Chart tokens (docs/DESIGN_SYSTEM.md): one series in brand cyan; reference line in muted ink.
const SERIES = '#00D4FF'
const SURFACE = '#0D1F35'
const GRID = '#1E3553'
const AXIS_TEXT = '#91A4B7'

interface Row {
  mid: number
  start: number
  end: number
  /** Only accepted windows are plotted; rejected ones leave a gap. */
  bpm: number | null
  rawBpm: number | null
  snr: number | null
  status: WindowStatus
}

function WindowTooltip({ active, payload }: TooltipContentProps<number, string>) {
  const t = useT(analysisMessages)
  if (!active || !payload?.length) return null
  const row = payload[0].payload as Row
  return (
    <div className="rounded-xl border border-line-strong bg-canvas/95 px-3 py-2.5 text-sm shadow-xl">
      <p className="text-xs text-muted">
        {t('windows.range', { start: formatNumber(row.start, 0), end: formatNumber(row.end, 0) })}
      </p>
      <p className="mt-1 flex items-center gap-2">
        <span className="h-0.5 w-3 rounded-full" style={{ background: SERIES }} aria-hidden="true" />
        <span className="font-semibold text-ink">
          {row.bpm !== null ? `${formatNumber(row.bpm, 1)} bpm` : t('windows.notUsed')}
        </span>
      </p>
      <p className="mt-0.5 ps-5 text-xs text-muted">
        {t(`windows.status.${row.status}`)}
        {row.snr !== null && ` · SNR ${formatNumber(row.snr, 1)} dB`}
      </p>
    </div>
  )
}

export function HeartRateWindowsChart({ estimate, t0Ms }: { estimate: HeartRateEstimate; t0Ms: number }) {
  const t = useT(analysisMessages)
  const tc = useT(commonMessages)
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const rows: Row[] = estimate.windows.map((w) => {
    const start = (w.startMs - t0Ms) / 1000
    const end = (w.endMs - t0Ms) / 1000
    return {
      mid: (start + end) / 2,
      start,
      end,
      bpm: w.status === 'valid' ? w.heartRateBpm : null,
      rawBpm: w.heartRateBpm,
      snr: w.snrDb,
      status: w.status,
    }
  })
  const accepted = rows.filter((r) => r.bpm !== null).length
  // With no accepted window there is nothing to plot; the table explains each rejection.
  const shown = accepted === 0 ? 'table' : view

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
          {t('windows.heading', { accepted, total: rows.length })}
          {estimate.heartRateBpm !== null && (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="inline-block w-4 border-t border-dashed border-muted" aria-hidden="true" />
              {t('windows.sessionEstimate', { bpm: formatNumber(estimate.heartRateBpm, 0) })}
            </span>
          )}
        </p>
        {accepted > 0 && (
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
        <figure aria-label={t('windows.chartLabel')} className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
              <CartesianGrid stroke={GRID} strokeWidth={1} vertical={false} />
              <XAxis
                dataKey="mid"
                type="number"
                domain={['dataMin', 'dataMax']}
                tickFormatter={(v: number) => `${Math.round(v)} s`}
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
              {estimate.heartRateBpm !== null && (
                <ReferenceLine y={estimate.heartRateBpm} stroke={AXIS_TEXT} strokeDasharray="4 4" />
              )}
              <Tooltip
                content={(props) => <WindowTooltip {...(props as TooltipContentProps<number, string>)} />}
                cursor={{ stroke: AXIS_TEXT, strokeWidth: 1 }}
                isAnimationActive={false}
              />
              <Line
                dataKey="bpm"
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
            </LineChart>
          </ResponsiveContainer>
        </figure>
      ) : (
        <div className="max-h-64 overflow-y-auto rounded-xl border border-line">
          <table className="w-full text-sm">
            <caption className="sr-only">{t('windows.chartLabel')}</caption>
            <thead className="sticky top-0 bg-raised text-start text-xs text-muted">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  {t('windows.window')}
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  {t('windows.status_')}
                </th>
                <th scope="col" className="px-3 py-2 text-end font-medium">
                  bpm
                </th>
                <th scope="col" className="px-3 py-2 text-end font-medium">
                  {t('windows.snrColumn')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line tabular-nums">
              {rows.map((r) => (
                <tr key={r.start}>
                  <td className="px-3 py-2">
                    {formatNumber(r.start, 0)}–{formatNumber(r.end, 0)} s
                  </td>
                  <td className="px-3 py-2 text-muted">{t(`windows.status.${r.status}`)}</td>
                  <td className={r.bpm === null ? 'px-3 py-2 text-end text-muted' : 'px-3 py-2 text-end'}>
                    {r.rawBpm === null ? '—' : formatNumber(r.rawBpm, 1)}
                  </td>
                  <td className="px-3 py-2 text-end text-muted">{r.snr === null ? '—' : formatNumber(r.snr, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
