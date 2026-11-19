import { AlertTriangle, CheckCircle2, CircleDashed, Gauge, Move, ScanFace, Sun, XCircle } from 'lucide-react'

import { useT } from '@/i18n'
import { cn } from '@/lib/cn'

import { analysisMessages, assessmentMessage } from '../i18n'
import type { Assessment, Indicator, Level, LiveAssessments } from '../quality'

const LEVEL: Record<Level, { icon: typeof CheckCircle2; text: string; bar: string; track: string }> = {
  good: { icon: CheckCircle2, text: 'text-green', bar: 'bg-green', track: 'bg-green/15' },
  fair: { icon: AlertTriangle, text: 'text-warning', bar: 'bg-warning', track: 'bg-warning/15' },
  poor: { icon: XCircle, text: 'text-danger', bar: 'bg-danger', track: 'bg-danger/15' },
  unknown: { icon: CircleDashed, text: 'text-muted', bar: 'bg-muted', track: 'bg-raised' },
}

const ROWS: { key: Indicator; icon: typeof Sun }[] = [
  { key: 'position', icon: ScanFace },
  { key: 'lighting', icon: Sun },
  { key: 'motion', icon: Move },
  { key: 'frameRate', icon: Gauge },
]

function IndicatorRow({
  indicator,
  icon: Icon,
  assessment,
}: {
  indicator: Indicator
  icon: typeof Sun
  assessment: Assessment | null
}) {
  const t = useT(analysisMessages)
  const level = LEVEL[assessment?.level ?? 'unknown']
  const StatusIcon = level.icon
  const score = assessment?.score ?? 0
  const title = t(`quality.rows.${indicator}`)
  return (
    <li className="space-y-2 py-3 first:pt-0 last:pb-0">
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-sm font-medium text-ink">
          <Icon className="h-4 w-4 text-muted" aria-hidden="true" />
          {title}
        </span>
        <span className={cn('inline-flex items-center gap-1 text-xs font-semibold', level.text)}>
          <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
          {t(`quality.levels.${assessment?.level ?? 'unknown'}`)}
        </span>
      </div>
      <div
        className={cn('h-1.5 overflow-hidden rounded-full', level.track)}
        role="meter"
        aria-label={t('quality.meter', { title })}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={assessment?.score == null ? undefined : Math.round(score * 100)}
      >
        <div
          className={cn('h-full rounded-full transition-[width] duration-300', level.bar)}
          style={{ width: `${assessment?.score == null ? 0 : Math.max(4, score * 100)}%` }}
        />
      </div>
      <p className="text-xs leading-relaxed text-muted">
        {assessment ? assessmentMessage(indicator, assessment) : t('quality.waiting')}
      </p>
    </li>
  )
}

export function QualityPanel({ assessments }: { assessments: LiveAssessments | null }) {
  const t = useT(analysisMessages)
  return (
    <ul className="divide-y divide-line" aria-label={t('quality.label')}>
      {ROWS.map((row) => (
        <IndicatorRow key={row.key} indicator={row.key} icon={row.icon} assessment={assessments?.[row.key] ?? null} />
      ))}
    </ul>
  )
}
