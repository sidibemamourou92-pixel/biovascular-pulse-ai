import { Camera, CheckCircle2, EyeOff, ScanFace } from 'lucide-react'
import { useEffect, useRef, useState, type RefObject } from 'react'

import { Button } from '@/components/ui/Button'
import { Spinner } from '@/components/ui/Spinner'
import { useT } from '@/i18n'
import { cn } from '@/lib/cn'

import type { CaptureController, CaptureSnapshot } from '../controller'
import { analysisMessages, readinessGuidance } from '../i18n'
import { clearOverlay, drawOverlay } from '../overlay'
import type { PositionStatus } from '../quality'
import { PermissionHelp } from './PermissionHelp'

function formatClock(ms: number): string {
  const total = Math.floor(ms / 1000)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

const GUIDE_STYLE = {
  good: { stroke: '#20D6A1', dash: false, label: 'stage.guideGood' },
  adjust: { stroke: '#FFB547', dash: true, label: 'stage.guideAdjust' },
  searching: { stroke: 'rgba(255,255,255,0.55)', dash: true, label: 'stage.guideSearching' },
} as const

function guideState(status: PositionStatus | undefined): keyof typeof GUIDE_STYLE {
  if (!status || status === 'no-face') return 'searching'
  return status === 'good' ? 'good' : 'adjust'
}

export function CameraStage({
  controller,
  snapshot,
  videoRef,
  showLandmarks,
  showRois,
  onEnable,
  permissionBlocked,
}: {
  controller: CaptureController
  snapshot: CaptureSnapshot
  videoRef: RefObject<HTMLVideoElement | null>
  showLandmarks: boolean
  showRois: boolean
  onEnable: () => void
  permissionBlocked: boolean
}) {
  const t = useT(analysisMessages)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [aspect, setAspect] = useState(4 / 3)
  const optionsRef = useRef({ showLandmarks, showRois })
  useEffect(() => {
    optionsRef.current = { showLandmarks, showRois }
  }, [showLandmarks, showRois])

  // Draw every analysed frame directly on the canvas (no React re-render).
  useEffect(
    () =>
      controller.onFrame((analysis) => {
        if (canvasRef.current) drawOverlay(canvasRef.current, analysis, optionsRef.current)
      }),
    [controller],
  )

  const { phase, live, recording, error, startingStep } = snapshot
  const streaming = phase === 'preview' || phase === 'recording' || phase === 'finished'
  useEffect(() => {
    if (!streaming) clearOverlay(canvasRef.current)
  }, [streaming])

  const guideKey = guideState(live?.assessments.position.status)
  const guide = GUIDE_STYLE[guideKey]

  /** The live problem takes priority; otherwise describe what the phase expects. */
  const guidance = () => {
    if (!live) return ''
    if (phase === 'recording' && live.readiness.ready) return t('stage.recordingGuidance')
    if (phase === 'finished') return t('stage.finishedGuidance')
    return readinessGuidance(live.readiness, live.assessments)
  }

  return (
    <div
      className="relative w-full overflow-hidden rounded-2xl border border-line bg-black"
      style={{ aspectRatio: aspect }}
      dir="ltr"
    >
      {/* Mirrored like a mirror; the overlay is mirrored with the video. */}
      <div className={cn('absolute inset-0 -scale-x-100', !streaming && 'invisible')}>
        <video
          ref={videoRef}
          className="h-full w-full object-contain"
          muted
          playsInline
          aria-label={t('stage.preview')}
          onLoadedMetadata={(e) => {
            const v = e.currentTarget
            if (v.videoWidth && v.videoHeight) setAspect(v.videoWidth / v.videoHeight)
          }}
        />
        <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true" />
      </div>

      {streaming && (
        <>
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            <ellipse
              cx="50"
              cy="46"
              rx="21"
              ry="34"
              fill="none"
              stroke={guide.stroke}
              strokeWidth={2.5}
              strokeDasharray={guide.dash ? '10 7' : undefined}
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <div className="absolute top-3 left-3 flex flex-wrap items-center gap-2">
            <span className="glass inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium">
              {guideKey === 'good' ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-green" aria-hidden="true" />
              ) : (
                <ScanFace className="h-3.5 w-3.5 text-warning" aria-hidden="true" />
              )}
              {t(guide.label)}
            </span>
            {/* On phones this would cover the forehead; it is shown below the video instead. */}
            <span className="glass hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-xs text-muted sm:inline-flex">
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
              {t('page.notRecorded')}
            </span>
          </div>
          {phase === 'recording' && recording && (
            <div className="glass absolute top-3 right-3 inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold">
              <span className="h-2 w-2 animate-pulse rounded-full bg-danger" aria-hidden="true" />
              <span className="tabular-nums">
                {formatClock(recording.elapsedMs)} / {formatClock(snapshot.targetMs)}
              </span>
            </div>
          )}
          {live && (
            <p
              className="glass absolute inset-x-2 bottom-2 rounded-xl px-3 py-2 text-center text-xs font-medium sm:inset-x-3 sm:bottom-3 sm:px-4 sm:py-2.5 sm:text-sm"
              aria-live="polite"
              dir="auto"
            >
              {guidance()}
            </p>
          )}
        </>
      )}

      {!streaming && (
        <div className="absolute inset-0 flex items-center justify-center bg-surface p-6" dir="auto">
          {phase === 'starting' ? (
            <div className="text-cyan">
              <Spinner label={startingStep === 'engine' ? t('stage.loadingEngine') : t('stage.startingCamera')} />
            </div>
          ) : phase === 'error' && error ? (
            <PermissionHelp error={error} onRetry={onEnable} />
          ) : (
            <div className="max-w-sm space-y-4 text-center">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-cyan/30 bg-cyan/10">
                <Camera className="h-6 w-6 text-cyan" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <p className="font-display text-lg font-semibold">{t('stage.offTitle')}</p>
                <p className="text-sm text-muted">{t('stage.offText')}</p>
              </div>
              {permissionBlocked && <p className="text-sm text-warning">{t('stage.blocked')}</p>}
              <Button onClick={onEnable}>
                <Camera className="h-4 w-4" aria-hidden="true" />
                {t('stage.enable')}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
