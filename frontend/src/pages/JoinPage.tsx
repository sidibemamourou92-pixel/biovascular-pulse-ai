import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2, CheckCircle2, LogIn, ShieldCheck, UserPlus } from 'lucide-react'
import { Link, useLocation } from 'react-router'

import { Alert } from '@/components/ui/Alert'
import { buttonClasses } from '@/components/ui/Button'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { PageLoader } from '@/components/ui/Spinner'
import { acceptInvitation, orgKeys, viewInvitation, type JoinView } from '@/features/organization/api'
import { Trans, useMessages, useT } from '@/i18n'
import { ApiError, errorMessage } from '@/lib/api'
import { useOptionalAuth } from '@/lib/auth'
import { formatDateTime } from '@/lib/format'

import { publicPageMessages } from './publicPages.i18n'

function StatusAlert({ data }: { data: JoinView }) {
  const t = useT(publicPageMessages)
  if (data.status === 'accepted')
    return (
      <Alert tone="info" title={t('join.usedTitle')}>
        {t('join.usedText')}
      </Alert>
    )
  if (data.status === 'expired')
    return (
      <Alert tone="warning" title={t('join.expiredTitle')}>
        {t('join.expiredText', { org: data.organization_name })}
      </Alert>
    )
  if (data.status === 'revoked')
    return (
      <Alert tone="warning" title={t('join.revokedTitle')}>
        {t('join.revokedText')}
      </Alert>
    )
  return null
}

/**
 * Opened from an organization invitation link. The token is the URL fragment
 * (after "#"): browsers never send fragments to servers, so it does not appear
 * in server or proxy logs; it is sent to the API only in request bodies.
 */
export function JoinPage() {
  const t = useT(publicPageMessages)
  const { join } = useMessages(publicPageMessages)
  const location = useLocation()
  const token = decodeURIComponent(location.hash.replace(/^#/, ''))
  const auth = useOptionalAuth()
  const queryClient = useQueryClient()
  const view = useQuery({
    queryKey: ['organization-invitation', token],
    queryFn: () => viewInvitation(token),
    enabled: token.length > 0,
    retry: false,
  })
  const accept = useMutation({
    mutationFn: () => acceptInvitation(token),
    onSuccess: async () => {
      await auth?.reloadUser()
      void queryClient.invalidateQueries({ queryKey: orgKeys.all })
    },
  })
  const user = auth?.user ?? null
  const back = { from: `/join#${token}` }

  let body
  if (!token) {
    body = <Alert tone="info">{t('join.noToken')}</Alert>
  } else if (view.isPending || auth?.status === 'loading') {
    body = <PageLoader />
  } else if (view.isError) {
    body = (
      <Alert tone="danger" title={t('linkInvalidTitle')}>
        {view.error instanceof ApiError && view.error.status === 404 ? t('linkInvalidText') : errorMessage(view.error)}
      </Alert>
    )
  } else if (accept.isSuccess) {
    body = (
      <Card>
        <CardBody className="space-y-4 pt-5">
          <Alert tone="success" title={t('join.joinedTitle', { org: accept.data.organization_name })}>
            {t('join.joinedText')}
          </Alert>
          <Link
            to={`/app/organization?org=${accept.data.organization_id}`}
            className={buttonClasses('primary', 'md', 'w-fit')}
          >
            <Building2 className="h-4 w-4" aria-hidden="true" />
            {t('join.open')}
          </Link>
        </CardBody>
      </Card>
    )
  } else {
    const data = view.data
    body = (
      <Card>
        <CardHeader
          title={t('join.invitationTitle', { org: data.organization_name })}
          description={
            data.role === 'ADMIN'
              ? t('join.asAdmin', { email: data.email_hint })
              : t('join.asMember', { email: data.email_hint })
          }
        />
        <CardBody className="space-y-5">
          <StatusAlert data={data} />
          <section aria-labelledby="joining-title" className="space-y-2">
            <h2 id="joining-title" className="text-sm font-semibold">
              {t('join.meansTitle')}
            </h2>
            <ul className="space-y-2">
              {join.means.map((s) => (
                <li key={s} className="flex gap-2 text-sm text-muted">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-cyan" aria-hidden="true" />
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </section>

          {data.status === 'pending' &&
            (user ? (
              <div className="space-y-3 rounded-xl border border-line bg-canvas/50 p-4">
                <p className="text-sm">
                  <Trans
                    text={t('join.signedInAs', { email: user.email })}
                    tags={{ email: (chunk) => <span className="font-medium break-all">{chunk}</span> }}
                  />
                </p>
                {!user.email_verified ? (
                  <Alert tone="warning" title={t('join.verifyTitle')}>
                    {t('join.verifyText')}
                  </Alert>
                ) : (
                  <Button loading={accept.isPending} onClick={() => accept.mutate()}>
                    {t('join.accept', { org: data.organization_name })}
                  </Button>
                )}
                {accept.isError && <Alert tone="danger">{errorMessage(accept.error)}</Alert>}
                <p className="text-xs text-muted">{t('join.acceptUntil', { date: formatDateTime(data.expires_at) })}</p>
              </div>
            ) : (
              <div className="space-y-3 rounded-xl border border-line bg-canvas/50 p-4">
                <p className="text-sm text-muted">{t('join.signInHint', { email: data.email_hint })}</p>
                <div className="flex flex-wrap gap-2">
                  <Link to="/login" state={back} className={buttonClasses('primary', 'md')}>
                    <LogIn className="h-4 w-4" aria-hidden="true" />
                    {t('join.signIn')}
                  </Link>
                  <Link to="/register" className={buttonClasses('secondary', 'md')}>
                    <UserPlus className="h-4 w-4" aria-hidden="true" />
                    {t('join.register')}
                  </Link>
                </div>
              </div>
            ))}
        </CardBody>
      </Card>
    )
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-12 sm:py-16">
      <header className="space-y-2">
        <h1 className="font-display text-2xl font-semibold sm:text-3xl">{t('join.title')}</h1>
        <p className="flex items-start gap-2 text-sm text-muted">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-green" aria-hidden="true" />
          {t('join.intro')}
        </p>
      </header>
      {body}
    </div>
  )
}
