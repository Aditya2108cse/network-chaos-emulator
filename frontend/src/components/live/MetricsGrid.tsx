import {
  Activity,
  Clock,
  Copy,
  Gauge,
  Layers,
  Repeat2,
  Send,
  ShieldAlert,
  TrendingDown,
  Zap,
} from 'lucide-react'
import { formatInt, formatMbps, formatMs, formatPercent } from '../../lib/format'
import type { Metrics } from '../../types/api'
import { Badge } from '../ui/Badge'
import { MetricCard } from '../ui/MetricCard'

export function MetricsGrid({ metrics }: { metrics: Metrics }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Echo RTT (2 legs)"
          value={metrics.rtt_ms === null ? 'Unavailable' : formatMs(metrics.rtt_ms)}
          unavailable={metrics.rtt_ms === null}
          subtext={
            metrics.rtt_ms === null
              ? 'No intact echo pairs completed (null — not zero)'
              : `${formatInt(metrics.echoes)} completed original echoes`
          }
          accent="cyan"
          icon={<Activity className="h-4 w-4" />}
          badge={metrics.rtt_ms === null ? <Badge tone="neutral">null</Badge> : undefined}
        />
        <MetricCard
          label="Residence / Processing"
          value={formatMs(metrics.processing_ms)}
          subtext="Mean single-leg queue & link dwell time"
          accent="purple"
          icon={<Clock className="h-4 w-4" />}
        />
        <MetricCard
          label="Packet Loss"
          value={formatPercent(metrics.loss_pct)}
          subtext={`${formatInt(metrics.dropped)} dropped · ${formatInt(metrics.overflow)} overflow`}
          accent={metrics.loss_pct > 0 ? 'rose' : 'teal'}
          icon={<TrendingDown className="h-4 w-4" />}
        />
        <MetricCard
          label="Virtual Throughput"
          value={formatMbps(metrics.throughput_mbps)}
          subtext="Received bits ÷ simulated phase duration"
          accent="teal"
          icon={<Gauge className="h-4 w-4" />}
        />
      </div>

      <div className="grid gap-2.5 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
        {[
          { label: 'Sent', value: metrics.sent, icon: Send, tone: 'text-[var(--accent-cyan)]' },
          { label: 'Matched', value: metrics.matched, icon: Layers, tone: 'text-[var(--accent-teal)]' },
          { label: 'Received', value: metrics.received, icon: Zap, tone: 'text-[var(--accent-teal)]' },
          { label: 'Dropped', value: metrics.dropped, icon: TrendingDown, tone: 'text-[var(--accent-rose)]' },
          { label: 'Overflow', value: metrics.overflow, icon: ShieldAlert, tone: 'text-[var(--accent-rose)]' },
          { label: 'Duplicates', value: metrics.duplicates, icon: Copy, tone: 'text-[var(--accent-purple)]' },
          { label: 'Corrupted', value: metrics.corrupted, icon: ShieldAlert, tone: 'text-[var(--accent-amber)]' },
          { label: 'Reordered', value: metrics.reordered, icon: Repeat2, tone: 'text-[var(--accent-amber)]' },
          { label: 'In Flight', value: metrics.in_flight, icon: Activity, tone: 'text-[var(--accent-cyan)]' },
          { label: 'Echoes', value: metrics.echoes, icon: Activity, tone: 'text-[var(--accent-teal)]' },
        ].map((item) => {
          const Icon = item.icon
          return (
            <div
              key={item.label}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3.5 py-2.5"
            >
              <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                <span>{item.label}</span>
                <Icon className={`h-3.5 w-3.5 ${item.tone} opacity-80`} />
              </div>
              <div className="mt-1 text-base font-semibold tabular-nums text-[var(--text-primary)]">
                {formatInt(item.value)}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
