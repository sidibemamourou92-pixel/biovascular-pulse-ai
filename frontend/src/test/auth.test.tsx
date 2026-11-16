import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { anonymousRefresh, jsonResponse, makeUser, mockApi, renderRoute, tokenResponse } from './utils'

const emptySummary = {
  range_start: '2026-10-17T00:00:00Z',
  range_end: '2026-11-17T00:00:00Z',
  total_sessions: 0,
  completed_sessions: 0,
  failed_sessions: 0,
  total_duration_seconds: 0,
  latest_session: null,
  heart_rate_daily: [],
}
const emptyList = { items: [], total: 0, limit: 10, offset: 0 }

describe('Login', () => {
  it('validates required fields before calling the API', async () => {
    const fetchMock = mockApi({ 'POST /api/v1/auth/refresh': anonymousRefresh })
    renderRoute('/login')
    await userEvent.click(await screen.findByRole('button', { name: 'Sign in' }))
    expect(screen.getByText('Enter your email address.')).toBeInTheDocument()
    expect(screen.getByText('Enter your password.')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(1) // only the initial session-restore attempt
  })

  it('shows the server error on invalid credentials', async () => {
    mockApi({
      'POST /api/v1/auth/refresh': anonymousRefresh,
      'POST /api/v1/auth/login': () =>
        jsonResponse({ error: { code: 'invalid_credentials', message: 'Invalid email or password.' } }, 401),
    })
    renderRoute('/login')
    await userEvent.type(await screen.findByLabelText(/Email/), 'ada@example.com')
    await userEvent.type(screen.getByLabelText(/^Password/), 'wrong-password-1')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password.')
  })

  it('signs in and lands on the dashboard', async () => {
    let loginBody: unknown
    mockApi({
      'POST /api/v1/auth/refresh': anonymousRefresh,
      'POST /api/v1/auth/login': ({ body }) => {
        loginBody = body
        return jsonResponse(tokenResponse())
      },
      'GET /api/v1/measurements/summary': () => jsonResponse(emptySummary),
      'GET /api/v1/measurements': () => jsonResponse(emptyList),
    })
    const { router } = renderRoute('/login')
    await userEvent.type(await screen.findByLabelText(/Email/), 'ada@example.com')
    await userEvent.type(screen.getByLabelText(/^Password/), 'Correct-Horse-42')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/app'))
    expect(loginBody).toEqual({ email: 'ada@example.com', password: 'Correct-Horse-42' })
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
  })
})

describe('Protected routes', () => {
  it('redirects anonymous visitors to sign in', async () => {
    mockApi({ 'POST /api/v1/auth/refresh': anonymousRefresh })
    const { router } = renderRoute('/app/settings')
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
  })
})

describe('Register', () => {
  it('requires an organization name for enterprise accounts', async () => {
    mockApi({ 'POST /api/v1/auth/refresh': anonymousRefresh })
    renderRoute('/register?type=ENTERPRISE')
    expect(await screen.findByRole('radio', { name: /Enterprise/ })).toBeChecked()
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(screen.getByText('Enter your organization name.')).toBeInTheDocument()
    expect(screen.getByText(/You must accept the Terms/)).toBeInTheDocument()
  })

  it('submits a professional registration', async () => {
    let registerBody: Record<string, unknown> | undefined
    mockApi({
      'POST /api/v1/auth/refresh': anonymousRefresh,
      'POST /api/v1/auth/register': ({ body }) => {
        registerBody = body as Record<string, unknown>
        return jsonResponse(
          tokenResponse(makeUser({ role: 'PROFESSIONAL', environments: ['PERSONAL', 'PROFESSIONAL'] })),
          201,
        )
      },
      'GET /api/v1/measurements/summary': () => jsonResponse(emptySummary),
      'GET /api/v1/measurements': () => jsonResponse(emptyList),
    })
    const { router } = renderRoute('/register')
    await userEvent.click(await screen.findByRole('radio', { name: /Professional/ }))
    await userEvent.type(screen.getByLabelText(/Full name/), 'Grace Hopper')
    await userEvent.type(screen.getByLabelText(/^Email/), 'grace@example.com')
    await userEvent.type(screen.getByLabelText('Profession (optional)'), 'Physiotherapist')
    await userEvent.type(screen.getByLabelText(/^Password/, { selector: 'input' }), 'Strong-Pass-2026')
    await userEvent.click(screen.getByRole('checkbox'))
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/app'))
    expect(registerBody).toMatchObject({
      email: 'grace@example.com',
      full_name: 'Grace Hopper',
      account_type: 'PROFESSIONAL',
      profession: 'Physiotherapist',
      accept_terms: true,
    })
  })
})
