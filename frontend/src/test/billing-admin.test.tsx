/** Phase 9: plans and checkout, organisation plan, PDF report buttons, platform administration. */
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Organization, Plan, Subscription } from '@/types/api'

import {
  anonymousRefresh,
  jsonResponse,
  makeUser,
  mockApi,
  renderRoute,
  tokenResponse,
  type MockRequest,
} from './utils'

const goTo = vi.fn()
vi.mock('@/features/billing/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/billing/api')>()
  return { ...actual, goTo: (url: string) => goTo(url) }
})

beforeEach(() => goTo.mockReset())

const plan = (code: string, overrides: Partial<Plan> = {}): Plan => ({
  id: `plan-${code}`,
  code,
  name: code.charAt(0) + code.slice(1).toLowerCase(),
  description: `${code} plan`,
  audience: 'PERSONAL',
  price_monthly_cents: 900,
  price_yearly_cents: 9000,
  currency: 'USD',
  features: [`${code} feature`],
  limits: { pdf_reports: true },
  purchasable: ['MONTH', 'YEAR'],
  ...overrides,
})
const FREE = plan('FREE', {
  price_monthly_cents: 0,
  price_yearly_cents: 0,
  purchasable: [],
  limits: { pdf_reports: false },
})
const PERSONAL = plan('PERSONAL')
const PREMIUM = plan('PREMIUM', { purchasable: ['MONTH'], price_monthly_cents: 1900 })
const PROFESSIONAL = plan('PROFESSIONAL', { audience: 'PROFESSIONAL' })
const TEAM = plan('TEAM', {
  audience: 'ENTERPRISE',
  price_monthly_cents: 600,
  price_yearly_cents: 6000,
  limits: { seat_based: true, min_seats: 5, max_seats: 500, api_access: true, pdf_reports: true },
})
const ENTERPRISE = plan('ENTERPRISE', {
  audience: 'ENTERPRISE',
  price_monthly_cents: null,
  price_yearly_cents: null,
  purchasable: [],
})
const ALL = [FREE, PERSONAL, PREMIUM, PROFESSIONAL, TEAM, ENTERPRISE]

const sub = (p: Plan, overrides: Partial<Subscription> = {}): Subscription => ({
  id: 'sub-1',
  status: 'ACTIVE',
  billing_interval: p.code === 'FREE' ? 'NONE' : 'MONTH',
  current_period_start: null,
  current_period_end: p.code === 'FREE' ? null : '2026-12-17T00:00:00Z',
  cancel_at_period_end: false,
  seats: 1,
  provider: p.code === 'FREE' ? 'none' : 'stripe',
  scope: 'USER',
  plan: p,
  billing_enabled: true,
  managed_by: p.code === 'FREE' ? 'free' : 'provider',
  can_manage_billing: p.code !== 'FREE',
  ...overrides,
})

type Handlers = Record<string, (r: MockRequest) => Response>

function signedIn(user = makeUser(), extra: Handlers = {}) {
  return mockApi({
    'POST /api/v1/auth/refresh': () => jsonResponse(tokenResponse(user)),
    'GET /api/v1/plans': () => jsonResponse(ALL),
    'GET /api/v1/subscriptions/me': () => jsonResponse(sub(FREE)),
    'GET /api/v1/billing/payments': () => jsonResponse([]),
    ...extra,
  })
}

describe('Settings › subscription', () => {
  it('offers the plans for the account type and opens the provider checkout', async () => {
    const bodies: unknown[] = []
    signedIn(makeUser(), {
      'POST /api/v1/billing/checkout': (r) => {
        bodies.push(r.body)
        return jsonResponse({ url: 'https://checkout.example.test/c/1' })
      },
    })
    renderRoute('/app/settings?tab=subscription')
    expect(await screen.findByRole('heading', { name: 'Upgrade' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Choose Personal' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Choose Premium' })).toBeInTheDocument()
    // Not for a personal account: professional and organisation plans.
    expect(screen.queryByRole('button', { name: 'Choose Professional' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Choose Team' })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Yearly' }))
    expect(screen.queryByRole('button', { name: 'Choose Premium' })).not.toBeInTheDocument() // monthly only
    await userEvent.click(screen.getByRole('button', { name: 'Choose Personal' }))
    await vi.waitFor(() => expect(goTo).toHaveBeenCalledWith('https://checkout.example.test/c/1'))
    expect(bodies).toEqual([{ plan_code: 'PERSONAL', interval: 'YEAR' }])
    expect(screen.getByText(/card details never reach BioVascular Pulse AI/)).toBeInTheDocument()
  })

  it('says so when online payments are not enabled', async () => {
    signedIn(makeUser(), {
      'GET /api/v1/subscriptions/me': () => jsonResponse(sub(FREE, { billing_enabled: false })),
      'GET /api/v1/plans': () => jsonResponse(ALL.map((p) => ({ ...p, purchasable: [] }))),
    })
    renderRoute('/app/settings?tab=subscription')
    expect(await screen.findByText('Online payments are not enabled')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Upgrade' })).not.toBeInTheDocument()
  })

  it('waits for the provider after checkout instead of assuming success', async () => {
    signedIn()
    renderRoute('/app/settings?tab=subscription&checkout=success')
    expect(await screen.findByText('Waiting for the payment provider')).toBeInTheDocument()
  })

  it('confirms a paid plan, opens the billing page and lists payments', async () => {
    signedIn(makeUser(), {
      'GET /api/v1/subscriptions/me': () => jsonResponse(sub(PERSONAL)),
      'POST /api/v1/billing/portal': () => jsonResponse({ url: 'https://billing.example.test/p/1' }),
      'GET /api/v1/billing/payments': () =>
        jsonResponse([
          {
            id: 'pay-1',
            amount_cents: 900,
            currency: 'USD',
            status: 'SUCCEEDED',
            description: 'Personal (monthly)',
            invoice_url: 'https://invoice.example.test/i/1',
            occurred_at: '2026-11-17T09:00:00Z',
          },
        ]),
    })
    renderRoute('/app/settings?tab=subscription&checkout=success')
    expect(await screen.findByText('Your plan is active')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Upgrade' })).not.toBeInTheDocument()
    expect(await screen.findByText('Paid')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Invoice/ })).toHaveAttribute('href', 'https://invoice.example.test/i/1')
    await userEvent.click(screen.getByRole('button', { name: /Manage billing/ }))
    await vi.waitFor(() => expect(goTo).toHaveBeenCalledWith('https://billing.example.test/p/1'))
  })

  it('shows that an organisation provides the plan', async () => {
    const member = makeUser({ role: 'ENTERPRISE_MEMBER', environments: ['PERSONAL', 'ENTERPRISE'] })
    signedIn(member, {
      'GET /api/v1/subscriptions/me': () => jsonResponse(sub(TEAM, { scope: 'ORGANIZATION', seats: 12 })),
    })
    renderRoute('/app/settings?tab=subscription')
    expect(await screen.findByText(/Provided by your organization/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Manage billing/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Payments' })).not.toBeInTheDocument()
  })
})

describe('Organization › plan', () => {
  const ORG = 'org-1'
  const admin = makeUser({
    role: 'ENTERPRISE_ADMIN',
    environments: ['PERSONAL', 'ENTERPRISE'],
    memberships: [{ organization_id: ORG, organization_name: 'Acme', organization_type: 'ENTERPRISE', role: 'ADMIN' }],
  })
  const org: Organization = {
    id: ORG,
    name: 'Acme',
    slug: 'acme',
    type: 'ENTERPRISE',
    data_region: 'eu',
    created_at: '2026-11-01T09:00:00Z',
    my_role: 'ADMIN',
    member_count: 6,
    department_count: 0,
    plan_name: 'Free',
    pdf_reports: false,
    api_access: false,
  }
  const billing = {
    subscription: sub(FREE, { scope: 'ORGANIZATION' }),
    seats_used: 6,
    pending_invitations: 2,
    seat_limit: 10,
    api_access: false,
    pdf_reports: false,
  }

  it('buys seats on a per-seat plan', async () => {
    const bodies: unknown[] = []
    signedIn(admin, {
      'GET /api/v1/organizations': () => jsonResponse([org]),
      [`GET /api/v1/billing/organizations/${ORG}`]: () => jsonResponse(billing),
      'POST /api/v1/billing/checkout': (r) => {
        bodies.push(r.body)
        return jsonResponse({ url: 'https://checkout.example.test/c/org' })
      },
    })
    renderRoute(`/app/organization?tab=plan`)
    expect(await screen.findByRole('heading', { name: 'Free plan' })).toBeInTheDocument()
    expect(screen.getByText(/API access to the anonymised statistics/)).toHaveTextContent('not included')
    const seats = screen.getByLabelText('Seats')
    expect(seats).toHaveValue(8) // 6 members + 2 pending invitations
    // Only organisation plans that can be bought online.
    expect(screen.getByRole('button', { name: 'Choose Team' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Choose Personal' })).not.toBeInTheDocument()
    expect(screen.getByText(/8 seats: \$48 \/ month/)).toBeInTheDocument()

    await userEvent.clear(seats)
    await userEvent.type(seats, '3')
    expect(screen.getByText('Choose between 8 and 500 seats.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Choose Team' })).not.toBeInTheDocument()
    await userEvent.clear(seats)
    await userEvent.type(seats, '12')
    await userEvent.click(screen.getByRole('button', { name: 'Choose Team' }))
    await vi.waitFor(() => expect(goTo).toHaveBeenCalledWith('https://checkout.example.test/c/org'))
    expect(bodies).toEqual([{ plan_code: 'TEAM', interval: 'MONTH', organization_id: ORG, seats: 12 }])
    expect(screen.getByRole('link', { name: 'Ask for an Enterprise quote' })).toBeInTheDocument()
  })

  it('explains that API access needs another plan', async () => {
    signedIn(admin, {
      'GET /api/v1/organizations': () => jsonResponse([org]),
      [`GET /api/v1/organizations/${ORG}/api-keys`]: () => jsonResponse([]),
      [`GET /api/v1/billing/organizations/${ORG}`]: () => jsonResponse(billing),
    })
    renderRoute(`/app/organization?tab=api`)
    expect(await screen.findByText('Not included in the current plan')).toBeInTheDocument()
    expect(screen.queryByLabelText('Key name')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'See plans' }))
    expect(await screen.findByRole('heading', { name: 'Free plan' })).toBeInTheDocument()
  })
})

describe('PDF report buttons', () => {
  const created: string[] = []
  beforeEach(() => {
    created.length = 0
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:report', revokeObjectURL: () => {} }))
  })
  afterEach(() => vi.unstubAllGlobals())

  const dashboard: Handlers = {
    'GET /api/v1/measurements/summary': () =>
      jsonResponse({
        range_start: '2026-10-17T00:00:00Z',
        range_end: '2026-11-17T00:00:00Z',
        total_sessions: 0,
        completed_sessions: 0,
        failed_sessions: 0,
        total_duration_seconds: 0,
        latest_session: null,
        heart_rate_daily: [],
      }),
    'GET /api/v1/measurements': () => jsonResponse({ items: [], total: 0, limit: 10, offset: 0 }),
  }

  it('links to the plans when the plan has no PDF reports', async () => {
    signedIn(makeUser(), dashboard)
    renderRoute('/app')
    expect(await screen.findByText(/Branded PDF reports come with paid plans/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See plans' })).toHaveAttribute('href', '/app/settings?tab=subscription')
  })

  it('downloads the report generated by the server', async () => {
    const requests: string[] = []
    signedIn(makeUser(), {
      ...dashboard,
      'GET /api/v1/subscriptions/me': () => jsonResponse(sub(PERSONAL)),
      'GET /api/v1/reports/me.pdf': (r) => {
        requests.push(r.url.search)
        return new Response(new Blob(['%PDF-1.4'], { type: 'application/pdf' }), {
          status: 200,
          headers: { 'Content-Type': 'application/pdf' },
        })
      },
    })
    renderRoute('/app')
    await userEvent.click(await screen.findByRole('button', { name: /PDF report · 30 days/ }))
    await vi.waitFor(() => expect(requests).toEqual(['?days=30']))
    expect(screen.queryByText(/could not/i)).not.toBeInTheDocument()
  })
})

describe('Platform administration', () => {
  const root = makeUser({
    id: 'admin-1',
    role: 'SUPER_ADMIN',
    environments: ['PERSONAL', 'ADMIN'],
    email: 'root@platform.example.com',
    full_name: 'Root Admin',
  })
  const overview = {
    users_total: 12,
    users_by_role: { PERSONAL_USER: 9, SUPER_ADMIN: 1, ENTERPRISE_ADMIN: 2 },
    users_unverified: 3,
    users_suspended: 1,
    organizations_total: 2,
    organizations_suspended: 0,
    paid_subscriptions_by_plan: { TEAM: 1 },
    contracts: 1,
    payments_30d: [{ currency: 'USD', succeeded_cents: 7200, failed_count: 0 }],
    sessions_saved_30d: 40,
    reports_generated_30d: 5,
    open_contact_requests: 1,
    billing: {
      provider: 'stripe',
      enabled: true,
      webhook_secret_set: true,
      prices_configured: ['TEAM:MONTH'],
      last_event_at: null,
      events_30d: 4,
      ignored_events_30d: 1,
    },
  }

  it('is only for platform administrators', async () => {
    signedIn(makeUser())
    renderRoute('/app/admin')
    expect(await screen.findByText('The administration area is not part of your account')).toBeInTheDocument()
  })

  it('shows counts, suspends an account with a reason and hides contribution choices', async () => {
    const suspended: unknown[] = []
    const ada = {
      id: 'u-ada',
      email: 'ada@example.com',
      full_name: 'Ada Lovelace',
      role: 'PERSONAL_USER',
      email_verified: true,
      is_active: true,
      created_at: '2026-11-01T09:00:00Z',
      last_login_at: null,
      plan: 'FREE',
      organizations: [],
    }
    signedIn(root, {
      'GET /api/v1/admin/overview': () => jsonResponse(overview),
      'GET /api/v1/admin/users': () =>
        jsonResponse({ items: [{ ...ada, id: 'admin-1', email: root.email, full_name: 'Root' }, ada], total: 2 }),
      'POST /api/v1/admin/users/u-ada/suspend': (r) => {
        suspended.push(r.body)
        return jsonResponse({ ...ada, is_active: false })
      },
      'GET /api/v1/admin/audit': () =>
        jsonResponse({
          items: [
            {
              id: 'a1',
              created_at: '2026-11-17T09:00:00Z',
              action: 'consent.granted',
              actor_email: null,
              actor_hidden: true,
              organization: null,
              resource_type: 'consent',
              resource_id: null,
              ip_address: null,
              details: { consent_type: 'ORGANIZATION_AGGREGATE' },
            },
          ],
          total: 1,
        }),
    })
    renderRoute('/app/admin')
    expect(await screen.findByText('Platform total; no per-person data')).toBeInTheDocument()
    expect(screen.getByText('$72')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('tab', { name: /Accounts/ }))
    const row = (await screen.findByText('Ada Lovelace')).closest('tr')!
    expect(within(screen.getByText('Root').closest('tr')!).getByText('You')).toBeInTheDocument()
    await userEvent.click(within(row).getByRole('button', { name: 'Suspend' }))
    const dialog = await screen.findByRole('dialog', { name: 'Suspend Ada Lovelace?' })
    const confirm = within(dialog).getByRole('button', { name: 'Suspend account' })
    expect(confirm).toBeDisabled()
    await userEvent.type(within(dialog).getByLabelText(/Reason/), 'Abuse report #12')
    await userEvent.click(confirm)
    await vi.waitFor(() => expect(suspended).toEqual([{ reason: 'Abuse report #12' }]))

    await userEvent.click(screen.getByRole('tab', { name: /Audit log/ }))
    expect(await screen.findByText(/Actor hidden \(organisation contribution choice\)/)).toBeInTheDocument()
  })

  it('assigns a contract plan to an organisation', async () => {
    const contracts: unknown[] = []
    const acme = {
      id: 'org-1',
      name: 'Acme',
      slug: 'acme',
      type: 'ENTERPRISE',
      is_active: true,
      created_at: '2026-11-01T09:00:00Z',
      member_count: 7,
      plan: 'FREE',
      managed_by: 'free',
      seats: 1,
      seat_limit: 10,
      current_period_end: null,
    }
    signedIn(root, {
      'GET /api/v1/admin/organizations': () => jsonResponse({ items: [acme], total: 1 }),
      'PUT /api/v1/admin/organizations/org-1/contract': (r) => {
        contracts.push(r.body)
        return jsonResponse({ ...acme, plan: 'ENTERPRISE', managed_by: 'manual', seats: 50, seat_limit: 50 })
      },
    })
    renderRoute('/app/admin?tab=organizations')
    await userEvent.click(await screen.findByRole('button', { name: 'Contract…' }))
    const dialog = await screen.findByRole('dialog', { name: 'Contract plan for Acme' })
    const seats = within(dialog).getByLabelText('Seats')
    await userEvent.clear(seats)
    await userEvent.type(seats, '50')
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'No end date' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save contract' }))
    await vi.waitFor(() =>
      expect(contracts).toEqual([{ plan_code: 'ENTERPRISE', seats: 50, current_period_end: null }]),
    )
  })
})

describe('Pricing', () => {
  it('shows per-seat prices and whether plans can be bought online', async () => {
    mockApi({ 'POST /api/v1/auth/refresh': anonymousRefresh, 'GET /api/v1/plans': () => jsonResponse(ALL) })
    renderRoute('/')
    const team = (await screen.findByRole('heading', { name: 'Team' })).closest('li')!
    expect(within(team).getByText(/\/ seat \/ month/)).toBeInTheDocument()
    expect(within(team).getByRole('link', { name: 'Create an organization' })).toBeInTheDocument()
    expect(screen.getByText(/cancel at any time/)).toBeInTheDocument()
  })

  it('says when online payments are not enabled', async () => {
    mockApi({
      'POST /api/v1/auth/refresh': anonymousRefresh,
      'GET /api/v1/plans': () => jsonResponse(ALL.map((p) => ({ ...p, purchasable: [] }))),
    })
    renderRoute('/')
    expect(await screen.findByText(/Online payments are not enabled yet; organizations can ask/)).toBeInTheDocument()
  })
})
