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
import { billingMessages } from '@/features/billing/i18n'
import { LOCALES, Trans, useT } from '@/i18n'
import { localizedPlan } from '@/i18n/plans'
import { sharedMessages } from '@/i18n/shared'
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
  { id: 'profile', icon: UserRound },
  { id: 'security', icon: Lock },
  { id: 'privacy', icon: ShieldCheck },
  { id: 'subscription', icon: CreditCard },
] as const
type TabId = (typeof TABS)[number]['id']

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
  const t = useT(billingMessages)
  const ts = useT(sharedMessages)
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
      <CardHeader title={t('profile.title')} description={t('profile.description')} />
      <CardBody>
        <form
          className="max-w-xl space-y-5"
          onSubmit={(e) => {
            e.preventDefault()
            save.mutate()
          }}
        >
          {save.isSuccess && <Alert tone="success">{t('profile.saved')}</Alert>}
          {save.isError && <Alert tone="danger">{errorMessage(save.error)}</Alert>}
          <TextField label={t('profile.email')} value={user.email} disabled hint={t('profile.emailHint')} />
          <TextField
            label={t('profile.fullName')}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
            maxLength={200}
            error={fullName.trim() ? undefined : t('profile.nameRequired')}
          />
          <SelectField
            label={t('profile.language')}
            hint={t('profile.languageHint')}
            value={locale}
            onChange={(e) => setLocale(e.target.value)}
          >
            {LOCALES.map((l) => (
              <option key={l.code} value={l.code} lang={l.intl}>
                {l.label}
              </option>
            ))}
          </SelectField>
          <SelectField
            label={t('profile.timezone')}
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            hint={
              browserZone && browserZone !== timezone ? (
                <button type="button" className="text-cyan hover:underline" onClick={() => setTimezone(browserZone)}>
                  {t('profile.useDeviceZone', { zone: browserZone })}
                </button>
              ) : (
                t('profile.timezoneHint')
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
            {ts('actions.saveChanges')}
          </Button>
        </form>
      </CardBody>
    </Card>
  )
}

// ----------------------------------------------------------------- security

function ChangePasswordCard() {
  const t = useT(billingMessages)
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
    if (!isPasswordAcceptable(next)) nextErrors.next = t('password.weak')
    if (confirm !== next) nextErrors.confirm = t('password.mismatch')
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length === 0) change.mutate()
  }

  return (
    <Card>
      <CardHeader title={t('password.title')} description={t('password.description')} />
      <CardBody>
        <form onSubmit={onSubmit} noValidate className="max-w-xl space-y-5">
          {change.isSuccess && <Alert tone="success">{t('password.changed')}</Alert>}
          {change.isError && <Alert tone="danger">{errorMessage(change.error)}</Alert>}
          <PasswordField
            label={t('password.current')}
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            required
          />
          <div className="space-y-2">
            <PasswordField
              label={t('password.next')}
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
            label={t('password.confirm')}
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            error={errors.confirm}
            required
          />
          <Button type="submit" loading={change.isPending} disabled={!current}>
            {t('password.submit')}
          </Button>
        </form>
      </CardBody>
    </Card>
  )
}

function SessionsCard() {
  const t = useT(billingMessages)
  const queryClient = useQueryClient()
  const sessions = useQuery({ queryKey: ['auth', 'sessions'], queryFn: () => api.get<SessionInfo[]>('/auth/sessions') })
  const revoke = useMutation({
    mutationFn: (id: string) => api.delete(`/auth/sessions/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['auth', 'sessions'] }),
  })

  return (
    <Card>
      <CardHeader title={t('sessions.title')} description={t('sessions.description')} />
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
                    {s.current && <Badge tone="cyan">{t('sessions.thisDevice')}</Badge>}
                  </p>
                  <p className="text-xs text-muted">
                    {t('sessions.lastActive', { date: formatDateTime(s.last_used_at ?? s.created_at) })}
                    {s.ip_address && ` · ${t('sessions.network', { ip: s.ip_address })}`}
                  </p>
                </div>
                {!s.current && (
                  <Button
                    variant="ghost"
                    size="sm"
                    loading={revoke.isPending && revoke.variables === s.id}
                    onClick={() => revoke.mutate(s.id)}
                  >
                    {t('sessions.signOut')}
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

const KNOWN_CONSENTS = ['TERMS_AND_PRIVACY', 'CLOUD_MEASUREMENT_STORAGE', 'ORGANIZATION_AGGREGATE'] as const

function isKnownConsent(type: ConsentType): type is (typeof KNOWN_CONSENTS)[number] {
  return (KNOWN_CONSENTS as readonly string[]).includes(type)
}

function useConsentLabel() {
  const t = useT(billingMessages)
  return (c: ConsentRecord): string => {
    if (c.consent_type === 'ORGANIZATION_AGGREGATE' && c.organization_name)
      return t('consents.orgAggregate', { org: c.organization_name })
    return isKnownConsent(c.consent_type) ? t(`consents.types.${c.consent_type}`) : c.consent_type
  }
}

function ConsentsCard() {
  const t = useT(billingMessages)
  const ts = useT(sharedMessages)
  const consentLabel = useConsentLabel()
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
        title={t('consents.title')}
        description={t('consents.description')}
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
                    {t('consents.given', { date: formatDateTime(c.granted_at), version: c.policy_version ?? '—' })}
                    {c.withdrawn_at && ` · ${t('consents.withdrawnOn', { date: formatDateTime(c.withdrawn_at) })}`}
                    {c.consent_type === 'ORGANIZATION_AGGREGATE' && c.active && (
                      <>
                        {' · '}
                        <Link to="/app/organization" className="text-cyan underline-offset-2 hover:underline">
                          {t('consents.changeOnOrg')}
                        </Link>
                      </>
                    )}
                  </span>
                </span>
                <Badge tone={c.active ? 'green' : 'neutral'}>{c.active ? t('consents.active') : t('consents.withdrawn')}</Badge>
              </li>
            ))}
          </ul>
        )}
        {withdraw.isSuccess && (
          <Alert tone="success">
            {t('consents.withdrawnDone')}{' '}
            {withdraw.data.deleted_sessions === 0
              ? t('consents.noneDeleted')
              : t('consents.deleted', { count: withdraw.data.deleted_sessions })}
          </Alert>
        )}
        {storageActive && (
          <Button variant="secondary" onClick={() => setOpen(true)}>
            {t('consents.withdraw')}
          </Button>
        )}
        <Dialog
          open={open}
          onClose={() => setOpen(false)}
          title={t('consents.confirmTitle')}
          description={t('consents.confirmText')}
        >
          {withdraw.isError && <Alert tone="danger" className="mb-4">{errorMessage(withdraw.error)}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>
              {ts('actions.cancel')}
            </Button>
            <Button variant="danger" loading={withdraw.isPending} onClick={() => withdraw.mutate()}>
              {t('consents.confirm')}
            </Button>
          </div>
        </Dialog>
      </CardBody>
    </Card>
  )
}

function DeleteHistoryCard() {
  const t = useT(billingMessages)
  const ts = useT(sharedMessages)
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
        title={t('history.title')}
        description={t('history.description')}
      />
      <CardBody className="space-y-3">
        {remove.isSuccess && (
          <Alert tone="success">
            {remove.data.deleted === 0
              ? t('history.nothing')
              : t('history.deleted', { count: remove.data.deleted })}
          </Alert>
        )}
        <Button variant="danger" onClick={() => setOpen(true)}>
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          {t('history.delete')}
        </Button>
        <Dialog
          open={open}
          onClose={() => setOpen(false)}
          title={t('history.confirmTitle')}
          description={t('history.confirmText')}
        >
          {remove.isError && <Alert tone="danger" className="mb-4">{errorMessage(remove.error)}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>
              {ts('actions.cancel')}
            </Button>
            <Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate()}>
              {t('history.confirm')}
            </Button>
          </div>
        </Dialog>
      </CardBody>
    </Card>
  )
}

function DeleteAccountCard() {
  const { clearSession } = useAuth()
  const t = useT(billingMessages)
  const ts = useT(sharedMessages)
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
        title={t('account.title')}
        description={t('account.description')}
      />
      <CardBody>
        <Button variant="danger" onClick={() => setOpen(true)}>
          {t('account.delete')}
        </Button>
        <Dialog
          open={open}
          onClose={close}
          title={t('account.confirmTitle')}
          description={t('account.confirmText')}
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
              label={t('account.password')}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={close}>
                {ts('actions.cancel')}
              </Button>
              <Button type="submit" variant="danger" loading={remove.isPending} disabled={!password}>
                {t('account.confirm')}
              </Button>
            </div>
          </form>
        </Dialog>
      </CardBody>
    </Card>
  )
}

function PrivacyTab() {
  const t = useT(billingMessages)
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title={t('privacy.howTitle')} />
        <CardBody>
          <ul className="space-y-2 text-sm text-muted">
            <li>• {t('privacy.video')}</li>
            <li>• {t('privacy.consent')}</li>
            <li>• {t('privacy.ip')}</li>
            <li>
              •{' '}
              <Trans
                text={t('privacy.policy')}
                tags={{
                  link: (chunk) => (
                    <Link to="/legal/privacy" className="text-cyan hover:underline">
                      {chunk}
                    </Link>
                  ),
                }}
              />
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
  const t = useT(billingMessages)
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
      ? t('subscription.customPricing')
      : plan.price_monthly_cents === 0
        ? t('subscription.free')
        : sub.billing_interval === 'YEAR' && plan.price_yearly_cents !== null
          ? t('subscription.perYear', { price: formatPrice(plan.price_yearly_cents, plan.currency) })
          : t('subscription.perMonth', { price: formatPrice(plan.price_monthly_cents, plan.currency) })
  const audiences = PERSONAL_AUDIENCES[user.role] ?? []
  const offered = (plans.data ?? []).filter((p) => audiences.includes(p.audience) && (p.purchasable?.length ?? 0) > 0)
  const paid = sub.managed_by === 'provider'
  const planText = localizedPlan(plan)

  return (
    <div className="space-y-6">
      <CheckoutNotice outcome={params.get('checkout')} confirmed={plan.code !== 'FREE'} queryKeys={[billingKeys.mine]} />
      <Card>
        <CardHeader
          title={t('subscription.current')}
          description={scope === 'ORGANIZATION' ? t('subscription.orgScope') : t('subscription.userScope')}
          actions={
            <Badge tone={status === 'ACTIVE' || status === 'TRIALING' ? 'green' : 'warning'}>
              {t(`subscription.status.${status}`)}
            </Badge>
          }
        />
        <CardBody className="space-y-5">
          <div>
            <p className="font-display text-2xl font-semibold">{planText.name}</p>
            <p className="text-muted">{price}</p>
          </div>
          <ul className="grid gap-2 text-sm sm:grid-cols-2">
            {planText.features.map((f) => (
              <li key={f} className="text-ink/90">
                • {f}
              </li>
            ))}
          </ul>
          {current_period_end && (
            <p className="text-sm text-muted">
              {sub.cancel_at_period_end
                ? t('subscription.ends', { date: formatDate(current_period_end) })
                : sub.managed_by === 'manual'
                  ? t('subscription.contractUntil', { date: formatDate(current_period_end) })
                  : t('subscription.renews', { date: formatDate(current_period_end) })}
            </p>
          )}
          {status === 'PAST_DUE' && (
            <Alert tone="warning" title={t('subscription.pastDueTitle')}>
              {t('subscription.pastDueText')}
            </Alert>
          )}
          {sub.can_manage_billing && scope === 'USER' && (
            <div className="space-y-2">
              <Button variant="secondary" loading={portal.isPending} onClick={() => portal.mutate()}>
                <CreditCard className="h-4 w-4" aria-hidden="true" />
                {t('subscription.manage')}
              </Button>
              <p className="text-xs text-muted">{t('subscription.manageHint')}</p>
              {portal.isError && <Alert tone="danger">{errorMessage(portal.error)}</Alert>}
            </div>
          )}
          {!billing_enabled && scope === 'USER' && (
            <Alert tone="info" title={t('subscription.offlineTitle')}>
              <Trans
                text={t('subscription.offlineText')}
                tags={{
                  link: (chunk) => (
                    <Link to="/#pricing" className="text-cyan hover:underline">
                      {chunk}
                    </Link>
                  ),
                }}
              />
            </Alert>
          )}
        </CardBody>
      </Card>

      {billing_enabled && scope === 'USER' && !paid && offered.length > 0 && (
        <Card>
          <CardHeader title={t('subscription.upgrade')} description={t('subscription.upgradeDescription')} />
          <CardBody>
            <PlanChooser plans={offered} currentCode={plan.code} />
          </CardBody>
        </Card>
      )}

      {scope === 'USER' && (
        <Card>
          <CardHeader title={t('subscription.payments')} description={t('subscription.paymentsDescription')} />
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
  const t = useT(billingMessages)
  const [params, setParams] = useSearchParams()
  const tab = (TABS.find((t) => t.id === params.get('tab'))?.id ?? 'profile') as TabId
  if (!user) return null

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="font-display text-2xl font-semibold sm:text-3xl">{t('settings.title')}</h1>
        <p className="text-muted">{t('settings.subtitle')}</p>
      </header>
      <nav aria-label={t('settings.sections')} className="-mx-1 overflow-x-auto px-1">
        <ul className="flex min-w-max gap-1 border-b border-line">
          {TABS.map(({ id, icon: Icon }) => (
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
                {t(`settings.tabs.${id}`)}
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
