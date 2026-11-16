import { CheckCircle2 } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'

import { Alert } from '@/components/ui/Alert'
import { Button, buttonClasses } from '@/components/ui/Button'
import { PasswordField } from '@/components/ui/Field'
import { PasswordChecklist } from '@/components/ui/PasswordChecklist'
import { api, errorMessage } from '@/lib/api'
import { isPasswordAcceptable } from '@/lib/password'
import type { MessageResponse } from '@/types/api'

export function ResetPasswordPage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const checklistId = useId()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  if (!token) {
    return (
      <div className="space-y-6">
        <Alert tone="danger" title="Invalid reset link">
          This page must be opened from the link in your password reset email.
        </Alert>
        <Link to="/forgot-password" className={buttonClasses('secondary', 'md', 'w-full')}>
          Request a new link
        </Link>
      </div>
    )
  }

  if (done) {
    return (
      <div className="space-y-6 text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-green" aria-hidden="true" />
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-semibold">Password updated</h1>
          <p className="text-muted">For your security, all sessions were signed out. Sign in with your new password.</p>
        </div>
        <Link to="/login" className={buttonClasses('primary', 'lg', 'w-full')}>
          Sign in
        </Link>
      </div>
    )
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const next: typeof errors = {}
    if (!isPasswordAcceptable(password)) next.password = 'Choose a password that meets every requirement.'
    if (confirm !== password) next.confirm = 'Passwords do not match.'
    setErrors(next)
    setFormError(null)
    if (Object.keys(next).length) return
    setSubmitting(true)
    try {
      await api.post<MessageResponse>('/auth/reset-password', { token, new_password: password }, { auth: false })
      setDone(true)
    } catch (error) {
      setFormError(errorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-semibold">Choose a new password</h1>
        <p className="text-muted">Your new password will sign out every active session.</p>
      </div>
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {formError && (
          <Alert
            tone="danger"
            action={
              <Link to="/forgot-password" className="text-sm font-medium text-cyan hover:underline">
                New link
              </Link>
            }
          >
            {formError}
          </Alert>
        )}
        <div className="space-y-2">
          <PasswordField
            label="New password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            aria-describedby={checklistId}
            required
          />
          <PasswordChecklist password={password} id={checklistId} />
        </div>
        <PasswordField
          label="Confirm new password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          error={errors.confirm}
          required
        />
        <Button type="submit" size="lg" className="w-full" loading={submitting}>
          Update password
        </Button>
      </form>
    </div>
  )
}
