import { Menu, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'

import { Logo } from '@/components/brand/Logo'
import { buttonClasses } from '@/components/ui/Button'
import { useT } from '@/i18n'
import { commonMessages } from '@/i18n/common'
import { useAuth } from '@/lib/auth'
import { cn } from '@/lib/cn'

import { LanguageSelect } from './LanguageSelect'

const NAV = [
  { to: '/#how-it-works', key: 'marketing.howItWorks' },
  { to: '/#technology', key: 'marketing.technology' },
  { to: '/#solutions', key: 'marketing.solutions' },
  { to: '/#pricing', key: 'marketing.pricing' },
  { to: '/#faq', key: 'marketing.faq' },
] as const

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
  const t = useT(commonMessages)
  const location = useLocation()
  // The menu belongs to the location it was opened on, so any navigation closes it.
  const [openedAt, setOpenedAt] = useState<string | null>(null)
  const open = openedAt === location.key

  return (
    <header className="glass sticky top-0 z-40 border-x-0 border-t-0">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link to="/" aria-label={t('brand.home')} className="rounded-lg">
          <Logo />
        </Link>
        <nav aria-label={t('marketing.mainNav')} className="hidden items-center gap-1 lg:flex">
          {NAV.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="rounded-lg px-3 py-2 text-sm text-muted transition-colors hover:text-ink"
            >
              {t(item.key)}
            </Link>
          ))}
        </nav>
        <div className="hidden items-center gap-2 lg:flex">
          <LanguageSelect />
          {status === 'authenticated' ? (
            <Link to="/app" className={buttonClasses('primary', 'sm')}>
              {t('marketing.openDashboard')}
            </Link>
          ) : (
            <>
              <Link to="/login" className={buttonClasses('ghost', 'sm')}>
                {t('marketing.signIn')}
              </Link>
              <Link to="/register" className={buttonClasses('primary', 'sm')}>
                {t('marketing.startFreeAnalysis')}
              </Link>
            </>
          )}
        </div>
        <button
          type="button"
          className="rounded-lg p-2 text-muted hover:bg-raised hover:text-ink lg:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? t('marketing.closeMenu') : t('marketing.openMenu')}
          onClick={() => setOpenedAt(open ? null : location.key)}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>
      {open && (
        <nav id="mobile-nav" aria-label={t('marketing.mobileNav')} className="border-t border-line px-4 pt-2 pb-4 lg:hidden">
          <ul className="space-y-1">
            {NAV.map((item) => (
              <li key={item.to}>
                <Link to={item.to} className="block rounded-lg px-3 py-2.5 text-muted hover:bg-raised hover:text-ink">
                  {t(item.key)}
                </Link>
              </li>
            ))}
          </ul>
          <LanguageSelect className="mt-3 w-full [&_select]:w-full" />
          <div className="mt-3 grid grid-cols-2 gap-2">
            {status === 'authenticated' ? (
              <Link to="/app" className={buttonClasses('primary', 'md', 'col-span-2')}>
                {t('marketing.openDashboard')}
              </Link>
            ) : (
              <>
                <Link to="/login" className={buttonClasses('secondary', 'md')}>
                  {t('marketing.signIn')}
                </Link>
                <Link to="/register" className={buttonClasses('primary', 'md')}>
                  {t('marketing.startFree')}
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
    title: 'footer.product',
    links: [
      { to: '/#product', label: 'footer.overview' },
      { to: '/#how-it-works', label: 'footer.howRppgWorks' },
      { to: '/#features', label: 'footer.features' },
      { to: '/#pricing', label: 'footer.pricing' },
    ],
  },
  {
    title: 'footer.solutions',
    links: [
      { to: '/#personal', label: 'footer.personal' },
      { to: '/#professional', label: 'footer.professional' },
      { to: '/#research', label: 'footer.research' },
      { to: '/#enterprise', label: 'footer.enterprise' },
    ],
  },
  {
    title: 'footer.trust',
    links: [
      { to: '/legal/privacy', label: 'footer.privacy' },
      { to: '/legal/terms', label: 'footer.terms' },
      { to: '/legal/disclaimer', label: 'footer.medicalDisclaimer' },
      { to: '/#contact', label: 'footer.contact' },
    ],
  },
] as const

function MarketingFooter() {
  const t = useT(commonMessages)
  return (
    <footer className="border-t border-line bg-canvas">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-[1.4fr_repeat(3,1fr)]">
          <div className="space-y-4">
            <Logo />
            <p className="max-w-xs text-sm text-muted">{t('brand.tagline')}</p>
          </div>
          {FOOTER_LINKS.map((group) => (
            <div key={group.title}>
              <h2 className="text-sm font-semibold text-ink">{t(group.title)}</h2>
              <ul className="mt-3 space-y-2">
                {group.links.map((link) => (
                  <li key={link.to}>
                    <NavLink to={link.to} className="text-sm text-muted transition-colors hover:text-ink">
                      {t(link.label)}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-12 space-y-3 border-t border-line pt-6 text-xs leading-relaxed text-muted">
          <p>{t('disclaimer.text')}</p>
          <p>{t('footer.rights', { year: new Date().getFullYear() })}</p>
        </div>
      </div>
    </footer>
  )
}

export function MarketingLayout() {
  useScrollToHash()
  const t = useT(commonMessages)
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className={cn(
          'sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50',
          'focus:rounded-lg focus:bg-cyan focus:px-3 focus:py-2 focus:text-canvas',
        )}
      >
        {t('marketing.skipToContent')}
      </a>
      <MarketingHeader />
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <MarketingFooter />
    </div>
  )
}
