import { CheckCircle2, CircleDashed, CircleSlash, FlaskConical, Gauge, XCircle } from 'lucide-react'

import { useT } from '@/i18n'
import { commonMessages } from '@/i18n/common'
import { translate } from '@/i18n/core'
import type { QualityClass, SessionStatus, ValueStatus } from '@/types/api'

import { Badge, type BadgeTone } from './Badge'

/** How a physiological value should be interpreted. Always icon + label, never color alone. */
export const VALUE_STATUS: Record<ValueStatus, { tone: BadgeTone; icon: typeof CheckCircle2 }> = {
  MEASURED: { tone: 'green', icon: CheckCircle2 },
  ESTIMATED: { tone: 'cyan', icon: Gauge },
  EXPERIMENTAL: { tone: 'warning', icon: FlaskConical },
  UNAVAILABLE: { tone: 'neutral', icon: CircleSlash },
}

/** Label and explanation of a value status in the current interface language. */
export function valueStatusText(status: ValueStatus): { label: string; description: string } {
  return {
    label: translate(commonMessages, `valueStatus.${status}.label`),
    description: translate(commonMessages, `valueStatus.${status}.description`),
  }
}

export function ValueStatusBadge({ status }: { status: ValueStatus }) {
  const t = useT(commonMessages)
  const { tone, icon: Icon } = VALUE_STATUS[status]
  return (
    <Badge tone={tone} title={t(`valueStatus.${status}.description`)}>
      <Icon className="h-3 w-3" aria-hidden="true" />
      {t(`valueStatus.${status}.label`)}
    </Badge>
  )
}

const QUALITY_TONE: Record<QualityClass, BadgeTone> = {
  EXCELLENT: 'green',
  GOOD: 'green',
  FAIR: 'warning',
  POOR: 'danger',
  UNUSABLE: 'danger',
}

export function QualityBadge({ quality }: { quality: QualityClass | null }) {
  const t = useT(commonMessages)
  if (!quality) {
    return (
      <Badge tone="neutral">
        <CircleSlash className="h-3 w-3" aria-hidden="true" />
        {t('quality.notAssessed')}
      </Badge>
    )
  }
  const tone = QUALITY_TONE[quality]
  const Icon = tone === 'green' ? CheckCircle2 : tone === 'warning' ? CircleDashed : XCircle
  return (
    <Badge tone={tone}>
      <Icon className="h-3 w-3" aria-hidden="true" />
      {t(`quality.${quality}`)}
    </Badge>
  )
}

const SESSION_TONE: Record<SessionStatus, BadgeTone> = {
  PENDING: 'neutral',
  IN_PROGRESS: 'cyan',
  COMPLETED: 'green',
  FAILED: 'danger',
  CANCELLED: 'neutral',
}

export function SessionStatusBadge({ status }: { status: SessionStatus }) {
  const t = useT(commonMessages)
  const tone = SESSION_TONE[status]
  const Icon = tone === 'green' ? CheckCircle2 : tone === 'danger' ? XCircle : CircleDashed
  return (
    <Badge tone={tone}>
      <Icon className="h-3 w-3" aria-hidden="true" />
      {t(`sessionStatus.${status}`)}
    </Badge>
  )
}
