import { Download, FlaskConical, Wind } from 'lucide-react'

import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { ValueStatusBadge } from '@/components/ui/StatusBadges'
import { useT } from '@/i18n'
import { formatNumber } from '@/lib/format'

import type { RecordingSignal } from '../controller'
import { beatsCsv, downloadText } from '../exportCsv'
import { analysisMessages } from '../i18n'
import type { AlgorithmId } from '../signal/algorithms'
import { DEFAULT_PRV_CONFIG, type PrvEstimate } from '../signal/prv'
import { DEFAULT_RESPIRATION_CONFIG, type RespirationEstimate } from '../signal/respiration'
import { TachogramChart } from './TachogramChart'

function Tile({ label, value, unit, note }: { label: string; value: number | null; unit: string; note?: string }) {
  return (
    <div className="rounded-xl border border-line bg-canvas/50 px-3 py-2.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 flex items-baseline gap-1">
        <span className="text-xl font-semibold tabular-nums">{value === null ? '—' : formatNumber(value, 0)}</span>
        <span className="text-xs text-muted">{unit}</span>
      </dd>
      <dd className="mt-1">
        <ValueStatusBadge status={value === null ? 'UNAVAILABLE' : 'EXPERIMENTAL'} />
      </dd>
      {note && <dd className="mt-1 text-xs text-muted">{note}</dd>}
    </div>
  )
}

function PrvSection({ prv, offsetS }: { prv: PrvEstimate; offsetS: number }) {
  const t = useT(analysisMessages)
  const floor = prv.rmssdNoiseFloorMs
  return (
    <section aria-labelledby="prv-title" className="space-y-3">
      <h3 id="prv-title" className="text-sm font-semibold">
        {t('variability.prvTitle')}
      </h3>
      {prv.status === 'ok' ? (
        <>
          <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <Tile
              label="RMSSD"
              value={prv.rmssdMs}
              unit="ms"
              note={
                floor !== null && prv.rmssdMs! <= floor
                  ? t('variability.noiseFloor', { floor: formatNumber(floor, 0) })
                  : undefined
              }
            />
            <Tile label="SDNN" value={prv.sdnnMs} unit="ms" note={prv.sdnnNote ? t('variability.sdnnNote') : undefined} />
            <Tile label="pNN50" value={prv.pnn50Pct} unit="%" />
            <Tile label={t('variability.meanInterval')} value={prv.meanIbiMs} unit="ms" />
          </dl>
          <p className="text-sm text-muted">
            {t('variability.prvStats', {
              noise: formatNumber(prv.timingNoiseMs!, 1),
              limit: DEFAULT_PRV_CONFIG.maxTimingNoiseMs,
              accepted: prv.intervalsAccepted,
              total: prv.intervalsTotal,
              floor: formatNumber(floor!, 0),
            })}
          </p>
        </>
      ) : (
        <Alert tone="warning" title={t('variability.prvNoneTitle')}>
          <p>
            {t(`variability.prvFailure.${prv.failureReason!}`)} {t('variability.noValues')}
          </p>
          <p className="mt-1 text-muted">{t(`variability.prvGuidance.${prv.failureReason!}`)}</p>
          {prv.failureReason === 'timing_noise_too_high' && prv.timingNoiseMs !== null && (
            <p className="mt-1 text-muted">
              {t('variability.prvNoise', {
                noise: formatNumber(prv.timingNoiseMs, 1),
                limit: DEFAULT_PRV_CONFIG.maxTimingNoiseMs,
              })}
            </p>
          )}
        </Alert>
      )}
      {prv.beatSeries && prv.beatSeries.intervals.length > 0 && <TachogramChart series={prv.beatSeries} offsetS={offsetS} />}
    </section>
  )
}

function BreathingSection({ respiration }: { respiration: RespirationEstimate }) {
  const t = useT(analysisMessages)
  const am = respiration.modulations.find((m) => m.kind === 'AM')
  const fm = respiration.modulations.find((m) => m.kind === 'FM')
  const describe = (label: string, m: typeof am) => {
    if (!m) return t('variability.notComputed', { label })
    if (m.valid) return t('variability.rate', { label, rate: formatNumber(m.ratePerMin!, 1) })
    if (m.atBandEdge) return t('variability.noPeak', { label })
    if (m.noiseFloor === null || m.depth < DEFAULT_RESPIRATION_CONFIG.minDepthToNoise * m.noiseFloor) {
      return t('variability.tooSmall', { label })
    }
    return t('variability.noRhythm', { label })
  }
  return (
    <section aria-labelledby="breathing-title" className="space-y-3">
      <h3 id="breathing-title" className="flex items-center gap-2 text-sm font-semibold">
        <Wind className="h-4 w-4 text-cyan" aria-hidden="true" />
        {t('variability.breathingTitle')}
      </h3>
      {respiration.status === 'ok' ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="flex items-baseline gap-1.5">
            <span className="font-display text-3xl font-semibold tabular-nums" data-testid="breathing-rate-value">
              {formatNumber(respiration.ratePerMin!, 0)}
            </span>
            <span className="text-sm text-muted">{t('variability.breathsPerMin')}</span>
          </p>
          <ValueStatusBadge status="EXPERIMENTAL" />
        </div>
      ) : (
        <Alert tone="warning" title={t('variability.breathingNoneTitle')}>
          <p>
            {t(`variability.respFailure.${respiration.failureReason!}`)} {t('heartRate.noValue')}
          </p>
          <p className="mt-1 text-muted">{t(`variability.respGuidance.${respiration.failureReason!}`)}</p>
        </Alert>
      )}
      {respiration.modulations.length > 0 && (
        <p className="text-sm text-muted">
          {describe(t('variability.amplitude'), am)} · {describe(t('variability.interval'), fm)}. {t('variability.rule')}
          {respiration.bandPerMin &&
            t('variability.searched', {
              low: formatNumber(respiration.bandPerMin[0], 0),
              high: formatNumber(respiration.bandPerMin[1], 0),
            })}
          .
        </p>
      )}
    </section>
  )
}

function stamp() {
  return new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
}

export function VariabilityCard({ recording, algorithm }: { recording: RecordingSignal; algorithm: AlgorithmId }) {
  const t = useT(analysisMessages)
  const v = recording.variability?.[algorithm]
  const result = recording.result
  if (recording.status !== 'ready' || !result || !v) return null
  const signalStart = result.results[algorithm]?.tMs[0] ?? result.tMs[0]
  const offsetS = (signalStart - result.tMs[0]) / 1000
  return (
    <Card role="region" aria-labelledby="variability-title">
      <CardHeader
        title={
          <span id="variability-title" className="flex flex-wrap items-center gap-2">
            {t('variability.title')}
            <Badge tone="warning">
              <FlaskConical className="h-3 w-3" aria-hidden="true" />
              {t('live.experimental')}
            </Badge>
          </span>
        }
        description={t('variability.description', { algorithm })}
      />
      <CardBody className="space-y-6">
        <PrvSection prv={v.prv} offsetS={offsetS} />
        <BreathingSection respiration={v.respiration} />
        <p className="text-xs leading-relaxed text-muted">{t('variability.validation')}</p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => downloadText(`bvp-beats-${algorithm}-${stamp()}.csv`, beatsCsv(v, offsetS))}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {t('variability.csv')}
          </Button>
        </div>
      </CardBody>
    </Card>
  )
}
