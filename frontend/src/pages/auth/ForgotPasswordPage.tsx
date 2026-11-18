import { MailCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'

import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/Field'
import { useT } from '@/i18n'
import { api, errorMessage } from '@/lib/api'
import type { MessageResponse } from '@/types/api'

import { authMessages } from './i18n'

export function ForgotPasswordPage() {
  const t = useT(authMessages)
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<string | undefined>()
  const [sent, setSent] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFieldError(t('common.invalidEmail'))
      return
    }
    setFieldError(undefined)
    setSubmitting(true)
    try {
      await api.post<MessageResponse>('/auth/forgot-password', { email: email.trim() }, { auth: false })
      setSent(true)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  if (sent) {
    return (
      <div className="space-y-6 text-center">
        <MailCheck className="mx-auto h-12 w-12 text-cyan" aria-hidden="true" />
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-semibold">{t('forgot.sentTitle')}</h1>
          <p className="text-muted">{t('forgot.sentText')}</p>
        </div>
        <Link to="/login" className="inline-block text-sm font-medium text-cyan hover:underline">
          {t('forgot.back')}
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-semibold">{t('forgot.title')}</h1>
        <p className="text-muted">{t('forgot.subtitle')}</p>
      </div>
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {error && <Alert tone="danger">{error}</Alert>}
        <TextField
          label={t('common.email')}
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldError}
          required
        />
        <Button type="submit" size="lg" className="w-full" loading={submitting}>
          {t('forgot.submit')}
        </Button>
      </form>
      <p className="text-center text-sm text-muted">
        {t('forgot.remembered')}{' '}
        <Link to="/login" className="font-medium text-cyan hover:underline">
          {t('common.signIn')}
        </Link>
      </p>
    </div>
  )
}
