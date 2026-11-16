import { CameraOff } from 'lucide-react'

import { Button } from '@/components/ui/Button'

import type { CaptureError, CaptureErrorCode } from '../controller'

const HELP: Record<CaptureErrorCode, { title: string; steps: string[] }> = {
  'permission-denied': {
    title: 'Camera access is blocked',
    steps: [
      'Click the camera or lock icon in your browser’s address bar.',
      'Allow camera access for this site, then press “Try again”.',
      'On macOS, also check System Settings → Privacy & Security → Camera.',
    ],
  },
  'no-camera': {
    title: 'No camera found',
    steps: ['Connect a webcam or enable the built-in camera, then press “Try again”.'],
  },
  'camera-in-use': {
    title: 'The camera is busy',
    steps: [
      'Close other applications or tabs that may be using the camera (video calls, recording software).',
      'Then press “Try again”.',
    ],
  },
  'camera-lost': {
    title: 'The camera was disconnected',
    steps: ['Reconnect the camera, then press “Try again”.'],
  },
  'insecure-context': {
    title: 'A secure connection is required',
    steps: ['Browsers only allow camera access over HTTPS. Open this page using an https:// address.'],
  },
  unsupported: {
    title: 'This browser cannot access the camera',
    steps: ['Use a recent version of Chrome, Edge, Firefox or Safari.'],
  },
  'engine-failed': {
    title: 'Face tracking could not start',
    steps: [
      'Update your browser to its latest version and press “Try again”.',
      'Face tracking needs WebAssembly and Web Workers, which some locked-down browsers disable.',
    ],
  },
  unknown: {
    title: 'The camera could not be started',
    steps: ['Press “Try again”. If the problem persists, restart your browser.'],
  },
}

export function PermissionHelp({ error, onRetry }: { error: CaptureError; onRetry: () => void }) {
  const help = HELP[error.code]
  return (
    <div role="alert" className="max-w-md space-y-4 text-left">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-danger/40 bg-danger/10">
          <CameraOff className="h-5 w-5 text-danger" aria-hidden="true" />
        </span>
        <p className="font-display text-lg font-semibold">{help.title}</p>
      </div>
      <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted">
        {help.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      {error.code === 'engine-failed' && <p className="text-xs break-words text-muted">Details: {error.message}</p>}
      <Button variant="secondary" onClick={onRetry}>
        Try again
      </Button>
    </div>
  )
}
