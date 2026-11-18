import {
  Activity,
  Building2,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react'
import { useState, type ComponentType } from 'react'
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router'

import { Logo } from '@/components/brand/Logo'
import { Badge } from '@/components/ui/Badge'
import { PageLoader } from '@/components/ui/Spinner'
import { useT, type MessageKey } from '@/i18n'
import { commonMessages } from '@/i18n/common'
import { translate } from '@/i18n/core'
import { useAuth } from '@/lib/auth'
import { cn } from '@/lib/cn'
import type { Environment, User } from '@/types/api'

import { EmailVerificationBanner } from './EmailVerificationBanner'
import { LanguageSelect } from './LanguageSelect'

/** Name of a workspace environment in the current interface language. */
export function environmentLabel(env: Environment): string {
  return translate(commonMessages, `environment.${env}`)
}

type CommonKey = MessageKey<(typeof commonMessages)['en']>

interface NavItem {
  to: string
  label: CommonKey
  icon: ComponentType<{ className?: string }>
  end?: boolean
  preview?: boolean
}

interface PlannedItem {
  label: CommonKey
  icon: ComponentType<{ className?: string }>
}

function navigationFor(user: User): { items: NavItem[]; planned: PlannedItem[] } {
  const items: NavItem[] = [
    { to: '/app', label: 'appNav.dashboard', icon: LayoutDashboard, end: true },
    { to: '/app/analysis', label: 'appNav.analysis', icon: Activity, preview: true },
  ]
  if (user.environments.includes('PROFESSIONAL'))
    items.push({ to: '/app/participants', label: 'appNav.participants', icon: Users })
  if (user.environments.includes('RESEARCH')) {
    items.push({ to: '/app/research', label: 'appNav.research', icon: FlaskConical, preview: true })
  }
  if (user.memberships.length > 0) items.push({ to: '/app/organization', label: 'appNav.organization', icon: Building2 })
  if (user.environments.includes('ADMIN')) items.push({ to: '/app/admin', label: 'appNav.admin', icon: ShieldAlert })
  items.push({ to: '/app/settings', label: 'appNav.settings', icon: Settings })

  // Modules on the roadmap are listed but not navigable, so nothing pretends to work.
  const planned: PlannedItem[] = []
  return { items, planned }
}

function Sidebar({ user, onNavigate }: { user: User; onNavigate?: () => void }) {
  const { logout } = useAuth()
  const t = useT(commonMessages)
  const navigate = useNavigate()
  const { items, planned } = navigationFor(user)
  const environments = user.environments.filter((e) => e !== 'PERSONAL')

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center px-5">
        <Link to="/app" onClick={onNavigate} className="rounded-lg" aria-label={t('appNav.dashboard')}>
          <Logo />
        </Link>
      </div>
      <div className="px-5 pb-4">
        <div className="flex flex-wrap gap-1.5">
          <Badge tone="cyan">{t('environment.PERSONAL')}</Badge>
          {environments.map((env) => (
            <Badge key={env} tone="cyan">
              {t(`environment.${env}`)}
            </Badge>
          ))}
        </div>
      </div>
      <nav aria-label={t('appNav.application')} className="flex-1 space-y-6 overflow-y-auto px-3">
        <ul className="space-y-1">
          {items.map(({ to, label, icon: Icon, end, preview }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end}
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                    isActive ? 'bg-cyan/10 text-cyan' : 'text-muted hover:bg-raised hover:text-ink',
                  )
                }
              >
                <Icon className="h-4 w-4" />
                <span className="flex-1">{t(label)}</span>
                {preview && (
                  <span className="rounded-full border border-cyan/40 px-1.5 text-[0.65rem] tracking-wide text-cyan uppercase">
                    {t('appNav.preview')}
                  </span>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
        {planned.length > 0 && (
          <div>
            <p className="px-3 text-xs font-semibold tracking-wider text-muted uppercase">{t('appNav.inDevelopment')}</p>
            <ul className="mt-2 space-y-1" aria-label={t('appNav.inDevelopmentLabel')}>
              {planned.map(({ label, icon: Icon }) => (
                <li
                  key={label}
                  aria-disabled="true"
                  className="flex cursor-default items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted/80"
                >
                  <Icon className="h-4 w-4 opacity-70" />
                  <span className="flex-1">{t(label)}</span>
                  <span className="rounded-full border border-line-strong px-1.5 text-[0.65rem] tracking-wide uppercase">
                    {t('appNav.soon')}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </nav>
      <div className="px-5 pb-2">
        <LanguageSelect className="w-full [&_select]:w-full" />
      </div>
      <div className="border-t border-line p-3">
        <div className="flex items-center gap-3 rounded-xl px-2 py-2">
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-raised text-sm font-semibold text-cyan"
            aria-hidden="true"
          >
            {user.full_name.trim().charAt(0).toUpperCase() || '?'}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-ink">{user.full_name}</span>
            <span className="block truncate text-xs text-muted">{user.email}</span>
          </span>
          <button
            type="button"
            onClick={async () => {
              await logout()
              navigate('/login', { replace: true })
            }}
            className="rounded-lg p-2 text-muted hover:bg-raised hover:text-ink"
            aria-label={t('appNav.signOut')}
            title={t('appNav.signOut')}
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )
}

export function AppShell() {
  const { status, user } = useAuth()
  const t = useT(commonMessages)
  const location = useLocation()
  // The drawer belongs to the location it was opened on, so navigation closes it.
  const [drawerOpenedAt, setDrawerOpenedAt] = useState<string | null>(null)
  const drawerOpen = drawerOpenedAt === location.key
  const setDrawerOpen = (open: boolean) => setDrawerOpenedAt(open ? location.key : null)

  if (status === 'loading') return <PageLoader label={t('appNav.restoring')} />
  if (status === 'anonymous' || !user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] print:block">
      {/* The column spans the full page height; only its content is sticky. */}
      <aside className="hidden border-e border-line bg-surface lg:block print:hidden">
        <div className="sticky top-0 h-dvh">
          <Sidebar user={user} />
        </div>
      </aside>

      <div className="glass sticky top-0 z-30 flex h-14 items-center justify-between border-x-0 border-t-0 px-4 lg:hidden print:hidden">
        <Link to="/app" className="rounded-lg" aria-label={t('appNav.dashboard')}>
          <Logo />
        </Link>
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="rounded-lg p-2 text-muted hover:bg-raised hover:text-ink"
          aria-label={t('appNav.openNavigation')}
          aria-expanded={drawerOpen}
        >
          <Menu className="h-5 w-5" />
        </button>
      </div>
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label={t('appNav.navigation')}>
          <div className="absolute inset-0 bg-canvas/80" onClick={() => setDrawerOpen(false)} aria-hidden="true" />
          <div className="absolute inset-y-0 start-0 w-72 max-w-[85vw] border-e border-line bg-surface">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="absolute end-3 top-4 rounded-lg p-1.5 text-muted hover:bg-raised hover:text-ink"
              aria-label={t('appNav.closeNavigation')}
            >
              <X className="h-5 w-5" />
            </button>
            <Sidebar user={user} onNavigate={() => setDrawerOpen(false)} />
          </div>
        </div>
      )}

      <main id="main" className="min-w-0 px-4 py-6 sm:px-6 lg:px-10 lg:py-8 print:p-0">
        <div className="mx-auto max-w-6xl space-y-6">
          {!user.email_verified && (
            <div className="print:hidden">
              <EmailVerificationBanner />
            </div>
          )}
          <Outlet />
        </div>
      </main>
    </div>
  )
}
