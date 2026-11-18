import { Check, Copy, Mail } from 'lucide-react'
import { useId, useState } from 'react'

import { Button } from '@/components/ui/Button'
import { useT } from '@/i18n'
import { formatDateTime } from '@/lib/format'

import type { Invitation } from '../api'
import { professionalMessages } from '../i18n'

/** The participant's private consent link — shown once, never stored in readable form. */
export function InvitationLink({ invitation }: { invitation: Invitation }) {
  const t = useT(professionalMessages)
  const id = useId()
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(invitation.url)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }
  return (
    <div className="space-y-2 rounded-xl border border-cyan/30 bg-cyan/5 p-4">
      <label htmlFor={id} className="text-sm font-medium">
        {t('link.label')}
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={id}
          readOnly
          dir="ltr"
          value={invitation.url}
          onFocus={(e) => e.currentTarget.select()}
          className="min-w-0 flex-1 rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink"
        />
        <Button type="button" variant="secondary" size="sm" onClick={copy}>
          {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
          {copied ? t('link.copied') : t('link.copy')}
        </Button>
      </div>
      <p className="text-xs leading-relaxed text-muted">{t('link.help', { date: formatDateTime(invitation.expires_at) })}</p>
      {invitation.emailed && (
        <p className="flex items-center gap-1.5 text-xs text-muted">
          <Mail className="h-3.5 w-3.5" aria-hidden="true" />
          {t('link.emailed')}
        </p>
      )}
    </div>
  )
}
