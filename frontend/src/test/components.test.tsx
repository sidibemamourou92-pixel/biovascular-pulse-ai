import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Logo, LogoMark } from '@/components/brand/Logo'
import { MetricTile } from '@/components/dashboard/MetricTile'
import { PasswordChecklist } from '@/components/ui/PasswordChecklist'
import { QualityBadge, ValueStatusBadge } from '@/components/ui/StatusBadges'
import { isPasswordAcceptable } from '@/lib/password'
import type { MetricValue } from '@/types/api'

describe('Logo', () => {
  it('renders the brand name', () => {
    render(<Logo />)
    expect(screen.getByText(/BioVascular/)).toHaveTextContent('BioVascular Pulse AI')
  })

  it('exposes an accessible name when titled', () => {
    render(<LogoMark title="BioVascular Pulse AI" />)
    expect(screen.getByRole('img', { name: 'BioVascular Pulse AI' })).toBeInTheDocument()
  })
})

describe('Status badges', () => {
  it.each([
    ['MEASURED', 'Measured'],
    ['ESTIMATED', 'Estimated'],
    ['EXPERIMENTAL', 'Experimental'],
    ['UNAVAILABLE', 'Unavailable'],
  ] as const)('labels %s values in text, not color alone', (status, label) => {
    render(<ValueStatusBadge status={status} />)
    expect(screen.getByText(label)).toBeInTheDocument()
  })

  it('shows "Not assessed" when quality is missing', () => {
    render(<QualityBadge quality={null} />)
    expect(screen.getByText('Not assessed')).toBeInTheDocument()
  })
})

describe('MetricTile', () => {
  // SYNTHETIC value for UI testing only — not a human measurement.
  const syntheticHeartRate: MetricValue = {
    metric_type: 'HEART_RATE',
    value: 64,
    unit: 'bpm',
    value_status: 'MEASURED',
    signal_source: 'CAMERA_RPPG',
    confidence: 0.87,
    algorithm: 'POS',
  }

  it('never shows a number when no metric exists', () => {
    render(<MetricTile label="Heart rate" metric={null} emptyReason="No measurement in this period." />)
    expect(screen.getByLabelText('No value')).toHaveTextContent('—')
    expect(screen.getByText('Unavailable')).toBeInTheDocument()
    expect(screen.getByText('No measurement in this period.')).toBeInTheDocument()
  })

  it('treats UNAVAILABLE metrics as missing even if a value slipped through', () => {
    render(
      <MetricTile
        label="Heart rate"
        metric={{ ...syntheticHeartRate, value_status: 'UNAVAILABLE' }}
        emptyReason="Signal insufficient."
      />,
    )
    expect(screen.queryByText('64')).not.toBeInTheDocument()
    expect(screen.getByText('Unavailable')).toBeInTheDocument()
  })

  it('shows value, unit, status and confidence', () => {
    render(<MetricTile label="Heart rate" metric={syntheticHeartRate} emptyReason="" />)
    expect(screen.getByText('64')).toBeInTheDocument()
    expect(screen.getByText('bpm')).toBeInTheDocument()
    expect(screen.getByText('Measured')).toBeInTheDocument()
    expect(screen.getByText('87% confidence')).toBeInTheDocument()
  })
})

describe('Password rules', () => {
  it('mirrors the backend policy', () => {
    expect(isPasswordAcceptable('short1')).toBe(false)
    expect(isPasswordAcceptable('onlyletterslong')).toBe(false)
    expect(isPasswordAcceptable('aaaaaaaaaa1')).toBe(false)
    expect(isPasswordAcceptable('good-pass-phrase-7')).toBe(true)
  })

  it('announces each rule state to screen readers', () => {
    render(<PasswordChecklist password="abc" />)
    expect(screen.getByText(/At least 10 characters/)).toHaveTextContent('not met')
  })
})
