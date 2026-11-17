import { Check, Copy, Mail } from 'lucide-react'
import { useId, useState } from 'react'

import { Button } from '@/components/ui/Button'
import { formatDateTime } from '@/lib/format'

import type { Invitation } from '../api'

/** The participant's private consent link — shown once, never stored in readable form. */
export function InvitationLink({ invitation }: { invitation: Invitation }) {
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
        Private consent link
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={id}
          readOnly
          value={invitation.url}
          onFocus={(e) => e.currentTarget.select()}
          className="min-w-0 flex-1 rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink"
        />
        <Button type="button" variant="secondary" size="sm" onClick={copy}>
          {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
          {copied ? 'Copied' : 'Copy link'}
        </Button>
      </div>
      <p className="text-xs leading-relaxed text-muted">
        Give this link to the participant. They read what is shared and decide; until{' '}
        {formatDateTime(invitation.expires_at)} it can be used to give consent, and it stays their private link to
        review or withdraw it. It is shown only now — you can create a new link at any time (the previous one stops
        working).
      </p>
      {invitation.emailed && (
        <p className="flex items-center gap-1.5 text-xs text-muted">
          <Mail className="h-3.5 w-3.5" aria-hidden="true" />
          Also sent to the participant&apos;s email address.
        </p>
      )}
    </div>
  )
}
