import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Building2,
  ClipboardList,
  CreditCard,
  EyeOff,
  Inbox,
  LayoutGrid,
  Search,
  ShieldAlert,
  Users,
} from 'lucide-react'
import { useId, useState, type ComponentType, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'

import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Dialog } from '@/components/ui/Dialog'
import { Checkbox, SelectField, TextAreaField, TextField } from '@/components/ui/Field'
import { PageLoader } from '@/components/ui/Spinner'
import {
  adminKeys,
  assignContract,
  endContract,
  getOverview,
  listAdminPlans,
  listAudit,
  listContacts,
  listOrganizations,
  listUsers,
  markHandled,
  PAGE,
  reactivateOrganization,
  reactivateUser,
  suspendOrganization,
  suspendUser,
  type AdminOrganization,
  type AdminUser,
} from '@/features/admin/api'
import { adminMessages } from '@/features/admin/i18n'
import { NotAvailable } from '@/features/professional/components/NotAvailable'
import { useT } from '@/i18n'
import { sharedMessages } from '@/i18n/shared'
import { errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { cn } from '@/lib/cn'
import { formatDate, formatDateTime, formatPrice } from '@/lib/format'
import type { UserRole } from '@/types/api'

type Tab = 'overview' | 'users' | 'organizations' | 'billing' | 'audit' | 'contact'

const TABS: { id: Tab; icon: ComponentType<{ className?: string }> }[] = [
  { id: 'overview', icon: LayoutGrid },
  { id: 'users', icon: Users },
  { id: 'organizations', icon: Building2 },
  { id: 'billing', icon: CreditCard },
  { id: 'audit', icon: ClipboardList },
  { id: 'contact', icon: Inbox },
]

const ROLES: UserRole[] = [
  'SUPER_ADMIN',
  'PERSONAL_USER',
  'PROFESSIONAL',
  'RESEARCHER',
  'ENTERPRISE_ADMIN',
  'ENTERPRISE_MEMBER',
]

const isRole = (role: string): role is UserRole => (ROLES as string[]).includes(role)

const TOPICS = { GENERAL: 1, SALES: 1, RESEARCH: 1, SUPPORT: 1, PRIVACY: 1 }
type Topic = keyof typeof TOPICS

function Stat({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return (
    <div className="rounded-xl border border-line bg-canvas/40 p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 font-display text-2xl font-semibold tabular-nums">{value}</p>
      {note && <p className="mt-0.5 text-xs text-muted">{note}</p>}
    </div>
  )
}

function Pager({ total, offset, onOffset }: { total: number; offset: number; onOffset: (o: number) => void }) {
  const ts = useT(sharedMessages)
  if (total <= PAGE) return null
  return (
    <div className="mt-3 flex items-center justify-between text-xs text-muted">
      <span>
        {ts('pagination', { from: offset + 1, to: Math.min(offset + PAGE, total), total })}
      </span>
      <span className="flex gap-2">
        <Button variant="ghost" size="sm" disabled={offset === 0} onClick={() => onOffset(Math.max(0, offset - PAGE))}>
          {ts('actions.previous')}
        </Button>
        <Button variant="ghost" size="sm" disabled={offset + PAGE >= total} onClick={() => onOffset(offset + PAGE)}>
          {ts('actions.next')}
        </Button>
      </span>
    </div>
  )
}

/** Confirmation with a mandatory reason (kept in the audit log). */
function ReasonDialog({
  open,
  title,
  description,
  confirmLabel,
  pending,
  error,
  onConfirm,
  onClose,
}: {
  open: boolean
  title: string
  description: string
  confirmLabel: string
  pending: boolean
  error: unknown
  onConfirm: (reason: string) => void
  onClose: () => void
}) {
  const t = useT(adminMessages)
  const ts = useT(sharedMessages)
  const [reason, setReason] = useState('')
  return (
    <Dialog open={open} onClose={onClose} title={title} description={description}>
      <div className="space-y-4">
        <TextAreaField
          label={t('common.reason')}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          maxLength={500}
        />
        {error ? <Alert tone="danger">{errorMessage(error)}</Alert> : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {ts('actions.cancel')}
          </Button>
          <Button
            variant="danger"
            disabled={reason.trim().length < 3}
            loading={pending}
            onClick={() => onConfirm(reason.trim())}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Dialog>
  )
}

// --- overview ------------------------------------------------------------------------------------

function OverviewTab() {
  const t = useT(adminMessages)
  const overview = useQuery({ queryKey: adminKeys.overview, queryFn: getOverview })
  if (overview.isPending) return <PageLoader />
  if (overview.isError) return <Alert tone="danger">{errorMessage(overview.error)}</Alert>
  const o = overview.data
  const paid = Object.entries(o.paid_subscriptions_by_plan)
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label={t('overview.accounts')}
          value={o.users_total}
          note={t('overview.accountsNote', { unverified: o.users_unverified, suspended: o.users_suspended })}
        />
        <Stat
          label={t('overview.organizations')}
          value={o.organizations_total}
          note={t('overview.organizationsNote', { suspended: o.organizations_suspended, contracts: o.contracts })}
        />
        <Stat
          label={t('overview.paid')}
          value={paid.reduce((n, [, c]) => n + c, 0)}
          note={paid.length ? paid.map(([code, n]) => `${code} ${n}`).join(' · ') : t('overview.none')}
        />
        <Stat label={t('overview.openContacts')} value={o.open_contact_requests} />
        <Stat label={t('overview.sessions')} value={o.sessions_saved_30d} note={t('overview.sessionsNote')} />
        <Stat label={t('overview.reports')} value={o.reports_generated_30d} />
        {o.payments_30d.length === 0 ? (
          <Stat label={t('overview.payments')} value="—" note={t('overview.noPayments')} />
        ) : (
          o.payments_30d.map((p) => (
            <Stat
              key={p.currency}
              label={t('overview.paymentsIn', { currency: p.currency })}
              value={formatPrice(p.succeeded_cents, p.currency)}
              note={t('overview.failed', { count: p.failed_count })}
            />
          ))
        )}
      </div>
      <Card>
        <CardHeader title={t('overview.byRole')} />
        <CardBody>
          <ul className="grid gap-2 text-sm sm:grid-cols-3">
            {Object.entries(o.users_by_role).map(([role, n]) => (
              <li key={role} className="flex justify-between rounded-lg border border-line px-3 py-2">
                <span className="text-muted">{isRole(role) ? t(`roles.${role}`) : role}</span>
                <span className="font-medium tabular-nums">{n}</span>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>
    </div>
  )
}

// --- users -----------------------------------------------------------------------------------------

function UsersTab({ selfId }: { selfId: string }) {
  const t = useT(adminMessages)
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [role, setRole] = useState('')
  const [status, setStatus] = useState('')
  const [offset, setOffset] = useState(0)
  const [suspending, setSuspending] = useState<AdminUser | null>(null)
  const filters = { q: q || undefined, role: role || undefined, status: status || undefined, limit: PAGE, offset }
  const users = useQuery({ queryKey: adminKeys.users(filters), queryFn: () => listUsers(filters) })
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['admin'] })
  const suspend = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => suspendUser(id, reason),
    onSuccess: () => {
      setSuspending(null)
      refresh()
    },
  })
  const reactivate = useMutation({ mutationFn: reactivateUser, onSuccess: refresh })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    setOffset(0)
    setQ(search.trim())
  }

  return (
    <Card>
      <CardHeader
        title={t('users.title')}
        description={t('users.description')}
      />
      <CardBody className="space-y-4">
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_11rem_10rem_auto] sm:items-end">
          <TextField label={t('users.search')} value={search} onChange={(e) => setSearch(e.target.value)} />
          <SelectField label={t('users.role')} value={role} onChange={(e) => (setRole(e.target.value), setOffset(0))}>
            <option value="">{t('users.allRoles')}</option>
            {ROLES.map((value) => (
              <option key={value} value={value}>
                {t(`roles.${value}`)}
              </option>
            ))}
          </SelectField>
          <SelectField label={t('common.status')} value={status} onChange={(e) => (setStatus(e.target.value), setOffset(0))}>
            <option value="">{t('users.all')}</option>
            <option value="active">{t('common.active')}</option>
            <option value="suspended">{t('common.suspended')}</option>
            <option value="unverified">{t('users.unverifiedFilter')}</option>
          </SelectField>
          <Button type="submit">
            <Search className="h-4 w-4" aria-hidden="true" />
            {t('common.search')}
          </Button>
        </form>
        {users.isPending ? (
          <PageLoader />
        ) : users.isError ? (
          <Alert tone="danger">{errorMessage(users.error)}</Alert>
        ) : users.data.items.length === 0 ? (
          <p className="text-sm text-muted">{t('users.none')}</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full text-start text-sm">
              <caption className="sr-only">{t('users.title')}</caption>
              <thead className="bg-raised text-xs text-muted">
                <tr>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    {t('users.account')}
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    {t('users.rolePlan')}
                  </th>
                  <th scope="col" className="hidden px-3 py-2.5 font-medium lg:table-cell">
                    {t('users.lastSignIn')}
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    {t('common.status')}
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    <span className="sr-only">{t('common.actions')}</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {users.data.items.map((u) => (
                  <tr key={u.id} className="align-top">
                    <td className="px-3 py-3">
                      <p className="font-medium">{u.full_name}</p>
                      <p className="text-xs break-all text-muted">{u.email}</p>
                      {u.organizations.length > 0 && <p className="text-xs text-muted">{u.organizations.join(', ')}</p>}
                    </td>
                    <td className="px-3 py-3">
                      <p>{t(`roles.${u.role}`)}</p>
                      <p className="text-xs text-muted">{u.plan ?? '—'}</p>
                    </td>
                    <td className="hidden px-3 py-3 text-muted lg:table-cell">
                      {u.last_login_at ? formatDateTime(u.last_login_at) : t('users.never')}
                    </td>
                    <td className="px-3 py-3">
                      <span className="flex flex-wrap gap-1">
                        <Badge tone={u.is_active ? 'green' : 'danger'}>{u.is_active ? t('common.active') : t('common.suspended')}</Badge>
                        {!u.email_verified && <Badge tone="warning">{t('users.unverified')}</Badge>}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-end">
                      {u.id === selfId ? (
                        <span className="text-xs text-muted">{t('users.you')}</span>
                      ) : u.is_active ? (
                        <Button variant="ghost" size="sm" onClick={() => setSuspending(u)}>
                          {t('common.suspend')}
                        </Button>
                      ) : (
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={reactivate.isPending && reactivate.variables === u.id}
                          onClick={() => reactivate.mutate(u.id)}
                        >
                          {t('common.reactivate')}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {users.data && <Pager total={users.data.total} offset={offset} onOffset={setOffset} />}
        {reactivate.isError && <Alert tone="danger">{errorMessage(reactivate.error)}</Alert>}
        <ReasonDialog
          key={suspending?.id ?? 'none'}
          open={suspending !== null}
          title={t('users.suspendTitle', { name: suspending?.full_name ?? t('users.fallback') })}
          description={t('users.suspendDescription')}
          confirmLabel={t('users.suspendConfirm')}
          pending={suspend.isPending}
          error={suspend.error}
          onConfirm={(reason) => suspending && suspend.mutate({ id: suspending.id, reason })}
          onClose={() => setSuspending(null)}
        />
      </CardBody>
    </Card>
  )
}

// --- organizations ------------------------------------------------------------------------------------

function ContractDialog({ org, onClose }: { org: AdminOrganization | null; onClose: () => void }) {
  const t = useT(adminMessages)
  const ts = useT(sharedMessages)
  const queryClient = useQueryClient()
  const id = useId()
  const [plan, setPlan] = useState<'TEAM' | 'ENTERPRISE'>('ENTERPRISE')
  const [seats, setSeats] = useState(String(Math.max(org?.member_count ?? 1, 10)))
  const [until, setUntil] = useState('')
  const [openEnded, setOpenEnded] = useState(false)
  const assign = useMutation({
    mutationFn: () =>
      assignContract(org!.id, {
        plan_code: plan,
        seats: Number(seats),
        current_period_end: openEnded || !until ? null : new Date(`${until}T23:59:59`).toISOString(),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin'] })
      onClose()
    },
  })
  const seatsValid = Number.isInteger(Number(seats)) && Number(seats) >= 1
  return (
    <Dialog
      open={org !== null}
      onClose={onClose}
      title={t('contract.title', { name: org?.name ?? '' })}
      description={t('contract.description')}
    >
      <div className="space-y-4">
        <SelectField label={t('common.plan')} value={plan} onChange={(e) => setPlan(e.target.value as 'TEAM' | 'ENTERPRISE')}>
          <option value="ENTERPRISE">{t('contract.enterprise')}</option>
          <option value="TEAM">{t('contract.team')}</option>
        </SelectField>
        <TextField
          label={t('common.seats')}
          type="number"
          min={1}
          value={seats}
          onChange={(e) => setSeats(e.target.value)}
          error={seatsValid ? undefined : t('contract.seatsError')}
          hint={t('contract.seatsHint', { count: org?.member_count ?? 0 })}
        />
        <TextField
          id={`${id}-until`}
          label={t('contract.until')}
          type="date"
          value={until}
          disabled={openEnded}
          onChange={(e) => setUntil(e.target.value)}
          hint={t('contract.untilHint')}
        />
        <Checkbox label={t('contract.noEnd')} checked={openEnded} onChange={(e) => setOpenEnded(e.target.checked)} />
        {assign.isError && <Alert tone="danger">{errorMessage(assign.error)}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {ts('actions.cancel')}
          </Button>
          <Button
            disabled={!seatsValid || (!openEnded && !until)}
            loading={assign.isPending}
            onClick={() => assign.mutate()}
          >
            {t('contract.save')}
          </Button>
        </div>
      </div>
    </Dialog>
  )
}

function OrganizationsTab() {
  const t = useT(adminMessages)
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [offset, setOffset] = useState(0)
  const [suspending, setSuspending] = useState<AdminOrganization | null>(null)
  const [contract, setContract] = useState<AdminOrganization | null>(null)
  const filters = { q: q || undefined, limit: PAGE, offset }
  const orgs = useQuery({ queryKey: adminKeys.organizations(filters), queryFn: () => listOrganizations(filters) })
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['admin'] })
  const suspend = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => suspendOrganization(id, reason),
    onSuccess: () => {
      setSuspending(null)
      refresh()
    },
  })
  const reactivate = useMutation({ mutationFn: reactivateOrganization, onSuccess: refresh })
  const end = useMutation({ mutationFn: endContract, onSuccess: refresh })

  return (
    <Card>
      <CardHeader
        title={t('organizations.title')}
        description={t('organizations.description')}
      />
      <CardBody className="space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setOffset(0)
            setQ(search.trim())
          }}
          className="flex flex-wrap items-end gap-3"
        >
          <div className="min-w-0 flex-1">
            <TextField label={t('organizations.search')} value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Button type="submit">
            <Search className="h-4 w-4" aria-hidden="true" />
            {t('common.search')}
          </Button>
        </form>
        {orgs.isPending ? (
          <PageLoader />
        ) : orgs.isError ? (
          <Alert tone="danger">{errorMessage(orgs.error)}</Alert>
        ) : orgs.data.items.length === 0 ? (
          <p className="text-sm text-muted">{t('organizations.none')}</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full text-start text-sm">
              <caption className="sr-only">{t('organizations.title')}</caption>
              <thead className="bg-raised text-xs text-muted">
                <tr>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    {t('organizations.organization')}
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    {t('common.plan')}
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    {t('common.seats')}
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    {t('common.status')}
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    <span className="sr-only">{t('common.actions')}</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {orgs.data.items.map((o) => (
                  <tr key={o.id} className="align-top">
                    <td className="px-3 py-3">
                      <p className="font-medium">{o.name}</p>
                      <p className="text-xs text-muted">
                        {t('organizations.members', { count: o.member_count })} ·{' '}
                        {t('organizations.since', { date: formatDate(o.created_at) })}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <p>{o.plan ?? '—'}</p>
                      <p className="text-xs text-muted">
                        {o.managed_by === 'manual'
                          ? o.current_period_end
                            ? t('organizations.contractUntil', { date: formatDate(o.current_period_end) })
                            : t('organizations.contract')
                          : o.managed_by === 'provider'
                            ? t('organizations.paidOnline')
                            : t('organizations.free')}
                      </p>
                    </td>
                    <td className="px-3 py-3 tabular-nums">
                      {o.member_count}
                      {o.seat_limit !== null && <span className="text-muted"> / {o.seat_limit}</span>}
                    </td>
                    <td className="px-3 py-3">
                      <Badge tone={o.is_active ? 'green' : 'danger'}>{o.is_active ? t('common.active') : t('common.suspended')}</Badge>
                    </td>
                    <td className="px-3 py-3">
                      <span className="flex flex-wrap justify-end gap-1">
                        {o.managed_by !== 'provider' && (
                          <Button variant="ghost" size="sm" onClick={() => setContract(o)}>
                            {t('organizations.contractButton')}
                          </Button>
                        )}
                        {o.managed_by === 'manual' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            loading={end.isPending && end.variables === o.id}
                            onClick={() => end.mutate(o.id)}
                          >
                            {t('organizations.endContract')}
                          </Button>
                        )}
                        {o.is_active ? (
                          <Button variant="ghost" size="sm" onClick={() => setSuspending(o)}>
                            {t('common.suspend')}
                          </Button>
                        ) : (
                          <Button
                            variant="secondary"
                            size="sm"
                            loading={reactivate.isPending && reactivate.variables === o.id}
                            onClick={() => reactivate.mutate(o.id)}
                          >
                            {t('common.reactivate')}
                          </Button>
                        )}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {orgs.data && <Pager total={orgs.data.total} offset={offset} onOffset={setOffset} />}
        {(end.isError || reactivate.isError) && (
          <Alert tone="danger">{errorMessage(end.error ?? reactivate.error)}</Alert>
        )}
        <ReasonDialog
          key={suspending?.id ?? 'none'}
          open={suspending !== null}
          title={t('organizations.suspendTitle', { name: suspending?.name ?? t('organizations.fallback') })}
          description={t('organizations.suspendDescription')}
          confirmLabel={t('organizations.suspendConfirm')}
          pending={suspend.isPending}
          error={suspend.error}
          onConfirm={(reason) => suspending && suspend.mutate({ id: suspending.id, reason })}
          onClose={() => setSuspending(null)}
        />
        <ContractDialog key={contract?.id ?? 'none'} org={contract} onClose={() => setContract(null)} />
      </CardBody>
    </Card>
  )
}

// --- plans & billing ----------------------------------------------------------------------------------------

function BillingTab() {
  const t = useT(adminMessages)
  const overview = useQuery({ queryKey: adminKeys.overview, queryFn: getOverview })
  const plans = useQuery({ queryKey: adminKeys.plans, queryFn: listAdminPlans })
  const b = overview.data?.billing
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title={t('billing.providerTitle')}
          description={t('billing.providerDescription')}
        />
        <CardBody>
          {!b ? (
            <PageLoader />
          ) : (
            <div className="space-y-4">
              <dl className="grid gap-4 text-sm sm:grid-cols-4">
                <div>
                  <dt className="text-muted">{t('billing.provider')}</dt>
                  <dd className="mt-1 font-semibold capitalize">{b.provider}</dd>
                </div>
                <div>
                  <dt className="text-muted">{t('billing.online')}</dt>
                  <dd className="mt-1">
                    <Badge tone={b.enabled ? 'green' : 'neutral'}>{b.enabled ? t('billing.enabled') : t('billing.disabled')}</Badge>
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">{t('billing.events')}</dt>
                  <dd className="mt-1 font-semibold tabular-nums">
                    {b.events_30d}
                    {b.ignored_events_30d > 0 && (
                      <span className="text-xs font-normal text-muted"> {t('billing.ignored', { count: b.ignored_events_30d })}</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">{t('billing.lastEvent')}</dt>
                  <dd className="mt-1 font-semibold">{b.last_event_at ? formatDateTime(b.last_event_at) : t('billing.none')}</dd>
                </div>
              </dl>
              {b.enabled && !b.webhook_secret_set && (
                <Alert tone="warning">{t('billing.secretMissing')}</Alert>
              )}
              {!b.enabled && (
                <Alert tone="info">{t('billing.setup')}</Alert>
              )}
            </div>
          )}
        </CardBody>
      </Card>
      <Card>
        <CardHeader
          title={t('billing.catalogueTitle')}
          description={t('billing.catalogueDescription')}
        />
        <CardBody>
          {plans.isPending ? (
            <PageLoader />
          ) : plans.isError ? (
            <Alert tone="danger">{errorMessage(plans.error)}</Alert>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full text-start text-sm">
                <caption className="sr-only">{t('billing.plans')}</caption>
                <thead className="bg-raised text-xs text-muted">
                  <tr>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      {t('common.plan')}
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      {t('billing.price')}
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      {t('billing.buyable')}
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      {t('billing.listed')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {plans.data.map((p) => (
                    <tr key={p.id}>
                      <td className="px-3 py-3">
                        <p className="font-medium">{p.name}</p>
                        <p className="text-xs text-muted">
                          {p.code} · {p.audience.toLowerCase()}
                        </p>
                      </td>
                      <td className="px-3 py-3 tabular-nums">
                        {p.price_monthly_cents === null
                          ? t('billing.quote')
                          : t(p.limits.seat_based ? 'billing.perMonthSeat' : 'billing.perMonth', {
                              price: formatPrice(p.price_monthly_cents, p.currency),
                            })}
                      </td>
                      <td className="px-3 py-3">
                        {p.purchasable && p.purchasable.length > 0
                          ? p.purchasable.map((i) => (i === 'MONTH' ? t('billing.monthly') : t('billing.yearly'))).join(', ')
                          : p.provider_prices.length > 0
                            ? t('billing.configured')
                            : '—'}
                      </td>
                      <td className="px-3 py-3">
                        {p.is_public ? t('billing.public') : t('billing.hidden')}
                        {!p.is_active && ` · ${t('billing.inactive')}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  )
}

// --- audit ------------------------------------------------------------------------------------------------

function AuditTab() {
  const t = useT(adminMessages)
  const [action, setAction] = useState('')
  const [actor, setActor] = useState('')
  const [filters, setFilters] = useState<{ action?: string; actor?: string }>({})
  const [offset, setOffset] = useState(0)
  const query = { ...filters, limit: PAGE, offset }
  const audit = useQuery({ queryKey: adminKeys.audit(query), queryFn: () => listAudit(query) })
  return (
    <Card>
      <CardHeader
        title={t('audit.title')}
        description={t('audit.description')}
      />
      <CardBody className="space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setOffset(0)
            setFilters({ action: action.trim() || undefined, actor: actor.trim() || undefined })
          }}
          className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
        >
          <TextField
            label={t('audit.action')}
            placeholder={t('audit.placeholder')}
            value={action}
            onChange={(e) => setAction(e.target.value)}
          />
          <TextField label={t('audit.actor')} value={actor} onChange={(e) => setActor(e.target.value)} />
          <Button type="submit">
            <Search className="h-4 w-4" aria-hidden="true" />
            {t('audit.filter')}
          </Button>
        </form>
        {audit.isPending ? (
          <PageLoader />
        ) : audit.isError ? (
          <Alert tone="danger">{errorMessage(audit.error)}</Alert>
        ) : audit.data.items.length === 0 ? (
          <p className="text-sm text-muted">{t('audit.none')}</p>
        ) : (
          <ul className="divide-y divide-line rounded-xl border border-line">
            {audit.data.items.map((e) => (
              <li key={e.id} className="space-y-0.5 px-4 py-3 text-sm">
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-mono text-xs">{e.action}</span>
                  <span className="text-xs text-muted">{formatDateTime(e.created_at)}</span>
                </p>
                <p className="text-xs text-muted">
                  {e.actor_hidden ? (
                    <span className="inline-flex items-center gap-1">
                      <EyeOff className="h-3 w-3" aria-hidden="true" />
                      {t('audit.hidden')}
                    </span>
                  ) : (
                    (e.actor_email ?? t('audit.system'))
                  )}
                  {e.organization && ` · ${e.organization}`}
                  {e.ip_address && ` · ${e.ip_address}`}
                </p>
                {Object.keys(e.details).length > 0 && (
                  <p className="font-mono text-[11px] break-all text-muted">{JSON.stringify(e.details)}</p>
                )}
              </li>
            ))}
          </ul>
        )}
        {audit.data && <Pager total={audit.data.total} offset={offset} onOffset={setOffset} />}
      </CardBody>
    </Card>
  )
}

// --- contact requests ------------------------------------------------------------------------------------

function ContactTab() {
  const t = useT(adminMessages)
  const queryClient = useQueryClient()
  const [openOnly, setOpenOnly] = useState(true)
  const contacts = useQuery({ queryKey: adminKeys.contacts(openOnly), queryFn: () => listContacts(openOnly) })
  const handled = useMutation({
    mutationFn: markHandled,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin'] }),
  })
  return (
    <Card>
      <CardHeader
        title={t('contact.title')}
        description={t('contact.description')}
        actions={<Checkbox label={t('contact.openOnly')} checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} />}
      />
      <CardBody>
        {contacts.isPending ? (
          <PageLoader />
        ) : contacts.isError ? (
          <Alert tone="danger">{errorMessage(contacts.error)}</Alert>
        ) : contacts.data.length === 0 ? (
          <p className="text-sm text-muted">{openOnly ? t('contact.noneOpen') : t('contact.none')}</p>
        ) : (
          <ul className="space-y-3">
            {contacts.data.map((c) => (
              <li key={c.id} className="space-y-2 rounded-xl border border-line p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <span className="font-medium">{c.name}</span>{' '}
                    <a href={`mailto:${c.email}`} className="text-cyan hover:underline">
                      {c.email}
                    </a>
                    {c.organization && <span className="text-muted"> · {c.organization}</span>}
                  </span>
                  <span className="flex items-center gap-2">
                    <Badge tone={c.topic === 'SALES' ? 'cyan' : 'neutral'}>{c.topic in TOPICS ? t(`contact.topics.${c.topic as Topic}`) : c.topic.toLowerCase()}</Badge>
                    <span className="text-xs text-muted">{formatDateTime(c.created_at)}</span>
                  </span>
                </div>
                <p className="whitespace-pre-line text-ink/90">{c.message}</p>
                {c.handled_at ? (
                  <p className="text-xs text-muted">{t('contact.handled', { date: formatDateTime(c.handled_at) })}</p>
                ) : (
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={handled.isPending && handled.variables === c.id}
                    onClick={() => handled.mutate(c.id)}
                  >
                    {t('contact.markHandled')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  )
}

// --- page --------------------------------------------------------------------------------------------------

export function AdminPage() {
  const t = useT(adminMessages)
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const tabsId = useId()
  if (!user) return null
  if (user.role !== 'SUPER_ADMIN') return <NotAvailable title={t('page.notAvailable')} />
  const tab = (TABS.find((item) => item.id === params.get('tab'))?.id ?? 'overview') as Tab

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="flex items-center gap-2 font-display text-2xl font-semibold sm:text-3xl">
          <ShieldAlert className="h-6 w-6 text-warning" aria-hidden="true" />
          {t('page.title')}
        </h1>
        <p className="text-muted">{t('page.subtitle')}</p>
      </header>
      <div
        role="tablist"
        aria-label={t('page.sections')}
        className="flex gap-1 overflow-x-auto border-b border-line"
      >
        {TABS.map((item) => (
          <button
            key={item.id}
            id={`${tabsId}-${item.id}`}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            aria-controls={`${tabsId}-panel`}
            onClick={() => setParams({ tab: item.id }, { replace: true })}
            className={cn(
              '-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap',
              tab === item.id ? 'border-cyan text-ink' : 'border-transparent text-muted hover:text-ink',
            )}
          >
            <item.icon className="h-4 w-4" aria-hidden="true" />
            {t(`page.tabs.${item.id}`)}
          </button>
        ))}
      </div>
      <div id={`${tabsId}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${tab}`}>
        {tab === 'overview' && <OverviewTab />}
        {tab === 'users' && <UsersTab selfId={user.id} />}
        {tab === 'organizations' && <OrganizationsTab />}
        {tab === 'billing' && <BillingTab />}
        {tab === 'audit' && <AuditTab />}
        {tab === 'contact' && <ContactTab />}
      </div>
    </div>
  )
}
