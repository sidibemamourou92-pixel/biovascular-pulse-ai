/**
 * Pulse waveform plot. Single series in brand cyan (no legend; the card title
 * names it), hairline grid, possible motion artifacts shaded in amber with a
 * labelled key. Values are z-scores in arbitrary units, so there is no value
 * axis and no per-point tooltip; the exact data is available as CSV.
 */
import { useT } from '@/i18n'

import { analysisMessages } from '../i18n'

const W = 1000
const H = 200
const Y_LIMIT = 3.5
const SERIES = '#00D4FF'
const GRID = '#1E3553'
const MOTION = 'rgba(255, 181, 71, 0.16)'

function ticks(min: number, max: number): number[] {
  const span = max - min
  const step = span <= 12 ? 2 : span <= 40 ? 5 : span <= 90 ? 10 : 20
  const out: number[] = []
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(Math.round(v * 1000) / 1000)
  return out
}

export function Waveform({
  t,
  values,
  motion,
  domain,
  label,
  formatTick = (v) => `${v} s`,
}: {
  t: readonly number[]
  values: readonly number[]
  motion?: readonly boolean[]
  domain: [number, number]
  label: string
  formatTick?: (value: number) => string
}) {
  const tr = useT(analysisMessages)
  const [min, max] = domain
  const x = (v: number) => ((v - min) / (max - min || 1)) * W
  const y = (v: number) => H / 2 - (Math.max(-Y_LIMIT, Math.min(Y_LIMIT, v)) / Y_LIMIT) * (H / 2 - 6)

  let path = ''
  for (let i = 0; i < t.length; i++) path += `${i ? 'L' : 'M'}${x(t[i]).toFixed(1)} ${y(values[i]).toFixed(1)}`

  const bands: [number, number][] = []
  if (motion) {
    let start = -1
    for (let i = 0; i <= motion.length; i++) {
      if (i < motion.length && motion[i]) {
        if (start < 0) start = i
      } else if (start >= 0) {
        bands.push([t[start], t[Math.min(i, t.length - 1)]])
        start = -1
      }
    }
  }
  const tickValues = ticks(min, max)

  return (
    <figure className="space-y-1.5" dir="ltr">
      <div className="relative h-40 w-full sm:h-44">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="h-full w-full"
          role="img"
          aria-label={label}
        >
          {bands.map(([a, b], i) => (
            <rect key={i} x={x(a)} y={0} width={Math.max(2, x(b) - x(a))} height={H} fill={MOTION} />
          ))}
          {tickValues.map((v) => (
            <line key={v} x1={x(v)} x2={x(v)} y1={0} y2={H} stroke={GRID} strokeWidth={1} vectorEffect="non-scaling-stroke" />
          ))}
          <line x1={0} x2={W} y1={H / 2} y2={H / 2} stroke={GRID} strokeWidth={1} vectorEffect="non-scaling-stroke" />
          <path
            d={path}
            fill="none"
            stroke={SERIES}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </div>
      <div className="relative h-4 text-[0.7rem] text-muted tabular-nums" aria-hidden="true">
        {tickValues.map((v) => (
          <span
            key={v}
            className="absolute -translate-x-1/2 whitespace-nowrap"
            style={{ left: `${(x(v) / W) * 100}%` }}
          >
            {formatTick(v)}
          </span>
        ))}
      </div>
      {bands.length > 0 && (
        <figcaption className="flex items-center gap-2 pt-1 text-xs text-muted">
          <span className="h-3 w-3 rounded-sm" style={{ background: 'rgba(255, 181, 71, 0.45)' }} aria-hidden="true" />
          {tr('waveform.motion')}
        </figcaption>
      )}
    </figure>
  )
}
