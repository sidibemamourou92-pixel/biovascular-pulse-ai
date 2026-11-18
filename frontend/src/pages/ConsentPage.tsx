import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { useLocation } from 'react-router'

import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Dialog } from '@/components/ui/Dialog'
import { Checkbox } from '@/components/ui/Field'
import { PageLoader } from '@/components/ui/Spinner'
import { acceptConsent, viewConsent, withdrawConsent, type ConsentView } from '@/features/professional/api'
import { useLocale, useT } from '@/i18n'
import { ApiError, errorMessage } from '@/lib/api'
import { formatDateTime } from '@/lib/format'

import { publicPageMessages } from './publicPages.i18n'

function ConsentBody({
  data,
  agreed,
  onAgreedChange,
  onAccept,
  accepting,
  acceptError,
  withdrawn,
  onWithdraw,
}: {
  data: ConsentView
  agreed: boolean
  onAgreedChange: (value: boolean) => void
  onAccept: () => void
  accepting: boolean
  acceptError: string | null
  withdrawn: { deleted_sessions: number } | null
  onWithdraw: () => void
}) {
  const t = useT(publicPageMessages)
  const { locale } = useLocale()
  const who = `${data.professional_name}${data.practice_name ? ` (${data.practice_name})` : ''}`
  return (
    <Card>
      <CardHeader
        title={t('consent.requestFrom', { who })}
        description={`${t('consent.participantCode', { code: data.participant_code })}${data.profession ? ` · ${data.profession}` : ''}`}
      />
      <CardBody className="space-y-5">
        {withdrawn && (
          <Alert tone="success" title={t('consent.withdrawnTitle')}>
            {withdrawn.deleted_sessions === 0
              ? t('consent.noneDeleted')
              : t('consent.deleted', { count: withdrawn.deleted_sessions })}
          </Alert>
        )}
        {data.status === 'active' && (
          <Alert tone="success" title={t('consent.givenTitle')}>
            {t('consent.givenText', { date: formatDateTime(data.granted_at) })}
          </Alert>
        )}
        {data.status === 'withdrawn' && !withdrawn && (
          <Alert tone="info" title={t('consent.withdrawnTitle')}>
            {t('consent.withdrawnText', { date: formatDateTime(data.withdrawn_at) })}
          </Alert>
        )}
        {data.status === 'expired' && (
          <Alert tone="warning" title={t('consent.expiredTitle')}>
            {t('consent.expiredText', { name: data.professional_name })}
          </Alert>
        )}
        {data.status === 'revoked' && (
          <Alert tone="warning" title={t('consent.replacedTitle')}>
            {t('consent.replacedText', { name: data.professional_name })}
          </Alert>
        )}

        <section aria-labelledby="statements-title" className="space-y-2">
          <h2 id="statements-title" className="text-sm font-semibold">
            {data.status === 'active' ? t('consent.agreedTo') : t('consent.askedToAgree')}
          </h2>
          {/* The statements are the recorded legal text, shown verbatim as stored with the consent. */}
          <ul className="space-y-2" lang="en">
            {data.statements.map((s) => (
              <li key={s} className="flex gap-2 text-sm text-muted">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-cyan" aria-hidden="true" />
                <span>{s}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted">
            {t('consent.policyVersion', { version: data.policy_version })}
            {locale !== 'en' && ` ${t('consent.statementsNote')}`}
          </p>
        </section>

        {data.status === 'pending' && (
          <div className="space-y-3 rounded-xl border border-line bg-canvas/50 p-4">
            <Checkbox label={t('consent.agree')} checked={agreed} onChange={(e) => onAgreedChange(e.target.checked)} />
            <div className="flex flex-wrap items-center gap-3">
              <Button disabled={!agreed} loading={accepting} onClick={onAccept}>
                {t('consent.give')}
              </Button>
              <span className="text-xs text-muted">{t('consent.decline', { date: formatDateTime(data.expires_at) })}</span>
            </div>
            {acceptError && <Alert tone="danger">{acceptError}</Alert>}
          </div>
        )}

        {data.status === 'active' && (
          <Button variant="danger" onClick={onWithdraw}>
            {t('consent.withdraw')}
          </Button>
        )}
      </CardBody>
    </Card>
  )
}

/**
 * The participant's page, opened from their private link. The token is the URL
 * fragment (after "#"): browsers never send fragments to servers, so it does
 * not appear in any server log; it is sent to the API only in request bodies.
 */
export function ConsentPage() {
  const t = useT(publicPageMessages)
  const location = useLocation()
  const token = decodeURIComponent(location.hash.replace(/^#/, ''))
  const queryClient = useQueryClient()
  const [agreed, setAgreed] = useState(false)
  const [confirmWithdraw, setConfirmWithdraw] = useState(false)
  const key = ['consent', token]
  const view = useQuery({ queryKey: key, queryFn: () => viewConsent(token), enabled: token.length > 0, retry: false })
  const accept = useMutation({
    mutationFn: () => acceptConsent(token),
    onSuccess: (data) => queryClient.setQueryData(key, data),
  })
  const withdraw = useMutation({
    mutationFn: () => withdrawConsent(token),
    onSuccess: () => {
      setConfirmWithdraw(false)
      void queryClient.invalidateQueries({ queryKey: key })
    },
  })

  let body
  if (!token) {
    body = <Alert tone="info">{t('consent.noToken')}</Alert>
  } else if (view.isPending) {
    body = <PageLoader />
  } else if (view.isError) {
    body = (
      <Alert tone="danger" title={t('linkInvalidTitle')}>
        {view.error instanceof ApiError && view.error.status === 404 ? t('linkInvalidText') : errorMessage(view.error)}
      </Alert>
    )
  } else {
    body = (
      <ConsentBody
        data={view.data}
        agreed={agreed}
        onAgreedChange={setAgreed}
        onAccept={() => accept.mutate()}
        accepting={accept.isPending}
        acceptError={accept.isError ? errorMessage(accept.error) : null}
        withdrawn={withdraw.data ?? null}
        onWithdraw={() => setConfirmWithdraw(true)}
      />
    )
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-12 sm:py-16">
      <header className="space-y-2">
        <h1 className="font-display text-2xl font-semibold sm:text-3xl">{t('consent.title')}</h1>
        <p className="flex items-start gap-2 text-sm text-muted">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-green" aria-hidden="true" />
          {t('consent.keepPrivate')}
        </p>
      </header>
      {body}
      <Dialog
        open={confirmWithdraw}
        onClose={() => setConfirmWithdraw(false)}
        title={t('consent.confirmTitle')}
        description={t('consent.confirmText')}
      >
        {withdraw.isError && (
          <Alert tone="danger" className="mb-4">
            {errorMessage(withdraw.error)}
          </Alert>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirmWithdraw(false)}>
            {t('consent.cancel')}
          </Button>
          <Button variant="danger" loading={withdraw.isPending} onClick={() => withdraw.mutate()}>
            {t('consent.confirm')}
          </Button>
        </div>
      </Dialog>
    </div>
  )
}
