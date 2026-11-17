import { Download, HeartPulse } from 'lucide-react'

import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Spinner } from '@/components/ui/Spinner'
import { QualityBadge, ValueStatusBadge } from '@/components/ui/StatusBadges'
import { cn } from '@/lib/cn'
import { formatNumber } from '@/lib/format'

import type { AcquisitionSummary } from '../acquisition'
import type { RecordingSignal } from '../controller'
import { downloadText, heartRateWindowsCsv } from '../exportCsv'
import { ALGORITHM_IDS, type AlgorithmId } from '../signal/algorithms'
import { DEFAULT_HEART_RATE_CONFIG, FAILURE_MESSAGES, type HeartRateEstimate } from '../signal/heartRate'
import { AlgorithmPicker } from './AlgorithmPicker'
import { FAILURE_GUIDANCE } from './failureGuidance'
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

function crossCheck(e: HeartRateEstimate): { value: string; hint: string } {
  if (e.peakHeartRateBpm === null) {
    return {
      value: 'Not available',
      hint: e.status === 'ok' ? 'Too few clear beats; confidence lowered.' : 'Too few clear beats.',
    }
  }
  const value = `${formatNumber(e.peakHeartRateBpm, 1)} bpm from ${e.beats} beats`
  return e.peakAgreement
    ? { value, hint: 'Agrees with the spectral estimate.' }
    : { value, hint: 'Disagrees with the spectral estimate; confidence lowered.' }
}

function Result({ estimate }: { estimate: HeartRateEstimate }) {
  const c = DEFAULT_HEART_RATE_CONFIG
  const accepted = estimate.windows.filter((w) => w.status === 'valid').length
  const ok = estimate.status === 'ok'
  const check = crossCheck(estimate)
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <div>
          <p className="text-sm text-muted">Heart rate · {estimate.algorithm}</p>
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
          {ok && <span className="text-sm text-muted">Confidence {pct(estimate.confidence)}</span>}
        </div>
      </div>

      {ok ? (
        <p className="text-sm text-muted">
          Camera-based estimate: the median of {accepted} accepted 10-second windows. It has not yet been validated
          against a reference device, so it is labelled <span className="text-ink">Estimated</span>.
        </p>
      ) : (
        <Alert tone="warning" title="No heart rate for this session">
          <p>{estimate.failureReason ? FAILURE_MESSAGES[estimate.failureReason] : ''} No value is reported.</p>
          {estimate.failureReason && <p className="mt-1 text-muted">{FAILURE_GUIDANCE[estimate.failureReason]}</p>}
        </Alert>
      )}

      <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Metric
          label="Signal-to-noise ratio"
          value={estimate.snrDb === null ? '—' : `${formatNumber(estimate.snrDb, 1)} dB`}
          hint={`Windows need ≥ ${c.minWindowSnrDb} dB`}
        />
        <Metric
          label="Windows accepted"
          value={`${accepted} of ${estimate.windows.length} (${pct(estimate.coverage)})`}
          hint={`At least ${pct(c.minCoverage)} needed`}
        />
        <Metric
          label="Stability"
          value={estimate.stability === null ? '—' : pct(estimate.stability)}
          hint={`Windows within ±${c.stabilityToleranceBpm} bpm`}
        />
        <Metric label="Beat cross-check" value={check.value} hint={check.hint} />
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
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Heart-rate estimate per algorithm</caption>
        <thead className="bg-raised text-xs text-muted">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">
              Algorithm
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Result
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Confidence
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              SNR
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
                    <span className="text-muted">Not computed</span>
                  ) : e.status === 'ok' ? (
                    <span className="whitespace-nowrap">{formatNumber(e.heartRateBpm!, 1)} bpm</span>
                  ) : (
                    <span className="text-muted">No value · {FAILURE_MESSAGES[e.failureReason!]}</span>
                  )}
                </td>
                <td className="px-3 py-2 text-right whitespace-nowrap text-muted">
                  {e?.status === 'ok' ? pct(e.confidence) : '—'}
                </td>
                <td className="px-3 py-2 text-right whitespace-nowrap text-muted">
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
  const result = recording.result
  const estimate = recording.heartRate?.[algorithm]
  return (
    <Card role="region" aria-labelledby="heart-rate-title">
      <CardHeader
        title={
          <span id="heart-rate-title" className="flex flex-wrap items-center gap-2">
            <HeartPulse className="h-5 w-5 text-cyan" aria-hidden="true" />
            Heart rate
            <Badge tone="cyan">Preview</Badge>
          </span>
        }
        description="Estimated on this device from the recorded pulse signal, with an explicit failure when quality is insufficient."
        actions={result ? <AlgorithmPicker value={algorithm} onChange={onAlgorithmChange} /> : undefined}
      />
      <CardBody className="space-y-6">
        {recording.status === 'processing' ? (
          <div className="py-6 text-cyan">
            <Spinner label="Estimating heart rate…" />
          </div>
        ) : !result || !recording.heartRate ? (
          <Alert tone="warning" title="No heart rate for this session">
            {recording.error ?? 'No signal could be extracted.'} No value is reported.
          </Alert>
        ) : !estimate ? (
          <Alert tone="warning" title={`${algorithm} produced no signal for this session`}>
            {result.errors[algorithm]?.message} Choose another algorithm.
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
                Heart-rate windows (CSV)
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
