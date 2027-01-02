import { useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  Activity,
  Bookmark,
  FileDown,
  GitCompare,
  History,
  LayoutDashboard,
  Laptop,
  Menu,
  Moon,
  PlusCircle,
  Settings,
  Sun,
  Wifi,
  WifiOff,
  X,
  FlaskConical,
} from 'lucide-react'
import type { RouteName } from '../../hooks/useHashRoute'
import { PUBLIC_DEMO, type ThemeMode } from '../../lib/storage'
import type { Experiment } from '../../types/api'
import { Badge } from '../ui/Badge'

const NAV_ITEMS: ReadonlyArray<{
  name: RouteName
  label: string
  shortcut: string
  icon: typeof LayoutDashboard
}> = [
  { name: 'overview', label: 'Overview', shortcut: '1', icon: LayoutDashboard },
  { name: 'builder', label: 'Experiment Builder', shortcut: '2', icon: PlusCircle },
  { name: 'live', label: 'Live Monitor', shortcut: '3', icon: Activity },
  { name: 'profiles', label: 'Saved Profiles', shortcut: '4', icon: Bookmark },
  { name: 'history', label: 'History', shortcut: '5', icon: History },
  { name: 'compare', label: 'Phase Comparison', shortcut: '6', icon: GitCompare },
  { name: 'reports', label: 'Report Export', shortcut: '7', icon: FileDown },
  { name: 'settings', label: 'Settings & Help', shortcut: '8', icon: Settings },
  { name: 'laptop', label: PUBLIC_DEMO ? 'Connect Laptop' : 'Laptop Monitor', shortcut: '9', icon: Laptop },
]

interface AppShellProps {
  route: RouteName
  onNavigate: (name: RouteName, options?: { id?: number }) => void
  theme: ThemeMode
  onToggleTheme: () => void
  apiBaseUrl: string
  backendStatus: 'connected' | 'offline' | 'demo'
  activeExperiment: Experiment | null
  children: ReactNode
}

export function AppShell({
  route,
  onNavigate,
  theme,
  onToggleTheme,
  apiBaseUrl,
  backendStatus,
  activeExperiment,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false)

  const currentNav = NAV_ITEMS.find((i) => i.name === route) ?? NAV_ITEMS[0]

  const renderNav = (closeOnClick = false) => (
    <nav className="flex flex-col gap-1 px-3 py-4" aria-label="Primary navigation">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon
        const active = route === item.name
        return (
          <button
            key={item.name}
            type="button"
            onClick={() => {
              onNavigate(item.name)
              if (closeOnClick) setMobileOpen(false)
            }}
            aria-current={active ? 'page' : undefined}
            className={`group relative flex items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
              active
                ? 'text-[var(--text-primary)] bg-[var(--accent-cyan-soft)] border border-[var(--accent-cyan-border)]'
                : 'text-[var(--text-secondary)] border border-transparent hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  active ? 'text-[var(--accent-cyan)]' : 'text-[var(--text-muted)] group-hover:text-[var(--text-secondary)]'
                }`}
              />
              <span className="truncate">{item.label}</span>
            </span>
            <kbd className="hidden xl:inline-flex h-5 items-center rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1.5 text-[10px] font-mono text-[var(--text-muted)]">
              Alt+{item.shortcut}
            </kbd>
          </button>
        )
      })}
    </nav>
  )

  return (
    <div className="min-h-screen flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-canvas-elev)]/95 backdrop-blur-sm sticky top-0 h-screen">
        <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-5 h-16">
          <img src={`${import.meta.env.BASE_URL}netchaos-logo.svg`} alt="" width={40} height={40} className="h-10 w-10 shrink-0 rounded-xl" />
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight text-[var(--text-primary)]">
              NetChaos
            </div>
            <div className="text-[10px] uppercase tracking-widest text-[var(--text-muted)]">
              Chaos Lab UI
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">{renderNav(false)}</div>

        <div className="border-t border-[var(--border-subtle)] p-4 space-y-2.5">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
            <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[var(--text-secondary)]">
              <span>Simulation API</span>
              {backendStatus === 'connected' ? (
                <Badge tone="teal" dot pulse>
                  Live
                </Badge>
              ) : backendStatus === 'demo' ? (
                <Badge tone="amber" dot>
                  Demo
                </Badge>
              ) : (
                <Badge tone="rose" dot>
                  Offline
                </Badge>
              )}
            </div>
            <div className="mt-1.5 truncate font-mono text-[10px] text-[var(--text-muted)]" title={PUBLIC_DEMO ? 'Public read-only demo' : apiBaseUrl}>
              {PUBLIC_DEMO ? 'Public demo · no API' : apiBaseUrl}
            </div>
          </div>
          <div className="text-[10px] leading-relaxed text-[var(--text-muted)] px-1">
            Rootless UDP echo simulation only. Live TUN/NFQUEUE runs stay isolated in CLI labs.
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 lg:hidden bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          >
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className="flex h-full w-72 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 h-16">
                <div className="flex items-center gap-2">
                  <img src={`${import.meta.env.BASE_URL}netchaos-logo.svg`} alt="" width={36} height={36} className="h-9 w-9 rounded-xl" />
                  <span className="text-sm font-bold text-[var(--text-primary)]">NetChaos</span>
                </div>
                <button
                  type="button"
                  aria-label="Close navigation menu"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">{renderNav(true)}</div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Sticky Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/85 px-4 sm:px-6 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <img src={`${import.meta.env.BASE_URL}netchaos-logo.svg`} alt="NetChaos" width={30} height={30} className="h-[30px] w-[30px] shrink-0 rounded-lg lg:hidden" />
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold tracking-tight text-[var(--text-primary)]">
                {currentNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeExperiment && (
              <button
                type="button"
                onClick={() => onNavigate('live', { id: activeExperiment.id })}
                className="hidden sm:inline-flex items-center gap-2 rounded-full border border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)] px-3 py-1 text-[11px] font-medium text-[var(--accent-cyan)] hover:brightness-110 cursor-pointer"
              >
                <span className="relative flex h-2 w-2">
                  {activeExperiment.status === 'running' && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-75" />
                  )}
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-current" />
                </span>
                <span>
                  #{activeExperiment.id} {activeExperiment.status}
                </span>
              </button>
            )}

            <Badge tone={backendStatus === 'demo' ? 'amber' : 'cyan'} className="hidden md:inline-flex">
              <FlaskConical className="h-3 w-3" />
              {backendStatus === 'demo' ? 'DEMO FIXTURES' : 'SIMULATION MODE'}
            </Badge>

            <span
              className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px] text-[var(--text-secondary)]"
              title={backendStatus === 'connected' ? `Connected to ${apiBaseUrl}` : backendStatus === 'demo' ? 'Using offline fixture records' : 'Local backend unreachable'}
            >
              {backendStatus === 'connected' ? (
                <Wifi className="h-3.5 w-3.5 text-[var(--accent-teal)]" />
              ) : (
                <WifiOff className={`h-3.5 w-3.5 ${backendStatus === 'demo' ? 'text-[var(--accent-amber)]' : 'text-[var(--accent-rose)]'}`} />
              )}
              <span className="hidden xl:inline">
                {backendStatus === 'connected' ? 'Loopback' : backendStatus === 'demo' ? 'Offline Demo' : 'Offline'}
              </span>
            </span>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Unmistakable Demo Fixtures Banner */}
        {backendStatus === 'demo' && (
          <div className="nc-demo-stripe flex flex-wrap items-center justify-between gap-2 border-b border-[var(--accent-amber-border)] px-4 sm:px-6 py-2 text-xs">
            <span className="font-medium text-[var(--accent-amber)]">
              Offline Demo Mode — showing captured sample fixtures from{' '}
              <code className="font-mono">docs/examples/</code>, not live measurements.
            </span>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="underline font-semibold text-[var(--text-primary)] hover:text-[var(--accent-cyan)] cursor-pointer"
            >
              {PUBLIC_DEMO ? 'About this demo' : 'Switch to live API'}
            </button>
          </div>
        )}

        {/* Main Page Content */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={route}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  )
}
