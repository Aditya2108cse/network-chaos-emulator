import { useEffect, useState } from 'react'
import { ArrowLeftRight, GitCompare } from 'lucide-react'
import { describeApiError, NetChaosClient } from '../lib/api'
import { CONFIG_FIELD_LABELS, summarizeConfigDiff } from '../lib/config'
import {
  formatConfigValue,
  formatDelta,
  formatInt,
  formatMbps,
  formatMs,
  formatPercent,
} from '../lib/format'
import { PHASE_ORDER, type Experiment, type Metrics, type PhaseName } from '../types/api'
import { ComparePhaseBarChart } from '../components/charts/TelemetryCharts'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card, CardHeader } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { ErrorBanner } from '../components/ui/ErrorBanner'
import { StatusBadge } from '../components/ui/StatusBadge'

interface ComparePageProps {
  client: NetChaosClient
  experiments: Experiment[]
  initialLeft?: number
  initialRight?: number
  demoMode: boolean
}

const COMPARE_METRICS: ReadonlyArray<{
  key: keyof Metrics
  label: string
  unit: string
  digits: number
  format: (v: number | null) => string
}> = [
  { key: 'rtt_ms', label: 'Echo RTT', unit: ' ms', digits: 2, format: (v) => formatMs(v, 2) },
  { key: 'processing_ms', label: 'Residence', unit: ' ms', digits: 2, format: (v) => formatMs(v, 2) },
  { key: 'loss_pct', label: 'Loss %', unit: '%', digits: 2, format: (v) => formatPercent(v, 2) },
  { key: 'throughput_mbps', label: 'Throughput', unit: ' Mbps', digits: 2, format: (v) => formatMbps(v, 2) },
  { key: 'echoes', label: 'Completed Echoes', unit: '', digits: 0, format: (v) => formatInt(v) },
  { key: 'sent', label: 'Sent Legs', unit: '', digits: 0, format: (v) => formatInt(v) },
  { key: 'received', label: 'Received Legs', unit: '', digits: 0, format: (v) => formatInt(v) },
  { key: 'dropped', label: 'Dropped Legs', unit: '', digits: 0, format: (v) => formatInt(v) },
  { key: 'overflow', label: 'Queue Overflow', unit: '', digits: 0, format: (v) => formatInt(v) },
  { key: 'duplicates', label: 'Duplicates', unit: '', digits: 0, format: (v) => formatInt(v) },
  { key: 'corrupted', label: 'Corrupted', unit: '', digits: 0, format: (v) => formatInt(v) },
  { key: 'reordered', label: 'Reordered', unit: '', digits: 0, format: (v) => formatInt(v) },
]

export function ComparePage({
  client,
  experiments,
  initialLeft,
  initialRight,
  demoMode,
}: ComparePageProps) {
  const [leftId, setLeftId] = useState<number | undefined>(
    initialLeft ?? experiments[1]?.id ?? experiments[0]?.id,
  )
  const [rightId, setRightId] = useState<number | undefined>(
    initialRight ?? experiments[0]?.id,
  )
  const [phase, setPhase] = useState<PhaseName>('chaos')
  const [pair, setPair] = useState<[Experiment, Experiment] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showOnlyDiff, setShowOnlyDiff] = useState(true)

  useEffect(() => {
    if (initialLeft) setLeftId(initialLeft)
    if (initialRight) setRightId(initialRight)
  }, [initialLeft, initialRight])

  useEffect(() => {
    if (!leftId || !rightId) {
      setPair(null)
      return
    }
    if (demoMode) {
      const l = experiments.find((e) => e.id === leftId)
      const r = experiments.find((e) => e.id === rightId)
      if (l && r) {
        setPair([l, r])
        setError(null)
      }
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    client
      .compareExperiments(leftId, rightId)
      .then((res) => {
        if (!cancelled) {
          setPair(res)
          setLoading(false)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(describeApiError(err))
          setLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [client, demoMode, experiments, leftId, rightId])

  if (experiments.length === 0) {
    return (
      <EmptyState
        icon={<GitCompare className="h-5 w-5" />}
        title="No experiments available to compare"
        description="Run at least two simulations (or enable demo fixtures in Settings) to inspect phase deltas."
      />
    )
  }

  const left = pair?.[0] ?? null
  const right = pair?.[1] ?? null
  const leftMetrics = left?.result?.[phase] ?? null
  const rightMetrics = right?.result?.[phase] ?? null
  const configRows =
    left && right
      ? summarizeConfigDiff(left.config, right.config).filter((row) =>
          showOnlyDiff ? row.changed : true,
        )
      : []

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader
          title="Phase Comparison"
          subtitle="GET /compare?left=A&right=B · Client-computed deltas preserve nulls as unavailable."
        />
        <div className="flex flex-wrap items-end gap-3 p-5">
          <div className="space-y-1 min-w-[200px]">
            <label htmlFor="cmp-left" className="text-[11px] font-medium text-[var(--accent-cyan)]">
              Left Experiment (Baseline A)
            </label>
            <select
              id="cmp-left"
              value={leftId ?? ''}
              onChange={(e) => setLeftId(Number(e.target.value))}
              className="nc-input w-full rounded-xl px-3 py-2 text-xs font-mono"
            >
              {experiments.map((e) => (
                <option key={e.id} value={e.id}>
                  #{e.id} · {e.status} · {e.config.partition ? 'partition' : `${e.config.loss_p}% loss`}
                </option>
              ))}
            </select>
          </div>

          <Button
            size="md"
            variant="ghost"
            aria-label="Swap comparison order"
            onClick={() => {
              setLeftId(rightId)
              setRightId(leftId)
            }}
          >
            <ArrowLeftRight className="h-4 w-4" />
          </Button>

          <div className="space-y-1 min-w-[200px]">
            <label htmlFor="cmp-right" className="text-[11px] font-medium text-[var(--accent-amber)]">
              Right Experiment (Comparison B)
            </label>
            <select
              id="cmp-right"
              value={rightId ?? ''}
              onChange={(e) => setRightId(Number(e.target.value))}
              className="nc-input w-full rounded-xl px-3 py-2 text-xs font-mono"
            >
              {experiments.map((e) => (
                <option key={e.id} value={e.id}>
                  #{e.id} · {e.status} · {e.config.partition ? 'partition' : `${e.config.loss_p}% loss`}
                </option>
              ))}
            </select>
          </div>

          <div className="ml-auto flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1">
            {PHASE_ORDER.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPhase(p)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize cursor-pointer transition-colors ${
                  phase === p
                    ? 'bg-[var(--accent-cyan-soft)] text-[var(--accent-cyan)] border border-[var(--accent-cyan-border)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {error && <ErrorBanner message={error} />}
      {loading && (
        <Card className="p-8 text-center text-xs text-[var(--text-muted)]">
          Loading comparison…
        </Card>
      )}

      {left && right && (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            {[
              { label: 'Left (A)', exp: left, tone: 'cyan' as const },
              { label: 'Right (B)', exp: right, tone: 'amber' as const },
            ].map((item) => (
              <Card key={item.label} className="p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge tone={item.tone}>{item.label}</Badge>
                    <span className="font-mono text-sm font-bold text-[var(--text-primary)]">
                      #{item.exp.id}
                    </span>
                    <StatusBadge status={item.exp.status} />
                  </div>
                  <p className="mt-1.5 text-xs text-[var(--text-muted)] font-mono">
                    Seed {item.exp.config.seed} · {item.exp.config.duration}s · {item.exp.config.pps} pps ·{' '}
                    {item.exp.config.partition ? 'Partition' : `${item.exp.config.latency_ms}ms / ${item.exp.config.loss_p}%`}
                  </p>
                </div>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader
              title={`${phase.charAt(0).toUpperCase() + phase.slice(1)} Phase Metrics Matrix`}
              subtitle="Delta = Right (#B) − Left (#A). Null values remain unavailable."
            />
            <div className="overflow-x-auto p-5">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="py-2 pr-4 font-medium">Metric</th>
                    <th className="py-2 pr-4 font-medium text-[var(--accent-cyan)]">Left #{left.id}</th>
                    <th className="py-2 pr-4 font-medium text-[var(--accent-amber)]">Right #{right.id}</th>
                    <th className="py-2 text-right font-medium">Delta (B − A)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {COMPARE_METRICS.map((m) => {
                    const lv = leftMetrics ? (leftMetrics[m.key] as number | null) : null
                    const rv = rightMetrics ? (rightMetrics[m.key] as number | null) : null
                    const delta = formatDelta(lv, rv, m.unit, m.digits)
                    return (
                      <tr key={m.key}>
                        <td className="py-2.5 pr-4 font-medium text-[var(--text-primary)]">{m.label}</td>
                        <td className={`py-2.5 pr-4 font-mono tabular-nums ${lv === null ? 'italic text-[var(--text-muted)]' : 'text-[var(--text-secondary)]'}`}>
                          {leftMetrics ? m.format(lv) : 'Unavailable'}
                        </td>
                        <td className={`py-2.5 pr-4 font-mono tabular-nums ${rv === null ? 'italic text-[var(--text-muted)]' : 'text-[var(--text-secondary)]'}`}>
                          {rightMetrics ? m.format(rv) : 'Unavailable'}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums">
                          <span
                            className={
                              delta.direction === 'unavailable'
                                ? 'text-[var(--text-muted)]'
                                : delta.direction === 'flat'
                                  ? 'text-[var(--text-muted)]'
                                  : delta.direction === 'up'
                                    ? 'text-[var(--accent-amber)]'
                                    : 'text-[var(--accent-teal)]'
                            }
                          >
                            {delta.text}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="grid gap-5 xl:grid-cols-2">
            <ComparePhaseBarChart left={left} right={right} metricKey="rtt_ms" title="Echo RTT Comparison" unit="ms" />
            <ComparePhaseBarChart left={left} right={right} metricKey="processing_ms" title="Residence Time Comparison" unit="ms" />
            <ComparePhaseBarChart left={left} right={right} metricKey="loss_pct" title="Loss % Comparison" unit="%" />
            <ComparePhaseBarChart left={left} right={right} metricKey="throughput_mbps" title="Throughput Comparison" unit="Mbps" />
          </div>

          <Card>
            <CardHeader
              title="Configuration Diff"
              subtitle="Highlights parameters that differ between the two runs"
              action={
                <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showOnlyDiff}
                    onChange={(e) => setShowOnlyDiff(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[var(--accent-cyan)]"
                  />
                  Only differences
                </label>
              }
            />
            <div className="overflow-x-auto p-5">
              {configRows.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  Configurations are identical across all 23 parameters.
                </p>
              ) : (
                <table className="w-full min-w-[560px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                      <th className="py-2 pr-4 font-medium">Parameter</th>
                      <th className="py-2 pr-4 font-medium text-[var(--accent-cyan)]">Left #{left.id}</th>
                      <th className="py-2 font-medium text-[var(--accent-amber)]">Right #{right.id}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {configRows.map((row) => (
                      <tr key={row.key} className={row.changed ? 'bg-[var(--accent-amber-soft)]/30' : ''}>
                        <td className="py-2 pr-4 font-medium text-[var(--text-primary)]">
                          {CONFIG_FIELD_LABELS[row.key]}
                        </td>
                        <td className="py-2 pr-4 font-mono text-[var(--text-secondary)]">
                          {formatConfigValue(row.key, row.left)}
                        </td>
                        <td className="py-2 font-mono text-[var(--text-secondary)]">
                          {formatConfigValue(row.key, row.right)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </Card>
        </>
      )}
    </div>
  )
}
