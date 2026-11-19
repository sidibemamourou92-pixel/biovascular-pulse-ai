import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Save } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Checkbox } from '@/components/ui/Field'
import { Trans, useT } from '@/i18n'
import { errorMessage } from '@/lib/api'
import { formatDateTime } from '@/lib/format'

import { analysisMessages } from '../i18n'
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
  const t = useT(analysisMessages)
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
      <Alert
        tone="success"
        title={participant ? t('save.savedParticipant', { code: participant.code }) : t('save.savedMine')}
      >
        {failed ? `${t('save.savedFailed')} ` : ''}
        <Link
          to={participant ? `/app/participants/${participant.id}` : '/app'}
          className="font-medium text-cyan underline-offset-4 hover:underline"
        >
          {participant ? t('save.openParticipant') : t('save.openDashboard')}
        </Link>
      </Alert>
    )
  }

  return (
    <div className="space-y-3 rounded-xl border border-line bg-canvas/50 p-4">
      <p className="flex items-center gap-2 text-sm font-medium">
        <Save className="h-4 w-4 text-cyan" aria-hidden="true" />
        {participant ? t('save.titleParticipant', { code: participant.code }) : t('save.titleMine')}
      </p>
      <p className="text-sm text-muted">
        {t('save.stored', {
          algorithm: input.algorithm,
          failed: failed ? t('save.storedFailed') : '',
          variability: input.variability ? t('save.storedVariability') : '',
        })}
      </p>
      {participant ? (
        <p className="flex items-start gap-2 text-sm text-muted">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green" aria-hidden="true" />
          <span>
            {t('save.participantConsent', {
              code: participant.code,
              given: participant.consentGrantedAt
                ? t('save.givenOn', { date: formatDateTime(participant.consentGrantedAt) })
                : '',
            })}
          </span>
        </p>
      ) : consents.isPending ? null : active ? (
        <p className="flex items-start gap-2 text-sm text-muted">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green" aria-hidden="true" />
          <span>
            <Trans
              text={t('save.consented', { on: grantedAt ? t('save.consentedOn', { date: formatDateTime(grantedAt) }) : '' })}
              tags={{
                link: (chunk) => (
                  <Link to="/app/settings" className="text-cyan underline-offset-4 hover:underline">
                    {chunk}
                  </Link>
                ),
              }}
            />
          </span>
        </p>
      ) : (
        <Checkbox checked={consent} onChange={(e) => setConsent(e.target.checked)} label={t('save.consentLabel')} />
      )}
      {consents.isError && <Alert tone="danger">{errorMessage(consents.error)}</Alert>}
      {save.isError && <Alert tone="danger">{errorMessage(save.error)}</Alert>}
      <Button
        size="sm"
        disabled={!participant && (consents.isPending || (!active && !consent))}
        loading={save.isPending}
        onClick={() => save.mutate()}
      >
        {t('save.submit')}
      </Button>
    </div>
  )
}
