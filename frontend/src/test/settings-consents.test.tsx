/** Consent records in Settings: listing and withdrawal (which erases stored measurements). */
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { jsonResponse, makeUser, mockApi, renderRoute, tokenResponse } from './utils'

const terms = {
  id: 'c-terms',
  consent_type: 'TERMS_AND_PRIVACY',
  policy_version: '2026-11-draft',
  granted_at: '2026-11-01T09:00:00Z',
  withdrawn_at: null,
  active: true,
}
const storage = { ...terms, id: 'c-storage', consent_type: 'CLOUD_MEASUREMENT_STORAGE' }

describe('Settings › consents', () => {
  it('lists consents and withdraws storage consent after confirmation', async () => {
    let withdrawn = 0
    mockApi({
      'POST /api/v1/auth/refresh': () => jsonResponse(tokenResponse(makeUser())),
      'GET /api/v1/users/me/consents': () => jsonResponse([storage, terms]),
      'POST /api/v1/users/me/consents/CLOUD_MEASUREMENT_STORAGE/withdraw': () => {
        withdrawn++
        return jsonResponse({
          consents: [{ ...storage, active: false, withdrawn_at: '2026-11-16T10:00:00Z' }, terms],
          deleted_sessions: 3,
        })
      },
    })
    renderRoute('/app/settings?tab=privacy')
    expect(await screen.findByRole('heading', { name: 'Consents' })).toBeInTheDocument()
    expect(await screen.findByText('Storing derived measurements in my account')).toBeInTheDocument()
    expect(screen.getByText('Terms of service and privacy policy')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Withdraw consent to store measurements' }))
    const dialog = await screen.findByRole('dialog', { name: 'Withdraw consent to store measurements?' })
    expect(within(dialog).getByText(/stored measurement history will be permanently deleted/)).toBeInTheDocument()
    expect(withdrawn).toBe(0)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Withdraw and delete history' }))

    expect(await screen.findByText(/Deleted 3 stored measurement sessions/)).toBeInTheDocument()
    expect(withdrawn).toBe(1)
    expect(screen.getByText('Withdrawn')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Withdraw consent to store measurements' })).not.toBeInTheDocument()
  })

  it('offers no withdrawal when storage consent was never given', async () => {
    mockApi({
      'POST /api/v1/auth/refresh': () => jsonResponse(tokenResponse(makeUser())),
      'GET /api/v1/users/me/consents': () => jsonResponse([terms]),
    })
    renderRoute('/app/settings?tab=privacy')
    expect(await screen.findByText('Terms of service and privacy policy')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Withdraw consent/ })).not.toBeInTheDocument()
  })
})
