import { EyeOff, Lock, ShieldCheck } from 'lucide-react'
import { Link, Navigate, Outlet, useLocation } from 'react-router'

import { Logo } from '@/components/brand/Logo'
import { PageLoader } from '@/components/ui/Spinner'
import { isSafeReturnPath, useAuth } from '@/lib/auth'

const POINTS = [
  { icon: EyeOff, title: 'Video stays on your device', text: 'Signal analysis runs in your browser by default.' },
  { icon: ShieldCheck, title: 'Consent first', text: 'Derived measurements are only stored with your consent.' },
  { icon: Lock, title: 'You stay in control', text: 'Export or permanently delete your data at any time.' },
]

/** Routes that only make sense when signed out (login, register). */
export function GuestOnly() {
  const { status } = useAuth()
  const location = useLocation()
  if (status === 'loading') return <PageLoader />
  if (status === 'authenticated') {
    const from = (location.state as { from?: string } | null)?.from
    return <Navigate to={from && isSafeReturnPath(from) ? from : '/app'} replace />
  }
  return <Outlet />
}

export function AuthLayout() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="relative hidden overflow-hidden border-r border-line bg-surface lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top_left,black,transparent_70%)]" />
        <div
          className="pointer-events-none absolute -top-40 -left-40 h-[28rem] w-[28rem] rounded-full bg-cyan/10 blur-3xl"
          aria-hidden="true"
        />
        <Link to="/" className="relative w-fit rounded-lg">
          <Logo />
        </Link>
        <div className="relative max-w-md space-y-8">
          <h2 className="font-display text-3xl leading-tight font-semibold">
            Contactless <span className="text-gradient">physiological intelligence</span>, built on privacy.
          </h2>
          <ul className="space-y-5">
            {POINTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-cyan/30 bg-cyan/10">
                  <Icon className="h-4 w-4 text-cyan" aria-hidden="true" />
                </span>
                <span>
                  <span className="block font-medium text-ink">{title}</span>
                  <span className="block text-sm text-muted">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-muted">
          Wellness and research platform — not a medical device.
        </p>
      </aside>
      <main className="flex flex-col px-4 py-8 sm:px-8">
        <Link to="/" className="mb-8 w-fit rounded-lg lg:hidden">
          <Logo />
        </Link>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
