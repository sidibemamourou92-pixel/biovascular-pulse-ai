import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2, CheckCircle2, LogIn, ShieldCheck, UserPlus } from 'lucide-react'
import { Link, useLocation } from 'react-router'

import { Alert } from '@/components/ui/Alert'
import { buttonClasses } from '@/components/ui/Button'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { PageLoader } from '@/components/ui/Spinner'
import { acceptInvitation, orgKeys, viewInvitation, type JoinView } from '@/features/organization/api'
import { ApiError, errorMessage } from '@/lib/api'
import { useOptionalAuth } from '@/lib/auth'
import { formatDateTime } from '@/lib/format'

const WHAT_JOINING_MEANS = [
  'You get access to the organization workspace and its anonymised group statistics.',
  'Joining does not share your measurements. You decide separately, at any time, whether your saved results count toward the statistics — only in groups of at least five, never individually.',
  'Administrators see your name, email address, role and department, but not your results, and not whether you contribute.',
  'You can leave the organization whenever you want; your own account and history stay yours.',
]

function StatusAlert({ data }: { data: JoinView }) {
  if (data.status === 'accepted')
    return (
      <Alert tone="info" title="This invitation has already been used">
        If you accepted it, the organization is in your workspace.
      </Alert>
    )
  if (data.status === 'expired')
    return (
      <Alert tone="warning" title="This invitation has expired">
        Ask an administrator of {data.organization_name} for a new one.
      </Alert>
    )
  if (data.status === 'revoked')
    return (
      <Alert tone="warning" title="This invitation is no longer valid">
        It was withdrawn or replaced by a newer one; only the most recent invitation works.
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
    body = (
      <Alert tone="info">
        This page opens from the invitation link you received by email or from an administrator.
      </Alert>
    )
  } else if (view.isPending || auth?.status === 'loading') {
    body = <PageLoader />
  } else if (view.isError) {
    body = (
      <Alert tone="danger" title="This link cannot be used">
        {view.error instanceof ApiError && view.error.status === 404
          ? 'The link is not valid. Check that you copied it completely, or ask for a new one.'
          : errorMessage(view.error)}
      </Alert>
    )
  } else if (accept.isSuccess) {
    body = (
      <Card>
        <CardBody className="space-y-4 pt-5">
          <Alert tone="success" title={`You joined ${accept.data.organization_name}`}>
            You are not contributing to its statistics unless you choose to on the Organization page.
          </Alert>
          <Link
            to={`/app/organization?org=${accept.data.organization_id}`}
            className={buttonClasses('primary', 'md', 'w-fit')}
          >
            <Building2 className="h-4 w-4" aria-hidden="true" />
            Open the organization
          </Link>
        </CardBody>
      </Card>
    )
  } else {
    const data = view.data
    body = (
      <Card>
        <CardHeader
          title={`Invitation to join ${data.organization_name}`}
          description={`As ${data.role === 'ADMIN' ? 'an administrator' : 'a member'} · sent to ${data.email_hint}`}
        />
        <CardBody className="space-y-5">
          <StatusAlert data={data} />
          <section aria-labelledby="joining-title" className="space-y-2">
            <h2 id="joining-title" className="text-sm font-semibold">
              What joining means
            </h2>
            <ul className="space-y-2">
              {WHAT_JOINING_MEANS.map((s) => (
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
                  Signed in as <span className="font-medium break-all">{user.email}</span>.
                </p>
                {!user.email_verified ? (
                  <Alert tone="warning" title="Verify your email address first">
                    Use the link in the verification email we sent you, then open this invitation again.
                  </Alert>
                ) : (
                  <Button loading={accept.isPending} onClick={() => accept.mutate()}>
                    Join {data.organization_name}
                  </Button>
                )}
                {accept.isError && <Alert tone="danger">{errorMessage(accept.error)}</Alert>}
                <p className="text-xs text-muted">
                  The invitation can be accepted until {formatDateTime(data.expires_at)} by the account with the address
                  it was sent to.
                </p>
              </div>
            ) : (
              <div className="space-y-3 rounded-xl border border-line bg-canvas/50 p-4">
                <p className="text-sm text-muted">
                  Sign in with the email address the invitation was sent to ({data.email_hint}). New here? Create a
                  personal account with that address, verify it, then open this link again.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Link to="/login" state={back} className={buttonClasses('primary', 'md')}>
                    <LogIn className="h-4 w-4" aria-hidden="true" />
                    Sign in to accept
                  </Link>
                  <Link to="/register" className={buttonClasses('secondary', 'md')}>
                    <UserPlus className="h-4 w-4" aria-hidden="true" />
                    Create an account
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
        <h1 className="font-display text-2xl font-semibold sm:text-3xl">Join an organization</h1>
        <p className="flex items-start gap-2 text-sm text-muted">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-green" aria-hidden="true" />
          Your measurements stay yours. Organizations only ever see anonymised group statistics, and only from members
          who choose to contribute.
        </p>
      </header>
      {body}
    </div>
  )
}
