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
import { ApiError, errorMessage } from '@/lib/api'
import { formatDateTime } from '@/lib/format'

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
  const who = `${data.professional_name}${data.practice_name ? ` (${data.practice_name})` : ''}`
  return (
    <Card>
      <CardHeader
        title={`Consent request from ${who}`}
        description={`Your participant code: ${data.participant_code}${data.profession ? ` · ${data.profession}` : ''}`}
      />
      <CardBody className="space-y-5">
        {withdrawn && (
          <Alert tone="success" title="Consent withdrawn">
            {withdrawn.deleted_sessions === 0
              ? 'No stored measurements had to be deleted.'
              : `${withdrawn.deleted_sessions} stored measurement session${
                  withdrawn.deleted_sessions === 1 ? ' was' : 's were'
                } permanently deleted.`}
          </Alert>
        )}
        {data.status === 'active' && (
          <Alert tone="success" title="You have given consent">
            Given on {formatDateTime(data.granted_at)}. You can withdraw it at any time on this page.
          </Alert>
        )}
        {data.status === 'withdrawn' && !withdrawn && (
          <Alert tone="info" title="Consent withdrawn">
            You withdrew your consent on {formatDateTime(data.withdrawn_at)}; your stored measurements were deleted.
          </Alert>
        )}
        {data.status === 'expired' && (
          <Alert tone="warning" title="This link has expired">
            Ask {data.professional_name} for a new link if you want to take part.
          </Alert>
        )}
        {data.status === 'revoked' && (
          <Alert tone="warning" title="This link has been replaced">
            {data.professional_name} created a newer link; only the most recent one works.
          </Alert>
        )}

        <section aria-labelledby="statements-title" className="space-y-2">
          <h2 id="statements-title" className="text-sm font-semibold">
            What you {data.status === 'active' ? 'agreed to' : 'are asked to agree to'}
          </h2>
          <ul className="space-y-2">
            {data.statements.map((s) => (
              <li key={s} className="flex gap-2 text-sm text-muted">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-cyan" aria-hidden="true" />
                <span>{s}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted">Policy version {data.policy_version}.</p>
        </section>

        {data.status === 'pending' && (
          <div className="space-y-3 rounded-xl border border-line bg-canvas/50 p-4">
            <Checkbox
              label="I have read the above and I agree."
              checked={agreed}
              onChange={(e) => onAgreedChange(e.target.checked)}
            />
            <div className="flex flex-wrap items-center gap-3">
              <Button disabled={!agreed} loading={accepting} onClick={onAccept}>
                Give my consent
              </Button>
              <span className="text-xs text-muted">
                To decline, simply close this page. This link can be used until {formatDateTime(data.expires_at)}.
              </span>
            </div>
            {acceptError && <Alert tone="danger">{acceptError}</Alert>}
          </div>
        )}

        {data.status === 'active' && (
          <Button variant="danger" onClick={onWithdraw}>
            Withdraw my consent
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
    body = <Alert tone="info">This page opens from the private consent link you received.</Alert>
  } else if (view.isPending) {
    body = <PageLoader />
  } else if (view.isError) {
    body = (
      <Alert tone="danger" title="This link cannot be used">
        {view.error instanceof ApiError && view.error.status === 404
          ? 'The link is not valid. Check that you copied it completely, or ask for a new one.'
          : errorMessage(view.error)}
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
        <h1 className="font-display text-2xl font-semibold sm:text-3xl">Your consent</h1>
        <p className="flex items-start gap-2 text-sm text-muted">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-green" aria-hidden="true" />
          Keep this link private: it is how you review or withdraw your consent. You do not need an account.
        </p>
      </header>
      {body}
      <Dialog
        open={confirmWithdraw}
        onClose={() => setConfirmWithdraw(false)}
        title="Withdraw your consent?"
        description="Your stored measurements are permanently deleted and no new sessions can be recorded. This cannot be undone."
      >
        {withdraw.isError && (
          <Alert tone="danger" className="mb-4">
            {errorMessage(withdraw.error)}
          </Alert>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirmWithdraw(false)}>
            Cancel
          </Button>
          <Button variant="danger" loading={withdraw.isPending} onClick={() => withdraw.mutate()}>
            Withdraw and delete my data
          </Button>
        </div>
      </Dialog>
    </div>
  )
}
