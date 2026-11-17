import { CheckCircle2, CircleSlash, Clock, XCircle } from 'lucide-react'

import { Badge } from '@/components/ui/Badge'

import type { Participant } from '../api'

/** Consent state of a participant — always icon + label. */
export function ConsentStatusBadge({ participant }: { participant: Participant }) {
  if (participant.consent?.active) {
    return (
      <Badge tone="green">
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
        Consent active
      </Badge>
    )
  }
  if (participant.status === 'WITHDRAWN') {
    return (
      <Badge tone="neutral">
        <CircleSlash className="h-3 w-3" aria-hidden="true" />
        Consent withdrawn
      </Badge>
    )
  }
  if (!participant.invitation_pending) {
    return (
      <Badge tone="danger">
        <XCircle className="h-3 w-3" aria-hidden="true" />
        Invitation expired
      </Badge>
    )
  }
  return (
    <Badge tone="warning">
      <Clock className="h-3 w-3" aria-hidden="true" />
      Awaiting consent
    </Badge>
  )
}
