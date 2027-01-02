import { useCallback, useEffect, useMemo, useState } from 'react'
import { MotionConfig } from 'motion/react'
import { AppShell } from './components/layout/AppShell'
import { ErrorBanner } from './components/ui/ErrorBanner'
import { ToastContainer } from './components/ui/ToastContainer'
import { useHashRoute, type RouteName } from './hooks/useHashRoute'
import { useSettings } from './hooks/useSettings'
import { useTheme } from './hooks/useTheme'
import { useToast } from './hooks/useToast'
import { ApiError, describeApiError, NetChaosClient } from './lib/api'
import { DEFAULT_CONFIG } from './lib/config'
import { PUBLIC_DEMO } from './lib/storage'
import { DEMO_EXPERIMENTS, DEMO_PROFILES } from './lib/fixtures'
import { BuilderPage } from './pages/BuilderPage'
import { ComparePage } from './pages/ComparePage'
import { HistoryPage } from './pages/HistoryPage'
import { LiveMonitorPage } from './pages/LiveMonitorPage'
import { LaptopMonitorPage } from './pages/LaptopMonitorPage'
import { OverviewPage } from './pages/OverviewPage'
import { ProfilesPage } from './pages/ProfilesPage'
import { ReportsPage } from './pages/ReportsPage'
import { SettingsHelpPage } from './pages/SettingsHelpPage'
import type { Config, ControlAction, Experiment, ProfilesMap } from './types/api'

const PAGE_LIMIT = 25

export function App() {
  const { theme, toggleTheme } = useTheme()
  const { settings, updateSettings } = useSettings()
  const { route, navigate } = useHashRoute()
  const { toasts, push: pushToast, dismiss: dismissToast } = useToast()

  const client = useMemo(() => new NetChaosClient(settings.apiBaseUrl), [settings.apiBaseUrl])

  const [experiments, setExperiments] = useState<Experiment[]>([])
  const [profiles, setProfiles] = useState<ProfilesMap>({})
  const [offset, setOffset] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [backendStatus, setBackendStatus] = useState<'connected' | 'offline' | 'demo'>(
    settings.demoMode ? 'demo' : 'offline',
  )
  const [globalError, setGlobalError] = useState<string | null>(null)
  const [builderConfig, setBuilderConfig] = useState<Config>(DEFAULT_CONFIG)
  const [busy, setBusy] = useState(false)

  const loadData = useCallback(
    async (pageOffset = offset) => {
      if (settings.demoMode) {
        setExperiments(DEMO_EXPERIMENTS)
        setProfiles(DEMO_PROFILES)
        setHasMore(false)
        setBackendStatus('demo')
        setGlobalError(null)
        return
      }
      try {
        const [exps, profs] = await Promise.all([
          client.listExperiments(PAGE_LIMIT, pageOffset),
          client.listProfiles(100, 0),
        ])
        setExperiments(exps)
        setHasMore(exps.length === PAGE_LIMIT)
        setProfiles(profs)
        setBackendStatus('connected')
        setGlobalError(null)
      } catch (err) {
        setBackendStatus('offline')
        setGlobalError(describeApiError(err))
      }
    },
    [client, offset, settings.demoMode],
  )

  useEffect(() => {
    void loadData(offset)
  }, [loadData, offset])

  // Keyboard shortcuts Alt+1..9 for rapid view navigation
  useEffect(() => {
    const order: RouteName[] = [
      'overview',
      'builder',
      'live',
      'profiles',
      'history',
      'compare',
      'reports',
      'settings',
      'laptop',
    ]
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
      const idx = Number(e.key) - 1
      if (idx >= 0 && idx < order.length) {
        e.preventDefault()
        navigate(order[idx])
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [navigate])

  const upsertExperiment = useCallback((updated: Experiment) => {
    setExperiments((prev) => {
      const idx = prev.findIndex((e) => e.id === updated.id)
      if (idx === -1) return [updated, ...prev]
      const copy = [...prev]
      copy[idx] = updated
      return copy
    })
  }, [])

  const activeExperiment = useMemo(
    () => experiments.find((e) => e.status === 'running' || e.status === 'paused') ?? null,
    [experiments],
  )

  /**
   * Follows HANDOFF.md creation sequence:
   * 1) POST /experiments -> 2) Navigate to Live Monitor (opens WS /ws/{id}) -> 3) POST /start
   */
  const handleCreateExperiment = async (config: Config, startImmediately: boolean) => {
    if (settings.demoMode) {
      pushToast('warning', 'Demo mode is read-only', PUBLIC_DEMO ? 'Run NetChaos locally to launch live simulations.' : 'Disable Demo Mode in Settings to run live simulations.')
      return
    }
    setBusy(true)
    try {
      const created = await client.createExperiment(config)
      upsertExperiment(created)
      if (startImmediately) {
        try {
          const started = await client.controlExperiment(created.id, 'start')
          upsertExperiment(started)
          pushToast('success', `Experiment #${created.id} started`, 'Streaming cumulative telemetry over WebSocket.')
        } catch (err) {
          if (err instanceof ApiError && err.status === 409) {
            await loadData(0)
            pushToast('warning', 'Engine busy (409)', `Experiment #${created.id} was queued in created state. History refreshed.`)
          } else {
            pushToast('error', `Created #${created.id}, but start failed`, describeApiError(err))
          }
        }
      } else {
        pushToast('success', `Experiment #${created.id} created`, 'Queued in created state.')
      }
      setOffset(0)
      navigate('live', { id: created.id })
    } finally {
      setBusy(false)
    }
  }

  const handleRunPreset = async (config: Config, label: string) => {
    try {
      await handleCreateExperiment(config, true)
    } catch (err) {
      pushToast('error', `Failed to launch “${label}”`, describeApiError(err))
    }
  }

  const handleControl = async (id: number, action: ControlAction): Promise<Experiment | null> => {
    if (settings.demoMode) {
      pushToast('warning', 'Demo mode is read-only', 'Control actions require the live loopback backend.')
      return null
    }
    try {
      const updated = await client.controlExperiment(id, action)
      upsertExperiment(updated)
      pushToast('info', `Experiment #${id}: ${action}`, `Status is now ${updated.status}.`)
      return updated
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        await loadData(offset)
        pushToast('warning', 'State conflict (409)', describeApiError(err))
      } else {
        pushToast('error', `Action “${action}” failed`, describeApiError(err))
      }
      return null
    }
  }

  const handleSaveProfile = async (name: string, config: Config) => {
    if (settings.demoMode) {
      pushToast('warning', 'Demo mode is read-only', PUBLIC_DEMO ? 'Run NetChaos locally to save profiles.' : 'Disable Demo Mode to save profiles to SQLite.')
      return
    }
    const saved = await client.saveProfile(name, config)
    setProfiles((prev) => {
      const next = { ...prev, [name]: saved }
      return Object.fromEntries(Object.entries(next).sort(([a], [b]) => a.localeCompare(b)))
    })
    pushToast('success', `Profile “${name}” saved`, 'Stored in local SQLite database.')
  }

  const handleDeleteProfile = async (name: string) => {
    if (settings.demoMode) return
    try {
      await client.deleteProfile(name)
      setProfiles((prev) => {
        const next = { ...prev }
        delete next[name]
        return next
      })
      pushToast('info', `Deleted profile “${name}”`)
    } catch (err) {
      pushToast('error', `Failed to delete “${name}”`, describeApiError(err))
    }
  }

  const handleLoadInBuilder = (config: Config) => {
    setBuilderConfig({ ...config })
    navigate('builder')
  }

  const leftQuery = route.query.left && /^\d+$/.test(route.query.left) ? Number(route.query.left) : undefined
  const rightQuery = route.query.right && /^\d+$/.test(route.query.right) ? Number(route.query.right) : undefined

  return (
    <MotionConfig reducedMotion="user">
      <AppShell
        route={route.name}
        onNavigate={navigate}
        theme={theme}
        onToggleTheme={toggleTheme}
        apiBaseUrl={settings.apiBaseUrl}
        backendStatus={backendStatus}
        activeExperiment={activeExperiment}
      >
        {globalError && !settings.demoMode && (
          <div className="mb-5">
            <ErrorBanner
              title="Local backend unreachable"
              message={globalError}
              onRetry={() => void loadData(offset)}
              actionLabel="Retry API"
            />
            <div className="mt-2 flex justify-end">
              <button
                type="button"
                onClick={() => updateSettings({ demoMode: true })}
                className="text-xs font-medium text-[var(--accent-amber)] underline hover:brightness-110 cursor-pointer"
              >
                Explore with offline demo fixtures instead →
              </button>
            </div>
          </div>
        )}

        {route.name === 'overview' && (
          <OverviewPage
            experiments={experiments}
            profiles={profiles}
            activeExperiment={activeExperiment}
            backendStatus={backendStatus}
            onNavigate={navigate}
            onLoadPresetInBuilder={handleLoadInBuilder}
            onRunPreset={handleRunPreset}
            busy={busy}
          />
        )}

        {route.name === 'builder' && (
          <BuilderPage
            initialConfig={builderConfig}
            onCreate={handleCreateExperiment}
            onSaveProfile={handleSaveProfile}
            backendStatus={backendStatus}
          />
        )}

        {route.name === 'live' && (
          <LiveMonitorPage
            client={client}
            experimentId={route.id}
            experiments={experiments}
            demoMode={settings.demoMode}
            onSelectExperiment={(id) => navigate('live', { id })}
            onControl={handleControl}
            onReplay={(cfg) => handleCreateExperiment(cfg, true)}
            onExperimentUpdate={upsertExperiment}
            onNavigate={navigate}
            onToast={pushToast}
          />
        )}

        {route.name === 'profiles' && (
          <ProfilesPage
            profiles={profiles}
            backendStatus={backendStatus}
            onSaveProfile={handleSaveProfile}
            onDeleteProfile={handleDeleteProfile}
            onLoadInBuilder={handleLoadInBuilder}
            onRunProfile={handleRunPreset}
          />
        )}

        {route.name === 'history' && (
          <HistoryPage
            experiments={experiments}
            offset={offset}
            limit={PAGE_LIMIT}
            hasMore={hasMore}
            compact={settings.compactTables}
            demoMode={settings.demoMode}
            onPageChange={(nextOffset) => setOffset(nextOffset)}
            onRefresh={() => void loadData(offset)}
            onControl={handleControl}
            onReplay={(cfg) => handleCreateExperiment(cfg, true)}
            onNavigate={navigate}
          />
        )}

        {route.name === 'compare' && (
          <ComparePage
            client={client}
            experiments={experiments}
            initialLeft={leftQuery}
            initialRight={rightQuery}
            demoMode={settings.demoMode}
          />
        )}

        {route.name === 'reports' && (
          <ReportsPage
            client={client}
            experiments={experiments}
            demoMode={settings.demoMode}
            onToast={pushToast}
          />
        )}

        {route.name === 'laptop' && <LaptopMonitorPage client={client} />}

        {route.name === 'settings' && (
          <SettingsHelpPage
            settings={settings}
            theme={theme}
            onUpdateSettings={updateSettings}
            onToggleTheme={toggleTheme}
            onReconnect={() => void loadData(0)}
          />
        )}
      </AppShell>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </MotionConfig>
  )
}

export default App
