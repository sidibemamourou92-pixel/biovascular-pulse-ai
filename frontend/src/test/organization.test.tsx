/** Organization workspace, invitation page and API keys. All values are SYNTHETIC fixtures. */
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import type { ApiKey, Contribution, OrgStatistics } from '@/features/organization/api'
import { isSafeReturnPath } from '@/lib/auth'
import type { Organization, OrganizationMember } from '@/types/api'

import {
  anonymousRefresh,
  jsonResponse,
  makeUser,
  mockApi,
  renderRoute,
  tokenResponse,
  type MockRequest,
} from './utils'

const ORG = 'org-1'
const admin = makeUser({
  role: 'ENTERPRISE_ADMIN',
  environments: ['PERSONAL', 'ENTERPRISE'],
  memberships: [{ organization_id: ORG, organization_name: 'Acme', organization_type: 'ENTERPRISE', role: 'ADMIN' }],
})
const member = makeUser({
  email: 'max@example.com',
  environments: ['PERSONAL', 'ENTERPRISE'],
  memberships: [{ organization_id: ORG, organization_name: 'Acme', organization_type: 'ENTERPRISE', role: 'MEMBER' }],
})
const org = (role: 'ADMIN' | 'MEMBER'): Organization => ({
  id: ORG,
  name: 'Acme',
  slug: 'acme',
  type: 'ENTERPRISE',
  data_region: 'eu',
  created_at: '2026-11-01T09:00:00Z',
  my_role: role,
  member_count: 7,
  department_count: 2,
  plan_name: 'Team',
  pdf_reports: true,
  api_access: true,
})
const notContributing: Contribution = {
  contributing: false,
  since: null,
  history_enabled: true,
  statements: ['Every figure combines at least 5 contributing members; smaller groups are not shown.'],
}
const suppressedGroup = (label: string) => ({
  label,
  contributors_band: null,
  suppressed: true,
  heart_rate_bpm: null,
  rmssd_ms: null,
  breathing_per_min: null,
})
const notes = ['These figures describe the group. They must not be used to evaluate individuals.']
const emptyStats: OrgStatistics = {
  organization_name: 'Acme',
  days: 90,
  minimum_group_size: 5,
  active_members: 7,
  contributors_band: null,
  sessions_band: null,
  overall: suppressedGroup('Acme'),
  departments: [],
  weekly_heart_rate: [],
  notes,
}
const fullStats: OrgStatistics = {
  ...emptyStats,
  contributors_band: '5–9',
  sessions_band: '20–49',
  overall: {
    label: 'Acme',
    contributors_band: '5–9',
    suppressed: false,
    heart_rate_bpm: { median: 70, p25: 65, p75: 75, contributors_band: '5–9' },
    rmssd_ms: null,
    breathing_per_min: { median: 14.5, p25: 13, p75: 16, contributors_band: '5–9' },
  },
  departments: [
    {
      label: 'Operations',
      contributors_band: '5–9',
      suppressed: false,
      heart_rate_bpm: { median: 71, p25: 66, p75: 74, contributors_band: '5–9' },
      rmssd_ms: null,
      breathing_per_min: null,
    },
    suppressedGroup('Legal'),
  ],
  weekly_heart_rate: [
    { week_start: '2026-11-02', suppressed: true, median: null, p25: null, p75: null, contributors_band: null },
    { week_start: '2026-11-09', suppressed: false, median: 70.5, p25: 66, p75: 74, contributors_band: '5–9' },
    { week_start: '2026-11-16', suppressed: false, median: 71, p25: 67, p75: 75, contributors_band: '5–9' },
  ],
}
const members: OrganizationMember[] = [
  {
    id: 'm-admin',
    user_id: admin.id,
    full_name: 'Ada Lovelace',
    email: 'ada@example.com',
    role: 'ADMIN',
    status: 'ACTIVE',
    department: null,
    joined_at: '2026-11-01T09:00:00Z',
  },
  {
    id: 'm-max',
    user_id: 'u-max',
    full_name: 'Max Mustermann',
    email: 'max@example.com',
    role: 'MEMBER',
    status: 'ACTIVE',
    department: 'Operations',
    joined_at: '2026-11-05T09:00:00Z',
  },
]
const departments = [
  { id: 'd-ops', name: 'Operations', member_count: 1 },
  { id: 'd-legal', name: 'Legal', member_count: 0 },
]

type Handlers = Record<string, (r: MockRequest) => Response>

function signedIn(user = admin, role: 'ADMIN' | 'MEMBER' = 'ADMIN', extra: Handlers = {}) {
  return mockApi({
    'POST /api/v1/auth/refresh': () => jsonResponse(tokenResponse(user)),
    'GET /api/v1/organizations': () => jsonResponse([org(role)]),
    [`GET /api/v1/organizations/${ORG}/contribution`]: () => jsonResponse(notContributing),
    [`GET /api/v1/organizations/${ORG}/statistics`]: () => jsonResponse(emptyStats),
    [`GET /api/v1/organizations/${ORG}/members`]: () => jsonResponse(members),
    [`GET /api/v1/organizations/${ORG}/departments`]: () => jsonResponse(departments),
    [`GET /api/v1/organizations/${ORG}/invitations`]: () => jsonResponse([]),
    [`GET /api/v1/organizations/${ORG}/api-keys`]: () => jsonResponse([]),
    ...extra,
  })
}

describe('Organization › overview', () => {
  it('explains suppression and lets a member opt in only after agreeing', async () => {
    const puts: unknown[] = []
    signedIn(member, 'MEMBER', {
      [`PUT /api/v1/organizations/${ORG}/contribution`]: (r) => {
        puts.push(r.body)
        return jsonResponse({ ...notContributing, contributing: true, since: '2026-11-17T09:00:00Z' })
      },
    })
    renderRoute('/app/organization')
    expect(await screen.findByRole('heading', { name: 'Your participation' })).toBeInTheDocument()
    expect(await screen.findByText('Not enough contributors yet')).toBeInTheDocument()
    expect(screen.getByText(/at least 5 members have chosen to contribute/)).toBeInTheDocument()
    // A member sees no management tabs.
    expect(screen.queryByRole('tab', { name: /Members/ })).not.toBeInTheDocument()

    const start = screen.getByRole('button', { name: 'Start contributing' })
    expect(start).toBeDisabled()
    await userEvent.click(screen.getByRole('checkbox', { name: /I want my results to count/ }))
    await userEvent.click(start)
    expect(await screen.findByText('You are contributing')).toBeInTheDocument()
    expect(puts).toEqual([{ contribute: true }])
    expect(screen.getByRole('button', { name: 'Stop contributing' })).toBeInTheDocument()
  })

  it('says when there is no saved history to contribute', async () => {
    signedIn(member, 'MEMBER', {
      [`GET /api/v1/organizations/${ORG}/contribution`]: () =>
        jsonResponse({ ...notContributing, history_enabled: false }),
    })
    renderRoute('/app/organization')
    expect(await screen.findByText(/have not agreed to save measurements/)).toBeInTheDocument()
  })

  it('shows group figures, suppressed groups and the period selector', async () => {
    const periods: (string | null)[] = []
    signedIn(admin, 'ADMIN', {
      [`GET /api/v1/organizations/${ORG}/statistics`]: (r) => {
        periods.push(r.url.searchParams.get('days'))
        return jsonResponse(fullStats)
      },
    })
    renderRoute('/app/organization')
    const tile = (await screen.findByText('Heart rate', { selector: 'p' })).closest('div')!.parentElement!
    expect(within(tile).getByText('Estimated')).toBeInTheDocument()
    expect(within(tile).getByText(/middle half 65.0–75.0 bpm · 5–9 contributors/)).toBeInTheDocument()
    expect(screen.getByText('Not shown: fewer than 5 contributors have this value.')).toBeInTheDocument()
    expect(screen.getAllByText('Experimental').length).toBe(2)

    const table = screen.getByRole('table', { name: 'Statistics by department' })
    expect(within(table).getByRole('rowheader', { name: 'Operations' })).toBeInTheDocument()
    const legal = within(table).getByRole('rowheader', { name: 'Legal' }).closest('tr')!
    expect(within(legal).getByText('Fewer than 5 contributors — not shown')).toBeInTheDocument()
    expect(screen.getByText(/must not be used to evaluate individuals/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Show as table' }))
    const weeks = screen.getByRole('table', { name: 'Weekly median heart rate across contributors' })
    expect(within(weeks).getByText('70.5')).toBeInTheDocument()
    expect(within(weeks).getByText('Fewer than 5 contributors — not shown')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: '30 days' }))
    await screen.findAllByText('Operations')
    expect(periods).toEqual(['90', '30'])
  })
})

describe('Organization › weekly trend', () => {
  it('shows a table instead of a lone point when only one week is reported', async () => {
    signedIn(admin, 'ADMIN', {
      [`GET /api/v1/organizations/${ORG}/statistics`]: () =>
        jsonResponse({ ...fullStats, weekly_heart_rate: fullStats.weekly_heart_rate.slice(0, 2) }),
    })
    renderRoute('/app/organization')
    expect(await screen.findByText('The chart appears once at least two weeks can be reported.')).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Weekly median heart rate across contributors' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Show as table' })).not.toBeInTheDocument()
  })
})

describe('Organization › members (admin)', () => {
  it('invites by email and shows the link once', async () => {
    const created: unknown[] = []
    signedIn(admin, 'ADMIN', {
      [`POST /api/v1/organizations/${ORG}/invitations`]: (r) => {
        created.push(r.body)
        return jsonResponse(
          {
            id: 'inv-1',
            email: 'new@example.com',
            role: 'MEMBER',
            department: 'Legal',
            expires_at: '2026-12-01T09:00:00Z',
            created_at: '2026-11-17T09:00:00Z',
            url: 'http://localhost/join#invite-token',
            emailed: false,
          },
          201,
        )
      },
    })
    renderRoute('/app/organization?tab=members')
    expect(await screen.findByRole('tab', { name: /Members/, selected: true })).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText(/Email address/), 'new@example.com')
    await userEvent.selectOptions(screen.getByLabelText('Department'), 'd-legal')
    await userEvent.click(screen.getByRole('checkbox', { name: /Also send the link by email/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Create invitation' }))
    expect(await screen.findByDisplayValue('http://localhost/join#invite-token')).toBeInTheDocument()
    expect(screen.getByText(/shown only now/)).toBeInTheDocument()
    expect(created).toEqual([{ email: 'new@example.com', role: 'MEMBER', department_id: 'd-legal', send_email: false }])
  })

  it('changes a role and removes a member after confirmation', async () => {
    const patches: unknown[] = []
    let removed = 0
    signedIn(admin, 'ADMIN', {
      [`PATCH /api/v1/organizations/${ORG}/members/m-max`]: (r) => {
        patches.push(r.body)
        return jsonResponse({ ...members[1], role: 'ADMIN' })
      },
      [`DELETE /api/v1/organizations/${ORG}/members/m-max`]: () => {
        removed++
        return new Response(null, { status: 204 })
      },
    })
    renderRoute('/app/organization?tab=members')
    await userEvent.selectOptions(await screen.findByLabelText('Role of Max Mustermann'), 'ADMIN')
    expect(patches).toEqual([{ role: 'ADMIN' }])
    await userEvent.selectOptions(screen.getByLabelText('Department of Max Mustermann'), '')
    expect(patches[1]).toEqual({ clear_department: true })

    await userEvent.click(screen.getByRole('button', { name: 'Remove Max Mustermann' }))
    const dialog = await screen.findByRole('dialog', { name: 'Remove Max Mustermann?' })
    expect(within(dialog).getByText(/stop counting toward its statistics/)).toBeInTheDocument()
    expect(removed).toBe(0)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove member' }))
    await screen.findByRole('tab', { name: /Members/ })
    expect(removed).toBe(1)
  })

  it('shows the server explanation when the last administrator would be removed', async () => {
    signedIn(admin, 'ADMIN', {
      [`PATCH /api/v1/organizations/${ORG}/members/m-admin`]: () =>
        jsonResponse(
          {
            error: {
              code: 'last_org_admin',
              message: 'An organisation needs at least one administrator. Make someone else an admin first.',
            },
          },
          409,
        ),
    })
    renderRoute('/app/organization?tab=members')
    await userEvent.selectOptions(await screen.findByLabelText('Role of Ada Lovelace'), 'MEMBER')
    expect(await screen.findByText(/needs at least one administrator/)).toBeInTheDocument()
  })
})

describe('Organization › departments and API keys (admin)', () => {
  it('adds, renames and deletes departments', async () => {
    const calls: string[] = []
    signedIn(admin, 'ADMIN', {
      [`POST /api/v1/organizations/${ORG}/departments`]: (r) => {
        calls.push(`create ${(r.body as { name: string }).name}`)
        return jsonResponse({ id: 'd-new', name: 'Research', member_count: 0 }, 201)
      },
      [`PATCH /api/v1/organizations/${ORG}/departments/d-ops`]: (r) => {
        calls.push(`rename ${(r.body as { name: string }).name}`)
        return jsonResponse({ id: 'd-ops', name: 'Ops', member_count: 1 })
      },
      [`DELETE /api/v1/organizations/${ORG}/departments/d-legal`]: () => {
        calls.push('delete d-legal')
        return new Response(null, { status: 204 })
      },
    })
    renderRoute('/app/organization?tab=departments')
    await userEvent.type(await screen.findByLabelText('New department'), 'Research')
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Rename Operations' }))
    const input = screen.getByLabelText('New name for Operations')
    await userEvent.clear(input)
    await userEvent.type(input, 'Ops')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Legal' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete Legal?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete department' }))
    await screen.findByRole('tab', { name: /Departments/ })
    expect(calls).toEqual(['create Research', 'rename Ops', 'delete d-legal'])
  })

  it('creates a key shown once, lists it masked and revokes after confirmation', async () => {
    const active: ApiKey = {
      id: 'k1',
      name: 'BI dashboard',
      prefix: 'abc234defg',
      scopes: ['statistics:read'],
      created_at: '2026-11-17T09:00:00Z',
      last_used_at: null,
      expires_at: '2027-02-15T09:00:00Z',
      revoked_at: null,
    }
    let keys: ApiKey[] = []
    const bodies: unknown[] = []
    signedIn(admin, 'ADMIN', {
      [`GET /api/v1/organizations/${ORG}/api-keys`]: () => jsonResponse(keys),
      [`POST /api/v1/organizations/${ORG}/api-keys`]: (r) => {
        bodies.push(r.body)
        keys = [active]
        return jsonResponse({ ...active, key: 'bvp_abc234defg_s3cr3t-value' }, 201)
      },
      [`DELETE /api/v1/organizations/${ORG}/api-keys/k1`]: () => {
        keys = [{ ...active, revoked_at: '2026-11-17T10:00:00Z' }]
        return jsonResponse(keys[0])
      },
    })
    renderRoute('/app/organization?tab=api')
    expect(await screen.findByText('No API keys yet.')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Key name'), 'BI dashboard')
    await userEvent.click(screen.getByRole('button', { name: 'Create key' }))
    expect(await screen.findByDisplayValue('bvp_abc234defg_s3cr3t-value')).toBeInTheDocument()
    expect(screen.getByText(/X-API-Key: <your key>/)).toBeInTheDocument()
    expect(bodies).toEqual([{ name: 'BI dashboard', expires_in_days: 90, scopes: ['statistics:read'] }])
    expect(await screen.findByText('bvp_abc234defg_…')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Revoke BI dashboard' }))
    const dialog = await screen.findByRole('dialog', { name: /Revoke “BI dashboard”/ })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Revoke key' }))
    expect(await screen.findByText('Revoked')).toBeInTheDocument()
  })
})

describe('Join page', () => {
  const view = { status: 'pending', organization_name: 'Acme', role: 'MEMBER', email_hint: 'ma•••@example.com' }

  it('shows the invitation to a visitor without putting the token in a URL path', async () => {
    const fetchMock = mockApi({
      'POST /api/v1/auth/refresh': anonymousRefresh,
      'POST /api/v1/organization-invitations/view': () => jsonResponse({ ...view, expires_at: '2026-12-01T09:00:00Z' }),
    })
    const { router } = renderRoute('/join#tok_abcdefghijklmnop')
    expect(await screen.findByText('Invitation to join Acme')).toBeInTheDocument()
    expect(screen.getByText(/Joining does not share your measurements/)).toBeInTheDocument()
    const signIn = screen.getByRole('link', { name: /Sign in to accept/ })
    await userEvent.click(signIn)
    expect(router.state.location.pathname).toBe('/login')
    expect(router.state.location.state).toEqual({ from: '/join#tok_abcdefghijklmnop' })
    for (const [input, init] of fetchMock.mock.calls) {
      expect(String(input)).not.toContain('tok_abcdefghijklmnop')
      if (String(input).includes('/organization-invitations/view'))
        expect(JSON.parse(String(init?.body))).toEqual({ token: 'tok_abcdefghijklmnop' })
    }
  })

  it('lets a signed-in, verified invitee join', async () => {
    const accepted: unknown[] = []
    mockApi({
      'POST /api/v1/auth/refresh': () => jsonResponse(tokenResponse(makeUser({ email: 'max@example.com' }))),
      'GET /api/v1/users/me': () => jsonResponse(member),
      'POST /api/v1/organization-invitations/view': () => jsonResponse({ ...view, expires_at: '2026-12-01T09:00:00Z' }),
      'POST /api/v1/organization-invitations/accept': (r) => {
        accepted.push(r.body)
        return jsonResponse({ organization_id: ORG, organization_name: 'Acme' })
      },
    })
    renderRoute('/join#tok_abcdefghijklmnop')
    await userEvent.click(await screen.findByRole('button', { name: 'Join Acme' }))
    expect(await screen.findByText('You joined Acme')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Open the organization/ })).toHaveAttribute(
      'href',
      `/app/organization?org=${ORG}`,
    )
    expect(accepted).toEqual([{ token: 'tok_abcdefghijklmnop' }])
  })

  it('asks for email verification first and explains a mismatch', async () => {
    mockApi({
      'POST /api/v1/auth/refresh': () => jsonResponse(tokenResponse(makeUser({ email_verified: false }))),
      'POST /api/v1/organization-invitations/view': () => jsonResponse({ ...view, expires_at: '2026-12-01T09:00:00Z' }),
    })
    renderRoute('/join#tok_abcdefghijklmnop')
    expect(await screen.findByText('Verify your email address first')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Join Acme' })).not.toBeInTheDocument()
  })

  it('reports expired invitations', async () => {
    mockApi({
      'POST /api/v1/auth/refresh': anonymousRefresh,
      'POST /api/v1/organization-invitations/view': () =>
        jsonResponse({ ...view, status: 'expired', expires_at: null }),
    })
    renderRoute('/join#tok_abcdefghijklmnop')
    expect(await screen.findByText('This invitation has expired')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Sign in to accept/ })).not.toBeInTheDocument()
  })
})

describe('Settings and navigation', () => {
  it('labels a contribution consent with its organization', async () => {
    mockApi({
      'POST /api/v1/auth/refresh': () => jsonResponse(tokenResponse(member)),
      'GET /api/v1/users/me/consents': () =>
        jsonResponse([
          {
            id: 'c1',
            consent_type: 'ORGANIZATION_AGGREGATE',
            policy_version: '2026-11-draft',
            granted_at: '2026-11-10T09:00:00Z',
            withdrawn_at: null,
            active: true,
            organization_id: ORG,
            organization_name: 'Acme',
          },
        ]),
    })
    renderRoute('/app/settings?tab=privacy')
    expect(await screen.findByText("Contributing to Acme's anonymised statistics")).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /change on the Organization page/ })).toHaveAttribute(
      'href',
      '/app/organization',
    )
  })

  it('only returns to in-app pages or an invitation link after sign-in', () => {
    expect(isSafeReturnPath('/app')).toBe(true)
    expect(isSafeReturnPath('/app/organization?tab=api')).toBe(true)
    expect(isSafeReturnPath('/join#tok_abc-DEF')).toBe(true)
    expect(isSafeReturnPath('/application')).toBe(false)
    expect(isSafeReturnPath('//evil.example.com/app')).toBe(false)
    expect(isSafeReturnPath('/join#bad token')).toBe(false)
    expect(isSafeReturnPath('https://evil.example.com')).toBe(false)
  })
})
