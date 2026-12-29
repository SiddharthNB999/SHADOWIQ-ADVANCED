import {
  Activity,
  AlertCircle,
  BarChart3,
  Bot,
  CalendarClock,
  ChevronDown,
  ClipboardList,
  Database,
  History,
  LayoutDashboard,
  Menu,
  Moon,
  Sun,
  TrendingUp,
  UserCheck,
  WifiOff,
  X,
} from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { cn } from '../../lib/utils'
import { useAppStore } from '../../store/useAppStore'
import type { AppRoute } from '../../types/domain'
import { Badge } from '../ui/Primitives'

interface NavItem {
  id: AppRoute
  label: string
  shortLabel: string
  icon: typeof LayoutDashboard
  group: 'primary' | 'intelligence' | 'system'
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'command', label: 'Command Center', shortLabel: 'Command', icon: LayoutDashboard, group: 'primary' },
  { id: 'exams', label: 'Examination Engine', shortLabel: 'Exams', icon: ClipboardList, group: 'primary' },
  { id: 'lab', label: 'Statistical Lab', shortLabel: 'Lab', icon: BarChart3, group: 'primary' },
  { id: 'mistakes', label: 'Mistake Intelligence', shortLabel: 'Mistakes', icon: AlertCircle, group: 'primary' },
  { id: 'forecast', label: 'Progress Forecast', shortLabel: 'Forecast', icon: TrendingUp, group: 'intelligence' },
  { id: 'planner', label: 'Study Planner', shortLabel: 'Planner', icon: CalendarClock, group: 'intelligence' },
  { id: 'coach', label: 'AI Coach', shortLabel: 'AI Coach', icon: Bot, group: 'intelligence' },
  { id: 'history', label: 'History', shortLabel: 'History', icon: History, group: 'system' },
  { id: 'profiles', label: 'Profiles & Subjects', shortLabel: 'Profiles', icon: UserCheck, group: 'system' },
  { id: 'data', label: 'Data & Settings', shortLabel: 'Data', icon: Database, group: 'system' },
]

const MOBILE_PRIMARY_IDS: AppRoute[] = ['command', 'exams', 'lab', 'mistakes']

export function AppShell({ children }: { children: ReactNode }) {
  const route = useAppStore((s) => s.route)
  const setRoute = useAppStore((s) => s.setRoute)
  const profiles = useAppStore((s) => s.profiles)
  const activeProfileId = useAppStore((s) => s.activeProfileId)
  const switchProfile = useAppStore((s) => s.switchProfile)
  const preferences = useAppStore((s) => s.preferences)
  const setTheme = useAppStore((s) => s.setTheme)
  const isOnline = useAppStore((s) => s.isOnline)
  const toasts = useAppStore((s) => s.toasts)
  const dismissToast = useAppStore((s) => s.dismissToast)

  const [moreOpen, setMoreOpen] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)

  const activeProfile = profiles.find((p) => p.id === activeProfileId)
  const currentNav = NAV_ITEMS.find((n) => n.id === route) ?? NAV_ITEMS[0]
  const isMoreRouteActive = !MOBILE_PRIMARY_IDS.includes(route)

  const handleNavigate = (id: AppRoute) => {
    setRoute(id)
    setMoreOpen(false)
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
  }

  const toggleTheme = () => {
    const next = preferences?.theme === 'light' ? 'dark' : 'light'
    void setTheme(next)
  }

  return (
    <div className="min-h-dvh w-full bg-canvas text-ink flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside
        aria-label="Primary navigation"
        className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-border-subtle bg-surface lg:sticky lg:top-0 lg:h-dvh"
      >
        <div className="px-4 py-4 border-b border-border-subtle flex items-center gap-3">
          <img
            src="/favicon.svg"
            alt="SHADOW IQ"
            className="h-9 w-9 rounded-xl shrink-0"
          />
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight text-ink leading-none">
              SHADOW <span className="text-accent-cyan">IQ</span>
            </div>
            <div className="text-[10px] text-ink-dim mt-1 truncate">
              Performance Intelligence
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
          {(['primary', 'intelligence', 'system'] as const).map((group) => {
            const label =
              group === 'primary' ? 'Core Modules' : group === 'intelligence' ? 'Intelligence' : 'Workspace'
            const items = NAV_ITEMS.filter((i) => i.group === group)
            return (
              <div key={group}>
                <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-dim">
                  {label}
                </div>
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const Icon = item.icon
                    const active = route === item.id
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNavigate(item.id)}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors text-left',
                          active
                            ? 'bg-cyan-500/12 text-cyan-600 dark:text-cyan-300 border border-cyan-500/20'
                            : 'text-ink-muted hover:text-ink hover:bg-surface-elevated border border-transparent',
                        )}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </nav>

        <div className="p-3 border-t border-border-subtle space-y-2">
          <div className="flex items-center justify-between px-2 py-1 text-[11px] text-ink-dim">
            <span className="inline-flex items-center gap-1.5">
              <Activity className={cn('h-3.5 w-3.5', isOnline ? 'text-emerald-400' : 'text-amber-400')} />
              {isOnline ? 'Local Ready' : 'Offline Mode'}
            </span>
            <span className="font-mono text-[10px]">IndexedDB v1</span>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 border-b border-border-subtle bg-surface/90 backdrop-blur-md safe-pt">
          <div className="px-3.5 sm:px-6 h-14 flex items-center justify-between gap-2 max-w-7xl mx-auto w-full">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="/favicon.svg"
                alt="SHADOW IQ"
                className="h-7 w-7 rounded-lg shrink-0 lg:hidden"
              />
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-semibold text-ink truncate leading-tight">
                  {currentNav.label}
                </h1>
              </div>
              {activeProfile?.isDemo ? (
                <Badge tone="amber" className="hidden sm:inline-flex">
                  DEMO DATA
                </Badge>
              ) : null}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {!isOnline ? (
                <Badge tone="amber" className="gap-1">
                  <WifiOff className="h-3 w-3" />
                  <span>Offline</span>
                </Badge>
              ) : null}

              {/* Profile Switcher */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((v) => !v)}
                  aria-label="Switch examination profile"
                  aria-expanded={profileMenuOpen}
                  className="inline-flex items-center gap-1.5 min-h-[36px] max-w-[148px] sm:max-w-[220px] rounded-xl border border-border-subtle bg-surface-elevated px-2.5 py-1 text-xs font-medium text-ink hover:border-border-strong transition-colors"
                >
                  <span className="truncate">{activeProfile?.name ?? 'Profile'}</span>
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-ink-dim" />
                </button>
                {profileMenuOpen ? (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setProfileMenuOpen(false)}
                    />
                    <div className="absolute right-0 mt-1.5 w-64 z-50 rounded-2xl border border-border-strong bg-surface shadow-2xl p-1.5">
                      <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-dim">
                        Switch Workspace
                      </div>
                      {profiles.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            void switchProfile(p.id)
                            setProfileMenuOpen(false)
                          }}
                          className={cn(
                            'w-full text-left px-2.5 py-2 rounded-xl text-xs flex items-center justify-between gap-2 transition-colors',
                            p.id === activeProfileId
                              ? 'bg-cyan-500/12 text-cyan-600 dark:text-cyan-300 font-medium'
                              : 'text-ink hover:bg-surface-elevated',
                          )}
                        >
                          <span className="truncate">{p.name}</span>
                          {p.isDemo ? <Badge tone="amber">DEMO</Badge> : null}
                        </button>
                      ))}
                      <div className="border-t border-border-subtle mt-1 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setProfileMenuOpen(false)
                            handleNavigate('profiles')
                          }}
                          className="w-full text-left px-2.5 py-2 rounded-xl text-xs text-accent-cyan hover:bg-surface-elevated font-medium"
                        >
                          Manage Profiles & Subjects →
                        </button>
                      </div>
                    </div>
                  </>
                ) : null}
              </div>

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={`Switch to ${preferences?.theme === 'light' ? 'dark' : 'light'} theme`}
                className="h-9 w-9 rounded-xl border border-border-subtle bg-surface-elevated flex items-center justify-center text-ink-muted hover:text-ink hover:border-border-strong transition-colors"
              >
                {preferences?.theme === 'light' ? (
                  <Moon className="h-4 w-4" />
                ) : (
                  <Sun className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {activeProfile?.isDemo ? (
            <div className="bg-amber-500/12 border-t border-amber-500/20 px-3.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-200 flex items-center justify-between gap-2">
              <span className="truncate">
                <strong>DEMO Environment:</strong> Illustrative sample records — isolated from your real profiles.
              </span>
              <button
                type="button"
                onClick={() => {
                  const realProfile = profiles.find((p) => !p.isDemo)
                  if (realProfile) {
                    void switchProfile(realProfile.id)
                  } else {
                    handleNavigate('profiles')
                  }
                }}
                className="underline shrink-0 font-medium hover:opacity-80"
              >
                Exit
              </button>
            </div>
          ) : null}
        </header>

        {/* Main View */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-3.5 sm:px-6 pt-4 pb-24 lg:pb-8 min-w-0">
          <div className="siq-animate-in">{children}</div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-border-subtle bg-surface/95 backdrop-blur-md safe-pb"
      >
        <div className="grid grid-cols-5 h-16 max-w-lg mx-auto">
          {MOBILE_PRIMARY_IDS.map((id) => {
            const item = NAV_ITEMS.find((n) => n.id === id)!
            const Icon = item.icon
            const active = route === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleNavigate(id)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors min-h-[48px]',
                  active ? 'text-cyan-600 dark:text-cyan-300' : 'text-ink-dim hover:text-ink',
                )}
              >
                <Icon className="h-5 w-5" />
                <span>{item.shortLabel}</span>
              </button>
            )
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="Open more modules"
            aria-expanded={moreOpen}
            className={cn(
              'flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors min-h-[48px]',
              isMoreRouteActive ? 'text-cyan-600 dark:text-cyan-300' : 'text-ink-dim hover:text-ink',
            )}
          >
            <Menu className="h-5 w-5" />
            <span>More</span>
          </button>
        </div>
      </nav>

      {/* Mobile More Drawer */}
      {moreOpen ? (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end bg-black/65 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="All Modules"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMoreOpen(false)
          }}
        >
          <div className="w-full rounded-t-3xl border-t border-border-strong bg-surface p-4 pb-6 safe-pb siq-animate-in">
            <div className="flex items-center justify-between mb-3 px-1">
              <div>
                <div className="text-sm font-semibold text-ink">All SHADOW IQ Modules</div>
                <div className="text-[11px] text-ink-dim">Know Your Performance. Master Your Progress.</div>
              </div>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close menu"
                className="h-9 w-9 rounded-xl bg-surface-elevated flex items-center justify-center text-ink-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {NAV_ITEMS.filter((n) => !MOBILE_PRIMARY_IDS.includes(n.id)).map((item) => {
                const Icon = item.icon
                const active = route === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={cn(
                      'flex items-center gap-2.5 px-3 py-3.5 rounded-2xl border text-left text-xs font-medium transition-colors',
                      active
                        ? 'border-cyan-500/35 bg-cyan-500/12 text-cyan-600 dark:text-cyan-300'
                        : 'border-border-subtle bg-surface-elevated text-ink',
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      ) : null}

      {/* Toast Stack */}
      <div
        aria-live="polite"
        className="fixed bottom-20 lg:bottom-5 right-3.5 left-3.5 sm:left-auto sm:w-88 z-50 flex flex-col gap-2 pointer-events-none"
      >
        {toasts.map((t) => {
          const styles: Record<string, string> = {
            success: 'border-emerald-500/35 bg-surface text-emerald-600 dark:text-emerald-300',
            error: 'border-rose-500/35 bg-surface text-rose-600 dark:text-rose-300',
            warning: 'border-amber-500/35 bg-surface text-amber-600 dark:text-amber-300',
            info: 'border-cyan-500/35 bg-surface text-cyan-600 dark:text-cyan-300',
          }
          return (
            <div
              key={t.id}
              className={cn(
                'pointer-events-auto rounded-xl border shadow-xl px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs font-medium siq-animate-in',
                styles[t.tone],
              )}
            >
              <span className="text-ink">{t.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="Dismiss notification"
                className="text-ink-dim hover:text-ink shrink-0"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
