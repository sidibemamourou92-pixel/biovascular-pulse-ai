import { Building2, FlaskConical, Stethoscope, User as UserIcon } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'

import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Checkbox, PasswordField, TextField } from '@/components/ui/Field'
import { PasswordChecklist } from '@/components/ui/PasswordChecklist'
import { ApiError, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { cn } from '@/lib/cn'
import { isPasswordAcceptable } from '@/lib/password'
import type { AccountType } from '@/types/api'

const ACCOUNT_TYPES: { value: AccountType; label: string; description: string; icon: typeof UserIcon }[] = [
  { value: 'PERSONAL', label: 'Personal', description: 'Track your own signals', icon: UserIcon },
  { value: 'PROFESSIONAL', label: 'Professional', description: 'Work with participants', icon: Stethoscope },
  { value: 'RESEARCH', label: 'Research', description: 'Scientific workspace', icon: FlaskConical },
  { value: 'ENTERPRISE', label: 'Enterprise', description: 'Organization account', icon: Building2 },
]

type Errors = Partial<Record<'full_name' | 'email' | 'password' | 'organization_name' | 'accept_terms', string>>

function initialType(param: string | null): AccountType {
  return ACCOUNT_TYPES.some((t) => t.value === param) ? (param as AccountType) : 'PERSONAL'
}

export function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const checklistId = useId()

  const [accountType, setAccountType] = useState<AccountType>(() => initialType(params.get('type')))
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [organizationName, setOrganizationName] = useState('')
  const [profession, setProfession] = useState('')
  const [acceptTerms, setAcceptTerms] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const orgRequired = accountType === 'ENTERPRISE'
  const showOrg = accountType !== 'PERSONAL'
  const orgLabel =
    accountType === 'ENTERPRISE'
      ? 'Organization name'
      : accountType === 'RESEARCH'
        ? 'Institution or lab (optional)'
        : 'Practice name (optional)'

  function validate(): Errors {
    const next: Errors = {}
    if (!fullName.trim()) next.full_name = 'Enter your full name.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = 'Enter a valid email address.'
    if (!isPasswordAcceptable(password)) next.password = 'Choose a password that meets every requirement.'
    if (orgRequired && !organizationName.trim()) next.organization_name = 'Enter your organization name.'
    if (!acceptTerms) next.accept_terms = 'You must accept the Terms of Service and Privacy Policy.'
    return next
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const next = validate()
    setErrors(next)
    setFormError(null)
    if (Object.keys(next).length) return

    setSubmitting(true)
    try {
      await register({
        email: email.trim(),
        password,
        full_name: fullName.trim(),
        account_type: accountType,
        organization_name: showOrg && organizationName.trim() ? organizationName.trim() : undefined,
        profession: accountType === 'PROFESSIONAL' && profession.trim() ? profession.trim() : undefined,
        accept_terms: acceptTerms,
      })
      navigate('/app', { replace: true })
    } catch (error) {
      const fieldErrors = error instanceof ApiError ? error.fieldErrors : {}
      if (error instanceof ApiError && error.code === 'email_taken') {
        setErrors({ email: 'An account with this email already exists.' })
      } else if (Object.keys(fieldErrors).some((key) => key !== '')) {
        setErrors(fieldErrors as Errors)
      } else {
        // Model-level validation errors have no field; show them as a form error.
        setFormError(fieldErrors[''] ?? errorMessage(error))
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-semibold">Create your account</h1>
        <p className="text-muted">Start free. No payment details required.</p>
      </div>
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {formError && <Alert tone="danger">{formError}</Alert>}

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">Account type</legend>
          <div className="grid grid-cols-2 gap-2">
            {ACCOUNT_TYPES.map(({ value, label, description, icon: Icon }) => (
              <label
                key={value}
                className={cn(
                  'flex cursor-pointer flex-col gap-1 rounded-xl border p-3 transition-colors',
                  'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-cyan',
                  accountType === value ? 'border-cyan bg-cyan/10' : 'border-line-strong hover:border-cyan/50',
                )}
              >
                <input
                  type="radio"
                  name="account_type"
                  value={value}
                  checked={accountType === value}
                  onChange={() => setAccountType(value)}
                  className="sr-only"
                />
                <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <Icon className={cn('h-4 w-4', accountType === value ? 'text-cyan' : 'text-muted')} />
                  {label}
                </span>
                <span className="text-xs text-muted">{description}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <TextField
          label="Full name"
          autoComplete="name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          error={errors.full_name}
          required
        />
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
          required
        />
        {showOrg && (
          <TextField
            label={orgLabel}
            autoComplete="organization"
            value={organizationName}
            onChange={(e) => setOrganizationName(e.target.value)}
            error={errors.organization_name}
            required={orgRequired}
            hint={orgRequired ? 'You will be the administrator of this organization.' : undefined}
          />
        )}
        {accountType === 'PROFESSIONAL' && (
          <TextField
            label="Profession (optional)"
            placeholder="e.g. Physiotherapist, sports scientist"
            value={profession}
            onChange={(e) => setProfession(e.target.value)}
          />
        )}
        <div className="space-y-2">
          <PasswordField
            label="Password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            aria-describedby={checklistId}
            required
          />
          <PasswordChecklist password={password} id={checklistId} />
        </div>
        <Checkbox
          checked={acceptTerms}
          onChange={(e) => setAcceptTerms(e.target.checked)}
          error={errors.accept_terms}
          label={
            <>
              I accept the{' '}
              <Link to="/legal/terms" target="_blank" className="text-cyan hover:underline">
                Terms of Service
              </Link>{' '}
              and{' '}
              <Link to="/legal/privacy" target="_blank" className="text-cyan hover:underline">
                Privacy Policy
              </Link>
              , and understand this is a wellness and research platform — not a medical device.
            </>
          }
        />
        <Button type="submit" size="lg" className="w-full" loading={submitting}>
          Create account
        </Button>
      </form>
      <p className="text-center text-sm text-muted">
        Already have an account?{' '}
        <Link to="/login" className="font-medium text-cyan hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  )
}
