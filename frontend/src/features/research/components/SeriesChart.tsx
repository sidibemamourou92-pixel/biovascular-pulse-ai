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

import { formatNumber } from '@/lib/format'

// Chart tokens (docs/DESIGN_SYSTEM.md): one series per chart in cyan; reference lines in muted ink.
const SERIES = '#00D4FF'
const GRID = '#1E3553'
const AXIS_TEXT = '#91A4B7'

export interface Point {
  x: number
  y: number
}

/** Evenly thin a dense series for display; exports keep every sample. */
export function thin(points: Point[], max = 900): Point[] {
  if (points.length <= max) return points
  const step = points.length / max
  return Array.from({ length: max }, (_, i) => points[Math.floor(i * step)])
}

function ChartTooltip({
  active,
  payload,
  xUnit,
  yUnit,
  yDigits,
}: TooltipContentProps<number, string> & { xUnit: string; yUnit: string; yDigits: number }) {
  if (!active || !payload?.length) return null
  const p = payload[0].payload as Point
  return (
    <div className="rounded-xl border border-line-strong bg-canvas/95 px-3 py-2 text-sm shadow-xl">
      <p className="text-xs text-muted">
        {formatNumber(p.x, 1)} {xUnit}
      </p>
      <p className="font-semibold text-ink tabular-nums">
        {formatNumber(p.y, yDigits)} {yUnit}
      </p>
    </div>
  )
}

/** Single-series line chart for small multiples (traces, spectra). */
export function SeriesChart({
  points,
  label,
  xUnit,
  yUnit,
  yDigits = 2,
  referenceX,
  height = 'h-36',
}: {
  points: Point[]
  label: string
  xUnit: string
  yUnit: string
  yDigits?: number
  referenceX?: number | null
  height?: string
}) {
  return (
    <figure aria-label={label} className={`${height} w-full`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={thin(points)} margin={{ top: 6, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={GRID} strokeWidth={1} vertical={false} />
          <XAxis
            dataKey="x"
            type="number"
            domain={['dataMin', 'dataMax']}
            tickFormatter={(v: number) => `${Math.round(v)}`}
            tick={{ fill: AXIS_TEXT, fontSize: 11 }}
            axisLine={{ stroke: GRID }}
            tickLine={false}
            minTickGap={28}
          />
          <YAxis
            tick={{ fill: AXIS_TEXT, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={40}
            tickFormatter={(v: number) => formatNumber(v, Math.abs(v) < 10 ? 1 : 0)}
          />
          {referenceX != null && <ReferenceLine x={referenceX} stroke={AXIS_TEXT} strokeDasharray="4 4" />}
          <Tooltip
            content={(props) => (
              <ChartTooltip
                {...(props as TooltipContentProps<number, string>)}
                xUnit={xUnit}
                yUnit={yUnit}
                yDigits={yDigits}
              />
            )}
            cursor={{ stroke: AXIS_TEXT, strokeWidth: 1 }}
            isAnimationActive={false}
          />
          <Line
            dataKey="y"
            type="linear"
            stroke={SERIES}
            strokeWidth={1.5}
            dot={false}
            activeDot={{ r: 4, fill: SERIES, stroke: '#0D1F35', strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </figure>
  )
}
