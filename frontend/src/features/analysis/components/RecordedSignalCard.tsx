import { useMutation } from '@tanstack/react-query'
import { Download, FlaskConical, ServerCog } from 'lucide-react'
import { useState } from 'react'

import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Checkbox } from '@/components/ui/Field'
import { Spinner } from '@/components/ui/Spinner'
import { errorMessage } from '@/lib/api'

import type { RecordingSignal } from '../controller'
import { downloadText, samplesCsv, signalsCsv } from '../exportCsv'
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
            Recorded signal
            <Badge tone="warning">
              <FlaskConical className="h-3 w-3" aria-hidden="true" />
              Experimental
            </Badge>
          </span>
        }
        description="Pulse signals extracted from this session by every algorithm, on this device."
        actions={result ? <AlgorithmPicker value={algorithm} onChange={onAlgorithmChange} /> : undefined}
      />
      <CardBody className="space-y-5">
        {recording.status === 'processing' ? (
          <div className="py-6 text-cyan">
            <Spinner label="Extracting signals…" />
          </div>
        ) : recording.status === 'error' || !result ? (
          <Alert tone="warning" title="No signal could be extracted">
            {recording.error}
          </Alert>
        ) : (
          <>
            {selected ? (
              selected.flat ? (
                <p className="text-sm text-muted">No variation detected for {algorithm}: the signal is flat.</p>
              ) : (
                <Waveform
                  t={Array.from(selected.tMs, (t) => (t - t0) / 1000)}
                  values={Array.from(selected.signal)}
                  motion={Array.from(selected.signal, (_, i) => result.motionMask[offset + i] === 1)}
                  domain={[0, (result.tMs[result.tMs.length - 1] - t0) / 1000]}
                  label={`Recorded pulse waveform, ${algorithm} algorithm`}
                />
              )
            ) : (
              <p className="text-sm text-muted">
                {algorithm} unavailable for this session: {result.errors[algorithm]?.message}
              </p>
            )}
            <p className="text-xs leading-relaxed text-muted">
              {ALGORITHMS[algorithm].info.name} · {ALGORITHMS[algorithm].info.reference}. Engine {ENGINE_NAME}{' '}
              {ENGINE_VERSION}, resampled at {result.fs} Hz, band {result.band[0]}–{result.band[1]} Hz. Signals are in
              arbitrary units (z-scores).
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => downloadText(`bvp-signals-${stamp()}.csv`, signalsCsv(result))}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Signals (CSV)
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => downloadText(`bvp-samples-${stamp()}.csv`, samplesCsv(recording.samples))}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Raw colour samples (CSV)
              </Button>
            </div>

            <div className="space-y-3 rounded-xl border border-line bg-canvas/50 p-4">
              <p className="flex items-center gap-2 text-sm font-medium">
                <ServerCog className="h-4 w-4 text-cyan" aria-hidden="true" />
                Reference check (optional)
              </p>
              <p className="text-sm text-muted">
                Process the same colour samples with the server&apos;s Python reference engine and compare the signals
                and heart-rate estimates. Useful for verifying reproducibility.
              </p>
              {!check.data && (
                <>
                  <Checkbox
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    label="I agree to send this session's derived colour averages and face-position values (no video, no images) to the server. They are processed in memory and not stored."
                  />
                  <Button size="sm" disabled={!consent} loading={check.isPending} onClick={() => check.mutate()}>
                    Run reference check
                  </Button>
                </>
              )}
              {check.isError && <Alert tone="danger">{errorMessage(check.error)}</Alert>}
              {check.data && (
                <div className="overflow-x-auto rounded-lg border border-line">
                  <table className="w-full text-left text-sm">
                    <caption className="sr-only">Browser versus server signal agreement</caption>
                    <thead className="bg-raised text-xs text-muted">
                      <tr>
                        <th scope="col" className="px-3 py-2 font-medium">Algorithm</th>
                        <th scope="col" className="px-3 py-2 text-right font-medium">Correlation</th>
                        <th scope="col" className="px-3 py-2 text-right font-medium">Max. difference</th>
                        <th scope="col" className="px-3 py-2 text-right font-medium">Heart rate (browser / server)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line tabular-nums">
                      {check.data.comparisons.map((c) => (
                        <tr key={c.algorithm}>
                          <td className="px-3 py-2 font-medium">{c.algorithm}</td>
                          {c.correlation === null ? (
                            <td colSpan={2} className="px-3 py-2 text-right text-muted">
                              {c.note}
                            </td>
                          ) : (
                            <>
                              <td className="px-3 py-2 text-right">{c.correlation.toFixed(6)}</td>
                              <td className="px-3 py-2 text-right">{c.maxAbsDifference!.toExponential(1)}</td>
                            </>
                          )}
                          <td className="px-3 py-2 text-right">
                            {hrText(c.browserHeartRate)} / {hrText(c.serverHeartRate)}
                            {!c.sameOutcome && <span className="ml-1 text-warning">· outcomes differ</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <table className="w-full border-t border-line text-left text-sm">
                    <caption className="sr-only">Browser versus server experimental measures</caption>
                    <thead className="bg-raised text-xs text-muted">
                      <tr>
                        <th scope="col" className="px-3 py-2 font-medium">Experimental</th>
                        <th scope="col" className="px-3 py-2 text-right font-medium">RMSSD (browser / server)</th>
                        <th scope="col" className="px-3 py-2 text-right font-medium">Breathing (browser / server)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line tabular-nums">
                      {check.data.comparisons.map((c) => (
                        <tr key={c.algorithm}>
                          <td className="px-3 py-2 font-medium">{c.algorithm}</td>
                          <td className="px-3 py-2 text-right">
                            {numText(c.browserRmssd, 'ms')} / {numText(c.serverRmssd, 'ms')}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {numText(c.browserBreathing, '/min')} / {numText(c.serverBreathing, '/min')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="border-t border-line px-3 py-2 text-xs text-muted">
                    Server engine: {check.data.engine}. Signal differences are in z-score units; “—” means that engine
                    reported no heart rate.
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
