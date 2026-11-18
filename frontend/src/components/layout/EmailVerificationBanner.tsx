import { useMutation } from '@tanstack/react-query'

import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { useT } from '@/i18n'
import { commonMessages } from '@/i18n/common'
import { api, errorMessage } from '@/lib/api'
import type { MessageResponse } from '@/types/api'

export function EmailVerificationBanner() {
  const t = useT(commonMessages)
  const resend = useMutation({ mutationFn: () => api.post<MessageResponse>('/auth/resend-verification') })

  return (
    <Alert
      tone={resend.isError ? 'danger' : resend.isSuccess ? 'success' : 'warning'}
      title={resend.isSuccess ? t('emailVerification.sentTitle') : t('emailVerification.verifyTitle')}
      action={
        !resend.isSuccess && (
          <Button variant="secondary" size="sm" loading={resend.isPending} onClick={() => resend.mutate()}>
            {t('emailVerification.resend')}
          </Button>
        )
      }
    >
      {resend.isError
        ? errorMessage(resend.error)
        : resend.isSuccess
          ? t('emailVerification.sentBody')
          : t('emailVerification.verifyBody')}
    </Alert>
  )
}
