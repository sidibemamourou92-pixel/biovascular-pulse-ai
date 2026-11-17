import { EyeOff, Lightbulb, Play, Power, ShieldCheck, Square } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'

import { Disclaimer } from '@/components/layout/Disclaimer'
import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Checkbox, SelectField } from '@/components/ui/Field'
import { cn } from '@/lib/cn'
import { queryCameraPermission } from '@/features/analysis/camera'
import { AcquisitionSummaryCard } from '@/features/analysis/components/AcquisitionSummaryCard'
import { CameraStage } from '@/features/analysis/components/CameraStage'
import { HeartRateResultCard } from '@/features/analysis/components/HeartRateResultCard'
import { PulseSignalCard } from '@/features/analysis/components/PulseSignalCard'
import { RecordedSignalCard } from '@/features/analysis/components/RecordedSignalCard'
import { VariabilityCard } from '@/features/analysis/components/VariabilityCard'
import { QualityPanel } from '@/features/analysis/components/QualityPanel'
import { DURATION_OPTIONS_MS } from '@/features/analysis/controller'
import type { AlgorithmId } from '@/features/analysis/signal/algorithms'
import { useCaptureController } from '@/features/analysis/useCapture'
import { hasActiveConsent, listParticipants, PARTICIPANTS_KEY } from '@/features/professional/api'
import { MeasuringFor } from '@/features/professional/components/MeasuringFor'
import { useOptionalUser } from '@/lib/auth'

const PREPARATION = [
  'Sit about an arm’s length from the camera, face fully in view.',
  'Face a window or lamp; avoid bright light behind you.',
  'Rest your arms, keep your head still and breathe normally.',
  'Keep hair away from your forehead.',
]

function durationLabel(ms: number) {
  return ms % 60_000 === 0 ? `${ms / 60_000} min` : `${ms / 1000} s`
}

export function AnalysisPage() {
  const { controller, snapshot } = useCaptureController()
  const videoRef = useRef<HTMLVideoElement>(null)
  const [showLandmarks, setShowLandmarks] = useState(true)
  const [showRois, setShowRois] = useState(true)
  const [permissionBlocked, setPermissionBlocked] = useState(false)
  const [recordedAlgorithm, setRecordedAlgorithm] = useState<AlgorithmId>('POS')
  const user = useOptionalUser()
  const [searchParams] = useSearchParams()
  const isProfessional = !!user?.environments.includes('PROFESSIONAL')
  const [participantId, setParticipantId] = useState(searchParams.get('participant') ?? '')
  const participants = useQuery({ queryKey: PARTICIPANTS_KEY, queryFn: listParticipants, enabled: isProfessional })
  const measured = participants.data?.find((p) => p.id === participantId && hasActiveConsent(p))
  const measuredParticipant = measured
    ? { id: measured.id, code: measured.pseudonymous_code, consentGrantedAt: measured.consent?.granted_at ?? null }
    : null

  useEffect(() => {
    let cancelled = false
    queryCameraPermission().then((state) => {
      if (!cancelled) setPermissionBlocked(state === 'denied')
    })
    return () => {
      cancelled = true
    }
  }, [])

  const { phase, live, recording, summary, devices, camera, engine, targetMs } = snapshot
  const streaming = phase === 'preview' || phase === 'recording' || phase === 'finished'
  const recordingActive = phase === 'recording'
  const ready = phase === 'preview' && !!live?.readiness.ready
  const enable = () => {
    if (videoRef.current) void controller.start(videoRef.current)
  }
  const progress = recording ? Math.min(1, recording.elapsedMs / targetMs) : 0

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-display text-2xl font-semibold sm:text-3xl">Live analysis</h1>
          <Badge tone="cyan">Preview</Badge>
        </div>
        <p className="text-muted">
          Check your setup in real time, see the pulse signal extracted from your skin colour and get a heart-rate
          estimate with an explicit quality assessment.
        </p>
      </header>

      {isProfessional && (
        <MeasuringFor value={participantId} onChange={setParticipantId} disabled={phase === 'recording'} />
      )}

      <Alert tone="info" title="What this preview does">
        It tracks your face and skin regions, checks the conditions, extracts the pulse waveform with four research
        algorithms and estimates heart rate, plus experimental pulse-rate variability and breathing rate. A value is
        shown only when the signal passes the quality checks — otherwise you get the reason and no value. Values are camera-based estimates, not yet validated against a
        reference device. Video is processed in this browser and is never recorded or uploaded; results are saved only
        if you choose to and consent.
      </Alert>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-4">
          <CameraStage
            controller={controller}
            snapshot={snapshot}
            videoRef={videoRef}
            showLandmarks={showLandmarks}
            showRois={showRois}
            onEnable={enable}
            permissionBlocked={permissionBlocked}
          />
          {streaming && (
            <p className="flex items-center gap-1.5 text-xs text-muted sm:hidden">
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
              Not recorded · stays on this device
            </p>
          )}
          {streaming && (
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <Checkbox
                label="Show face landmarks"
                checked={showLandmarks}
                onChange={(e) => setShowLandmarks(e.target.checked)}
              />
              <Checkbox
                label="Show skin regions"
                checked={showRois}
                onChange={(e) => setShowRois(e.target.checked)}
              />
            </div>
          )}
          {streaming && (
            <PulseSignalCard
              signal={snapshot.signal}
              algorithm={snapshot.algorithm}
              onAlgorithmChange={(id) => controller.setAlgorithm(id)}
            />
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Conditions" description="Updated several times per second." />
            <CardBody>
              <QualityPanel assessments={live?.assessments ?? null} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Session" />
            <CardBody className="space-y-5">
              <fieldset disabled={recordingActive}>
                <legend className="mb-2 text-sm font-medium">Duration</legend>
                <div role="radiogroup" aria-label="Duration" className="inline-flex rounded-xl border border-line bg-canvas p-1">
                  {DURATION_OPTIONS_MS.map((ms) => (
                    <button
                      key={ms}
                      type="button"
                      role="radio"
                      aria-checked={targetMs === ms}
                      onClick={() => controller.setTargetDuration(ms)}
                      className={cn(
                        'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-50',
                        targetMs === ms ? 'bg-raised text-ink' : 'text-muted hover:text-ink',
                      )}
                    >
                      {durationLabel(ms)}
                    </button>
                  ))}
                </div>
              </fieldset>

              {recordingActive && recording ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium">Acquisition in progress</span>
                    <span className="text-muted tabular-nums">{Math.round(progress * 100)}%</span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label="Acquisition progress"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(progress * 100)}
                    className="h-2 overflow-hidden rounded-full bg-raised"
                  >
                    <div className="h-full rounded-full bg-cyan transition-[width] duration-200" style={{ width: `${progress * 100}%` }} />
                  </div>
                  <p className="text-xs text-muted">
                    {Math.round(recording.validRatio * 100)}% of frames so far meet every condition.
                  </p>
                  <Button variant="danger" className="w-full" onClick={() => controller.stopRecording('stopped')}>
                    <Square className="h-4 w-4" aria-hidden="true" />
                    Stop
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  <Button
                    className="w-full"
                    disabled={!ready}
                    onClick={() => controller.startRecording()}
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    Start acquisition
                  </Button>
                  <p className="text-xs text-muted">
                    {phase === 'finished'
                      ? 'Review the result below, or run again.'
                      : ready
                        ? 'All checks pass. Keep still during the session.'
                        : streaming
                          ? 'Start becomes available when every check passes.'
                          : 'Enable the camera to begin.'}
                  </p>
                </div>
              )}

              {streaming && devices.length > 1 && (
                <SelectField
                  label="Camera"
                  value={camera?.deviceId ?? ''}
                  disabled={recordingActive}
                  onChange={(e) => void controller.switchCamera(e.target.value)}
                >
                  {devices.map((d) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label}
                    </option>
                  ))}
                </SelectField>
              )}
              {streaming && (
                <Button variant="ghost" size="sm" onClick={() => controller.stopCamera()}>
                  <Power className="h-4 w-4" aria-hidden="true" />
                  Turn off camera
                </Button>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      {summary && phase !== 'recording' && (
        <AcquisitionSummaryCard
          summary={summary}
          onRunAgain={phase === 'finished' ? () => controller.newRecording() : undefined}
        />
      )}
      {snapshot.recordingSignal && phase !== 'recording' && (
        <>
          <HeartRateResultCard
            recording={snapshot.recordingSignal}
            summary={summary}
            algorithm={recordedAlgorithm}
            onAlgorithmChange={setRecordedAlgorithm}
            participant={measuredParticipant}
          />
          <VariabilityCard recording={snapshot.recordingSignal} algorithm={recordedAlgorithm} />
          <RecordedSignalCard
            recording={snapshot.recordingSignal}
            algorithm={recordedAlgorithm}
            onAlgorithmChange={setRecordedAlgorithm}
          />
        </>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Before you start" />
          <CardBody>
            <ul className="space-y-2.5 text-sm">
              {PREPARATION.map((tip) => (
                <li key={tip} className="flex gap-2.5">
                  <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-cyan" aria-hidden="true" />
                  {tip}
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Technical details" description="For transparency and troubleshooting." />
          <CardBody>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted">Processing</dt>
              <dd className="flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-green" aria-hidden="true" />
                On this device (Web Worker)
              </dd>
              <dt className="text-muted">Resolution</dt>
              <dd className="tabular-nums">{camera ? `${camera.width} × ${camera.height}` : '—'}</dd>
              <dt className="text-muted">Camera frame rate</dt>
              <dd className="tabular-nums">{live?.cameraFps ? `${live.cameraFps.toFixed(1)} /s` : '—'}</dd>
              <dt className="text-muted">Colour sampling</dt>
              <dd className="tabular-nums">{live?.analysisFps ? `${live.analysisFps.toFixed(1)} /s` : '—'}</dd>
              <dt className="text-muted">Face tracking</dt>
              <dd className="tabular-nums">{live?.trackingFps ? `${live.trackingFps.toFixed(1)} /s` : '—'}</dd>
              <dt className="text-muted">Skin pixels kept</dt>
              <dd className="tabular-nums">
                {live?.skinPixelRatio != null ? `${Math.round(live.skinPixelRatio * 100)}%` : '—'}
              </dd>
              <dt className="text-muted">Inference time</dt>
              <dd className="tabular-nums">{live?.inferenceMs != null ? `${live.inferenceMs.toFixed(0)} ms` : '—'}</dd>
              <dt className="text-muted">Engine</dt>
              <dd>{engine ? `${engine.runtime} · ${engine.delegate}` : '—'}</dd>
              <dt className="text-muted">Model</dt>
              <dd>{engine?.model ?? '—'}</dd>
            </dl>
          </CardBody>
        </Card>
      </div>

      <Disclaimer />
    </div>
  )
}
