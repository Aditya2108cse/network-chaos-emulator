import { CheckCircle2, AlertTriangle } from 'lucide-react'
import { checkMetricsBalance, formatInt } from '../../lib/format'
import type { Metrics } from '../../types/api'

export function BalanceBar({ metrics }: { metrics: Metrics }) {
  const check = checkMetricsBalance(metrics)
  const total = Math.max(1, check.rhs)
  const pctReceived = (metrics.received / total) * 100
  const pctDropped = (metrics.dropped / total) * 100
  const pctInFlight = (metrics.in_flight / total) * 100

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
          {check.balanced ? (
            <CheckCircle2 className="h-4 w-4 text-[var(--accent-teal)]" />
          ) : (
            <AlertTriangle className="h-4 w-4 text-[var(--accent-amber)]" />
          )}
          <span>Packet accounting invariant</span>
        </div>
        <span className="font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
          {formatInt(metrics.sent)} sent + {formatInt(metrics.duplicates)} dup ={' '}
          {formatInt(metrics.received)} recv + {formatInt(metrics.dropped)} drop +{' '}
          {formatInt(metrics.in_flight)} in-flight
          {!check.balanced && ` (Δ ${check.diff})`}
        </span>
      </div>

      <div className="mt-2.5 flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-inset)]">
        <div
          className="h-full bg-[var(--accent-teal)] transition-all duration-300"
          style={{ width: `${pctReceived}%` }}
          title={`Received: ${metrics.received}`}
        />
        <div
          className="h-full bg-[var(--accent-rose)] transition-all duration-300"
          style={{ width: `${pctDropped}%` }}
          title={`Dropped: ${metrics.dropped}`}
        />
        <div
          className="h-full bg-[var(--accent-cyan)] transition-all duration-300"
          style={{ width: `${pctInFlight}%` }}
          title={`In flight: ${metrics.in_flight}`}
        />
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-[var(--text-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[var(--accent-teal)]" />
          Received ({pctReceived.toFixed(1)}%)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[var(--accent-rose)]" />
          Dropped ({pctDropped.toFixed(1)}%)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[var(--accent-cyan)]" />
          In flight ({pctInFlight.toFixed(1)}%)
        </span>
      </div>
    </div>
  )
}
