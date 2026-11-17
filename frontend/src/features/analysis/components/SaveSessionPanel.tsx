import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Save } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Checkbox } from '@/components/ui/Field'
import { errorMessage } from '@/lib/api'
import { formatDateTime } from '@/lib/format'

import {
  CONSENTS_QUERY_KEY,
  fetchConsents,
  hasActiveStorageConsent,
  saveMeasurement,
  type SaveInput,
} from '../measurementApi'

export interface MeasuredParticipant {
  id: string
  code: string
  consentGrantedAt: string | null
}

export function SaveSessionPanel({
  input,
  participant,
}: {
  input: Omit<SaveInput, 'consent' | 'participantId'>
  participant?: MeasuredParticipant | null
}) {
  const queryClient = useQueryClient()
  const [consent, setConsent] = useState(false)
  // Saving to a participant's record relies on the participant's own consent, not the professional's.
  const consents = useQuery({ queryKey: CONSENTS_QUERY_KEY, queryFn: fetchConsents, enabled: !participant })
  const active = hasActiveStorageConsent(consents.data)
  const grantedAt = consents.data?.find((c) => c.consent_type === 'CLOUD_MEASUREMENT_STORAGE' && c.active)?.granted_at
  const save = useMutation({
    mutationFn: () =>
      saveMeasurement({ ...input, consent: participant ? false : active || consent, participantId: participant?.id }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: participant ? ['participants'] : ['measurements'] })
      void queryClient.invalidateQueries({ queryKey: CONSENTS_QUERY_KEY })
    },
  })
  const failed = input.estimate.status === 'failed'

  if (save.isSuccess) {
    return (
      <Alert tone="success" title={participant ? `Saved to ${participant.code}'s record` : 'Saved to your history'}>
        {failed ? 'The attempt was saved as failed, without a value. ' : ''}
        <Link
          to={participant ? `/app/participants/${participant.id}` : '/app'}
          className="font-medium text-cyan underline-offset-4 hover:underline"
        >
          {participant ? 'Open the participant' : 'Open the dashboard'}
        </Link>
      </Alert>
    )
  }

  return (
    <div className="space-y-3 rounded-xl border border-line bg-canvas/50 p-4">
      <p className="flex items-center gap-2 text-sm font-medium">
        <Save className="h-4 w-4 text-cyan" aria-hidden="true" />
        {participant ? `Save to ${participant.code}'s record (optional)` : 'Save to your history (optional)'}
      </p>
      <p className="text-sm text-muted">
        Only derived values are stored: the {input.algorithm} heart-rate result
        {failed ? ' (saved as failed, without a value)' : ''}, its confidence and the quality of each analysis window
        {input.variability ? ', plus the experimental pulse-rate variability and breathing results' : ''}. No video,
        images, colour samples or individual beat times.
      </p>
      {participant ? (
        <p className="flex items-start gap-2 text-sm text-muted">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green" aria-hidden="true" />
          <span>
            Saved to participant {participant.code}&apos;s record under their own consent
            {participant.consentGrantedAt ? `, given on ${formatDateTime(participant.consentGrantedAt)}` : ''}.
          </span>
        </p>
      ) : consents.isPending ? null : active ? (
        <p className="flex items-start gap-2 text-sm text-muted">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green" aria-hidden="true" />
          <span>
            You consented to storing measurements
            {grantedAt ? ` on ${formatDateTime(grantedAt)}` : ''}. You can withdraw this consent in{' '}
            <Link to="/app/settings" className="text-cyan underline-offset-4 hover:underline">
              Settings
            </Link>
            .
          </span>
        </p>
      ) : (
        <Checkbox
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
          label="I consent to BioVascular Pulse AI storing these derived measurements in my account. I can withdraw this consent at any time in Settings, which also deletes my stored measurement history."
        />
      )}
      {consents.isError && <Alert tone="danger">{errorMessage(consents.error)}</Alert>}
      {save.isError && <Alert tone="danger">{errorMessage(save.error)}</Alert>}
      <Button
        size="sm"
        disabled={!participant && (consents.isPending || (!active && !consent))}
        loading={save.isPending}
        onClick={() => save.mutate()}
      >
        Save to history
      </Button>
    </div>
  )
}
