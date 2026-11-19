import { CameraOff } from 'lucide-react'

import { Button } from '@/components/ui/Button'
import { useMessages, useT } from '@/i18n'

import type { CaptureError } from '../controller'
import { analysisMessages } from '../i18n'

export function PermissionHelp({ error, onRetry }: { error: CaptureError; onRetry: () => void }) {
  const t = useT(analysisMessages)
  const { permission } = useMessages(analysisMessages)
  const help = permission[error.code]
  return (
    <div role="alert" className="max-w-md space-y-4 text-start">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-danger/40 bg-danger/10">
          <CameraOff className="h-5 w-5 text-danger" aria-hidden="true" />
        </span>
        <p className="font-display text-lg font-semibold">{help.title}</p>
      </div>
      <ol className="list-decimal space-y-1.5 ps-5 text-sm text-muted">
        {help.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      {error.code === 'engine-failed' && (
        <p className="text-xs break-words text-muted">{t('permission.details', { message: error.message })}</p>
      )}
      <Button variant="secondary" onClick={onRetry}>
        {t('permission.retry')}
      </Button>
    </div>
  )
}
