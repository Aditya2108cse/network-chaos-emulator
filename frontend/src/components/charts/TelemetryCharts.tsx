import {
  ResponsiveContainer,
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts'
import type { Experiment, PhaseName, TelemetrySample } from '../../types/api'
import { PHASE_ORDER } from '../../types/api'
import { Card, CardHeader } from '../ui/Card'

const tooltipStyle = {
  backgroundColor: 'var(--bg-surface)',
  borderColor: 'var(--border-strong)',
  borderRadius: '12px',
  color: 'var(--text-primary)',
  fontSize: '12px',
  boxShadow: '0 12px 28px -10px rgba(0,0,0,0.45)',
}

const formatTooltipValue = (value: unknown, unit: string) => {
  if (value === null || value === undefined) return 'Unavailable'
  const n = Number(value)
  if (Number.isNaN(n)) return 'Unavailable'
  return `${n.toFixed(2)}${unit}`
}

export function LatencySeriesChart({ samples }: { samples: TelemetrySample[] }) {
  return (
    <Card>
      <CardHeader
        title="RTT vs. Residence Time"
        subtitle="Cumulative per-phase snapshots (not summed across ticks). Gaps indicate unavailable (null) RTT."
      />
      <div className="h-[260px] w-full px-3 pt-4 pb-2">
        {samples.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
            Waiting for cumulative snapshot frames…
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={samples} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
              <XAxis
                dataKey="timeLabel"
                stroke="var(--chart-axis)"
                tick={{ fontSize: 11 }}
                minTickGap={24}
              />
              <YAxis
                stroke="var(--chart-axis)"
                tick={{ fontSize: 11 }}
                tickFormatter={(v) => `${v}ms`}
                width={52}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(val, name) => [
                  formatTooltipValue(val, ' ms'),
                  name === 'rtt_ms' ? 'Echo RTT (2 legs)' : 'Residence (1 leg)',
                ]}
              />
              <Legend
                wrapperStyle={{ fontSize: '11px' }}
                formatter={(val) =>
                  val === 'rtt_ms' ? 'Echo RTT (rtt_ms)' : 'Residence (processing_ms)'
                }
              />
              <Line
                type="monotone"
                dataKey="rtt_ms"
                stroke="var(--accent-cyan)"
                strokeWidth={2.4}
                dot={{ r: 3 }}
                activeDot={{ r: 5 }}
                connectNulls={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="processing_ms"
                stroke="var(--accent-purple)"
                strokeWidth={2.2}
                strokeDasharray="5 3"
                dot={{ r: 2.5 }}
                activeDot={{ r: 4.5 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </Card>
  )
}

export function LossThroughputChart({ samples }: { samples: TelemetrySample[] }) {
  return (
    <Card>
      <CardHeader
        title="Loss % & Throughput"
        subtitle="Cumulative phase loss percentage and virtual echo throughput (Mbps)."
      />
      <div className="h-[260px] w-full px-3 pt-4 pb-2">
        {samples.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
            Waiting for cumulative snapshot frames…
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={samples} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
              <defs>
                <linearGradient id="nc-loss-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--accent-rose)" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="var(--accent-rose)" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="nc-tp-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--accent-teal)" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="var(--accent-teal)" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
              <XAxis
                dataKey="timeLabel"
                stroke="var(--chart-axis)"
                tick={{ fontSize: 11 }}
                minTickGap={24}
              />
              <YAxis
                yAxisId="left"
                stroke="var(--accent-rose)"
                tick={{ fontSize: 11 }}
                tickFormatter={(v) => `${v}%`}
                width={46}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                stroke="var(--accent-teal)"
                tick={{ fontSize: 11 }}
                tickFormatter={(v) => `${v}M`}
                width={46}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(val, name) => [
                  name === 'loss_pct'
                    ? formatTooltipValue(val, '%')
                    : formatTooltipValue(val, ' Mbps'),
                  name === 'loss_pct' ? 'Loss' : 'Throughput',
                ]}
              />
              <Legend
                wrapperStyle={{ fontSize: '11px' }}
                formatter={(val) =>
                  val === 'loss_pct' ? 'Loss %' : 'Throughput (Mbps)'
                }
              />
              <Area
                yAxisId="left"
                type="monotone"
                dataKey="loss_pct"
                stroke="var(--accent-rose)"
                fill="url(#nc-loss-fill)"
                strokeWidth={2}
                isAnimationActive={false}
              />
              <Area
                yAxisId="right"
                type="monotone"
                dataKey="throughput_mbps"
                stroke="var(--accent-teal)"
                fill="url(#nc-tp-fill)"
                strokeWidth={2}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </Card>
  )
}

export function PhaseSummaryBarChart({ experiment }: { experiment: Experiment | null }) {
  const data = PHASE_ORDER.map((phase: PhaseName) => {
    const m = experiment?.result?.[phase] ?? null
    return {
      phase: phase.charAt(0).toUpperCase() + phase.slice(1),
      rtt_ms: m?.rtt_ms ?? null,
      processing_ms: m?.processing_ms ?? null,
      loss_pct: m?.loss_pct ?? null,
    }
  })

  const hasAny = Boolean(experiment?.result)

  return (
    <Card>
      <CardHeader
        title="Phase Summary (RTT vs. Residence)"
        subtitle={
          experiment
            ? `Experiment #${experiment.id} · Seed ${experiment.config.seed} · simulated UDP echo`
            : 'Run or select an experiment to view phase metrics'
        }
      />
      <div className="h-[250px] w-full px-3 pt-4 pb-2">
        {!hasAny ? (
          <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
            No simulation phase data available yet.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
              <XAxis dataKey="phase" stroke="var(--chart-axis)" tick={{ fontSize: 11 }} />
              <YAxis
                stroke="var(--chart-axis)"
                tick={{ fontSize: 11 }}
                tickFormatter={(v) => `${v}ms`}
                width={50}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(val, name) => [
                  formatTooltipValue(val, ' ms'),
                  name === 'rtt_ms' ? 'Echo RTT' : 'Residence',
                ]}
              />
              <Legend
                wrapperStyle={{ fontSize: '11px' }}
                formatter={(val) =>
                  val === 'rtt_ms' ? 'Echo RTT (ms)' : 'Residence (ms)'
                }
              />
              <Bar dataKey="rtt_ms" fill="var(--accent-cyan)" radius={[6, 6, 0, 0]} maxBarSize={44} />
              <Bar
                dataKey="processing_ms"
                fill="var(--accent-purple)"
                radius={[6, 6, 0, 0]}
                maxBarSize={44}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </Card>
  )
}

export function ComparePhaseBarChart({
  left,
  right,
  metricKey,
  title,
  unit,
}: {
  left: Experiment
  right: Experiment
  metricKey: 'rtt_ms' | 'processing_ms' | 'loss_pct' | 'throughput_mbps'
  title: string
  unit: string
}) {
  const data = PHASE_ORDER.map((phase) => ({
    phase: phase.charAt(0).toUpperCase() + phase.slice(1),
    left: left.result?.[phase]?.[metricKey] ?? null,
    right: right.result?.[phase]?.[metricKey] ?? null,
  }))

  return (
    <Card>
      <CardHeader title={title} subtitle={`#${left.id} vs #${right.id} across phases`} />
      <div className="h-[225px] w-full px-3 pt-4 pb-2">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
            <XAxis dataKey="phase" stroke="var(--chart-axis)" tick={{ fontSize: 11 }} />
            <YAxis
              stroke="var(--chart-axis)"
              tick={{ fontSize: 11 }}
              tickFormatter={(v) => `${v}${unit}`}
              width={52}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              formatter={(val, name) => [
                formatTooltipValue(val, unit === '%' ? '%' : ` ${unit}`),
                name === 'left' ? `Exp #${left.id}` : `Exp #${right.id}`,
              ]}
            />
            <Legend
              wrapperStyle={{ fontSize: '11px' }}
              formatter={(val) =>
                val === 'left' ? `Exp #${left.id}` : `Exp #${right.id}`
              }
            />
            <Bar dataKey="left" fill="var(--accent-cyan)" radius={[6, 6, 0, 0]} maxBarSize={40} />
            <Bar dataKey="right" fill="var(--accent-amber)" radius={[6, 6, 0, 0]} maxBarSize={40} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  )
}
