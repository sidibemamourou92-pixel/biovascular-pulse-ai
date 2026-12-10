import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'

import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { PasswordField, TextField } from '@/components/ui/Field'
import { useT } from '@/i18n'
import { errorMessage } from '@/lib/api'
import { isSafeReturnPath, useAuth } from '@/lib/auth'

import { authMessages } from './i18n'

export function LoginPage() {
  const { login } = useAuth()
  const t = useT(authMessages)
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: typeof errors = {}
    if (!email.trim()) nextErrors.email = t('login.emailRequired')
    if (!password) nextErrors.password = t('login.passwordRequired')
    setErrors(nextErrors)
    setFormError(null)
    if (Object.keys(nextErrors).length) return

    setSubmitting(true)
    try {
      await login(email.trim(), password)
      const from = (location.state as { from?: string } | null)?.from
      navigate(from && isSafeReturnPath(from) ? from : '/app', { replace: true })
    } catch (error) {
      setFormError(errorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-semibold">{t('login.title')}</h1>
        <p className="text-muted">{t('login.subtitle')}</p>
      </div>
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextField
          label={t('common.email')}
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
          required
        />
        <PasswordField
          label={t('common.password')}
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          required
          labelAction={
            <Link to="/forgot-password" className="text-sm text-cyan hover:underline">
              {t('login.forgot')}
            </Link>
          }
        />
        <Button type="submit" size="lg" className="w-full" loading={submitting}>
          {t('common.signIn')}
        </Button>
      </form>
      <p className="text-center text-sm text-muted">
        {t('login.newHere')}{' '}
        <Link to="/register" className="font-medium text-cyan hover:underline">
          {t('login.createAccount')}
        </Link>
      </p>
    </div>
  )
}
