import { useMemo, useState } from 'react'
import {
  Activity,
  Ban,
  ChevronLeft,
  ChevronRight,
  GitCompare,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Square,
} from 'lucide-react'
import { formatDuration, formatMs, formatPercent } from '../lib/format'
import {
  getAllowedActions,
  isTerminalStatus,
  type Config,
  type ControlAction,
  type Experiment,
  type ExperimentStatus,
} from '../types/api'
import type { RouteName } from '../hooks/useHashRoute'
import { Button } from '../components/ui/Button'
import { Card, CardHeader } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { StatusBadge } from '../components/ui/StatusBadge'

interface HistoryPageProps {
  experiments: Experiment[]
  offset: number
  limit: number
  hasMore: boolean
  compact: boolean
  demoMode: boolean
  onPageChange: (nextOffset: number) => void
  onRefresh: () => void
  onControl: (id: number, action: ControlAction) => Promise<Experiment | null>
  onReplay: (config: Config) => Promise<void>
  onNavigate: (name: RouteName, options?: { id?: number; query?: Record<string, string | number | undefined> }) => void
}

const STATUS_FILTERS: Array<ExperimentStatus | 'all'> = [
  'all',
  'running',
  'paused',
  'created',
  'completed',
  'stopped',
  'cancelled',
  'failed',
]

export function HistoryPage({
  experiments,
  offset,
  limit,
  hasMore,
  compact,
  demoMode,
  onPageChange,
  onRefresh,
  onControl,
  onReplay,
  onNavigate,
}: HistoryPageProps) {
  const [statusFilter, setStatusFilter] = useState<ExperimentStatus | 'all'>('all')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<number[]>([])
  const [busyId, setBusyId] = useState<number | null>(null)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return experiments.filter((exp) => {
      if (statusFilter !== 'all' && exp.status !== statusFilter) return false
      if (!q) return true
      return (
        String(exp.id).includes(q) ||
        String(exp.config.seed).includes(q) ||
        exp.config.protocol.toLowerCase().includes(q) ||
        exp.config.loss_model.toLowerCase().includes(q) ||
        exp.config.delay_model.toLowerCase().includes(q)
      )
    })
  }, [experiments, query, statusFilter])

  const toggleSelect = (id: number) => {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id)
      if (prev.length >= 2) return [prev[1], id]
      return [...prev, id]
    })
  }

  const runAction = async (id: number, action: ControlAction) => {
    setBusyId(id)
    try {
      await onControl(id, action)
    } finally {
      setBusyId(null)
    }
  }

  const padClass = compact ? 'py-2' : 'py-3'

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader
          title="Experiment History"
          subtitle="Paginated records from GET /experiments (newest ID first). Select any two runs to compare."
          action={
            <div className="flex flex-wrap items-center gap-2">
              {selected.length === 2 && (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() =>
                    onNavigate('compare', { query: { left: selected[0], right: selected[1] } })
                  }
                >
                  <GitCompare className="h-3.5 w-3.5" />
                  Compare #{selected[0]} vs #{selected[1]}
                </Button>
              )}
              <Button size="sm" variant="secondary" onClick={onRefresh}>
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </Button>
            </div>
          }
        />

        {/* Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] px-5 py-3">
          <div className="flex flex-wrap gap-1.5">
            {STATUS_FILTERS.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium capitalize cursor-pointer transition-colors ${
                  statusFilter === st
                    ? 'border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)] text-[var(--accent-cyan)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search ID, seed, model…"
              className="nc-input h-8 rounded-lg pl-8 pr-3 text-xs w-52"
            />
          </div>
        </div>

        <div className="p-5">
          {filtered.length === 0 ? (
            <EmptyState
              icon={<Activity className="h-5 w-5" />}
              title="No matching experiments"
              description="Try clearing your search filter or launch a new simulation from the builder."
              action={
                <Button size="sm" variant="primary" onClick={() => onNavigate('builder')}>
                  Create Experiment
                </Button>
              }
            />
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                      <th className="py-2.5 pr-3 w-8">
                        <span className="sr-only">Select for comparison</span>
                      </th>
                      <th className="py-2.5 pr-3 font-medium">ID</th>
                      <th className="py-2.5 pr-3 font-medium">Status</th>
                      <th className="py-2.5 pr-3 font-medium">Configuration</th>
                      <th className="py-2.5 pr-3 font-medium">Chaos RTT</th>
                      <th className="py-2.5 pr-3 font-medium">Residence</th>
                      <th className="py-2.5 pr-3 font-medium">Loss</th>
                      <th className="py-2.5 pr-3 font-medium">Created</th>
                      <th className="py-2.5 text-right font-medium">Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {filtered.map((exp) => {
                      const actions = getAllowedActions(exp.status)
                      const isSelected = selected.includes(exp.id)
                      const chaos = exp.result?.chaos ?? null
                      return (
                        <tr
                          key={exp.id}
                          className={`transition-colors ${
                            isSelected ? 'bg-[var(--accent-cyan-soft)]/50' : 'hover:bg-[var(--bg-surface-hover)]'
                          }`}
                        >
                          <td className={`${padClass} pr-3`}>
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelect(exp.id)}
                              aria-label={`Select experiment #${exp.id} for comparison`}
                              className="h-3.5 w-3.5 accent-[var(--accent-cyan)] cursor-pointer"
                            />
                          </td>
                          <td className={`${padClass} pr-3 font-mono font-semibold text-[var(--text-primary)] tabular-nums`}>
                            <button
                              type="button"
                              onClick={() => onNavigate('live', { id: exp.id })}
                              className="hover:text-[var(--accent-cyan)] hover:underline cursor-pointer"
                            >
                              #{exp.id}
                            </button>
                          </td>
                          <td className={`${padClass} pr-3`}>
                            <StatusBadge status={exp.status} />
                          </td>
                          <td className={`${padClass} pr-3 text-[var(--text-secondary)]`}>
                            <div>
                              {formatDuration(exp.config.duration)} · {exp.config.pps} pps · seed {exp.config.seed}
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)]">
                              {exp.config.loss_model} / {exp.config.delay_model} ·{' '}
                              {exp.config.partition ? 'partition' : `${exp.config.latency_ms}ms / ${exp.config.loss_p}%`}
                            </div>
                          </td>
                          <td className={`${padClass} pr-3 font-mono tabular-nums text-[var(--text-primary)]`}>
                            {chaos ? (
                              chaos.rtt_ms === null ? (
                                <span className="italic text-[var(--text-muted)]">Unavailable</span>
                              ) : (
                                formatMs(chaos.rtt_ms)
                              )
                            ) : (
                              <span className="text-[var(--text-muted)]">—</span>
                            )}
                          </td>
                          <td className={`${padClass} pr-3 font-mono tabular-nums text-[var(--accent-purple)]`}>
                            {chaos ? formatMs(chaos.processing_ms) : '—'}
                          </td>
                          <td className={`${padClass} pr-3 font-mono tabular-nums`}>
                            {chaos ? (
                              <span
                                className={
                                  chaos.loss_pct > 0
                                    ? 'text-[var(--accent-rose)] font-medium'
                                    : 'text-[var(--accent-teal)]'
                                }
                              >
                                {formatPercent(chaos.loss_pct)}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className={`${padClass} pr-3 font-mono text-[var(--text-muted)] tabular-nums`}>
                            {exp.created}
                          </td>
                          <td className={`${padClass} text-right`}>
                            <div className="inline-flex items-center gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => onNavigate('live', { id: exp.id })}
                              >
                                View
                              </Button>
                              {actions.includes('start') && (
                                <Button
                                  size="sm"
                                  variant="primary"
                                  disabled={busyId === exp.id || demoMode}
                                  onClick={() => runAction(exp.id, 'start')}
                                  aria-label={`Start #${exp.id}`}
                                >
                                  <Play className="h-3 w-3" />
                                </Button>
                              )}
                              {actions.includes('pause') && (
                                <Button
                                  size="sm"
                                  variant="amber"
                                  disabled={busyId === exp.id || demoMode}
                                  onClick={() => runAction(exp.id, 'pause')}
                                  aria-label={`Pause #${exp.id}`}
                                >
                                  <Pause className="h-3 w-3" />
                                </Button>
                              )}
                              {actions.includes('resume') && (
                                <Button
                                  size="sm"
                                  variant="teal"
                                  disabled={busyId === exp.id || demoMode}
                                  onClick={() => runAction(exp.id, 'resume')}
                                  aria-label={`Resume #${exp.id}`}
                                >
                                  <Play className="h-3 w-3" />
                                </Button>
                              )}
                              {actions.includes('stop') && (
                                <Button
                                  size="sm"
                                  variant="danger"
                                  disabled={busyId === exp.id || demoMode}
                                  onClick={() => runAction(exp.id, 'stop')}
                                  aria-label={`Stop #${exp.id}`}
                                >
                                  <Square className="h-3 w-3" />
                                </Button>
                              )}
                              {actions.includes('cancel') && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  disabled={busyId === exp.id || demoMode}
                                  onClick={() => runAction(exp.id, 'cancel')}
                                  aria-label={`Cancel #${exp.id}`}
                                >
                                  <Ban className="h-3 w-3" />
                                </Button>
                              )}
                              {isTerminalStatus(exp.status) && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  disabled={busyId === exp.id || demoMode}
                                  title="Replay configuration"
                                  aria-label={`Replay #${exp.id}`}
                                  onClick={() => void onReplay(exp.config)}
                                >
                                  <RotateCcw className="h-3 w-3" />
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card List */}
              <div className="space-y-3 md:hidden">
                {filtered.map((exp) => (
                  <div
                    key={exp.id}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2 font-mono text-sm font-semibold text-[var(--text-primary)]">
                        <input
                          type="checkbox"
                          checked={selected.includes(exp.id)}
                          onChange={() => toggleSelect(exp.id)}
                          className="h-4 w-4 accent-[var(--accent-cyan)]"
                        />
                        #{exp.id}
                      </label>
                      <StatusBadge status={exp.status} />
                    </div>
                    <div className="text-xs text-[var(--text-secondary)]">
                      {formatDuration(exp.config.duration)} · {exp.config.pps} pps · seed {exp.config.seed}
                    </div>
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span>
                        RTT:{' '}
                        {exp.result?.chaos ? formatMs(exp.result.chaos.rtt_ms) : '—'}
                      </span>
                      <span>
                        Loss:{' '}
                        {exp.result?.chaos ? formatPercent(exp.result.chaos.loss_pct) : '—'}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        className="flex-1"
                        onClick={() => onNavigate('live', { id: exp.id })}
                      >
                        Open Monitor
                      </Button>
                      {isTerminalStatus(exp.status) && !demoMode && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void onReplay(exp.config)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Pagination */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4 text-xs text-[var(--text-muted)]">
                <span>
                  Showing offset {offset} · {filtered.length} visible row{filtered.length === 1 ? '' : 's'}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={offset === 0}
                    onClick={() => onPageChange(Math.max(0, offset - limit))}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Previous
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!hasMore}
                    onClick={() => onPageChange(offset + limit)}
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </Card>
    </div>
  )
}
