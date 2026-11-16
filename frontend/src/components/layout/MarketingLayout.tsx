import { Menu, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'

import { Logo } from '@/components/brand/Logo'
import { buttonClasses } from '@/components/ui/Button'
import { useAuth } from '@/lib/auth'
import { cn } from '@/lib/cn'

import { DISCLAIMER_TEXT } from './Disclaimer'

const NAV = [
  { to: '/#how-it-works', label: 'How it works' },
  { to: '/#technology', label: 'Technology' },
  { to: '/#solutions', label: 'Solutions' },
  { to: '/#pricing', label: 'Pricing' },
  { to: '/#faq', label: 'FAQ' },
]

/** Scroll to the URL hash target after navigation, or to the top otherwise. */
function useScrollToHash() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) {
      const target = document.getElementById(decodeURIComponent(hash.slice(1)))
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' })
        return
      }
    }
    window.scrollTo({ top: 0 })
  }, [pathname, hash])
}

function MarketingHeader() {
  const { status } = useAuth()
  const location = useLocation()
  // The menu belongs to the location it was opened on, so any navigation closes it.
  const [openedAt, setOpenedAt] = useState<string | null>(null)
  const open = openedAt === location.key

  return (
    <header className="glass sticky top-0 z-40 border-x-0 border-t-0">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link to="/" aria-label="BioVascular Pulse AI — home" className="rounded-lg">
          <Logo />
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {NAV.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="rounded-lg px-3 py-2 text-sm text-muted transition-colors hover:text-ink"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="hidden items-center gap-2 lg:flex">
          {status === 'authenticated' ? (
            <Link to="/app" className={buttonClasses('primary', 'sm')}>
              Open dashboard
            </Link>
          ) : (
            <>
              <Link to="/login" className={buttonClasses('ghost', 'sm')}>
                Sign in
              </Link>
              <Link to="/register" className={buttonClasses('primary', 'sm')}>
                Start Free Analysis
              </Link>
            </>
          )}
        </div>
        <button
          type="button"
          className="rounded-lg p-2 text-muted hover:bg-raised hover:text-ink lg:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpenedAt(open ? null : location.key)}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>
      {open && (
        <nav id="mobile-nav" aria-label="Mobile" className="border-t border-line px-4 pt-2 pb-4 lg:hidden">
          <ul className="space-y-1">
            {NAV.map((item) => (
              <li key={item.to}>
                <Link to={item.to} className="block rounded-lg px-3 py-2.5 text-muted hover:bg-raised hover:text-ink">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {status === 'authenticated' ? (
              <Link to="/app" className={buttonClasses('primary', 'md', 'col-span-2')}>
                Open dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className={buttonClasses('secondary', 'md')}>
                  Sign in
                </Link>
                <Link to="/register" className={buttonClasses('primary', 'md')}>
                  Start free
                </Link>
              </>
            )}
          </div>
        </nav>
      )}
    </header>
  )
}

const FOOTER_LINKS = [
  {
    title: 'Product',
    links: [
      { to: '/#product', label: 'Overview' },
      { to: '/#how-it-works', label: 'How rPPG works' },
      { to: '/#features', label: 'Features' },
      { to: '/#pricing', label: 'Pricing' },
    ],
  },
  {
    title: 'Solutions',
    links: [
      { to: '/#personal', label: 'Personal' },
      { to: '/#professional', label: 'Professional' },
      { to: '/#research', label: 'Research' },
      { to: '/#enterprise', label: 'Enterprise' },
    ],
  },
  {
    title: 'Trust',
    links: [
      { to: '/legal/privacy', label: 'Privacy policy' },
      { to: '/legal/terms', label: 'Terms of service' },
      { to: '/legal/disclaimer', label: 'Medical disclaimer' },
      { to: '/#contact', label: 'Contact' },
    ],
  },
]

function MarketingFooter() {
  return (
    <footer className="border-t border-line bg-canvas">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-[1.4fr_repeat(3,1fr)]">
          <div className="space-y-4">
            <Logo />
            <p className="max-w-xs text-sm text-muted">Contactless Physiological Intelligence.</p>
          </div>
          {FOOTER_LINKS.map((group) => (
            <div key={group.title}>
              <h2 className="text-sm font-semibold text-ink">{group.title}</h2>
              <ul className="mt-3 space-y-2">
                {group.links.map((link) => (
                  <li key={link.to}>
                    <NavLink to={link.to} className="text-sm text-muted transition-colors hover:text-ink">
                      {link.label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-12 space-y-3 border-t border-line pt-6 text-xs leading-relaxed text-muted">
          <p>{DISCLAIMER_TEXT}</p>
          <p>© {new Date().getFullYear()} BioVascular Pulse AI. All rights reserved.</p>
        </div>
      </div>
    </footer>
  )
}

export function MarketingLayout() {
  useScrollToHash()
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className={cn(
          'sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50',
          'focus:rounded-lg focus:bg-cyan focus:px-3 focus:py-2 focus:text-canvas',
        )}
      >
        Skip to content
      </a>
      <MarketingHeader />
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <MarketingFooter />
    </div>
  )
}
