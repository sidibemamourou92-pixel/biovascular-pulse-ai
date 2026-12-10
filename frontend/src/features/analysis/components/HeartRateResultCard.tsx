import { Download, HeartPulse } from 'lucide-react'

import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Spinner } from '@/components/ui/Spinner'
import { QualityBadge, ValueStatusBadge } from '@/components/ui/StatusBadges'
import { Trans, useT } from '@/i18n'
import { cn } from '@/lib/cn'
import { formatNumber } from '@/lib/format'

import type { AcquisitionSummary } from '../acquisition'
import type { RecordingSignal } from '../controller'
import { downloadText, heartRateWindowsCsv } from '../exportCsv'
import { analysisMessages } from '../i18n'
import { ALGORITHM_IDS, type AlgorithmId } from '../signal/algorithms'
import { DEFAULT_HEART_RATE_CONFIG, type HeartRateEstimate } from '../signal/heartRate'
import { AlgorithmPicker } from './AlgorithmPicker'
import { HeartRateWindowsChart } from './HeartRateWindowsChart'
import { SaveSessionPanel, type MeasuredParticipant } from './SaveSessionPanel'

const pct = (v: number) => `${Math.round(v * 100)}%`

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-line bg-canvas/50 px-3 py-2.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 font-medium tabular-nums">{value}</dd>
      {hint && <dd className="mt-0.5 text-xs text-muted">{hint}</dd>}
    </div>
  )
}

function Result({ estimate }: { estimate: HeartRateEstimate }) {
  const t = useT(analysisMessages)
  const c = DEFAULT_HEART_RATE_CONFIG
  const accepted = estimate.windows.filter((w) => w.status === 'valid').length
  const ok = estimate.status === 'ok'
  const check =
    estimate.peakHeartRateBpm === null
      ? { value: t('heartRate.notAvailable'), hint: ok ? t('heartRate.fewBeatsOk') : t('heartRate.fewBeats') }
      : {
          value: t('heartRate.beats', { bpm: formatNumber(estimate.peakHeartRateBpm, 1), beats: estimate.beats }),
          hint: estimate.peakAgreement ? t('heartRate.agrees') : t('heartRate.disagrees'),
        }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <div>
          <p className="text-sm text-muted">{t('heartRate.label', { algorithm: estimate.algorithm })}</p>
          <p className="flex items-baseline gap-2">
            <span className="font-display text-5xl font-semibold tabular-nums" data-testid="heart-rate-value">
              {ok ? formatNumber(estimate.heartRateBpm!, 0) : '—'}
            </span>
            <span className="text-lg text-muted">bpm</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 pb-2">
          <ValueStatusBadge status={ok ? 'ESTIMATED' : 'UNAVAILABLE'} />
          <QualityBadge quality={estimate.qualityClass} />
          {ok && <span className="text-sm text-muted">{t('heartRate.confidence', { pct: pct(estimate.confidence) })}</span>}
        </div>
      </div>

      {ok ? (
        <p className="text-sm text-muted">
          <Trans
            text={t('heartRate.okText', { count: accepted })}
            tags={{ strong: (chunk) => <span className="text-ink">{chunk}</span> }}
          />
        </p>
      ) : (
        <Alert tone="warning" title={t('heartRate.noneTitle')}>
          <p>
            {estimate.failureReason ? t(`failure.${estimate.failureReason}`) : ''} {t('heartRate.noValue')}
          </p>
          {estimate.failureReason && <p className="mt-1 text-muted">{t(`guidance.${estimate.failureReason}`)}</p>}
        </Alert>
      )}

      <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Metric
          label={t('heartRate.snr')}
          value={estimate.snrDb === null ? '—' : `${formatNumber(estimate.snrDb, 1)} dB`}
          hint={t('heartRate.snrHint', { min: c.minWindowSnrDb })}
        />
        <Metric
          label={t('heartRate.windows')}
          value={t('heartRate.windowsValue', { accepted, total: estimate.windows.length, pct: pct(estimate.coverage) })}
          hint={t('heartRate.windowsHint', { pct: pct(c.minCoverage) })}
        />
        <Metric
          label={t('heartRate.stability')}
          value={estimate.stability === null ? '—' : pct(estimate.stability)}
          hint={t('heartRate.stabilityHint', { bpm: c.stabilityToleranceBpm })}
        />
        <Metric label={t('heartRate.crossCheck')} value={check.value} hint={check.hint} />
      </dl>
    </div>
  )
}

function Comparison({
  estimates,
  selected,
  onSelect,
}: {
  estimates: Partial<Record<AlgorithmId, HeartRateEstimate>>
  selected: AlgorithmId
  onSelect: (id: AlgorithmId) => void
}) {
  const t = useT(analysisMessages)
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full text-start text-sm">
        <caption className="sr-only">{t('heartRate.comparisonCaption')}</caption>
        <thead className="bg-raised text-xs text-muted">
          <tr>
            <th scope="col" className="px-3 py-2 text-start font-medium">
              {t('heartRate.algorithm')}
            </th>
            <th scope="col" className="px-3 py-2 text-start font-medium">
              {t('heartRate.result')}
            </th>
            <th scope="col" className="px-3 py-2 text-end font-medium">
              {t('heartRate.confidenceColumn')}
            </th>
            <th scope="col" className="px-3 py-2 text-end font-medium">
              {t('heartRate.snrColumn')}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line tabular-nums">
          {ALGORITHM_IDS.map((id) => {
            const e = estimates[id]
            return (
              <tr key={id} className={cn(id === selected && 'bg-cyan/5')}>
                <td className="px-3 py-2">
                  <button
                    type="button"
                    className="font-medium hover:text-cyan"
                    onClick={() => onSelect(id)}
                    aria-pressed={id === selected}
                  >
                    {id}
                  </button>
                </td>
                <td className="px-3 py-2">
                  {!e ? (
                    <span className="text-muted">{t('heartRate.notComputed')}</span>
                  ) : e.status === 'ok' ? (
                    <span className="whitespace-nowrap">{formatNumber(e.heartRateBpm!, 1)} bpm</span>
                  ) : (
                    <span className="text-muted">
                      {t('heartRate.noValueReason', { reason: t(`failure.${e.failureReason!}`) })}
                    </span>
                  )}
                </td>
                <td className="px-3 py-2 text-end whitespace-nowrap text-muted">
                  {e?.status === 'ok' ? pct(e.confidence) : '—'}
                </td>
                <td className="px-3 py-2 text-end whitespace-nowrap text-muted">
                  {e?.snrDb == null ? '—' : `${formatNumber(e.snrDb, 1)} dB`}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function stamp() {
  return new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
}

export function HeartRateResultCard({
  recording,
  summary,
  algorithm,
  onAlgorithmChange,
  participant,
}: {
  recording: RecordingSignal
  summary: AcquisitionSummary | null
  algorithm: AlgorithmId
  onAlgorithmChange: (id: AlgorithmId) => void
  participant?: MeasuredParticipant | null
}) {
  const t = useT(analysisMessages)
  const result = recording.result
  const estimate = recording.heartRate?.[algorithm]
  return (
    <Card role="region" aria-labelledby="heart-rate-title">
      <CardHeader
        title={
          <span id="heart-rate-title" className="flex flex-wrap items-center gap-2">
            <HeartPulse className="h-5 w-5 text-cyan" aria-hidden="true" />
            {t('heartRate.title')}
            <Badge tone="cyan">{t('heartRate.preview')}</Badge>
          </span>
        }
        description={t('heartRate.description')}
        actions={result ? <AlgorithmPicker value={algorithm} onChange={onAlgorithmChange} /> : undefined}
      />
      <CardBody className="space-y-6">
        {recording.status === 'processing' ? (
          <div className="py-6 text-cyan">
            <Spinner label={t('heartRate.estimating')} />
          </div>
        ) : !result || !recording.heartRate ? (
          <Alert tone="warning" title={t('heartRate.noneTitle')}>
            {recording.error ?? t('heartRate.noSignal')} {t('heartRate.noValue')}
          </Alert>
        ) : !estimate ? (
          <Alert tone="warning" title={t('heartRate.algorithmNoSignal', { algorithm })}>
            {result.errors[algorithm]?.message} {t('heartRate.chooseAnother')}
          </Alert>
        ) : (
          <>
            <Result estimate={estimate} />
            {estimate.windows.length > 0 && <HeartRateWindowsChart estimate={estimate} t0Ms={result.tMs[0]} />}
            <Comparison estimates={recording.heartRate} selected={algorithm} onSelect={onAlgorithmChange} />
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  downloadText(
                    `bvp-heart-rate-windows-${algorithm}-${stamp()}.csv`,
                    heartRateWindowsCsv(estimate, result.tMs[0]),
                  )
                }
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                {t('heartRate.csv')}
              </Button>
            </div>
            <SaveSessionPanel
              participant={participant}
              input={{
                algorithm,
                estimate,
                result,
                summary,
                variability: recording.variability?.[algorithm],
                startedAt: recording.startedAt,
                endedAt: recording.endedAt,
              }}
            />
          </>
        )}
      </CardBody>
    </Card>
  )
}
