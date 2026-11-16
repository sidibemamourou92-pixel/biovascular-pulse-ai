import { MailCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'

import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/Field'
import { api, errorMessage } from '@/lib/api'
import type { MessageResponse } from '@/types/api'

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<string | undefined>()
  const [sent, setSent] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFieldError('Enter a valid email address.')
      return
    }
    setFieldError(undefined)
    setSubmitting(true)
    try {
      const response = await api.post<MessageResponse>('/auth/forgot-password', { email: email.trim() }, { auth: false })
      setSent(response.message)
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
          <h1 className="font-display text-2xl font-semibold">Check your inbox</h1>
          <p className="text-muted">{sent} The link expires in 60 minutes.</p>
        </div>
        <Link to="/login" className="inline-block text-sm font-medium text-cyan hover:underline">
          Back to sign in
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-semibold">Reset your password</h1>
        <p className="text-muted">Enter your account email and we will send you a reset link.</p>
      </div>
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {error && <Alert tone="danger">{error}</Alert>}
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldError}
          required
        />
        <Button type="submit" size="lg" className="w-full" loading={submitting}>
          Send reset link
        </Button>
      </form>
      <p className="text-center text-sm text-muted">
        Remembered it?{' '}
        <Link to="/login" className="font-medium text-cyan hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  )
}
