import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CreditCard, Laptop, Lock, ShieldCheck, Trash2, UserRound } from 'lucide-react'
import { useId, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'

import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Dialog } from '@/components/ui/Dialog'
import { PasswordField, SelectField, TextField } from '@/components/ui/Field'
import { PasswordChecklist } from '@/components/ui/PasswordChecklist'
import { PageLoader } from '@/components/ui/Spinner'
import { ApiError, api, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { cn } from '@/lib/cn'
import { describeUserAgent, formatDate, formatDateTime, formatPrice } from '@/lib/format'
import { isPasswordAcceptable } from '@/lib/password'
import {
  CONSENTS_QUERY_KEY,
  fetchConsents,
  withdrawStorageConsent,
  type ConsentRecord,
  type ConsentType,
} from '@/features/analysis/measurementApi'
import { billingKeys, goTo, listPlans, mySubscription, openPortal } from '@/features/billing/api'
import { CheckoutNotice } from '@/features/billing/components/CheckoutNotice'
import { PaymentHistory } from '@/features/billing/components/PaymentHistory'
import { PlanChooser } from '@/features/billing/components/PlanChooser'
import type { MessageResponse, Plan, SessionInfo, User } from '@/types/api'

const TABS = [
  { id: 'profile', label: 'Profile', icon: UserRound },
  { id: 'security', label: 'Security', icon: Lock },
  { id: 'privacy', label: 'Privacy & data', icon: ShieldCheck },
  { id: 'subscription', label: 'Subscription', icon: CreditCard },
] as const
type TabId = (typeof TABS)[number]['id']

const LOCALES = [
  { value: 'en', label: 'English' },
  { value: 'fr', label: 'Français' },
  { value: 'es', label: 'Español' },
  { value: 'de', label: 'Deutsch' },
  { value: 'pt', label: 'Português' },
  { value: 'it', label: 'Italiano' },
  { value: 'nl', label: 'Nederlands' },
  { value: 'ar', label: 'العربية' },
  { value: 'zh', label: '中文' },
  { value: 'ja', label: '日本語' },
]

function timezones(): string[] {
  try {
    return Intl.supportedValuesOf('timeZone')
  } catch {
    return ['UTC']
  }
}

// ------------------------------------------------------------------ profile

function ProfileTab({ user }: { user: User }) {
  const { setUser } = useAuth()
  const zones = useMemo(() => {
    const list = timezones()
    return list.includes(user.timezone) ? list : [user.timezone, ...list]
  }, [user.timezone])
  const [fullName, setFullName] = useState(user.full_name)
  const [locale, setLocale] = useState(user.locale)
  const [timezone, setTimezone] = useState(user.timezone)
  const save = useMutation({
    mutationFn: () => api.patch<User>('/users/me', { full_name: fullName.trim(), locale, timezone }),
    onSuccess: (updated) => setUser(updated),
  })
  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone

  return (
    <Card>
      <CardHeader title="Profile" description="How you appear in the platform and how dates are grouped." />
      <CardBody>
        <form
          className="max-w-xl space-y-5"
          onSubmit={(e) => {
            e.preventDefault()
            save.mutate()
          }}
        >
          {save.isSuccess && <Alert tone="success">Profile saved.</Alert>}
          {save.isError && <Alert tone="danger">{errorMessage(save.error)}</Alert>}
          <TextField label="Email" value={user.email} disabled hint="Contact support to change your email address." />
          <TextField
            label="Full name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
            maxLength={200}
            error={fullName.trim() ? undefined : 'Enter your name.'}
          />
          <SelectField label="Language" value={locale} onChange={(e) => setLocale(e.target.value)}>
            {LOCALES.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Timezone"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            hint={
              browserZone && browserZone !== timezone ? (
                <button type="button" className="text-cyan hover:underline" onClick={() => setTimezone(browserZone)}>
                  Use this device&apos;s timezone ({browserZone})
                </button>
              ) : (
                'Used to group your measurements by day.'
              )
            }
          >
            {zones.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </SelectField>
          <Button type="submit" loading={save.isPending} disabled={!fullName.trim()}>
            Save changes
          </Button>
        </form>
      </CardBody>
    </Card>
  )
}

// ----------------------------------------------------------------- security

function ChangePasswordCard() {
  const checklistId = useId()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<{ next?: string; confirm?: string }>({})
  const queryClient = useQueryClient()
  const change = useMutation({
    mutationFn: () =>
      api.post<MessageResponse>('/auth/change-password', { current_password: current, new_password: next }),
    onSuccess: () => {
      setCurrent('')
      setNext('')
      setConfirm('')
      void queryClient.invalidateQueries({ queryKey: ['auth', 'sessions'] })
    },
  })

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: typeof errors = {}
    if (!isPasswordAcceptable(next)) nextErrors.next = 'Choose a password that meets every requirement.'
    if (confirm !== next) nextErrors.confirm = 'Passwords do not match.'
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length === 0) change.mutate()
  }

  return (
    <Card>
      <CardHeader title="Change password" description="Changing your password signs out all other sessions." />
      <CardBody>
        <form onSubmit={onSubmit} noValidate className="max-w-xl space-y-5">
          {change.isSuccess && <Alert tone="success">{change.data.message}</Alert>}
          {change.isError && <Alert tone="danger">{errorMessage(change.error)}</Alert>}
          <PasswordField
            label="Current password"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            required
          />
          <div className="space-y-2">
            <PasswordField
              label="New password"
              autoComplete="new-password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
              error={errors.next}
              aria-describedby={checklistId}
              required
            />
            <PasswordChecklist password={next} id={checklistId} />
          </div>
          <PasswordField
            label="Confirm new password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            error={errors.confirm}
            required
          />
          <Button type="submit" loading={change.isPending} disabled={!current}>
            Update password
          </Button>
        </form>
      </CardBody>
    </Card>
  )
}

function SessionsCard() {
  const queryClient = useQueryClient()
  const sessions = useQuery({ queryKey: ['auth', 'sessions'], queryFn: () => api.get<SessionInfo[]>('/auth/sessions') })
  const revoke = useMutation({
    mutationFn: (id: string) => api.delete(`/auth/sessions/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['auth', 'sessions'] }),
  })

  return (
    <Card>
      <CardHeader title="Active sessions" description="Devices currently signed in to your account." />
      <CardBody>
        {sessions.isPending ? (
          <PageLoader />
        ) : sessions.isError ? (
          <Alert tone="danger">{errorMessage(sessions.error)}</Alert>
        ) : (
          <ul className="divide-y divide-line rounded-xl border border-line">
            {sessions.data.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Laptop className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    {describeUserAgent(s.user_agent)}
                    {s.current && <Badge tone="cyan">This device</Badge>}
                  </p>
                  <p className="text-xs text-muted">
                    Last active {formatDateTime(s.last_used_at ?? s.created_at)}
                    {s.ip_address && ` · network ${s.ip_address}`}
                  </p>
                </div>
                {!s.current && (
                  <Button
                    variant="ghost"
                    size="sm"
                    loading={revoke.isPending && revoke.variables === s.id}
                    onClick={() => revoke.mutate(s.id)}
                  >
                    Sign out
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {revoke.isError && <Alert tone="danger" className="mt-3">{errorMessage(revoke.error)}</Alert>}
      </CardBody>
    </Card>
  )
}

// ------------------------------------------------------------------ privacy

const CONSENT_LABEL: Partial<Record<ConsentType, string>> = {
  TERMS_AND_PRIVACY: 'Terms of service and privacy policy',
  CLOUD_MEASUREMENT_STORAGE: 'Storing derived measurements in my account',
  ORGANIZATION_AGGREGATE: 'Contributing to anonymised organisation statistics',
}

function consentLabel(c: ConsentRecord): string {
  if (c.consent_type === 'ORGANIZATION_AGGREGATE' && c.organization_name)
    return `Contributing to ${c.organization_name}'s anonymised statistics`
  return CONSENT_LABEL[c.consent_type] ?? c.consent_type
}

function ConsentsCard() {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const consents = useQuery({ queryKey: CONSENTS_QUERY_KEY, queryFn: fetchConsents })
  const withdraw = useMutation({
    mutationFn: withdrawStorageConsent,
    onSuccess: (data) => {
      setOpen(false)
      queryClient.setQueryData(CONSENTS_QUERY_KEY, data.consents)
      void queryClient.invalidateQueries({ queryKey: ['measurements'] })
    },
  })
  const storageActive = consents.data?.some((c) => c.consent_type === 'CLOUD_MEASUREMENT_STORAGE' && c.active)
  return (
    <Card>
      <CardHeader
        title="Consents"
        description="What you agreed to, when, and under which policy version. Consent to store measurements can be withdrawn at any time."
      />
      <CardBody className="space-y-3">
        {consents.isPending ? (
          <PageLoader />
        ) : consents.isError ? (
          <Alert tone="danger">{errorMessage(consents.error)}</Alert>
        ) : (
          <ul className="divide-y divide-line rounded-xl border border-line">
            {consents.data.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <span>
                  <span className="font-medium">{consentLabel(c)}</span>
                  <span className="block text-xs text-muted">
                    Given {formatDateTime(c.granted_at)} · policy {c.policy_version}
                    {c.withdrawn_at && ` · withdrawn ${formatDateTime(c.withdrawn_at)}`}
                    {c.consent_type === 'ORGANIZATION_AGGREGATE' && c.active && (
                      <>
                        {' · '}
                        <Link to="/app/organization" className="text-cyan underline-offset-2 hover:underline">
                          change on the Organization page
                        </Link>
                      </>
                    )}
                  </span>
                </span>
                <Badge tone={c.active ? 'green' : 'neutral'}>{c.active ? 'Active' : 'Withdrawn'}</Badge>
              </li>
            ))}
          </ul>
        )}
        {withdraw.isSuccess && (
          <Alert tone="success">
            Consent withdrawn.{' '}
            {withdraw.data.deleted_sessions === 0
              ? 'No stored measurements had to be deleted.'
              : `Deleted ${withdraw.data.deleted_sessions} stored measurement session${withdraw.data.deleted_sessions === 1 ? '' : 's'}.`}
          </Alert>
        )}
        {storageActive && (
          <Button variant="secondary" onClick={() => setOpen(true)}>
            Withdraw consent to store measurements
          </Button>
        )}
        <Dialog
          open={open}
          onClose={() => setOpen(false)}
          title="Withdraw consent to store measurements?"
          description="Your stored measurement history will be permanently deleted, because this consent is its only basis. You can still use live analysis; results will not be saved unless you consent again."
        >
          {withdraw.isError && <Alert tone="danger" className="mb-4">{errorMessage(withdraw.error)}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" loading={withdraw.isPending} onClick={() => withdraw.mutate()}>
              Withdraw and delete history
            </Button>
          </div>
        </Dialog>
      </CardBody>
    </Card>
  )
}

function DeleteHistoryCard() {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const remove = useMutation({
    mutationFn: () => api.delete<{ deleted: number }>('/measurements'),
    onSuccess: () => {
      setOpen(false)
      void queryClient.invalidateQueries({ queryKey: ['measurements'] })
    },
  })
  return (
    <Card>
      <CardHeader
        title="Delete measurement history"
        description="Permanently remove every measurement session, value and quality record stored for your account."
      />
      <CardBody className="space-y-3">
        {remove.isSuccess && (
          <Alert tone="success">
            {remove.data.deleted === 0
              ? 'There was no stored measurement history to delete.'
              : `Deleted ${remove.data.deleted} measurement session${remove.data.deleted === 1 ? '' : 's'}.`}
          </Alert>
        )}
        <Button variant="danger" onClick={() => setOpen(true)}>
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          Delete history
        </Button>
        <Dialog
          open={open}
          onClose={() => setOpen(false)}
          title="Delete all measurements?"
          description="This permanently deletes your entire measurement history. It cannot be undone."
        >
          {remove.isError && <Alert tone="danger" className="mb-4">{errorMessage(remove.error)}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate()}>
              Delete permanently
            </Button>
          </div>
        </Dialog>
      </CardBody>
    </Card>
  )
}

function DeleteAccountCard() {
  const { clearSession } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const remove = useMutation({
    mutationFn: () => api.delete('/users/me', { password }),
    onSuccess: () => {
      clearSession()
      navigate('/', { replace: true })
    },
  })
  const close = () => {
    setOpen(false)
    setPassword('')
    remove.reset()
  }
  const lastAdmin = remove.error instanceof ApiError && remove.error.code === 'last_org_admin'

  return (
    <Card className="border-danger/30">
      <CardHeader
        title="Delete account"
        description="Permanently erase your account and personal data. Organizations where you are the only member are deleted too."
      />
      <CardBody>
        <Button variant="danger" onClick={() => setOpen(true)}>
          Delete my account
        </Button>
        <Dialog
          open={open}
          onClose={close}
          title="Delete your account?"
          description="Your profile, measurements, sessions and consents will be permanently erased. Enter your password to confirm."
        >
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              if (password) remove.mutate()
            }}
          >
            {remove.isError && (
              <Alert tone={lastAdmin ? 'warning' : 'danger'}>{errorMessage(remove.error)}</Alert>
            )}
            <PasswordField
              label="Password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={close}>
                Cancel
              </Button>
              <Button type="submit" variant="danger" loading={remove.isPending} disabled={!password}>
                Delete account
              </Button>
            </div>
          </form>
        </Dialog>
      </CardBody>
    </Card>
  )
}

function PrivacyTab() {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="How your data is handled" />
        <CardBody>
          <ul className="space-y-2 text-sm text-muted">
            <li>• Raw webcam video is never stored and, by default, never leaves your device.</li>
            <li>• Derived measurements are stored only with your explicit consent.</li>
            <li>• IP addresses in security logs are truncated before storage.</li>
            <li>
              • Read the full{' '}
              <Link to="/legal/privacy" className="text-cyan hover:underline">
                privacy policy
              </Link>
              .
            </li>
          </ul>
        </CardBody>
      </Card>
      <ConsentsCard />
      <DeleteHistoryCard />
      <DeleteAccountCard />
    </div>
  )
}

// ------------------------------------------------------------- subscription

const PERSONAL_AUDIENCES: Partial<Record<User['role'], Plan['audience'][]>> = {
  PERSONAL_USER: ['PERSONAL'],
  PROFESSIONAL: ['PERSONAL', 'PROFESSIONAL'],
  RESEARCHER: ['PERSONAL', 'PROFESSIONAL'],
}

function SubscriptionTab({ user }: { user: User }) {
  const [params] = useSearchParams()
  const subscription = useQuery({ queryKey: billingKeys.mine, queryFn: mySubscription })
  const plans = useQuery({ queryKey: billingKeys.plans, queryFn: listPlans })
  const portal = useMutation({ mutationFn: () => openPortal(), onSuccess: (data) => goTo(data.url) })
  if (subscription.isPending) return <PageLoader />
  if (subscription.isError) return <Alert tone="danger">{errorMessage(subscription.error)}</Alert>
  const sub = subscription.data
  const { plan, scope, status, current_period_end, billing_enabled } = sub
  const price =
    plan.price_monthly_cents === null
      ? 'Custom pricing'
      : plan.price_monthly_cents === 0
        ? 'Free'
        : sub.billing_interval === 'YEAR' && plan.price_yearly_cents !== null
          ? `${formatPrice(plan.price_yearly_cents, plan.currency)} / year`
          : `${formatPrice(plan.price_monthly_cents, plan.currency)} / month`
  const audiences = PERSONAL_AUDIENCES[user.role] ?? []
  const offered = (plans.data ?? []).filter((p) => audiences.includes(p.audience) && (p.purchasable?.length ?? 0) > 0)
  const paid = sub.managed_by === 'provider'

  return (
    <div className="space-y-6">
      <CheckoutNotice outcome={params.get('checkout')} confirmed={plan.code !== 'FREE'} queryKeys={[billingKeys.mine]} />
      <Card>
        <CardHeader
          title="Current plan"
          description={
            scope === 'ORGANIZATION' ? 'Provided by your organization and managed by its administrators.' : 'Your personal plan.'
          }
          actions={
            <Badge tone={status === 'ACTIVE' || status === 'TRIALING' ? 'green' : 'warning'}>
              {status.replace('_', ' ').toLowerCase()}
            </Badge>
          }
        />
        <CardBody className="space-y-5">
          <div>
            <p className="font-display text-2xl font-semibold">{plan.name}</p>
            <p className="text-muted">{price}</p>
          </div>
          <ul className="grid gap-2 text-sm sm:grid-cols-2">
            {plan.features.map((f) => (
              <li key={f} className="text-ink/90">
                • {f}
              </li>
            ))}
          </ul>
          {current_period_end && (
            <p className="text-sm text-muted">
              {sub.cancel_at_period_end ? 'Ends' : sub.managed_by === 'manual' ? 'Contract until' : 'Renews'}{' '}
              {formatDate(current_period_end)}
            </p>
          )}
          {status === 'PAST_DUE' && (
            <Alert tone="warning" title="Payment overdue">
              The last payment did not go through. Update your payment method on the billing page to keep your plan.
            </Alert>
          )}
          {sub.can_manage_billing && scope === 'USER' && (
            <div className="space-y-2">
              <Button variant="secondary" loading={portal.isPending} onClick={() => portal.mutate()}>
                <CreditCard className="h-4 w-4" aria-hidden="true" />
                Manage billing
              </Button>
              <p className="text-xs text-muted">
                Change plan, update the payment method, download invoices or cancel on the payment provider&apos;s page.
              </p>
              {portal.isError && <Alert tone="danger">{errorMessage(portal.error)}</Alert>}
            </div>
          )}
          {!billing_enabled && scope === 'USER' && (
            <Alert tone="info" title="Online payments are not enabled">
              Plans cannot be bought online on this server yet. Compare plans on the{' '}
              <Link to="/#pricing" className="text-cyan hover:underline">
                pricing page
              </Link>
              .
            </Alert>
          )}
        </CardBody>
      </Card>

      {billing_enabled && scope === 'USER' && !paid && offered.length > 0 && (
        <Card>
          <CardHeader title="Upgrade" description="Choose a plan. You can cancel at any time." />
          <CardBody>
            <PlanChooser plans={offered} currentCode={plan.code} />
          </CardBody>
        </Card>
      )}

      {scope === 'USER' && (
        <Card>
          <CardHeader title="Payments" description="Payments for your personal plan." />
          <CardBody>
            <PaymentHistory />
          </CardBody>
        </Card>
      )}
    </div>
  )
}

// --------------------------------------------------------------------- page

export function SettingsPage() {
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const tab = (TABS.find((t) => t.id === params.get('tab'))?.id ?? 'profile') as TabId
  if (!user) return null

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="font-display text-2xl font-semibold sm:text-3xl">Settings</h1>
        <p className="text-muted">Manage your profile, security, data and plan.</p>
      </header>
      <nav aria-label="Settings sections" className="-mx-1 overflow-x-auto px-1">
        <ul className="flex min-w-max gap-1 border-b border-line">
          {TABS.map(({ id, label, icon: Icon }) => (
            <li key={id}>
              <button
                type="button"
                onClick={() => setParams({ tab: id }, { replace: true })}
                aria-current={tab === id ? 'page' : undefined}
                className={cn(
                  '-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors',
                  tab === id ? 'border-cyan text-ink' : 'border-transparent text-muted hover:text-ink',
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {label}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      {tab === 'profile' && <ProfileTab user={user} />}
      {tab === 'security' && (
        <div className="space-y-6">
          <ChangePasswordCard />
          <SessionsCard />
        </div>
      )}
      {tab === 'privacy' && <PrivacyTab />}
      {tab === 'subscription' && <SubscriptionTab user={user} />}
    </div>
  )
}
