/** Professional workspace and the participant's consent page. All values are SYNTHETIC fixtures. */
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import type { Participant } from '@/features/professional/api'
import type { SessionDetail, SessionList } from '@/types/api'

import { jsonResponse, makeUser, mockApi, renderRoute, tokenResponse, type MockRequest } from './utils'

const professional = makeUser({
  role: 'PROFESSIONAL',
  environments: ['PERSONAL', 'PROFESSIONAL'],
  full_name: 'Dr. Ada Example',
  professional_profile: { profession: 'Coach', practice_name: 'Example Practice', verification_status: 'PENDING' },
})

const base: Participant = {
  id: 'p1',
  pseudonymous_code: 'P-7K3QX',
  display_name: 'Jane Roe',
  contact_email: 'jane@example.com',
  birth_year: 1985,
  notes: null,
  status: 'ACTIVE',
  consent: { active: true, granted_at: '2026-11-10T09:00:00Z', withdrawn_at: null, policy_version: 'v1' },
  session_count: 2,
  last_session_at: '2026-11-15T09:00:00Z',
  invitation_expires_at: null,
  invitation_pending: false,
  created_at: '2026-11-09T09:00:00Z',
}
const pending: Participant = {
  ...base,
  id: 'p2',
  pseudonymous_code: 'P-AB2CD',
  display_name: null,
  status: 'INVITED',
  consent: null,
  session_count: null,
  last_session_at: null,
  invitation_expires_at: '2026-11-30T09:00:00Z',
  invitation_pending: true,
}

const hr = (value: number) => ({
  metric_type: 'HEART_RATE' as const,
  value,
  unit: 'bpm',
  value_status: 'ESTIMATED' as const,
  signal_source: 'CAMERA_RPPG' as const,
  confidence: 0.9,
  algorithm: 'POS',
})
const session = (id: string, day: number, value: number): SessionDetail => ({
  id,
  context: 'PROFESSIONAL',
  status: 'COMPLETED',
  processing_mode: 'BROWSER',
  algorithm: 'POS',
  algorithm_version: '0.5.0',
  started_at: `2026-11-${String(day).padStart(2, '0')}T09:00:00Z`,
  ended_at: null,
  duration_seconds: 60,
  failure_reason: null,
  heart_rate: hr(value),
  quality_class: 'GOOD',
  mean_frame_rate: 30,
  measurements: [
    hr(value),
    { ...hr(40), metric_type: 'PRV_RMSSD', unit: 'ms', value_status: 'EXPERIMENTAL', confidence: null },
  ],
  quality: null,
  quality_windows: [],
})
const sessions: SessionList = { items: [session('s2', 15, 70), session('s1', 12, 74)], total: 2, limit: 2, offset: 0 }

function signedInAs(user = professional, extra: Record<string, (r: MockRequest) => Response> = {}) {
  return mockApi({
    'POST /api/v1/auth/refresh': () => jsonResponse(tokenResponse(user)),
    'GET /api/v1/participants': () => jsonResponse([base, pending]),
    'GET /api/v1/participants/p1': () => jsonResponse(base),
    'GET /api/v1/participants/p2': () => jsonResponse(pending),
    'GET /api/v1/participants/p1/sessions': () => jsonResponse(sessions),
    'GET /api/v1/participants/p1/sessions/s1': () => jsonResponse(sessions.items[1]),
    'GET /api/v1/participants/p1/sessions/s2': () => jsonResponse(sessions.items[0]),
    ...extra,
  })
}

describe('Navigation', () => {
  it('shows the participants workspace to professionals only', async () => {
    signedInAs()
    renderRoute('/app/participants')
    const nav = await screen.findByRole('navigation', { name: 'Application' })
    expect(within(nav).getByRole('link', { name: /Participants/ })).toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: /Research workspace/ })).not.toBeInTheDocument()
  })

  it('shows the research workspace to researchers', async () => {
    signedInAs(makeUser({ role: 'RESEARCHER', environments: ['PERSONAL', 'RESEARCH'] }))
    renderRoute('/app')
    const nav = await screen.findByRole('navigation', { name: 'Application' })
    expect(within(nav).getByRole('link', { name: /Research workspace/ })).toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: /Participants/ })).not.toBeInTheDocument()
  })

  it('explains that the workspace is not part of a personal account', async () => {
    signedInAs(makeUser())
    renderRoute('/app/participants')
    expect(await screen.findByText(/professional workspace is not part of your account/)).toBeInTheDocument()
  })
})

describe('Participants', () => {
  it('lists participants with their consent state', async () => {
    signedInAs()
    renderRoute('/app/participants')
    expect(await screen.findByText('P-7K3QX')).toBeInTheDocument()
    expect(screen.getByText('Consent active')).toBeInTheDocument()
    expect(screen.getByText('Awaiting consent')).toBeInTheDocument()
    expect(screen.getByText(/2 sessions/)).toBeInTheDocument()
  })

  it('adds a participant and shows the private consent link once', async () => {
    const created: MockRequest[] = []
    signedInAs(professional, {
      'POST /api/v1/participants': (req) => {
        created.push(req)
        return jsonResponse(
          {
            participant: { ...pending, id: 'p3', pseudonymous_code: 'P-NEW01' },
            invitation: {
              url: 'http://localhost/consent#secret-token',
              expires_at: '2026-12-01T09:00:00Z',
              emailed: false,
            },
          },
          201,
        )
      },
    })
    renderRoute('/app/participants')
    await userEvent.click(await screen.findByRole('button', { name: /Add participant/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Add a participant' })
    await userEvent.type(within(dialog).getByLabelText('Name (optional)'), 'John Doe')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add and create consent link' }))
    const done = await screen.findByRole('dialog', { name: /Participant P-NEW01 added/ })
    expect(within(done).getByDisplayValue('http://localhost/consent#secret-token')).toBeInTheDocument()
    expect(within(done).getByText(/shown only now/)).toBeInTheDocument()
    expect(created[0].body).toEqual({ display_name: 'John Doe', send_invitation_email: false })
  })
})

describe('Participant detail', () => {
  it('shows sessions, a trend and compares two sessions', async () => {
    signedInAs()
    renderRoute('/app/participants/p1')
    expect(await screen.findByRole('heading', { name: 'P-7K3QX' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Measure this participant/ })).toHaveAttribute(
      'href',
      '/app/analysis?participant=p1',
    )
    const table = await screen.findByRole('table', { name: 'Participant sessions' })
    const boxes = within(table).getAllByRole('checkbox')
    await userEvent.click(boxes[0])
    await userEvent.click(boxes[1])
    const comparison = await screen.findByRole('table', { name: 'Comparison of two sessions' })
    const hrRow = within(comparison).getByRole('row', { name: /Heart rate/ })
    expect(within(hrRow).getByText('-4.0')).toBeInTheDocument() // 74 → 70 bpm
    expect(screen.getByText(/should not be interpreted/)).toBeInTheDocument()
  })

  it('withholds data and measuring without consent', async () => {
    signedInAs()
    renderRoute('/app/participants/p2')
    expect(await screen.findByText('Not accessible without consent')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Measure this participant/ })).toBeDisabled()
    expect(screen.getByText(/Waiting for the participant to respond/)).toBeInTheDocument()
  })

  it('creates a replacement link', async () => {
    signedInAs(professional, {
      'POST /api/v1/participants/p1/invitations': () =>
        jsonResponse(
          { url: 'http://localhost/consent#new-token', expires_at: '2026-12-01T09:00:00Z', emailed: false },
          201,
        ),
    })
    renderRoute('/app/participants/p1')
    await userEvent.click(await screen.findByRole('button', { name: /Replace their private link/ }))
    expect(await screen.findByDisplayValue('http://localhost/consent#new-token')).toBeInTheDocument()
  })

  it('renders a printable report without the name by default', async () => {
    signedInAs()
    renderRoute('/app/participants/p1/report')
    expect(await screen.findByRole('heading', { name: 'Measurement report — P-7K3QX' })).toBeInTheDocument()
    expect(screen.queryByText('Jane Roe')).not.toBeInTheDocument()
    expect(screen.getByText(/mean 72 bpm, range 70–74 bpm/)).toBeInTheDocument()
    expect(screen.getByText(/not a medical device/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('checkbox', { name: /Include the participant's name/ }))
    expect(screen.getByText('Jane Roe')).toBeInTheDocument()
  })
})

describe('Consent page (participant)', () => {
  const view = {
    status: 'pending',
    participant_code: 'P-7K3QX',
    professional_name: 'Dr. Ada Example',
    practice_name: 'Example Practice',
    profession: 'Coach',
    statements: ['Derived values are stored.', 'You can withdraw this consent at any time with this private link.'],
    policy_version: 'v1',
    granted_at: null,
    withdrawn_at: null,
    expires_at: '2026-11-30T09:00:00Z',
  }

  it('gives consent after explicit agreement, sending the token only in the body', async () => {
    const calls: MockRequest[] = []
    mockApi({
      'POST /api/v1/auth/refresh': () => jsonResponse({ error: { code: 'missing_refresh_token', message: '' } }, 401),
      'POST /api/v1/consent/view': (r) => {
        calls.push(r)
        return jsonResponse(view)
      },
      'POST /api/v1/consent/accept': (r) => {
        calls.push(r)
        return jsonResponse({ ...view, status: 'active', granted_at: '2026-11-17T10:00:00Z', expires_at: null })
      },
    })
    renderRoute('/consent#tok_abcdefghijklmnopqrstuvwxyz')
    expect(await screen.findByText(/Consent request from Dr. Ada Example \(Example Practice\)/)).toBeInTheDocument()
    const give = screen.getByRole('button', { name: 'Give my consent' })
    expect(give).toBeDisabled()
    await userEvent.click(screen.getByRole('checkbox', { name: /I agree/ }))
    await userEvent.click(give)
    expect(await screen.findByText('You have given consent')).toBeInTheDocument()
    for (const c of calls) {
      expect(c.url.pathname).not.toContain('tok_')
      expect(c.body).toMatchObject({ token: 'tok_abcdefghijklmnopqrstuvwxyz' })
    }
    expect(calls.at(-1)!.body).toEqual({ token: 'tok_abcdefghijklmnopqrstuvwxyz', confirm: true })
  })

  it('withdraws consent after confirmation', async () => {
    let state: Record<string, unknown> = { ...view, status: 'active', granted_at: '2026-11-10T09:00:00Z' }
    mockApi({
      'POST /api/v1/auth/refresh': () => jsonResponse({ error: { code: 'missing_refresh_token', message: '' } }, 401),
      'POST /api/v1/consent/view': () => jsonResponse(state),
      'POST /api/v1/consent/withdraw': () => {
        state = { ...state, status: 'withdrawn', withdrawn_at: '2026-11-17T10:00:00Z' }
        return jsonResponse({ status: 'withdrawn', deleted_sessions: 2 })
      },
    })
    renderRoute('/consent#tok_abcdefghijklmnopqrstuvwxyz')
    await userEvent.click(await screen.findByRole('button', { name: 'Withdraw my consent' }))
    const dialog = await screen.findByRole('dialog', { name: 'Withdraw your consent?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Withdraw and delete my data' }))
    expect(await screen.findByText(/2 stored measurement sessions were permanently deleted/)).toBeInTheDocument()
  })

  it('explains an invalid link', async () => {
    mockApi({
      'POST /api/v1/auth/refresh': () => jsonResponse({ error: { code: 'missing_refresh_token', message: '' } }, 401),
      'POST /api/v1/consent/view': () =>
        jsonResponse({ error: { code: 'consent_link_invalid', message: 'This consent link is not valid.' } }, 404),
    })
    renderRoute('/consent#tok_abcdefghijklmnopqrstuvwxyz')
    expect(await screen.findByText('This link cannot be used')).toBeInTheDocument()
  })
})
