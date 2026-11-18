import { Check, Circle } from 'lucide-react'

import { useT } from '@/i18n'
import { commonMessages } from '@/i18n/common'
import { cn } from '@/lib/cn'
import { PASSWORD_RULES } from '@/lib/password'

export function PasswordChecklist({ password, id }: { password: string; id?: string }) {
  const t = useT(commonMessages)
  return (
    <ul id={id} className="grid gap-1 text-sm sm:grid-cols-1" aria-label={t('ui.passwordRequirements')}>
      {PASSWORD_RULES.map((rule) => {
        const ok = rule.test(password)
        return (
          <li key={rule.id} className={cn('flex items-center gap-2', ok ? 'text-green' : 'text-muted')}>
            {ok ? (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Circle className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {rule.label}
              <span className="sr-only">{ok ? t('ui.met') : t('ui.notMet')}</span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}
