import {
  Activity,
  ArrowRight,
  Bookmark,
  FlaskConical,
  Play,
  PlusCircle,
  ShieldCheck,
  TrendingDown,
  Zap,
} from 'lucide-react'
import { EXPERIMENT_PRESETS, type PresetDefinition } from '../lib/config'
import { formatDuration, formatMs, formatPercent } from '../lib/format'
import type { Config, Experiment, ProfilesMap } from '../types/api'
import type { RouteName } from '../hooks/useHashRoute'
import { EchoTopology } from '../components/topology/EchoTopology'
import { PhaseSummaryBarChart } from '../components/charts/TelemetryCharts'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card, CardHeader } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { MetricCard } from '../components/ui/MetricCard'
import { StatusBadge } from '../components/ui/StatusBadge'

interface OverviewPageProps {
  experiments: Experiment[]
  profiles: ProfilesMap
  activeExperiment: Experiment | null
  backendStatus: 'connected' | 'offline' | 'demo'
  onNavigate: (name: RouteName, options?: { id?: number; query?: Record<string, string | number | undefined> }) => void
  onLoadPresetInBuilder: (config: Config) => void
  onRunPreset: (config: Config, label: string) => void
  busy: boolean
}

export function OverviewPage({
  experiments,
  profiles,
  activeExperiment,
  backendStatus,
  onNavigate,
  onLoadPresetInBuilder,
  onRunPreset,
  busy,
}: OverviewPageProps) {
  const latestWithResult =
    activeExperiment?.result
      ? activeExperiment
      : experiments.find((exp) => exp.result !== null) ?? experiments[0] ?? null

  const chaosMetrics = latestWithResult?.result?.chaos ?? null
  const baselineMetrics = latestWithResult?.result?.baseline ?? null
  const activePhase = latestWithResult?.result?.phase ?? null
  const topologyConfig = latestWithResult?.config ?? EXPERIMENT_PRESETS[0].config
  const profileCount = Object.keys(profiles).length

  const runningCount = experiments.filter(
    (e) => e.status === 'running' || e.status === 'paused',
  ).length

  const accentMap: Record<PresetDefinition['accent'], 'cyan' | 'teal' | 'purple' | 'amber' | 'rose'> = {
    cyan: 'cyan',
    teal: 'teal',
    purple: 'purple',
    amber: 'amber',
    rose: 'rose',
  }

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-7 sm:px-8">
        <div
          className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full blur-3xl opacity-25"
          style={{ background: 'radial-gradient(circle, var(--accent-cyan), var(--accent-purple))' }}
        />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <Badge tone="cyan" dot pulse={runningCount > 0}>
                {runningCount > 0 ? `${runningCount} active simulation` : 'Engine ready'}
              </Badge>
              <Badge tone="amber">
                <FlaskConical className="h-3 w-3" />
                {backendStatus === 'demo' ? 'Demo Fixtures (Offline)' : 'Simulated UDP Echo'}
              </Badge>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
              Seeded network chaos, measured with precision.
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              Run reproducible three-phase experiments — <span className="text-[var(--accent-teal)] font-medium">baseline</span>,{' '}
              <span className="text-[var(--accent-amber)] font-medium">chaos</span>, and{' '}
              <span className="text-[var(--accent-cyan)] font-medium">recovery</span> — against the C++17 statistical engine over loopback.
              Browser controls execute rootless simulations only; live TUN/NFQUEUE labs remain CLI-isolated.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <Button variant="primary" size="lg" onClick={() => onNavigate('builder')}>
              <PlusCircle className="h-4 w-4" />
              New Experiment
            </Button>
            {activeExperiment ? (
              <Button
                variant="secondary"
                size="lg"
                onClick={() => onNavigate('live', { id: activeExperiment.id })}
              >
                <Activity className="h-4 w-4 text-[var(--accent-cyan)]" />
                Open Live #{activeExperiment.id}
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="lg"
                disabled={busy || backendStatus === 'offline'}
                onClick={() => onRunPreset(EXPERIMENT_PRESETS[0].config, EXPERIMENT_PRESETS[0].name)}
              >
                <Play className="h-4 w-4 text-[var(--accent-teal)]" />
                Run 3s Acceptance Check
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* Top KPI Row */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Recorded Experiments"
          value={experiments.length.toString()}
          subtext={
            runningCount > 0
              ? `${runningCount} active (API allows 1 running/paused)`
              : 'No active experiment right now'
          }
          accent="cyan"
          icon={<Zap className="h-4 w-4" />}
        />
        <MetricCard
          label="Latest Chaos RTT"
          value={
            chaosMetrics
              ? chaosMetrics.rtt_ms === null
                ? 'Unavailable'
                : formatMs(chaosMetrics.rtt_ms)
              : '—'
          }
          unavailable={chaosMetrics !== null && chaosMetrics.rtt_ms === null}
          subtext={
            chaosMetrics
              ? chaosMetrics.rtt_ms === null
                ? 'No intact echo pairs (null — not 0 ms)'
                : `Baseline ${formatMs(baselineMetrics?.rtt_ms)} · Residence ${formatMs(chaosMetrics.processing_ms)}`
              : 'Run an experiment to populate'
          }
          accent="purple"
          icon={<Activity className="h-4 w-4" />}
        />
        <MetricCard
          label="Latest Chaos Loss"
          value={chaosMetrics ? formatPercent(chaosMetrics.loss_pct) : '—'}
          subtext={
            chaosMetrics
              ? `${chaosMetrics.dropped.toLocaleString()} dropped of ${chaosMetrics.sent.toLocaleString()} sent`
              : 'Cumulative phase loss ratio'
          }
          accent={chaosMetrics && chaosMetrics.loss_pct > 0 ? 'rose' : 'teal'}
          icon={<TrendingDown className="h-4 w-4" />}
        />
        <MetricCard
          label="Saved Profiles"
          value={profileCount.toString()}
          subtext="Reusable JSON presets stored in SQLite"
          accent="amber"
          icon={<Bookmark className="h-4 w-4" />}
        />
      </div>

      {/* Topology + Phase Summary Chart */}
      <div className="grid gap-5 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <EchoTopology
            config={topologyConfig}
            phase={activePhase}
            metrics={activePhase && latestWithResult?.result ? latestWithResult.result[activePhase] : null}
            isRunning={latestWithResult?.status === 'running'}
          />
        </div>
        <div className="xl:col-span-5 flex flex-col gap-5">
          <PhaseSummaryBarChart experiment={latestWithResult} />
          <div className="nc-card rounded-2xl p-4">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-teal-border)] bg-[var(--accent-teal-soft)] text-[var(--accent-teal)]">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div className="min-w-0 text-xs leading-relaxed">
                <h3 className="font-semibold text-[var(--text-primary)]">
                  Simulated vs. Real Network Results
                </h3>
                <p className="mt-1 text-[var(--text-muted)]">
                  All values in this dashboard come from <code className="font-mono">chaos_emulator --simulate</code>{' '}
                  (virtual-time UDP echo). Reference WSL2 lab measurements from{' '}
                  <code className="font-mono">docs/BENCHMARKS.md</code> (10 ms each way, 5 pings) recorded{' '}
                  <span className="text-[var(--text-secondary)] font-medium">21.22 ms TUN</span> vs{' '}
                  <span className="text-[var(--text-secondary)] font-medium">20.44 ms NetEm</span>{' '}
                  — separate isolated CLI runs, never executed from HTTP.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Launch Presets */}
      <Card>
        <CardHeader
          title="Quick Launch Scenarios"
          subtitle="Verified presets matching docs/HANDOFF.md acceptance checks and engine tests"
          action={
            <Button size="sm" variant="ghost" onClick={() => onNavigate('profiles')}>
              Manage Profiles
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          }
        />
        <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {EXPERIMENT_PRESETS.map((preset) => (
            <div
              key={preset.id}
              className="flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 hover:border-[var(--border-strong)] transition-colors"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <Badge tone={accentMap[preset.accent]}>{preset.badge}</Badge>
                  <span className="text-[10px] font-mono text-[var(--text-muted)] tabular-nums">
                    {formatDuration(preset.config.duration)}
                  </span>
                </div>
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                  {preset.name}
                </h3>
                <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
                  {preset.description}
                </p>
                <p className="mt-2 rounded-lg bg-[var(--bg-surface)] px-2 py-1.5 text-[10px] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                  {preset.expected}
                </p>
              </div>
              <div className="mt-3 flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="primary"
                  className="flex-1"
                  disabled={busy || backendStatus === 'offline'}
                  onClick={() => onRunPreset(preset.config, preset.name)}
                >
                  <Play className="h-3 w-3" />
                  Run
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => onLoadPresetInBuilder(preset.config)}
                >
                  Edit
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Recent Experiments */}
      <Card>
        <CardHeader
          title="Recent Experiments"
          subtitle="Newest experiment IDs first from GET /experiments"
          action={
            <Button size="sm" variant="ghost" onClick={() => onNavigate('history')}>
              View All History
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          }
        />
        <div className="p-5">
          {experiments.length === 0 ? (
            <EmptyState
              icon={<Activity className="h-5 w-5" />}
              title="No experiments recorded yet"
              description="Launch the 3-second acceptance preset or customize parameters in the Experiment Builder."
              action={
                <>
                  <Button variant="primary" size="sm" onClick={() => onNavigate('builder')}>
                    Open Builder
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onNavigate('settings')}
                  >
                    Try Demo Fixtures
                  </Button>
                </>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="py-2.5 pr-4 font-medium">ID</th>
                    <th className="py-2.5 pr-4 font-medium">Status</th>
                    <th className="py-2.5 pr-4 font-medium">Profile</th>
                    <th className="py-2.5 pr-4 font-medium">Chaos RTT</th>
                    <th className="py-2.5 pr-4 font-medium">Chaos Loss</th>
                    <th className="py-2.5 pr-4 font-medium">Created (UTC)</th>
                    <th className="py-2.5 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {experiments.slice(0, 6).map((exp) => (
                    <tr
                      key={exp.id}
                      className="hover:bg-[var(--bg-surface-hover)] transition-colors"
                    >
                      <td className="py-3 pr-4 font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                        #{exp.id}
                      </td>
                      <td className="py-3 pr-4">
                        <StatusBadge status={exp.status} />
                      </td>
                      <td className="py-3 pr-4 text-[var(--text-secondary)]">
                        {formatDuration(exp.config.duration)} · {exp.config.pps} pps ·{' '}
                        {exp.config.partition ? (
                          <span className="text-[var(--accent-rose)] font-medium">Partition</span>
                        ) : (
                          `${exp.config.latency_ms}ms / ${exp.config.loss_p}%`
                        )}
                      </td>
                      <td className="py-3 pr-4 font-mono tabular-nums text-[var(--text-primary)]">
                        {exp.result?.chaos ? (
                          exp.result.chaos.rtt_ms === null ? (
                            <span className="italic text-[var(--text-muted)]">Unavailable</span>
                          ) : (
                            formatMs(exp.result.chaos.rtt_ms)
                          )
                        ) : (
                          <span className="text-[var(--text-muted)]">—</span>
                        )}
                      </td>
                      <td className="py-3 pr-4 font-mono tabular-nums">
                        {exp.result?.chaos ? (
                          <span
                            className={
                              exp.result.chaos.loss_pct > 0
                                ? 'text-[var(--accent-rose)] font-medium'
                                : 'text-[var(--accent-teal)]'
                            }
                          >
                            {formatPercent(exp.result.chaos.loss_pct)}
                          </span>
                        ) : (
                          <span className="text-[var(--text-muted)]">—</span>
                        )}
                      </td>
                      <td className="py-3 pr-4 font-mono text-[var(--text-muted)] tabular-nums">
                        {exp.created}
                      </td>
                      <td className="py-3 text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => onNavigate('live', { id: exp.id })}
                        >
                          Inspect
                          <ArrowRight className="h-3 w-3" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>
    </div>
  )
}
