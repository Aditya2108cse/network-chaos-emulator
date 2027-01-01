import { useEffect, useState } from 'react'
import {
  Activity,
  Ban,
  Code2,
  Download,
  GitCompare,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { useExperimentStream, type SocketState } from '../hooks/useExperimentStream'
import { describeApiError, NetChaosClient, triggerBlobDownload } from '../lib/api'
import { formatDuration } from '../lib/format'
import {
  getAllowedActions,
  isTerminalStatus,
  REPORT_FORMATS,
  type Config,
  type ControlAction,
  type Experiment,
  type PhaseName,
  type ReportFormat,
} from '../types/api'
import type { RouteName } from '../hooks/useHashRoute'
import { LatencySeriesChart, LossThroughputChart } from '../components/charts/TelemetryCharts'
import { BalanceBar } from '../components/live/BalanceBar'
import { JsonDrawer } from '../components/live/JsonDrawer'
import { MetricsGrid } from '../components/live/MetricsGrid'
import { PhaseTimeline } from '../components/live/PhaseTimeline'
import { EchoTopology } from '../components/topology/EchoTopology'
import { Badge, type AccentTone } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card, CardHeader } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { ErrorBanner } from '../components/ui/ErrorBanner'
import { StatusBadge } from '../components/ui/StatusBadge'

interface LiveMonitorPageProps {
  client: NetChaosClient
  experimentId: number | undefined
  experiments: Experiment[]
  demoMode: boolean
  onSelectExperiment: (id: number) => void
  onControl: (id: number, action: ControlAction) => Promise<Experiment | null>
  onReplay: (config: Config) => Promise<void>
  onExperimentUpdate: (exp: Experiment) => void
  onNavigate: (name: RouteName, options?: { id?: number; query?: Record<string, string | number | undefined> }) => void
  onToast: (tone: 'info' | 'success' | 'warning' | 'error', title: string, desc?: string) => void
}

const SOCKET_META: Record<SocketState, { label: string; tone: AccentTone; pulse: boolean }> = {
  idle: { label: 'WS Idle', tone: 'neutral', pulse: false },
  connecting: { label: 'WS Connecting', tone: 'cyan', pulse: true },
  open: { label: 'WS Live', tone: 'teal', pulse: true },
  reconnecting: { label: 'WS Reconnecting', tone: 'amber', pulse: true },
  closed: { label: 'WS Closed', tone: 'neutral', pulse: false },
  error: { label: 'WS Disconnected', tone: 'rose', pulse: false },
  demo: { label: 'Demo Fixture', tone: 'amber', pulse: false },
}

export function LiveMonitorPage({
  client,
  experimentId,
  experiments,
  demoMode,
  onSelectExperiment,
  onControl,
  onReplay,
  onExperimentUpdate,
  onNavigate,
  onToast,
}: LiveMonitorPageProps) {
  const effectiveId = experimentId ?? experiments[0]?.id
  const demoExp = demoMode ? experiments.find((e) => e.id === effectiveId) ?? null : null

  const {
    experiment,
    setExperiment,
    samples,
    socketState,
    reconnectAttempt,
    loading,
    error,
    refresh,
  } = useExperimentStream({
    client,
    experimentId: effectiveId,
    demoMode,
    demoExperiment: demoExp,
    onUpdate: onExperimentUpdate,
  })

  const [selectedPhase, setSelectedPhase] = useState<PhaseName>('baseline')
  const [actionBusy, setActionBusy] = useState<ControlAction | 'replay' | null>(null)
  const [jsonOpen, setJsonOpen] = useState(false)

  // Follow active phase automatically when streaming
  useEffect(() => {
    if (experiment?.result?.phase) {
      setSelectedPhase(experiment.result.phase)
    }
  }, [experiment?.id, experiment?.result?.phase])

  if (!effectiveId) {
    return (
      <EmptyState
        icon={<Activity className="h-5 w-5" />}
        title="No experiment selected"
        description="Start a simulation from the Experiment Builder or pick a previous experiment from History."
        action={
          <>
            <Button variant="primary" onClick={() => onNavigate('builder')}>
              Open Builder
            </Button>
            <Button variant="secondary" onClick={() => onNavigate('history')}>
              Browse History
            </Button>
          </>
        }
      />
    )
  }

  const handleAction = async (action: ControlAction) => {
    if (!experiment) return
    setActionBusy(action)
    try {
      const updated = await onControl(experiment.id, action)
      if (updated) {
        setExperiment(updated)
      }
    } finally {
      setActionBusy(null)
    }
  }

  const handleDownloadReport = async (fmt: ReportFormat) => {
    if (!experiment) return
    if (demoMode) {
      if (fmt === 'json' || fmt === 'txt') {
        const blob = new Blob([JSON.stringify(experiment, null, 2)], {
          type: fmt === 'json' ? 'application/json' : 'text/plain',
        })
        triggerBlobDownload(blob, `netchaos-demo-fixture-${experiment.id}.${fmt}`)
        onToast('info', 'Downloaded demo fixture JSON', 'Captured sample record only.')
      } else {
        onToast('warning', 'Live API required', `${fmt.toUpperCase()} export is generated by the FastAPI backend.`)
      }
      return
    }
    try {
      const { blob, filename } = await client.fetchReportBlob(experiment.id, fmt)
      triggerBlobDownload(blob, filename)
      onToast('success', `Exported ${fmt.toUpperCase()} report`, filename)
    } catch (err) {
      onToast('error', 'Export failed', describeApiError(err))
    }
  }

  const allowed = experiment ? getAllowedActions(experiment.status) : []
  const socketMeta = SOCKET_META[socketState]
  const phaseMetrics = experiment?.result?.[selectedPhase] ?? null
  const outerDiffersFromNested =
    experiment?.result &&
    (experiment.status === 'paused' || experiment.status === 'stopped' || experiment.status === 'cancelled') &&
    experiment.result.status === 'running'

  return (
    <div className="space-y-5">
      {/* Control Header */}
      <Card>
        <div className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Select experiment"
                value={effectiveId}
                onChange={(e) => onSelectExperiment(Number(e.target.value))}
                className="nc-input rounded-xl px-3 py-1.5 text-sm font-mono font-semibold"
              >
                {experiments.map((exp) => (
                  <option key={exp.id} value={exp.id}>
                    #{exp.id} · {exp.status} ({formatDuration(exp.config.duration)})
                  </option>
                ))}
                {!experiments.some((e) => e.id === effectiveId) && (
                  <option value={effectiveId}>#{effectiveId}</option>
                )}
              </select>
              {experiment && <StatusBadge status={experiment.status} />}
              <Badge tone={socketMeta.tone} dot pulse={socketMeta.pulse}>
                {socketState === 'open' || socketState === 'demo' ? (
                  <Wifi className="h-3 w-3" />
                ) : (
                  <WifiOff className="h-3 w-3" />
                )}
                {socketMeta.label}
                {socketState === 'reconnecting' && reconnectAttempt > 0
                  ? ` (${reconnectAttempt}/5)`
                  : ''}
              </Badge>
              {demoMode && <Badge tone="amber">DEMO FIXTURE</Badge>}
            </div>

            {experiment && (
              <p className="text-xs text-[var(--text-muted)] font-mono">
                Seed {experiment.config.seed} · {experiment.config.pps} req/s ·{' '}
                {experiment.config.duration}s · {experiment.config.loss_model} /{' '}
                {experiment.config.delay_model} · {experiment.config.latency_ms}ms latency ·{' '}
                {experiment.config.partition ? 'PARTITION' : `${experiment.config.loss_p}% loss`} ·{' '}
                created {experiment.created} UTC
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {allowed.includes('start') && (
              <Button
                variant="primary"
                size="sm"
                disabled={actionBusy !== null || demoMode}
                onClick={() => handleAction('start')}
              >
                <Play className="h-3.5 w-3.5" />
                Start
              </Button>
            )}
            {allowed.includes('pause') && (
              <Button
                variant="amber"
                size="sm"
                disabled={actionBusy !== null || demoMode}
                onClick={() => handleAction('pause')}
              >
                <Pause className="h-3.5 w-3.5" />
                Pause
              </Button>
            )}
            {allowed.includes('resume') && (
              <Button
                variant="teal"
                size="sm"
                disabled={actionBusy !== null || demoMode}
                onClick={() => handleAction('resume')}
              >
                <Play className="h-3.5 w-3.5" />
                Resume
              </Button>
            )}
            {allowed.includes('stop') && (
              <Button
                variant="danger"
                size="sm"
                disabled={actionBusy !== null || demoMode}
                onClick={() => handleAction('stop')}
              >
                <Square className="h-3.5 w-3.5" />
                Stop
              </Button>
            )}
            {allowed.includes('cancel') && (
              <Button
                variant="secondary"
                size="sm"
                disabled={actionBusy !== null || demoMode}
                onClick={() => handleAction('cancel')}
              >
                <Ban className="h-3.5 w-3.5" />
                Cancel
              </Button>
            )}
            {experiment && isTerminalStatus(experiment.status) && (
              <Button
                variant="primary"
                size="sm"
                disabled={actionBusy !== null || demoMode}
                onClick={async () => {
                  setActionBusy('replay')
                  try {
                    await onReplay(experiment.config)
                  } finally {
                    setActionBusy(null)
                  }
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Replay Config
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onNavigate('compare', { query: { left: effectiveId } })}
            >
              <GitCompare className="h-3.5 w-3.5" />
              Compare
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setJsonOpen(true)}>
              <Code2 className="h-3.5 w-3.5" />
              JSON
            </Button>
            {!demoMode && (
              <Button
                variant="ghost"
                size="sm"
                aria-label="Refresh experiment snapshot"
                onClick={() => void refresh()}
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>

        {outerDiffersFromNested && (
          <div className="border-t border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] px-5 py-2 text-[11px] text-[var(--accent-amber)]">
            Outer lifecycle status is <strong>{experiment.status}</strong> (authoritative for controls). Nested{' '}
            <code className="font-mono">result.status</code> retains the last worker snapshot (
            <code className="font-mono">{experiment.result?.status}</code>).
          </div>
        )}
      </Card>

      {error && (
        <ErrorBanner
          title="Telemetry error"
          message={error}
          onRetry={demoMode ? undefined : () => void refresh()}
        />
      )}

      {loading && !experiment && (
        <Card className="p-10 text-center text-xs text-[var(--text-muted)]">
          Loading experiment #{effectiveId}…
        </Card>
      )}

      {experiment && (
        <>
          {/* Phase Timeline */}
          <PhaseTimeline
            experiment={experiment}
            selectedPhase={selectedPhase}
            onSelectPhase={setSelectedPhase}
          />

          {/* Selected Phase Metrics */}
          {phaseMetrics ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[var(--text-primary)] capitalize">
                  {selectedPhase} Phase Cumulative Metrics{' '}
                  <span className="text-xs font-normal text-[var(--text-muted)]">
                    · Mode: simulated UDP echo
                  </span>
                </h2>
                <div className="flex flex-wrap items-center gap-1.5">
                  {REPORT_FORMATS.map((r) => (
                    <Button
                      key={r.format}
                      size="sm"
                      variant="secondary"
                      onClick={() => handleDownloadReport(r.format)}
                    >
                      <Download className="h-3 w-3" />
                      {r.label}
                    </Button>
                  ))}
                </div>
              </div>
              <MetricsGrid metrics={phaseMetrics} />
              <BalanceBar metrics={phaseMetrics} />
            </div>
          ) : (
            <Card className="p-8 text-center">
              <p className="text-sm font-medium text-[var(--text-primary)] capitalize">
                {selectedPhase} phase has not been sampled yet
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {experiment.status === 'created'
                  ? 'Press Start to connect WebSocket telemetry and launch the simulation.'
                  : 'Waiting for the engine to enter this phase and emit a cumulative snapshot.'}
              </p>
            </Card>
          )}

          {/* Live Topology */}
          <EchoTopology
            config={experiment.config}
            phase={experiment.result?.phase ?? null}
            metrics={experiment.result ? experiment.result[experiment.result.phase] : null}
            isRunning={experiment.status === 'running'}
          />

          {/* Cumulative Time-Series Charts */}
          <div className="grid gap-5 xl:grid-cols-2">
            <LatencySeriesChart samples={samples} />
            <LossThroughputChart samples={samples} />
          </div>

          <Card>
            <CardHeader
              title="Snapshot Stream Notes"
              subtitle="Explaining cumulative semantics and disconnect behavior"
            />
            <div className="grid gap-4 p-5 text-xs leading-relaxed text-[var(--text-secondary)] sm:grid-cols-3">
              <div>
                <div className="font-semibold text-[var(--text-primary)] mb-1">
                  Cumulative per-phase frames
                </div>
                The backend sends cumulative phase totals at roughly 10 Hz and may skip intermediate ticks.
                Charts plot each received snapshot as-is without summing consecutive frames.
              </div>
              <div>
                <div className="font-semibold text-[var(--text-primary)] mb-1">
                  Null vs. Zero RTT
                </div>
                <code className="font-mono text-[var(--accent-cyan)]">0.00 ms</code> is a valid measured echo
                (e.g., baseline). <code className="font-mono text-[var(--text-muted)]">null</code> means no
                intact echo pair completed (e.g., partition) and is shown as Unavailable.
              </div>
              <div>
                <div className="font-semibold text-[var(--text-primary)] mb-1">
                  Disconnect & Reconnect
                </div>
                Closing the tab or socket never stops the backend run. For nonterminal rows, the client
                refreshes via GET and retries with bounded exponential backoff (max 5 attempts).
              </div>
            </div>
          </Card>

          <JsonDrawer
            open={jsonOpen}
            title={`Experiment #${experiment.id} Snapshot JSON`}
            data={experiment}
            onClose={() => setJsonOpen(false)}
          />
        </>
      )}
    </div>
  )
}
