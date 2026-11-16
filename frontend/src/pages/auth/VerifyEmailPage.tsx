import { CheckCircle2, XCircle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import { buttonClasses } from '@/components/ui/Button'
import { PageLoader } from '@/components/ui/Spinner'
import { api, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import type { MessageResponse } from '@/types/api'

type State = { kind: 'pending' } | { kind: 'success' } | { kind: 'error'; message: string }

export function VerifyEmailPage() {
  const [params] = useSearchParams()
  const token = params.get('token')
  const { status, reloadUser } = useAuth()
  const [state, setState] = useState<State>(() =>
    token ? { kind: 'pending' } : { kind: 'error', message: 'This verification link is incomplete.' },
  )
  // Tokens are single-use: guard against React StrictMode's double effect run.
  const submitted = useRef(false)

  useEffect(() => {
    if (!token || submitted.current) return
    submitted.current = true
    api
      .post<MessageResponse>('/auth/verify-email', { token }, { auth: false })
      .then(() => setState({ kind: 'success' }))
      .catch((error) => setState({ kind: 'error', message: errorMessage(error) }))
  }, [token])

  useEffect(() => {
    if (state.kind === 'success' && status === 'authenticated') void reloadUser().catch(() => undefined)
  }, [state.kind, status, reloadUser])

  if (state.kind === 'pending') return <PageLoader label="Verifying your email…" />

  const success = state.kind === 'success'
  return (
    <div className="space-y-6 text-center">
      {success ? (
        <CheckCircle2 className="mx-auto h-12 w-12 text-green" aria-hidden="true" />
      ) : (
        <XCircle className="mx-auto h-12 w-12 text-danger" aria-hidden="true" />
      )}
      <div className="space-y-2">
        <h1 className="font-display text-2xl font-semibold">
          {success ? 'Email verified' : 'Verification failed'}
        </h1>
        <p className="text-muted">
          {success
            ? 'Thank you — your email address is confirmed.'
            : `${state.message} You can request a new link from your dashboard.`}
        </p>
      </div>
      <Link to={status === 'authenticated' ? '/app' : '/login'} className={buttonClasses('primary', 'lg', 'w-full')}>
        {status === 'authenticated' ? 'Go to dashboard' : 'Sign in'}
      </Link>
    </div>
  )
}
