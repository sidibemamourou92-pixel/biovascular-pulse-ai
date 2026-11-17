import { Lock } from 'lucide-react'

import { EmptyState } from '@/components/ui/EmptyState'

export function NotAvailable({ workspace }: { workspace: string }) {
  return (
    <EmptyState icon={Lock} title={`The ${workspace} is not part of your account`}>
      It is available to accounts registered for that environment.
    </EmptyState>
  )
}
