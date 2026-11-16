import { Link } from 'react-router'

import { Logo } from '@/components/brand/Logo'
import { buttonClasses } from '@/components/ui/Button'

export function NotFoundPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 text-center">
      <Logo />
      <p className="font-display text-6xl font-semibold text-cyan">404</p>
      <div className="space-y-2">
        <h1 className="font-display text-2xl font-semibold">Page not found</h1>
        <p className="text-muted">The page you are looking for does not exist or has moved.</p>
      </div>
      <Link to="/" className={buttonClasses('secondary')}>
        Back to home
      </Link>
    </main>
  )
}
