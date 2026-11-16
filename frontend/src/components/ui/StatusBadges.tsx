import { CheckCircle2, CircleDashed, CircleSlash, FlaskConical, Gauge, XCircle } from 'lucide-react'

import type { QualityClass, SessionStatus, ValueStatus } from '@/types/api'

import { Badge, type BadgeTone } from './Badge'

/** How a physiological value should be interpreted. Always icon + label, never color alone. */
export const VALUE_STATUS: Record<
  ValueStatus,
  { label: string; tone: BadgeTone; icon: typeof CheckCircle2; description: string }
> = {
  MEASURED: {
    label: 'Measured',
    tone: 'green',
    icon: CheckCircle2,
    description: 'Derived directly from a signal that passed all quality checks.',
  },
  ESTIMATED: {
    label: 'Estimated',
    tone: 'cyan',
    icon: Gauge,
    description: 'Computed from the signal with reduced confidence; interpret as an approximation.',
  },
  EXPERIMENTAL: {
    label: 'Experimental',
    tone: 'warning',
    icon: FlaskConical,
    description: 'Produced by a module still under scientific validation. Not for decision-making.',
  },
  UNAVAILABLE: {
    label: 'Unavailable',
    tone: 'neutral',
    icon: CircleSlash,
    description: 'No value: the signal was insufficient or the measurement has not been taken.',
  },
}

export function ValueStatusBadge({ status }: { status: ValueStatus }) {
  const { label, tone, icon: Icon, description } = VALUE_STATUS[status]
  return (
    <Badge tone={tone} title={description}>
      <Icon className="h-3 w-3" aria-hidden="true" />
      {label}
    </Badge>
  )
}

const QUALITY: Record<QualityClass, { label: string; tone: BadgeTone }> = {
  EXCELLENT: { label: 'Excellent', tone: 'green' },
  GOOD: { label: 'Good', tone: 'green' },
  FAIR: { label: 'Fair', tone: 'warning' },
  POOR: { label: 'Poor', tone: 'danger' },
  UNUSABLE: { label: 'Unusable', tone: 'danger' },
}

export function QualityBadge({ quality }: { quality: QualityClass | null }) {
  if (!quality) {
    return (
      <Badge tone="neutral">
        <CircleSlash className="h-3 w-3" aria-hidden="true" />
        Not assessed
      </Badge>
    )
  }
  const { label, tone } = QUALITY[quality]
  const Icon = tone === 'green' ? CheckCircle2 : tone === 'warning' ? CircleDashed : XCircle
  return (
    <Badge tone={tone}>
      <Icon className="h-3 w-3" aria-hidden="true" />
      {label} quality
    </Badge>
  )
}

const SESSION: Record<SessionStatus, { label: string; tone: BadgeTone }> = {
  PENDING: { label: 'Pending', tone: 'neutral' },
  IN_PROGRESS: { label: 'In progress', tone: 'cyan' },
  COMPLETED: { label: 'Completed', tone: 'green' },
  FAILED: { label: 'Measurement failed', tone: 'danger' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
}

export function SessionStatusBadge({ status }: { status: SessionStatus }) {
  const { label, tone } = SESSION[status]
  const Icon = tone === 'green' ? CheckCircle2 : tone === 'danger' ? XCircle : CircleDashed
  return (
    <Badge tone={tone}>
      <Icon className="h-3 w-3" aria-hidden="true" />
      {label}
    </Badge>
  )
}
