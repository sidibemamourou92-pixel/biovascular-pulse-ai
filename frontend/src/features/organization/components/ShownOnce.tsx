import { Check, Copy } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'

import { Button } from '@/components/ui/Button'
import { useT } from '@/i18n'

import { organizationMessages } from '../i18n'

/** A secret (invitation link or API key) shown once; only a hash is kept on the server. */
export function ShownOnce({ label, value, children }: { label: string; value: string; children?: ReactNode }) {
  const t = useT(organizationMessages)
  const id = useId()
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }
  return (
    <div className="space-y-2 rounded-xl border border-cyan/30 bg-cyan/5 p-4">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={id}
          readOnly
          dir="ltr"
          value={value}
          onFocus={(e) => e.currentTarget.select()}
          className="min-w-0 flex-1 rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink"
        />
        <Button type="button" variant="secondary" size="sm" onClick={copy}>
          {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
          {copied ? t('shownOnce.copied') : t('shownOnce.copy')}
        </Button>
      </div>
      {children && <div className="text-xs leading-relaxed text-muted">{children}</div>}
    </div>
  )
}
