import { useMutation } from '@tanstack/react-query'
import { Download, FlaskConical, ServerCog } from 'lucide-react'
import { useState } from 'react'

import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Checkbox } from '@/components/ui/Field'
import { Spinner } from '@/components/ui/Spinner'
import { useT } from '@/i18n'
import { errorMessage } from '@/lib/api'

import type { RecordingSignal } from '../controller'
import { downloadText, samplesCsv, signalsCsv } from '../exportCsv'
import { analysisMessages } from '../i18n'
import { runReferenceCheck } from '../serverReference'
import { ALGORITHMS, type AlgorithmId } from '../signal/algorithms'
import { ENGINE_NAME, ENGINE_VERSION } from '../signal/pipeline'
import { AlgorithmPicker } from './AlgorithmPicker'
import { Waveform } from './Waveform'

const hrText = (v: number | null) => (v === null ? '—' : `${v.toFixed(2)} bpm`)
const numText = (v: number | null, unit: string) => (v === null ? '—' : `${v.toFixed(2)} ${unit}`)

function stamp() {
  return new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
}

export function RecordedSignalCard({
  recording,
  algorithm,
  onAlgorithmChange,
}: {
  recording: RecordingSignal
  algorithm: AlgorithmId
  onAlgorithmChange: (id: AlgorithmId) => void
}) {
  const t = useT(analysisMessages)
  const [consent, setConsent] = useState(false)
  const check = useMutation({
    mutationFn: () =>
      runReferenceCheck(
        recording.samples,
        recording.result!,
        recording.heartRate ?? {},
        recording.variability ?? {},
        recording.sourceFps,
      ),
  })
  const result = recording.result
  const selected = result?.results[algorithm]
  const t0 = result?.tMs[0] ?? 0
  const offset = selected && result ? Math.round(((selected.tMs[0] - t0) * result.fs) / 1000) : 0

  return (
    <Card role="region" aria-labelledby="recorded-signal-title">
      <CardHeader
        title={
          <span id="recorded-signal-title" className="flex flex-wrap items-center gap-2">
            {t('recorded.title')}
            <Badge tone="warning">
              <FlaskConical className="h-3 w-3" aria-hidden="true" />
              {t('live.experimental')}
            </Badge>
          </span>
        }
        description={t('recorded.description')}
        actions={result ? <AlgorithmPicker value={algorithm} onChange={onAlgorithmChange} /> : undefined}
      />
      <CardBody className="space-y-5">
        {recording.status === 'processing' ? (
          <div className="py-6 text-cyan">
            <Spinner label={t('recorded.extracting')} />
          </div>
        ) : recording.status === 'error' || !result ? (
          <Alert tone="warning" title={t('recorded.noneTitle')}>
            {recording.error}
          </Alert>
        ) : (
          <>
            {selected ? (
              selected.flat ? (
                <p className="text-sm text-muted">{t('recorded.flat', { algorithm })}</p>
              ) : (
                <Waveform
                  t={Array.from(selected.tMs, (time) => (time - t0) / 1000)}
                  values={Array.from(selected.signal)}
                  motion={Array.from(selected.signal, (_, i) => result.motionMask[offset + i] === 1)}
                  domain={[0, (result.tMs[result.tMs.length - 1] - t0) / 1000]}
                  label={t('recorded.waveLabel', { algorithm })}
                />
              )
            ) : (
              <p className="text-sm text-muted">
                {t('recorded.unavailable', { algorithm, message: result.errors[algorithm]?.message ?? '' })}
              </p>
            )}
            <p className="text-xs leading-relaxed text-muted">
              {t(`algorithm.${algorithm}.name`)} · {ALGORITHMS[algorithm].info.reference}.{' '}
              {t('recorded.engineNote', {
                engine: ENGINE_NAME,
                version: ENGINE_VERSION,
                fs: result.fs,
                low: result.band[0],
                high: result.band[1],
              })}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={() => downloadText(`bvp-signals-${stamp()}.csv`, signalsCsv(result))}>
                <Download className="h-4 w-4" aria-hidden="true" />
                {t('recorded.signalsCsv')}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => downloadText(`bvp-samples-${stamp()}.csv`, samplesCsv(recording.samples))}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                {t('recorded.samplesCsv')}
              </Button>
            </div>

            <div className="space-y-3 rounded-xl border border-line bg-canvas/50 p-4">
              <p className="flex items-center gap-2 text-sm font-medium">
                <ServerCog className="h-4 w-4 text-cyan" aria-hidden="true" />
                {t('recorded.referenceTitle')}
              </p>
              <p className="text-sm text-muted">{t('recorded.referenceText')}</p>
              {!check.data && (
                <>
                  <Checkbox
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    label={t('recorded.referenceConsent')}
                  />
                  <Button size="sm" disabled={!consent} loading={check.isPending} onClick={() => check.mutate()}>
                    {t('recorded.referenceRun')}
                  </Button>
                </>
              )}
              {check.isError && <Alert tone="danger">{errorMessage(check.error)}</Alert>}
              {check.data && (
                <div className="overflow-x-auto rounded-lg border border-line">
                  <table className="w-full text-start text-sm">
                    <caption className="sr-only">{t('recorded.agreementCaption')}</caption>
                    <thead className="bg-raised text-xs text-muted">
                      <tr>
                        <th scope="col" className="px-3 py-2 text-start font-medium">{t('heartRate.algorithm')}</th>
                        <th scope="col" className="px-3 py-2 text-end font-medium">{t('recorded.correlation')}</th>
                        <th scope="col" className="px-3 py-2 text-end font-medium">{t('recorded.maxDiff')}</th>
                        <th scope="col" className="px-3 py-2 text-end font-medium">{t('recorded.hrBoth')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line tabular-nums">
                      {check.data.comparisons.map((c) => (
                        <tr key={c.algorithm}>
                          <td className="px-3 py-2 font-medium">{c.algorithm}</td>
                          {c.correlation === null ? (
                            <td colSpan={2} className="px-3 py-2 text-end text-muted" lang="en">
                              {c.note}
                            </td>
                          ) : (
                            <>
                              <td className="px-3 py-2 text-end">{c.correlation.toFixed(6)}</td>
                              <td className="px-3 py-2 text-end">{c.maxAbsDifference!.toExponential(1)}</td>
                            </>
                          )}
                          <td className="px-3 py-2 text-end">
                            {hrText(c.browserHeartRate)} / {hrText(c.serverHeartRate)}
                            {!c.sameOutcome && <span className="ms-1 text-warning">{t('recorded.outcomesDiffer')}</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <table className="w-full border-t border-line text-start text-sm">
                    <caption className="sr-only">{t('recorded.experimentalCaption')}</caption>
                    <thead className="bg-raised text-xs text-muted">
                      <tr>
                        <th scope="col" className="px-3 py-2 text-start font-medium">{t('recorded.experimental')}</th>
                        <th scope="col" className="px-3 py-2 text-end font-medium">{t('recorded.rmssdBoth')}</th>
                        <th scope="col" className="px-3 py-2 text-end font-medium">{t('recorded.breathingBoth')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line tabular-nums">
                      {check.data.comparisons.map((c) => (
                        <tr key={c.algorithm}>
                          <td className="px-3 py-2 font-medium">{c.algorithm}</td>
                          <td className="px-3 py-2 text-end">
                            {numText(c.browserRmssd, 'ms')} / {numText(c.serverRmssd, 'ms')}
                          </td>
                          <td className="px-3 py-2 text-end">
                            {numText(c.browserBreathing, '/min')} / {numText(c.serverBreathing, '/min')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="border-t border-line px-3 py-2 text-xs text-muted">
                    {t('recorded.serverNote', { engine: check.data.engine })}
                  </p>
                </div>
              )}
            </div>
          </>
        )}
      </CardBody>
    </Card>
  )
}
