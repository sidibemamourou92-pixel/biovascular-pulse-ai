import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Activity, EyeOff, HeartPulse, History, ScanFace } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { DateRangeFilter } from '@/components/dashboard/DateRangeFilter'
import { HeartRateTrend } from '@/components/dashboard/HeartRateTrend'
import { MetricTile } from '@/components/dashboard/MetricTile'
import { SessionTable } from '@/components/dashboard/SessionTable'
import { environmentLabel } from '@/components/layout/AppShell'
import { Disclaimer } from '@/components/layout/Disclaimer'
import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Button, buttonClasses } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageLoader } from '@/components/ui/Spinner'
import { QualityBadge, VALUE_STATUS, valueStatusText } from '@/components/ui/StatusBadges'
import { PdfReportButton } from '@/features/billing/components/PdfReportButton'
import { useT } from '@/i18n'
import { commonMessages } from '@/i18n/common'
import { sharedMessages } from '@/i18n/shared'
import { api, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { cn } from '@/lib/cn'
import { presetLabel, presetRange, type DateRange } from '@/lib/dateRange'
import { describeFailureReason, formatCalendarDate, formatDateTime, formatDuration } from '@/lib/format'
import type { MeasurementSummary, MetricType, SessionList, ValueStatus } from '@/types/api'

import { dashboardMessages } from './i18n/dashboard'

const PAGE_SIZE = 10

// The PDF report covers a fixed period; the nearest one to the dashboard filter.
const PDF_DAYS: Partial<Record<DateRange['preset'], number>> = { today: 30, '7d': 30, '30d': 30, '90d': 90 }

function rangeLabel(range: DateRange): string {
  if (range.preset !== 'custom') return presetLabel(range.preset)
  const start = new Date(range.start)
  const end = new Date(new Date(range.end).getTime() - 1)
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return `${formatCalendarDate(iso(start), 'medium')} – ${formatCalendarDate(iso(end), 'medium')}`
}

function SessionStats({ summary }: { summary: MeasurementSummary }) {
  const t = useT(dashboardMessages)
  const stats = [
    { label: t('stats.sessions'), value: summary.total_sessions },
    { label: t('stats.completed'), value: summary.completed_sessions },
    { label: t('stats.failed'), value: summary.failed_sessions },
    { label: t('stats.recording'), value: formatDuration(summary.total_duration_seconds) },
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
  const t = useT(dashboardMessages)
  const ts = useT(sharedMessages)
  const tc = useT(commonMessages)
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
    ? t('empty.none')
    : latestFailed
      ? t('empty.failed', { reason: describeFailureReason(latest.failure_reason) ?? t('empty.insufficient') })
      : t('empty.notAvailable')
  const environments = user.environments.filter((e) => e !== 'PERSONAL')
  const pdfDays = PDF_DAYS[range.preset] ?? 90

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-semibold sm:text-3xl">{t('title')}</h1>
            <Badge tone="cyan">{tc('environment.PERSONAL')}</Badge>
            {environments.map((env) => (
              <Badge key={env} tone="neutral">
                {t('access', { env: environmentLabel(env) })}
              </Badge>
            ))}
          </div>
          <p className="text-muted">{t('welcome', { name: user.full_name.split(' ')[0] })}</p>
        </div>
        <PdfReportButton
          path="/reports/me.pdf"
          filename="measurement-report.pdf"
          query={{ days: pdfDays }}
          label={t('pdf', { days: pdfDays })}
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
        <PageLoader label={t('loading')} />
      ) : summary.isError ? (
        <Alert
          tone="danger"
          title={t('loadError')}
          action={
            <Button variant="secondary" size="sm" onClick={() => summary.refetch()}>
              {ts('actions.retry')}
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
                {t('latest')}
              </h2>
              <p className="text-sm text-muted">
                {latest ? formatDateTime(latest.started_at) : t('noSessions', { range: rangeLabel(range) })}
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MetricTile label={ts('metrics.heartRate')} metric={metric('HEART_RATE')} emptyReason={emptyReason} />
              <MetricTile
                label={ts('metrics.prvRmssd')}
                metric={metric('PRV_RMSSD')}
                emptyReason={emptyReason}
                footnote={ts('metrics.prvFootnote')}
              />
              <MetricTile
                label={ts('metrics.respiratoryRate')}
                metric={metric('RESPIRATORY_RATE')}
                fractionDigits={1}
                emptyReason={emptyReason}
              />
              <div className="flex flex-col rounded-2xl border border-line bg-surface p-5">
                <p className="text-sm text-muted">{ts('metrics.signalQuality')}</p>
                {latest?.quality?.overall_confidence != null ? (
                  <p className="mt-2 flex items-baseline gap-1.5">
                    <span className="text-3xl font-semibold">
                      {Math.round(latest.quality.overall_confidence * 100)}
                    </span>
                    <span className="text-sm text-muted">{ts('metrics.confidenceSuffix')}</span>
                  </p>
                ) : (
                  <p className="mt-2 text-3xl font-semibold text-muted" aria-label={tc('ui.noValue')}>
                    —
                  </p>
                )}
                <div className="mt-3">
                  <QualityBadge quality={latest?.quality?.quality_class ?? null} />
                </div>
                <p className="mt-3 text-xs leading-relaxed text-muted">{t('qualityHelp')}</p>
              </div>
            </div>
          </section>

          <SessionStats summary={summary.data} />

          <Card>
            <CardHeader title={t('trend.title')} description={t('trend.description', { range: rangeLabel(range) })} />
            <CardBody>
              {summary.data.heart_rate_daily.length > 0 ? (
                <HeartRateTrend points={summary.data.heart_rate_daily} />
              ) : (
                <EmptyState icon={HeartPulse} title={t('trend.emptyTitle')}>
                  {t('trend.emptyText')}
                </EmptyState>
              )}
            </CardBody>
          </Card>
        </div>
      )}

      <Card>
        <CardHeader
          title={t('history.title')}
          description={t('history.description')}
          actions={
            sessions.data && sessions.data.total > 0 ? (
              <span className="text-xs text-muted">
                {ts('pagination', {
                  from: offset + 1,
                  to: Math.min(offset + PAGE_SIZE, sessions.data.total),
                  total: sessions.data.total,
                })}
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
            <EmptyState icon={History} title={t('history.emptyTitle')}>
              {t('history.emptyText')}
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
                    {ts('actions.previous')}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={offset + PAGE_SIZE >= sessions.data.total}
                    onClick={() => setOffset((o) => o + PAGE_SIZE)}
                  >
                    {ts('actions.next')}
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
            title={t('webcam.title')}
            description={t('webcam.description')}
            actions={<Badge tone="cyan">{tc('appNav.preview')}</Badge>}
          />
          <CardBody className="space-y-4">
            <p className="text-sm leading-relaxed text-muted">{t('webcam.text')}</p>
            <ul className="space-y-2.5 text-sm">
              <li className="flex gap-2.5">
                <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-green" aria-hidden="true" />
                {t('webcam.video')}
              </li>
              <li className="flex gap-2.5">
                <ScanFace className="mt-0.5 h-4 w-4 shrink-0 text-green" aria-hidden="true" />
                {t('webcam.guided')}
              </li>
              <li className="flex gap-2.5">
                <Activity className="mt-0.5 h-4 w-4 shrink-0 text-green" aria-hidden="true" />
                {t('webcam.consent')}
              </li>
            </ul>
            <Link to="/app/analysis" className={buttonClasses('secondary', 'md')}>
              {t('webcam.open')}
            </Link>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t('reading.title')} description={t('reading.description')} />
          <CardBody>
            <dl className="space-y-3">
              {(Object.keys(VALUE_STATUS) as ValueStatus[]).map((status) => {
                const { icon: Icon, tone } = VALUE_STATUS[status]
                const { label, description } = valueStatusText(status)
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
