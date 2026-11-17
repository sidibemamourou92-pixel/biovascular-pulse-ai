/** Saving a session to a participant's record (professional). SYNTHETIC data only. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'

import { SaveSessionPanel } from '@/features/analysis/components/SaveSessionPanel'
import { analyzeHeartRate } from '@/features/analysis/signal/heartRate'
import { extractPulseSignals } from '@/features/analysis/signal/pipeline'
import { sampleFromAnalysis, toPipelineInput } from '@/features/analysis/traces'

import { pulsingAnalysis } from './analysisFakes'
import { jsonResponse, mockApi, type MockRequest } from './utils'

function recording() {
  const samples = []
  for (let t = 0; t < 30_000; t += 1000 / 30) samples.push(sampleFromAnalysis(pulsingAnalysis(t, 72)))
  const result = extractPulseSignals(toPipelineInput(samples))
  return { result, estimate: analyzeHeartRate(result).POS! }
}

describe('Save to a participant record', () => {
  it('uses the participant consent, not the professional storage consent', async () => {
    const posted: MockRequest[] = []
    const consentsRequested: string[] = []
    mockApi({
      'GET /api/v1/users/me/consents': (r) => {
        consentsRequested.push(r.url.pathname)
        return jsonResponse([])
      },
      'POST /api/v1/measurements': (r) => {
        posted.push(r)
        return jsonResponse({ id: 's1' }, 201)
      },
    })
    const { result, estimate } = recording()
    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient()}>
          <SaveSessionPanel
            participant={{ id: 'p1', code: 'P-7K3QX', consentGrantedAt: '2026-11-10T09:00:00Z' }}
            input={{
              algorithm: 'POS',
              estimate,
              result,
              summary: null,
              startedAt: new Date(Date.now() - 40_000).toISOString(),
              endedAt: new Date().toISOString(),
            }}
          />
        </QueryClientProvider>
      </MemoryRouter>,
    )
    expect(screen.getByText(/under their own consent/)).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Save to history' }))
    expect(await screen.findByText("Saved to P-7K3QX's record")).toBeInTheDocument()
    expect(posted[0].body).toMatchObject({ participant_id: 'p1', consent: false, algorithm: 'POS' })
    expect(consentsRequested).toEqual([])
  })
})
