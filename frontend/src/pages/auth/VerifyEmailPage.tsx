import { CheckCircle2, XCircle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import { buttonClasses } from '@/components/ui/Button'
import { PageLoader } from '@/components/ui/Spinner'
import { useT } from '@/i18n'
import { api, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import type { MessageResponse } from '@/types/api'

import { authMessages } from './i18n'

type State = { kind: 'pending' } | { kind: 'success' } | { kind: 'error'; message: string | null }

export function VerifyEmailPage() {
  const t = useT(authMessages)
  const [params] = useSearchParams()
  const token = params.get('token')
  const { status, reloadUser } = useAuth()
  const [state, setState] = useState<State>(() => (token ? { kind: 'pending' } : { kind: 'error', message: null }))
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

  if (state.kind === 'pending') return <PageLoader label={t('verify.verifying')} />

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
          {success ? t('verify.successTitle') : t('verify.failedTitle')}
        </h1>
        <p className="text-muted">
          {state.kind === 'success'
            ? t('verify.successText')
            : `${state.message ?? t('verify.incomplete')} ${t('verify.failedHint')}`}
        </p>
      </div>
      <Link to={status === 'authenticated' ? '/app' : '/login'} className={buttonClasses('primary', 'lg', 'w-full')}>
        {status === 'authenticated' ? t('verify.dashboard') : t('common.signIn')}
      </Link>
    </div>
  )
}
