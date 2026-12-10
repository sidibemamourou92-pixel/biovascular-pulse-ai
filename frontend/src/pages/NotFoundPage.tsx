import { Link } from 'react-router'

import { Logo } from '@/components/brand/Logo'
import { buttonClasses } from '@/components/ui/Button'
import { useT } from '@/i18n'
import { commonMessages } from '@/i18n/common'

export function NotFoundPage() {
  const t = useT(commonMessages)
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 text-center">
      <Logo />
      <p className="font-display text-6xl font-semibold text-cyan">404</p>
      <div className="space-y-2">
        <h1 className="font-display text-2xl font-semibold">{t('notFound.title')}</h1>
        <p className="text-muted">{t('notFound.text')}</p>
      </div>
      <Link to="/" className={buttonClasses('secondary')}>
        {t('notFound.home')}
      </Link>
    </main>
  )
}
