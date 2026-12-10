import { Lock } from 'lucide-react'

import { EmptyState } from '@/components/ui/EmptyState'
import { useT } from '@/i18n'

import { professionalMessages } from '../i18n'

/** Shown when the account has no access to a workspace; `title` is already translated by the caller. */
export function NotAvailable({ title }: { title: string }) {
  const t = useT(professionalMessages)
  return (
    <EmptyState icon={Lock} title={title}>
      {t('notAvailableText')}
    </EmptyState>
  )
}

/** The professional workspace's "not part of your account" state. */
export function ProfessionalNotAvailable() {
  const t = useT(professionalMessages)
  return <NotAvailable title={t('notAvailableTitle', { workspace: t('workspace') })} />
}
