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
import { NotAvailable } from '@/features/professional/components/NotAvailable'
import { errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { cn } from '@/lib/cn'
import { formatDate, formatDateTime, formatPrice } from '@/lib/format'
import type { UserRole } from '@/types/api'

type Tab = 'overview' | 'users' | 'organizations' | 'billing' | 'audit' | 'contact'

const TABS: { id: Tab; label: string; icon: ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'users', label: 'Accounts', icon: Users },
  { id: 'organizations', label: 'Organizations', icon: Building2 },
  { id: 'billing', label: 'Plans & billing', icon: CreditCard },
  { id: 'audit', label: 'Audit log', icon: ClipboardList },
  { id: 'contact', label: 'Contact requests', icon: Inbox },
]

const ROLE_LABEL: Record<UserRole, string> = {
  SUPER_ADMIN: 'Platform admin',
  PERSONAL_USER: 'Personal',
  PROFESSIONAL: 'Professional',
  RESEARCHER: 'Researcher',
  ENTERPRISE_ADMIN: 'Enterprise admin',
  ENTERPRISE_MEMBER: 'Enterprise member',
}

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
  if (total <= PAGE) return null
  return (
    <div className="mt-3 flex items-center justify-between text-xs text-muted">
      <span>
        {offset + 1}–{Math.min(offset + PAGE, total)} of {total}
      </span>
      <span className="flex gap-2">
        <Button variant="ghost" size="sm" disabled={offset === 0} onClick={() => onOffset(Math.max(0, offset - PAGE))}>
          Previous
        </Button>
        <Button variant="ghost" size="sm" disabled={offset + PAGE >= total} onClick={() => onOffset(offset + PAGE)}>
          Next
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
  const [reason, setReason] = useState('')
  return (
    <Dialog open={open} onClose={onClose} title={title} description={description}>
      <div className="space-y-4">
        <TextAreaField
          label="Reason (kept in the audit log)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          maxLength={500}
        />
        {error ? <Alert tone="danger">{errorMessage(error)}</Alert> : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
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
  const overview = useQuery({ queryKey: adminKeys.overview, queryFn: getOverview })
  if (overview.isPending) return <PageLoader />
  if (overview.isError) return <Alert tone="danger">{errorMessage(overview.error)}</Alert>
  const o = overview.data
  const paid = Object.entries(o.paid_subscriptions_by_plan)
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Accounts"
          value={o.users_total}
          note={`${o.users_unverified} unverified · ${o.users_suspended} suspended`}
        />
        <Stat
          label="Organizations"
          value={o.organizations_total}
          note={`${o.organizations_suspended} suspended · ${o.contracts} on contract`}
        />
        <Stat
          label="Paid subscriptions"
          value={paid.reduce((n, [, c]) => n + c, 0)}
          note={paid.length ? paid.map(([code, n]) => `${code} ${n}`).join(' · ') : 'none'}
        />
        <Stat label="Open contact requests" value={o.open_contact_requests} />
        <Stat label="Sessions saved, 30 days" value={o.sessions_saved_30d} note="Platform total; no per-person data" />
        <Stat label="PDF reports, 30 days" value={o.reports_generated_30d} />
        {o.payments_30d.length === 0 ? (
          <Stat label="Payments, 30 days" value="—" note="No payments recorded" />
        ) : (
          o.payments_30d.map((p) => (
            <Stat
              key={p.currency}
              label={`Payments, 30 days (${p.currency})`}
              value={formatPrice(p.succeeded_cents, p.currency)}
              note={`${p.failed_count} failed`}
            />
          ))
        )}
      </div>
      <Card>
        <CardHeader title="Accounts by role" />
        <CardBody>
          <ul className="grid gap-2 text-sm sm:grid-cols-3">
            {Object.entries(o.users_by_role).map(([role, n]) => (
              <li key={role} className="flex justify-between rounded-lg border border-line px-3 py-2">
                <span className="text-muted">{ROLE_LABEL[role as UserRole] ?? role}</span>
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
        title="Accounts"
        description="Account and plan information only. Measurements are never shown here."
      />
      <CardBody className="space-y-4">
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_11rem_10rem_auto] sm:items-end">
          <TextField label="Search name or email" value={search} onChange={(e) => setSearch(e.target.value)} />
          <SelectField label="Role" value={role} onChange={(e) => (setRole(e.target.value), setOffset(0))}>
            <option value="">All roles</option>
            {Object.entries(ROLE_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </SelectField>
          <SelectField label="Status" value={status} onChange={(e) => (setStatus(e.target.value), setOffset(0))}>
            <option value="">All</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="unverified">Email not verified</option>
          </SelectField>
          <Button type="submit">
            <Search className="h-4 w-4" aria-hidden="true" />
            Search
          </Button>
        </form>
        {users.isPending ? (
          <PageLoader />
        ) : users.isError ? (
          <Alert tone="danger">{errorMessage(users.error)}</Alert>
        ) : users.data.items.length === 0 ? (
          <p className="text-sm text-muted">No accounts match.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Accounts</caption>
              <thead className="bg-raised text-xs text-muted">
                <tr>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    Account
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    Role · plan
                  </th>
                  <th scope="col" className="hidden px-3 py-2.5 font-medium lg:table-cell">
                    Last sign-in
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    Status
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    <span className="sr-only">Actions</span>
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
                      <p>{ROLE_LABEL[u.role]}</p>
                      <p className="text-xs text-muted">{u.plan ?? '—'}</p>
                    </td>
                    <td className="hidden px-3 py-3 text-muted lg:table-cell">
                      {u.last_login_at ? formatDateTime(u.last_login_at) : 'Never'}
                    </td>
                    <td className="px-3 py-3">
                      <span className="flex flex-wrap gap-1">
                        <Badge tone={u.is_active ? 'green' : 'danger'}>{u.is_active ? 'Active' : 'Suspended'}</Badge>
                        {!u.email_verified && <Badge tone="warning">Unverified</Badge>}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right">
                      {u.id === selfId ? (
                        <span className="text-xs text-muted">You</span>
                      ) : u.is_active ? (
                        <Button variant="ghost" size="sm" onClick={() => setSuspending(u)}>
                          Suspend
                        </Button>
                      ) : (
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={reactivate.isPending && reactivate.variables === u.id}
                          onClick={() => reactivate.mutate(u.id)}
                        >
                          Reactivate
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
          title={`Suspend ${suspending?.full_name ?? 'account'}?`}
          description="They are signed out everywhere and cannot sign in until reactivated. Their data is kept."
          confirmLabel="Suspend account"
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
      title={`Contract plan for ${org?.name ?? ''}`}
      description="For organisations invoiced outside the platform. It replaces any previous contract; organisations paying online are managed through the payment provider."
    >
      <div className="space-y-4">
        <SelectField label="Plan" value={plan} onChange={(e) => setPlan(e.target.value as 'TEAM' | 'ENTERPRISE')}>
          <option value="ENTERPRISE">Enterprise</option>
          <option value="TEAM">Team</option>
        </SelectField>
        <TextField
          label="Seats"
          type="number"
          min={1}
          value={seats}
          onChange={(e) => setSeats(e.target.value)}
          error={seatsValid ? undefined : 'Enter a whole number of seats.'}
          hint={`The organisation has ${org?.member_count ?? 0} member(s).`}
        />
        <TextField
          id={`${id}-until`}
          label="Contract end date"
          type="date"
          value={until}
          disabled={openEnded}
          onChange={(e) => setUntil(e.target.value)}
          hint="The free plan applies again after this date."
        />
        <Checkbox label="No end date" checked={openEnded} onChange={(e) => setOpenEnded(e.target.checked)} />
        {assign.isError && <Alert tone="danger">{errorMessage(assign.error)}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!seatsValid || (!openEnded && !until)}
            loading={assign.isPending}
            onClick={() => assign.mutate()}
          >
            Save contract
          </Button>
        </div>
      </div>
    </Dialog>
  )
}

function OrganizationsTab() {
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
        title="Organizations"
        description="Plans, seats and status. Statistics and who contributes to them are not visible here."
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
            <TextField label="Search name" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Button type="submit">
            <Search className="h-4 w-4" aria-hidden="true" />
            Search
          </Button>
        </form>
        {orgs.isPending ? (
          <PageLoader />
        ) : orgs.isError ? (
          <Alert tone="danger">{errorMessage(orgs.error)}</Alert>
        ) : orgs.data.items.length === 0 ? (
          <p className="text-sm text-muted">No organizations match.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Organizations</caption>
              <thead className="bg-raised text-xs text-muted">
                <tr>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    Organization
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    Plan
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    Seats
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    Status
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {orgs.data.items.map((o) => (
                  <tr key={o.id} className="align-top">
                    <td className="px-3 py-3">
                      <p className="font-medium">{o.name}</p>
                      <p className="text-xs text-muted">
                        {o.member_count} member{o.member_count === 1 ? '' : 's'} · since {formatDate(o.created_at)}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <p>{o.plan ?? '—'}</p>
                      <p className="text-xs text-muted">
                        {o.managed_by === 'manual'
                          ? `Contract${o.current_period_end ? ` until ${formatDate(o.current_period_end)}` : ''}`
                          : o.managed_by === 'provider'
                            ? 'Paid online'
                            : 'Free'}
                      </p>
                    </td>
                    <td className="px-3 py-3 tabular-nums">
                      {o.member_count}
                      {o.seat_limit !== null && <span className="text-muted"> / {o.seat_limit}</span>}
                    </td>
                    <td className="px-3 py-3">
                      <Badge tone={o.is_active ? 'green' : 'danger'}>{o.is_active ? 'Active' : 'Suspended'}</Badge>
                    </td>
                    <td className="px-3 py-3">
                      <span className="flex flex-wrap justify-end gap-1">
                        {o.managed_by !== 'provider' && (
                          <Button variant="ghost" size="sm" onClick={() => setContract(o)}>
                            Contract…
                          </Button>
                        )}
                        {o.managed_by === 'manual' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            loading={end.isPending && end.variables === o.id}
                            onClick={() => end.mutate(o.id)}
                          >
                            End contract
                          </Button>
                        )}
                        {o.is_active ? (
                          <Button variant="ghost" size="sm" onClick={() => setSuspending(o)}>
                            Suspend
                          </Button>
                        ) : (
                          <Button
                            variant="secondary"
                            size="sm"
                            loading={reactivate.isPending && reactivate.variables === o.id}
                            onClick={() => reactivate.mutate(o.id)}
                          >
                            Reactivate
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
          title={`Suspend ${suspending?.name ?? 'organization'}?`}
          description="Members lose access to the organization and its API keys stop working. Members' own accounts and data are not affected."
          confirmLabel="Suspend organization"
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
  const overview = useQuery({ queryKey: adminKeys.overview, queryFn: getOverview })
  const plans = useQuery({ queryKey: adminKeys.plans, queryFn: listAdminPlans })
  const b = overview.data?.billing
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="Payment provider"
          description="Read from the server configuration. Keys are never shown; they are set in the environment."
        />
        <CardBody>
          {!b ? (
            <PageLoader />
          ) : (
            <div className="space-y-4">
              <dl className="grid gap-4 text-sm sm:grid-cols-4">
                <div>
                  <dt className="text-muted">Provider</dt>
                  <dd className="mt-1 font-semibold capitalize">{b.provider}</dd>
                </div>
                <div>
                  <dt className="text-muted">Online purchases</dt>
                  <dd className="mt-1">
                    <Badge tone={b.enabled ? 'green' : 'neutral'}>{b.enabled ? 'Enabled' : 'Disabled'}</Badge>
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Webhook events, 30 days</dt>
                  <dd className="mt-1 font-semibold tabular-nums">
                    {b.events_30d}
                    {b.ignored_events_30d > 0 && (
                      <span className="text-xs font-normal text-muted"> ({b.ignored_events_30d} ignored)</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Last webhook event</dt>
                  <dd className="mt-1 font-semibold">{b.last_event_at ? formatDateTime(b.last_event_at) : 'None'}</dd>
                </div>
              </dl>
              {b.enabled && !b.webhook_secret_set && (
                <Alert tone="warning">The webhook signing secret is missing: payments would never be confirmed.</Alert>
              )}
              {!b.enabled && (
                <Alert tone="info">
                  Set PAYMENT_PROVIDER=stripe with STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET and STRIPE_PRICES to enable
                  purchases. Contract plans can be assigned on the Organizations tab in the meantime.
                </Alert>
              )}
            </div>
          )}
        </CardBody>
      </Card>
      <Card>
        <CardHeader
          title="Plan catalogue"
          description="Prices shown to customers and the provider prices configured."
        />
        <CardBody>
          {plans.isPending ? (
            <PageLoader />
          ) : plans.isError ? (
            <Alert tone="danger">{errorMessage(plans.error)}</Alert>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Plans</caption>
                <thead className="bg-raised text-xs text-muted">
                  <tr>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      Plan
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      Price
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      Can be bought online
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      Listed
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
                          ? 'Quote'
                          : `${formatPrice(p.price_monthly_cents, p.currency)} / month${p.limits.seat_based ? ' / seat' : ''}`}
                      </td>
                      <td className="px-3 py-3">
                        {p.purchasable && p.purchasable.length > 0
                          ? p.purchasable.map((i) => (i === 'MONTH' ? 'Monthly' : 'Yearly')).join(', ')
                          : p.provider_prices.length > 0
                            ? 'Price configured, purchases disabled'
                            : '—'}
                      </td>
                      <td className="px-3 py-3">
                        {p.is_public ? 'Public' : 'Hidden'}
                        {!p.is_active && ' · inactive'}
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
  const [action, setAction] = useState('')
  const [actor, setActor] = useState('')
  const [filters, setFilters] = useState<{ action?: string; actor?: string }>({})
  const [offset, setOffset] = useState(0)
  const query = { ...filters, limit: PAGE, offset }
  const audit = useQuery({ queryKey: adminKeys.audit(query), queryFn: () => listAudit(query) })
  return (
    <Card>
      <CardHeader
        title="Audit log"
        description="Security and administration events with truncated IP addresses. Who chooses to contribute to an organization's statistics is hidden here too."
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
            label="Action starts with"
            placeholder="e.g. auth. or billing."
            value={action}
            onChange={(e) => setAction(e.target.value)}
          />
          <TextField label="Actor email" value={actor} onChange={(e) => setActor(e.target.value)} />
          <Button type="submit">
            <Search className="h-4 w-4" aria-hidden="true" />
            Filter
          </Button>
        </form>
        {audit.isPending ? (
          <PageLoader />
        ) : audit.isError ? (
          <Alert tone="danger">{errorMessage(audit.error)}</Alert>
        ) : audit.data.items.length === 0 ? (
          <p className="text-sm text-muted">No events match.</p>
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
                      Actor hidden (organisation contribution choice)
                    </span>
                  ) : (
                    (e.actor_email ?? 'System')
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
        title="Contact requests"
        description="Messages from the website contact form, including Enterprise quote requests."
        actions={<Checkbox label="Open only" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} />}
      />
      <CardBody>
        {contacts.isPending ? (
          <PageLoader />
        ) : contacts.isError ? (
          <Alert tone="danger">{errorMessage(contacts.error)}</Alert>
        ) : contacts.data.length === 0 ? (
          <p className="text-sm text-muted">{openOnly ? 'No open requests.' : 'No requests yet.'}</p>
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
                    <Badge tone={c.topic === 'SALES' ? 'cyan' : 'neutral'}>{c.topic.toLowerCase()}</Badge>
                    <span className="text-xs text-muted">{formatDateTime(c.created_at)}</span>
                  </span>
                </div>
                <p className="whitespace-pre-line text-ink/90">{c.message}</p>
                {c.handled_at ? (
                  <p className="text-xs text-muted">Handled {formatDateTime(c.handled_at)}</p>
                ) : (
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={handled.isPending && handled.variables === c.id}
                    onClick={() => handled.mutate(c.id)}
                  >
                    Mark as handled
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
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const tabsId = useId()
  if (!user) return null
  if (user.role !== 'SUPER_ADMIN') return <NotAvailable title="The administration area is not part of your account" />
  const tab = (TABS.find((t) => t.id === params.get('tab'))?.id ?? 'overview') as Tab

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="flex items-center gap-2 font-display text-2xl font-semibold sm:text-3xl">
          <ShieldAlert className="h-6 w-6 text-warning" aria-hidden="true" />
          Platform administration
        </h1>
        <p className="text-muted">Accounts, organizations, plans and the audit log. Every change is recorded.</p>
      </header>
      <div
        role="tablist"
        aria-label="Administration sections"
        className="flex gap-1 overflow-x-auto border-b border-line"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            id={`${tabsId}-${t.id}`}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            aria-controls={`${tabsId}-panel`}
            onClick={() => setParams({ tab: t.id }, { replace: true })}
            className={cn(
              '-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap',
              tab === t.id ? 'border-cyan text-ink' : 'border-transparent text-muted hover:text-ink',
            )}
          >
            <t.icon className="h-4 w-4" aria-hidden="true" />
            {t.label}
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
