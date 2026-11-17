import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Activity, EyeOff, HeartPulse, History, ScanFace } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { DateRangeFilter } from '@/components/dashboard/DateRangeFilter'
import { HeartRateTrend } from '@/components/dashboard/HeartRateTrend'
import { MetricTile } from '@/components/dashboard/MetricTile'
import { SessionTable } from '@/components/dashboard/SessionTable'
import { Disclaimer } from '@/components/layout/Disclaimer'
import { ENVIRONMENT_LABEL } from '@/components/layout/AppShell'
import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Button, buttonClasses } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageLoader } from '@/components/ui/Spinner'
import { QualityBadge, VALUE_STATUS } from '@/components/ui/StatusBadges'
import { api, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { cn } from '@/lib/cn'
import { presetRange, PRESET_LABELS, type DateRange } from '@/lib/dateRange'
import { describeFailureReason, formatCalendarDate, formatDateTime, formatDuration } from '@/lib/format'
import type { MeasurementSummary, MetricType, SessionList, ValueStatus } from '@/types/api'
import { PdfReportButton } from '@/features/billing/components/PdfReportButton'

const PAGE_SIZE = 10

// The PDF report covers a fixed period; the nearest one to the dashboard filter.
const PDF_DAYS: Partial<Record<DateRange['preset'], number>> = { today: 30, '7d': 30, '30d': 30, '90d': 90 }

function rangeLabel(range: DateRange): string {
  if (range.preset !== 'custom') return PRESET_LABELS[range.preset]
  const start = new Date(range.start)
  const end = new Date(new Date(range.end).getTime() - 1)
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return `${formatCalendarDate(iso(start), 'medium')} – ${formatCalendarDate(iso(end), 'medium')}`
}

function SessionStats({ summary }: { summary: MeasurementSummary }) {
  const stats = [
    { label: 'Sessions', value: summary.total_sessions },
    { label: 'Completed', value: summary.completed_sessions },
    { label: 'Failed (insufficient signal)', value: summary.failed_sessions },
    { label: 'Recording time', value: formatDuration(summary.total_duration_seconds) },
  ]
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line lg:grid-cols-4">
      {stats.map((s) => (
        <div key={s.label} className="bg-surface px-5 py-4">
          <dt className="text-xs text-muted">{s.label}</dt>
          <dd className="mt-1 text-xl font-semibold text-ink">{s.value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function DashboardPage() {
  const { user } = useAuth()
  const [range, setRange] = useState<DateRange>(() => presetRange('30d'))
  const [offset, setOffset] = useState(0)

  const summary = useQuery({
    queryKey: ['measurements', 'summary', range.start, range.end],
    queryFn: () => api.get<MeasurementSummary>('/measurements/summary', { query: { start: range.start, end: range.end } }),
    placeholderData: keepPreviousData,
  })
  const sessions = useQuery({
    queryKey: ['measurements', 'list', range.start, range.end, offset],
    queryFn: () =>
      api.get<SessionList>('/measurements', {
        query: { start: range.start, end: range.end, limit: PAGE_SIZE, offset },
      }),
    placeholderData: keepPreviousData,
  })

  if (!user) return null
  const latest = summary.data?.latest_session ?? null
  const metric = (type: MetricType) => latest?.measurements.find((m) => m.metric_type === type) ?? null
  const latestFailed = latest?.status === 'FAILED'
  const emptyReason = !latest
    ? 'No measurement in this period.'
    : latestFailed
      ? `Latest session failed: ${describeFailureReason(latest.failure_reason) ?? 'insufficient signal quality'}.`
      : 'Not available for the latest session.'
  const environments = user.environments.filter((e) => e !== 'PERSONAL')

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-semibold sm:text-3xl">Dashboard</h1>
            <Badge tone="cyan">Personal</Badge>
            {environments.map((env) => (
              <Badge key={env} tone="neutral">
                {ENVIRONMENT_LABEL[env]} access
              </Badge>
            ))}
          </div>
          <p className="text-muted">Welcome, {user.full_name.split(' ')[0]}. Your own measurements, privately.</p>
        </div>
        <PdfReportButton
          path="/reports/me.pdf"
          filename="measurement-report.pdf"
          query={{ days: PDF_DAYS[range.preset] ?? 90 }}
          label={`PDF report · ${PDF_DAYS[range.preset] ?? 90} days`}
        />
      </header>

      <DateRangeFilter
        value={range}
        onChange={(next) => {
          setRange(next)
          setOffset(0)
        }}
      />

      {summary.isPending ? (
        <PageLoader label="Loading your measurements…" />
      ) : summary.isError ? (
        <Alert
          tone="danger"
          title="Measurements could not be loaded"
          action={
            <Button variant="secondary" size="sm" onClick={() => summary.refetch()}>
              Retry
            </Button>
          }
        >
          {errorMessage(summary.error)}
        </Alert>
      ) : (
        <div className={cn('space-y-6 transition-opacity', summary.isPlaceholderData && 'opacity-60')}>
          <section aria-labelledby="latest-title" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="latest-title" className="font-display text-lg font-semibold">
                Latest measurement
              </h2>
              <p className="text-sm text-muted">
                {latest ? formatDateTime(latest.started_at) : `No sessions · ${rangeLabel(range)}`}
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MetricTile label="Heart rate" metric={metric('HEART_RATE')} emptyReason={emptyReason} />
              <MetricTile
                label="Pulse-rate variability (RMSSD)"
                metric={metric('PRV_RMSSD')}
                emptyReason={emptyReason}
                footnote="Camera-derived PRV — not equivalent to ECG-based HRV."
              />
              <MetricTile
                label="Respiratory rate"
                metric={metric('RESPIRATORY_RATE')}
                fractionDigits={1}
                emptyReason={emptyReason}
              />
              <div className="flex flex-col rounded-2xl border border-line bg-surface p-5">
                <p className="text-sm text-muted">Signal quality</p>
                {latest?.quality?.overall_confidence != null ? (
                  <p className="mt-2 flex items-baseline gap-1.5">
                    <span className="text-3xl font-semibold">
                      {Math.round(latest.quality.overall_confidence * 100)}
                    </span>
                    <span className="text-sm text-muted">% confidence</span>
                  </p>
                ) : (
                  <p className="mt-2 text-3xl font-semibold text-muted" aria-label="No value">
                    —
                  </p>
                )}
                <div className="mt-3">
                  <QualityBadge quality={latest?.quality?.quality_class ?? null} />
                </div>
                <p className="mt-3 text-xs leading-relaxed text-muted">
                  Confidence of the heart-rate estimate: signal-to-noise ratio, accepted windows and stability.
                </p>
              </div>
            </div>
          </section>

          <SessionStats summary={summary.data} />

          <Card>
            <CardHeader
              title="Heart rate trend"
              description={`Daily mean in beats per minute; the shaded band shows each day's minimum–maximum. ${rangeLabel(range)}.`}
            />
            <CardBody>
              {summary.data.heart_rate_daily.length > 0 ? (
                <HeartRateTrend points={summary.data.heart_rate_daily} />
              ) : (
                <EmptyState icon={HeartPulse} title="No heart-rate values in this period">
                  Only sessions whose signal passed the quality checks contribute to this trend.
                </EmptyState>
              )}
            </CardBody>
          </Card>
        </div>
      )}

      <Card>
        <CardHeader
          title="Measurement history"
          description="Every session in the selected period, including failed attempts."
          actions={
            sessions.data && sessions.data.total > 0 ? (
              <span className="text-xs text-muted">
                {offset + 1}–{Math.min(offset + PAGE_SIZE, sessions.data.total)} of {sessions.data.total}
              </span>
            ) : undefined
          }
        />
        <CardBody className={cn(sessions.isPlaceholderData && 'opacity-60')}>
          {sessions.isPending ? (
            <PageLoader />
          ) : sessions.isError ? (
            <Alert tone="danger">{errorMessage(sessions.error)}</Alert>
          ) : sessions.data.items.length === 0 ? (
            <EmptyState icon={History} title="No sessions yet">
              Your measurement history will appear here once pulse analysis is available.
            </EmptyState>
          ) : (
            <div className="space-y-3">
              <SessionTable sessions={sessions.data.items} />
              {sessions.data.total > PAGE_SIZE && (
                <div className="flex justify-end gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={offset === 0}
                    onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={offset + PAGE_SIZE >= sessions.data.total}
                    onClick={() => setOffset((o) => o + PAGE_SIZE)}
                  >
                    Next
                  </Button>
                </div>
              )}
            </div>
          )}
        </CardBody>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Webcam analysis"
            description="Contactless measurement from your camera."
            actions={<Badge tone="cyan">Preview</Badge>}
          />
          <CardBody className="space-y-4">
            <p className="text-sm leading-relaxed text-muted">
              Camera setup, face tracking, pulse-waveform extraction and heart-rate estimation with a signal-quality
              assessment are available as a preview. Heart-rate values are camera-based estimates, not yet validated
              against a reference device.
            </p>
            <ul className="space-y-2.5 text-sm">
              <li className="flex gap-2.5">
                <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-green" aria-hidden="true" />
                Video is processed on your device and never uploaded.
              </li>
              <li className="flex gap-2.5">
                <ScanFace className="mt-0.5 h-4 w-4 shrink-0 text-green" aria-hidden="true" />
                Guided positioning, lighting and movement feedback.
              </li>
              <li className="flex gap-2.5">
                <Activity className="mt-0.5 h-4 w-4 shrink-0 text-green" aria-hidden="true" />
                Results will be saved to this history only if you consent.
              </li>
            </ul>
            <Link to="/app/analysis" className={buttonClasses('secondary', 'md')}>
              Open live analysis
            </Link>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Reading your results" description="Every value carries one of these labels." />
          <CardBody>
            <dl className="space-y-3">
              {(Object.keys(VALUE_STATUS) as ValueStatus[]).map((status) => {
                const { label, icon: Icon, description, tone } = VALUE_STATUS[status]
                return (
                  <div key={status} className="flex gap-3">
                    <dt className="w-32 shrink-0">
                      <Badge tone={tone}>
                        <Icon className="h-3 w-3" aria-hidden="true" />
                        {label}
                      </Badge>
                    </dt>
                    <dd className="text-sm text-muted">{description}</dd>
                  </div>
                )
              })}
            </dl>
          </CardBody>
        </Card>
      </div>

      <Disclaimer />
    </div>
  )
}
