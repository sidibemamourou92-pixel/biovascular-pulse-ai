/**
 * Dashboard rendering tests. All physiological values below are SYNTHETIC
 * fixtures for software testing only — they are not human measurements.
 */
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import type { MeasurementSummary, SessionDetail, SessionList } from '@/types/api'

import { jsonResponse, makeUser, mockApi, renderRoute, tokenResponse } from './utils'

const baseSummary: MeasurementSummary = {
  range_start: '2026-10-17T00:00:00Z',
  range_end: '2026-11-17T00:00:00Z',
  total_sessions: 0,
  completed_sessions: 0,
  failed_sessions: 0,
  total_duration_seconds: 0,
  latest_session: null,
  heart_rate_daily: [],
}
const emptyList: SessionList = { items: [], total: 0, limit: 10, offset: 0 }

const syntheticSession: SessionDetail = {
  id: 'synthetic-session-1',
  context: 'PERSONAL',
  status: 'COMPLETED',
  processing_mode: 'BROWSER',
  algorithm: 'POS',
  algorithm_version: 'test-fixture',
  started_at: '2026-11-15T09:00:00Z',
  ended_at: '2026-11-15T09:01:00Z',
  duration_seconds: 60,
  failure_reason: null,
  heart_rate: {
    metric_type: 'HEART_RATE',
    value: 66,
    unit: 'bpm',
    value_status: 'MEASURED',
    signal_source: 'CAMERA_RPPG',
    confidence: 0.9,
    algorithm: 'POS',
  },
  quality_class: 'GOOD',
  mean_frame_rate: 30,
  measurements: [
    {
      metric_type: 'HEART_RATE',
      value: 66,
      unit: 'bpm',
      value_status: 'MEASURED',
      signal_source: 'CAMERA_RPPG',
      confidence: 0.9,
      algorithm: 'POS',
    },
    {
      metric_type: 'PRV_RMSSD',
      value: 41,
      unit: 'ms',
      value_status: 'EXPERIMENTAL',
      signal_source: 'CAMERA_RPPG',
      confidence: 0.6,
      algorithm: 'POS',
    },
  ],
  quality: {
    window_start_s: null,
    window_end_s: null,
    motion_score: 0.9,
    lighting_score: 0.8,
    face_visibility_score: 1,
    snr_db: 6,
    stability_score: 0.8,
    overall_confidence: 0.82,
    quality_class: 'GOOD',
  },
  quality_windows: [],
}

function signedIn(summary: MeasurementSummary, list: SessionList = emptyList) {
  const queries: URLSearchParams[] = []
  mockApi({
    'POST /api/v1/auth/refresh': () => jsonResponse(tokenResponse(makeUser())),
    'GET /api/v1/measurements/summary': ({ url }) => {
      queries.push(url.searchParams)
      return jsonResponse(summary)
    },
    'GET /api/v1/measurements': () => jsonResponse(list),
  })
  return queries
}

describe('Dashboard', () => {
  it('shows explicit unavailable states when there is no data', async () => {
    signedIn(baseSummary)
    renderRoute('/app')
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
    expect(await screen.findByText('No heart-rate values in this period')).toBeInTheDocument()
    expect(screen.getByText('No sessions yet')).toBeInTheDocument()
    const tiles = screen.getByRole('region', { name: 'Latest measurement' })
    expect(within(tiles).getAllByText('Unavailable')).toHaveLength(3)
    expect(within(tiles).getAllByLabelText('No value')).toHaveLength(4)
    expect(screen.getByText(/Not a diagnostic tool/)).toBeInTheDocument()
  })

  it('renders measured and experimental values with their labels', async () => {
    signedIn(
      {
        ...baseSummary,
        total_sessions: 1,
        completed_sessions: 1,
        total_duration_seconds: 60,
        latest_session: syntheticSession,
        heart_rate_daily: [{ date: '2026-11-15', mean: 66, min: 66, max: 66, sessions: 1 }],
      },
      { items: [syntheticSession], total: 1, limit: 10, offset: 0 },
    )
    renderRoute('/app')
    const tiles = await screen.findByRole('region', { name: 'Latest measurement' })
    expect(await within(tiles).findByText('66')).toBeInTheDocument()
    expect(within(tiles).getByText('Measured')).toBeInTheDocument()
    expect(within(tiles).getByText('Experimental')).toBeInTheDocument()
    expect(within(tiles).getByText(/not equivalent to ECG-based HRV/)).toBeInTheDocument()
    expect(within(tiles).getByText('82')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Show as table' }))
    const table = screen.getByRole('table', { name: 'Daily heart rate summary' })
    expect(within(table).getByText('66.0')).toBeInTheDocument()
  })

  it('explains a failed latest session instead of showing values', async () => {
    signedIn({
      ...baseSummary,
      total_sessions: 1,
      failed_sessions: 1,
      latest_session: {
        ...syntheticSession,
        status: 'FAILED',
        failure_reason: 'excessive_motion',
        heart_rate: null,
        measurements: [],
        quality: null,
      },
    })
    renderRoute('/app')
    // Stored reason codes are shown as readable text.
    expect(
      await screen.findAllByText('Latest session failed: Too much movement during the recording.'),
    ).toHaveLength(3)
  })

  it('refetches the summary when the date range changes', async () => {
    const queries = signedIn(baseSummary)
    renderRoute('/app')
    await screen.findByText('No heart-rate values in this period')
    await userEvent.click(screen.getByRole('radio', { name: 'Last 7 days' }))
    await screen.findByText('No heart-rate values in this period')
    const last = queries.at(-1)!
    const days = (Date.parse(last.get('end')!) - Date.parse(last.get('start')!)) / 86_400_000
    expect(Math.round(days)).toBe(7)
  })
})
