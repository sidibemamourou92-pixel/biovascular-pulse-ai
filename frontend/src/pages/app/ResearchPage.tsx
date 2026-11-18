import { Download, FileUp, FlaskConical, History, Play, RotateCcw } from 'lucide-react'
import { useId, useState, type ChangeEvent } from 'react'

import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { TextField } from '@/components/ui/Field'
import { Spinner } from '@/components/ui/Spinner'
import { Waveform } from '@/features/analysis/components/Waveform'
import { beatsCsv, downloadText, heartRateWindowsCsv, signalsCsv } from '@/features/analysis/exportCsv'
import { ALGORITHM_IDS, ALGORITHMS, type AlgorithmId } from '@/features/analysis/signal/algorithms'
import { FAILURE_MESSAGES } from '@/features/analysis/signal/heartRate'
import { ENGINE_NAME, ENGINE_VERSION } from '@/features/analysis/signal/pipeline'
import type { TraceSample } from '@/features/analysis/traces'
import {
  DEFAULT_RESEARCH_PARAMETERS,
  isDefault,
  PARAMETER_LABELS,
  PARAMETER_LIMITS,
  runResearchAnalysis,
  validateParameters,
  type ResearchParameters,
  type ResearchResult,
} from '@/features/research/analysis'
import { SeriesChart, type Point } from '@/features/research/components/SeriesChart'
import { lastRecording } from '@/features/research/lastRecording'
import { parseSamplesCsv, SamplesFileError } from '@/features/research/samplesCsv'
import { NotAvailable } from '@/features/professional/components/NotAvailable'
import { useAuth } from '@/lib/auth'
import { formatNumber } from '@/lib/format'

interface Source {
  name: string
  samples: readonly TraceSample[]
  sourceFps: number | null
}

const FIELDS: { key: keyof ResearchParameters; step: string }[] = [
  { key: 'bandLowHz', step: '0.05' },
  { key: 'bandHighHz', step: '0.1' },
  { key: 'filterOrder', step: '1' },
  { key: 'windowS', step: '1' },
  { key: 'minWindowSnrDb', step: '0.5' },
  { key: 'maxTimingNoiseMs', step: '0.5' },
  { key: 'minDepthToNoise', step: '0.1' },
]

function stamp() {
  return new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
}

function estimateText(r: ResearchResult, id: AlgorithmId) {
  const hr = r.heartRate[id]
  if (!hr) return r.pipeline.errors[id]?.message ?? 'Not computed'
  return hr.status === 'ok'
    ? `${formatNumber(hr.heartRateBpm!, 1)} bpm`
    : `No value · ${FAILURE_MESSAGES[hr.failureReason!]}`
}

function Comparison({ result }: { result: ResearchResult }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Results per algorithm</caption>
        <thead className="bg-raised text-xs text-muted">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">
              Algorithm
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Heart rate
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Confidence
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              SNR
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Windows
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              RMSSD
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Breathing
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line tabular-nums">
          {ALGORITHM_IDS.map((id) => {
            const hr = result.heartRate[id]
            const v = result.variability[id]
            return (
              <tr key={id}>
                <th scope="row" className="px-3 py-2 font-medium">
                  {id}
                </th>
                <td className="px-3 py-2">{estimateText(result, id)}</td>
                <td className="px-3 py-2 text-right text-muted">
                  {hr?.status === 'ok' ? `${Math.round(hr.confidence * 100)}%` : '—'}
                </td>
                <td className="px-3 py-2 text-right text-muted">
                  {hr?.snrDb == null ? '—' : `${formatNumber(hr.snrDb, 1)} dB`}
                </td>
                <td className="px-3 py-2 text-right text-muted">
                  {hr ? `${hr.windows.filter((w) => w.status === 'valid').length}/${hr.windows.length}` : '—'}
                </td>
                <td className="px-3 py-2 text-right whitespace-nowrap">
                  {v?.prv.rmssdMs == null ? '—' : `${formatNumber(v.prv.rmssdMs, 1)} ms`}
                </td>
                <td className="px-3 py-2 text-right whitespace-nowrap">
                  {v?.respiration.ratePerMin == null ? '—' : `${formatNumber(v.respiration.ratePerMin, 1)} /min`}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function Results({ result, algorithm }: { result: ResearchResult; algorithm: AlgorithmId }) {
  const p = result.pipeline
  const t0 = p.tMs[0]
  const channels: { label: string; values: Float64Array }[] = [
    { label: 'Red', values: p.rgb[0] },
    { label: 'Green', values: p.rgb[1] },
    { label: 'Blue', values: p.rgb[2] },
  ]
  const relative = (x: Float64Array): Point[] => {
    let m = 0
    for (const v of x) m += v
    m /= x.length
    return Array.from(x, (v, i) => ({ x: (p.tMs[i] - t0) / 1000, y: (100 * (v - m)) / m }))
  }
  const v = result.variability[algorithm]
  const hr = result.heartRate[algorithm]
  const offsetS = ((p.results[algorithm]?.tMs[0] ?? t0) - t0) / 1000

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="Algorithm comparison"
          description="All four methods on the same samples, with the parameters below. Experimental measures are marked as such in the live analysis."
        />
        <CardBody>
          <Comparison result={result} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Skin colour traces"
          description="Per-frame mean colour of the skin regions after uniform resampling, as % change from the mean. Display thinned; the CSV has every sample."
        />
        <CardBody className="grid gap-4 md:grid-cols-3">
          {channels.map((c) => (
            <div key={c.label}>
              <p className="text-sm font-medium">{c.label}</p>
              <SeriesChart
                points={relative(c.values)}
                label={`${c.label} channel, % change`}
                xUnit="s"
                yUnit="%"
                yDigits={3}
              />
            </div>
          ))}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Pulse waveforms"
          description="Band-passed, z-scored output of each algorithm; amber shading marks possible motion artifacts."
        />
        <CardBody className="grid gap-4 lg:grid-cols-2">
          {ALGORITHM_IDS.map((id) => {
            const r = p.results[id]
            const off = r ? Math.round(((r.tMs[0] - t0) * p.fs) / 1000) : 0
            return (
              <div key={id} className="space-y-1">
                <p className="text-sm font-medium">
                  {id} <span className="font-normal text-muted">· {ALGORITHMS[id].info.name}</span>
                </p>
                {!r ? (
                  <p className="py-6 text-sm text-muted">Unavailable: {p.errors[id]?.message}</p>
                ) : r.flat ? (
                  <p className="py-6 text-sm text-muted">Flat signal: no variation.</p>
                ) : (
                  <Waveform
                    t={Array.from(r.tMs, (t) => (t - t0) / 1000)}
                    values={Array.from(r.signal)}
                    motion={Array.from(r.signal, (_, i) => p.motionMask[off + i] === 1)}
                    domain={[0, (p.tMs[p.tMs.length - 1] - t0) / 1000]}
                    label={`${id} pulse waveform`}
                  />
                )}
              </div>
            )
          })}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Power spectra"
          description="Hann-windowed periodogram of each whole waveform within the pass band, normalised to its largest peak. The dashed line marks the heart-rate estimate, when there is one."
        />
        <CardBody className="grid gap-4 lg:grid-cols-2">
          {ALGORITHM_IDS.map((id) => {
            const s = result.spectra[id]
            const est = result.heartRate[id]
            return (
              <div key={id}>
                <p className="text-sm font-medium">{id}</p>
                {s ? (
                  <SeriesChart
                    points={s.bpm.map((x, i) => ({ x, y: s.power[i] }))}
                    label={`${id} power spectrum`}
                    xUnit="bpm"
                    yUnit="relative power"
                    referenceX={est?.status === 'ok' ? est.heartRateBpm : null}
                  />
                ) : (
                  <p className="py-6 text-sm text-muted">No spectrum (no usable signal).</p>
                )}
              </div>
            )
          })}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Exports"
          description={`Generated in this browser. Engine ${ENGINE_NAME} ${ENGINE_VERSION}.`}
        />
        <CardBody className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => downloadText(`bvp-research-signals-${stamp()}.csv`, signalsCsv(p))}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Signals (CSV)
          </Button>
          {hr && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                downloadText(`bvp-research-windows-${algorithm}-${stamp()}.csv`, heartRateWindowsCsv(hr, t0))
              }
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {algorithm} heart-rate windows (CSV)
            </Button>
          )}
          {v && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => downloadText(`bvp-research-beats-${algorithm}-${stamp()}.csv`, beatsCsv(v, offsetS))}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {algorithm} beats (CSV)
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              downloadText(
                `bvp-research-parameters-${stamp()}.json`,
                JSON.stringify(
                  {
                    engine: `${ENGINE_NAME} ${ENGINE_VERSION}`,
                    parameters: result.parameters,
                    default_parameters: isDefault(result.parameters),
                    note: 'Exploratory re-analysis in the browser; not a medical measurement.',
                  },
                  null,
                  2,
                ) + '\n',
              )
            }
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Parameters (JSON)
          </Button>
        </CardBody>
      </Card>
    </div>
  )
}

export function ResearchPage() {
  const { user } = useAuth()
  const fileId = useId()
  const [source, setSource] = useState<Source | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [params, setParams] = useState<ResearchParameters>(DEFAULT_RESEARCH_PARAMETERS)
  const [draft, setDraft] = useState<Record<keyof ResearchParameters, string>>(
    () =>
      Object.fromEntries(Object.entries(DEFAULT_RESEARCH_PARAMETERS).map(([k, v]) => [k, String(v)])) as Record<
        keyof ResearchParameters,
        string
      >,
  )
  const [result, setResult] = useState<ResearchResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [running, setRunning] = useState(false)
  const [algorithm, setAlgorithm] = useState<AlgorithmId>('POS')
  const remembered = lastRecording()

  if (!user?.environments.includes('RESEARCH')) return <NotAvailable title="The research workspace is not part of your account" />

  const analyse = (src: Source, p: ResearchParameters) => {
    setRunning(true)
    setError(null)
    // Let the spinner render before the (synchronous) analysis runs.
    setTimeout(() => {
      try {
        setResult(runResearchAnalysis(src.samples, p, src.sourceFps))
      } catch (e) {
        setResult(null)
        setError(e instanceof Error ? e.message : 'Analysis failed.')
      } finally {
        setRunning(false)
      }
    }, 0)
  }

  const load = (src: Source) => {
    setSource(src)
    analyse(src, params)
  }

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setFileError(null)
    try {
      if (file.size > 20 * 1024 * 1024) throw new SamplesFileError('The file is larger than 20 MB.')
      load({ name: file.name, samples: parseSamplesCsv(await file.text()), sourceFps: null })
    } catch (err) {
      setFileError(err instanceof SamplesFileError ? err.message : 'The file could not be read.')
    }
  }

  const apply = () => {
    const next = Object.fromEntries(
      Object.entries(draft).map(([k, v]) => [k, Number(v)]),
    ) as unknown as ResearchParameters
    const problem = validateParameters(next)
    if (problem) {
      setError(problem)
      return
    }
    setParams(next)
    if (source) analyse(source, next)
  }

  const reset = () => {
    setDraft(
      Object.fromEntries(Object.entries(DEFAULT_RESEARCH_PARAMETERS).map(([k, v]) => [k, String(v)])) as Record<
        keyof ResearchParameters,
        string
      >,
    )
    setParams(DEFAULT_RESEARCH_PARAMETERS)
    if (source) analyse(source, DEFAULT_RESEARCH_PARAMETERS)
  }

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-display text-2xl font-semibold sm:text-3xl">Research workspace</h1>
          <Badge tone="cyan">Preview</Badge>
        </div>
        <p className="text-muted">
          Inspect every stage of the pipeline and compare algorithms on the same recording, with adjustable parameters.
        </p>
      </header>

      <Alert tone="info" title="Runs in your browser">
        Recordings are analysed on this device; nothing is uploaded or stored. Results obtained with non-default
        parameters are for exploration only and are not used anywhere else in the product.
      </Alert>

      <Card>
        <CardHeader
          title="Recording"
          description="The last recording from Live analysis in this tab, or a colour-samples file exported earlier."
        />
        <CardBody className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              disabled={!remembered}
              onClick={() =>
                remembered &&
                load({
                  name: `Live recording of ${new Date(remembered.recordedAt).toLocaleString()}`,
                  samples: remembered.samples,
                  sourceFps: remembered.sourceFps,
                })
              }
            >
              <History className="h-4 w-4" aria-hidden="true" />
              Use the last recording
            </Button>
            <label
              htmlFor={fileId}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-line-strong px-4 py-2 text-sm font-medium hover:bg-raised"
            >
              <FileUp className="h-4 w-4" aria-hidden="true" />
              Import colour samples (CSV)
            </label>
            <input id={fileId} type="file" accept=".csv,text/csv" className="sr-only" onChange={onFile} />
          </div>
          {!remembered && (
            <p className="text-xs text-muted">
              No recording in this tab yet: record one in Live analysis, or import a file.
            </p>
          )}
          {fileError && <Alert tone="danger">{fileError}</Alert>}
          {source && (
            <p className="text-sm text-muted">
              <span className="font-medium text-ink">{source.name}</span> · {source.samples.length} samples ·{' '}
              {formatNumber((source.samples[source.samples.length - 1].t - source.samples[0].t) / 1000, 1)} s
              {source.sourceFps ? ` · camera ${formatNumber(source.sourceFps, 1)} fps` : ' · camera frame rate unknown'}
            </p>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Parameters"
          description="Defaults are the validated settings of the live analysis."
          actions={
            isDefault(params) ? (
              <Badge tone="green">Defaults</Badge>
            ) : (
              <Badge tone="warning">
                <FlaskConical className="h-3 w-3" aria-hidden="true" />
                Exploratory
              </Badge>
            )
          }
        />
        <CardBody className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {FIELDS.map((f) => (
              <TextField
                key={f.key}
                label={PARAMETER_LABELS[f.key]}
                type="number"
                step={f.step}
                min={PARAMETER_LIMITS[f.key][0]}
                max={PARAMETER_LIMITS[f.key][1]}
                value={draft[f.key]}
                onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
              />
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={apply} disabled={running}>
              <Play className="h-4 w-4" aria-hidden="true" />
              Apply
            </Button>
            <Button variant="secondary" onClick={reset} disabled={running}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Reset to defaults
            </Button>
          </div>
          {error && <Alert tone="danger">{error}</Alert>}
        </CardBody>
      </Card>

      {running && (
        <div className="text-cyan">
          <Spinner label="Analysing…" />
        </div>
      )}
      {result && !running && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted">Details for</span>
            {ALGORITHM_IDS.map((id) => (
              <Button
                key={id}
                size="sm"
                variant={id === algorithm ? 'primary' : 'secondary'}
                aria-pressed={id === algorithm}
                onClick={() => setAlgorithm(id)}
              >
                {id}
              </Button>
            ))}
          </div>
          <Results result={result} algorithm={algorithm} />
        </>
      )}
    </div>
  )
}
