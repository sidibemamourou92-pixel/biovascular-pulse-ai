import { CheckCircle2, CircleSlash, Clock, XCircle } from 'lucide-react'

import { Badge } from '@/components/ui/Badge'
import { useT } from '@/i18n'

import type { Participant } from '../api'
import { professionalMessages } from '../i18n'

/** Consent state of a participant — always icon + label. */
export function ConsentStatusBadge({ participant }: { participant: Participant }) {
  const t = useT(professionalMessages)
  if (participant.consent?.active) {
    return (
      <Badge tone="green">
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
        {t('badge.active')}
      </Badge>
    )
  }
  if (participant.status === 'WITHDRAWN') {
    return (
      <Badge tone="neutral">
        <CircleSlash className="h-3 w-3" aria-hidden="true" />
        {t('badge.withdrawn')}
      </Badge>
    )
  }
  if (!participant.invitation_pending) {
    return (
      <Badge tone="danger">
        <XCircle className="h-3 w-3" aria-hidden="true" />
        {t('badge.expired')}
      </Badge>
    )
  }
  return (
    <Badge tone="warning">
      <Clock className="h-3 w-3" aria-hidden="true" />
      {t('badge.awaiting')}
    </Badge>
  )
}
