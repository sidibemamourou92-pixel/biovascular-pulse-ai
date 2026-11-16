import { AlertTriangle, CheckCircle2, CircleDashed, Gauge, Move, ScanFace, Sun, XCircle } from 'lucide-react'

import { cn } from '@/lib/cn'

import type { Assessment, Level, LiveAssessments } from '../quality'

const LEVEL: Record<Level, { label: string; icon: typeof CheckCircle2; text: string; bar: string; track: string }> = {
  good: { label: 'Good', icon: CheckCircle2, text: 'text-green', bar: 'bg-green', track: 'bg-green/15' },
  fair: { label: 'Fair', icon: AlertTriangle, text: 'text-warning', bar: 'bg-warning', track: 'bg-warning/15' },
  poor: { label: 'Insufficient', icon: XCircle, text: 'text-danger', bar: 'bg-danger', track: 'bg-danger/15' },
  unknown: { label: 'Checking', icon: CircleDashed, text: 'text-muted', bar: 'bg-muted', track: 'bg-raised' },
}

const ROWS: { key: keyof LiveAssessments; title: string; icon: typeof Sun }[] = [
  { key: 'position', title: 'Face position', icon: ScanFace },
  { key: 'lighting', title: 'Lighting', icon: Sun },
  { key: 'motion', title: 'Movement', icon: Move },
  { key: 'frameRate', title: 'Frame rate', icon: Gauge },
]

function Indicator({ title, icon: Icon, assessment }: { title: string; icon: typeof Sun; assessment: Assessment }) {
  const level = LEVEL[assessment.level]
  const StatusIcon = level.icon
  const score = assessment.score ?? 0
  return (
    <li className="space-y-2 py-3 first:pt-0 last:pb-0">
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-sm font-medium text-ink">
          <Icon className="h-4 w-4 text-muted" aria-hidden="true" />
          {title}
        </span>
        <span className={cn('inline-flex items-center gap-1 text-xs font-semibold', level.text)}>
          <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
          {level.label}
        </span>
      </div>
      <div
        className={cn('h-1.5 overflow-hidden rounded-full', level.track)}
        role="meter"
        aria-label={`${title} quality`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={assessment.score === null ? undefined : Math.round(score * 100)}
      >
        <div
          className={cn('h-full rounded-full transition-[width] duration-300', level.bar)}
          style={{ width: `${assessment.score === null ? 0 : Math.max(4, score * 100)}%` }}
        />
      </div>
      <p className="text-xs leading-relaxed text-muted">{assessment.message}</p>
    </li>
  )
}

const WAITING: Assessment = { status: 'unknown', level: 'unknown', score: null, message: 'Starts when the camera is on.' }

export function QualityPanel({ assessments }: { assessments: LiveAssessments | null }) {
  return (
    <ul className="divide-y divide-line" aria-label="Measurement conditions">
      {ROWS.map((row) => (
        <Indicator key={row.key} title={row.title} icon={row.icon} assessment={assessments?.[row.key] ?? WAITING} />
      ))}
    </ul>
  )
}
