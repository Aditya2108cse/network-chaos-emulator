import { motion, useReducedMotion } from 'motion/react'
import { Cpu, Globe, ShieldAlert, Server, Radio } from 'lucide-react'
import type { Config, Metrics, PhaseName } from '../../types/api'
import { formatMbps, formatMs, formatPercent } from '../../lib/format'
import { Badge } from '../ui/Badge'

interface EchoTopologyProps {
  config: Config
  phase?: PhaseName | null
  metrics?: Metrics | null
  isRunning?: boolean
  compact?: boolean
}

export function EchoTopology({
  config,
  phase = null,
  metrics = null,
  isRunning = false,
  compact = false,
}: EchoTopologyProps) {
  const prefersReduced = useReducedMotion()
  const isChaos = phase === 'chaos'
  const isPartitioned = isChaos && config.partition
  const isTcpOrIcmpMismatch = config.protocol === 'tcp' || config.protocol === 'icmp'
  const hasLoss = isChaos && (config.loss_p > 0 || (metrics?.loss_pct ?? 0) > 0)
  const hasDup = isChaos && config.duplicate_p > 0
  const hasCorrupt = isChaos && config.corrupt_p > 0
  const hasReorder = isChaos && config.reorder_p > 0
  const hasRamp = isChaos && (config.end_latency_ms >= 0 || config.end_bandwidth_mbps >= 0)

  const engineStroke = isPartitioned
    ? 'var(--accent-rose)'
    : isChaos
      ? 'var(--accent-amber)'
      : phase === 'baseline' || phase === 'recovery'
        ? 'var(--accent-teal)'
        : 'var(--accent-cyan)'

  const animateFlow = isRunning && !prefersReduced
  const packetDuration = isChaos
    ? Math.min(3.4, Math.max(1.1, 1.3 + config.latency_ms / 220))
    : 1.5

  const uploadPackets = [0, 0.55, 1.1]
  const downloadPackets = [0.25, 0.85, 1.4]

  return (
    <div className="nc-card overflow-hidden rounded-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-3.5">
        <div className="flex items-center gap-2 min-w-0">
          <Radio className="h-4 w-4 text-[var(--accent-cyan)] shrink-0" />
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)] leading-tight">
              Synthetic UDP Echo Topology
            </h3>
            <p className="text-[11px] text-[var(--text-muted)]">
              Simulated virtual-time model (1200-byte UDP frames) — not physical network discovery
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="amber">SIMULATION</Badge>
          {phase ? (
            <Badge
              tone={
                isPartitioned
                  ? 'rose'
                  : isChaos
                    ? 'amber'
                    : phase === 'baseline'
                      ? 'teal'
                      : 'cyan'
              }
              dot
              pulse={isRunning}
            >
              {isPartitioned ? 'Chaos · Partitioned' : `Phase: ${phase}`}
            </Badge>
          ) : (
            <Badge tone="neutral">Ready</Badge>
          )}
        </div>
      </div>

      <div className={`nc-grid-bg relative px-4 ${compact ? 'py-4' : 'py-6'}`}>
        {isTcpOrIcmpMismatch && (
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] px-3 py-2 text-[11px] text-[var(--accent-amber)]">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
            <span>
              Filter targets <strong>{config.protocol.toUpperCase()}</strong>, but synthetic traffic is UDP only — zero packets match this filter.
            </span>
          </div>
        )}

        <svg
          viewBox="0 0 820 230"
          className="w-full h-auto overflow-visible"
          role="img"
          aria-label="Synthetic UDP echo topology showing client endpoints 192.0.2.1 and 2001:db8::1 communicating through the NetChaos impairment engine to echo server 192.0.2.2 and 2001:db8::2 on ports 8000 through 8003"
        >
          <defs>
            <linearGradient id="nc-upload-grad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="var(--accent-cyan)" stopOpacity="0.35" />
              <stop offset="50%" stopColor="var(--accent-cyan)" stopOpacity="0.95" />
              <stop offset="100%" stopColor="var(--accent-teal)" stopOpacity="0.55" />
            </linearGradient>
            <linearGradient id="nc-download-grad" x1="100%" y1="0%" x2="0%" y2="0%">
              <stop offset="0%" stopColor="var(--accent-teal)" stopOpacity="0.35" />
              <stop offset="50%" stopColor="var(--accent-purple)" stopOpacity="0.9" />
              <stop offset="100%" stopColor="var(--accent-cyan)" stopOpacity="0.55" />
            </linearGradient>
            <filter id="nc-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Upload path (top lane) */}
          <path
            d="M 190 92 L 320 92"
            stroke="url(#nc-upload-grad)"
            strokeWidth="2.5"
            strokeDasharray={config.direction === 'download' ? '5 6' : undefined}
            opacity={config.direction === 'download' ? 0.35 : 0.85}
          />
          <path
            d="M 500 92 L 630 92"
            stroke={isPartitioned ? 'var(--accent-rose)' : 'url(#nc-upload-grad)'}
            strokeWidth="2.5"
            strokeDasharray={isPartitioned ? '4 7' : config.direction === 'download' ? '5 6' : undefined}
            opacity={isPartitioned ? 0.45 : config.direction === 'download' ? 0.35 : 0.85}
          />

          {/* Download path (bottom lane) */}
          <path
            d="M 630 138 L 500 138"
            stroke={isPartitioned ? 'var(--accent-rose)' : 'url(#nc-download-grad)'}
            strokeWidth="2.5"
            strokeDasharray={isPartitioned ? '4 7' : config.direction === 'upload' ? '5 6' : undefined}
            opacity={isPartitioned ? 0.45 : config.direction === 'upload' ? 0.35 : 0.85}
          />
          <path
            d="M 320 138 L 190 138"
            stroke="url(#nc-download-grad)"
            strokeWidth="2.5"
            strokeDasharray={config.direction === 'upload' ? '5 6' : undefined}
            opacity={config.direction === 'upload' ? 0.35 : 0.85}
          />

          {/* Lane labels */}
          <text x="255" y="78" textAnchor="middle" fill="var(--text-muted)" fontSize="10" fontWeight="600">
            UPLOAD →
          </text>
          <text x="565" y="78" textAnchor="middle" fill="var(--text-muted)" fontSize="10" fontWeight="600">
            ECHO REQ →
          </text>
          <text x="565" y="158" textAnchor="middle" fill="var(--text-muted)" fontSize="10" fontWeight="600">
            ← ECHO REPLY
          </text>
          <text x="255" y="158" textAnchor="middle" fill="var(--text-muted)" fontSize="10" fontWeight="600">
            ← DOWNLOAD
          </text>

          {/* Animated upload packets */}
          {!isTcpOrIcmpMismatch &&
            uploadPackets.map((delay, idx) => (
              <motion.circle
                key={`up-${idx}`}
                r={idx === 1 && hasDup ? 5.2 : 4.2}
                cy={92}
                fill={idx === 2 && hasCorrupt ? 'var(--accent-purple)' : 'var(--accent-cyan)'}
                filter="url(#nc-glow)"
                initial={{ cx: 196, opacity: isRunning ? 0.9 : 0.45 }}
                animate={
                  animateFlow
                    ? isPartitioned
                      ? { cx: [196, 396, 396], opacity: [0, 1, 0] }
                      : { cx: [196, 624], opacity: [0.1, 1, 1, 0.1] }
                    : { cx: 235 + idx * 145, opacity: isPartitioned && idx > 0 ? 0.2 : 0.55 }
                }
                transition={
                  animateFlow
                    ? {
                        duration: packetDuration,
                        repeat: Infinity,
                        delay,
                        ease: 'linear',
                      }
                    : { duration: 0.4 }
                }
              />
            ))}

          {/* Animated download echo packets */}
          {!isTcpOrIcmpMismatch &&
            !isPartitioned &&
            downloadPackets.map((delay, idx) => (
              <motion.circle
                key={`dn-${idx}`}
                r={4.2}
                cy={138}
                fill={idx === 1 && hasReorder ? 'var(--accent-amber)' : 'var(--accent-teal)'}
                filter="url(#nc-glow)"
                initial={{ cx: 624, opacity: isRunning ? 0.9 : 0.45 }}
                animate={
                  animateFlow
                    ? { cx: [624, 196], opacity: [0.1, 1, 1, 0.1] }
                    : { cx: 585 - idx * 145, opacity: 0.55 }
                }
                transition={
                  animateFlow
                    ? {
                        duration: packetDuration + (idx === 1 && hasReorder ? 0.5 : 0),
                        repeat: Infinity,
                        delay,
                        ease: 'linear',
                      }
                    : { duration: 0.4 }
                }
              />
            ))}

          {/* Dropped packet pulse during loss or partition */}
          {(hasLoss || isPartitioned) && (
            <motion.circle
              cx={410}
              r={4}
              fill="var(--accent-rose)"
              initial={{ cy: 118, opacity: 0 }}
              animate={
                animateFlow
                  ? { cy: [120, 198], opacity: [0.95, 0] }
                  : { cy: 192, opacity: 0.7 }
              }
              transition={
                animateFlow
                  ? { duration: 1.4, repeat: Infinity, ease: 'easeIn' }
                  : { duration: 0.3 }
              }
            />
          )}

          {/* Client Node */}
          <g transform="translate(20, 48)">
            <rect
              width="170"
              height="134"
              rx="16"
              fill="var(--bg-surface)"
              stroke="var(--accent-cyan-border)"
              strokeWidth="1.5"
            />
            <circle cx="28" cy="28" r="14" fill="var(--accent-cyan-soft)" />
            <foreignObject x="20" y="20" width="16" height="16">
              <Globe className="h-4 w-4 text-[var(--accent-cyan)]" />
            </foreignObject>
            <text x="50" y="27" fill="var(--text-primary)" fontSize="12" fontWeight="700">
              Client Flows
            </text>
            <text x="50" y="40" fill="var(--text-muted)" fontSize="9.5">
              Synthetic sender
            </text>
            <line x1="16" y1="56" x2="154" y2="56" stroke="var(--border-subtle)" />
            <text x="16" y="76" fill="var(--text-secondary)" fontSize="10" fontFamily="monospace">
              IPv4: 192.0.2.1
            </text>
            <text x="16" y="93" fill="var(--text-secondary)" fontSize="10" fontFamily="monospace">
              IPv6: 2001:db8::1
            </text>
            <text x="16" y="114" fill="var(--accent-cyan)" fontSize="10" fontWeight="600">
              {config.pps.toLocaleString()} req/s · 1200 B
            </text>
          </g>

          {/* NetChaos Impairment Engine Node */}
          <g transform="translate(320, 32)">
            <rect
              width="180"
              height="166"
              rx="18"
              fill="var(--bg-surface)"
              stroke={engineStroke}
              strokeWidth={isRunning ? '2.2' : '1.6'}
            />
            <rect
              x="0"
              y="0"
              width="180"
              height="6"
              rx="3"
              fill={engineStroke}
              opacity="0.85"
            />
            <circle cx="30" cy="34" r="15" fill="var(--bg-inset)" stroke={engineStroke} strokeWidth="1" />
            <foreignObject x="22" y="26" width="16" height="16">
              <Cpu className="h-4 w-4" style={{ color: engineStroke }} />
            </foreignObject>
            <text x="52" y="32" fill="var(--text-primary)" fontSize="12" fontWeight="700">
              NetChaos Engine
            </text>
            <text x="52" y="46" fill="var(--text-muted)" fontSize="9.5">
              {config.loss_model} · {config.delay_model}
            </text>
            <line x1="16" y1="62" x2="164" y2="62" stroke="var(--border-subtle)" />

            <text x="16" y="82" fill="var(--text-muted)" fontSize="9.5">
              Latency / Jitter
            </text>
            <text x="164" y="82" textAnchor="end" fill="var(--text-primary)" fontSize="10" fontFamily="monospace" fontWeight="600">
              {config.latency_ms} / {config.jitter_ms} ms
            </text>

            <text x="16" y="100" fill="var(--text-muted)" fontSize="9.5">
              Loss / BW
            </text>
            <text x="164" y="100" textAnchor="end" fill={isPartitioned ? 'var(--accent-rose)' : 'var(--text-primary)'} fontSize="10" fontFamily="monospace" fontWeight="600">
              {isPartitioned ? '100% (PART)' : `${config.loss_p}%`} · {config.bandwidth_mbps === 0 ? '∞' : `${config.bandwidth_mbps}M`}
            </text>

            <text x="16" y="118" fill="var(--text-muted)" fontSize="9.5">
              Filter
            </text>
            <text x="164" y="118" textAnchor="end" fill="var(--accent-teal)" fontSize="10" fontFamily="monospace" fontWeight="600">
              {config.protocol.toUpperCase()} · {config.port === 0 ? 'all' : `:${config.port}`}
            </text>

            <line x1="16" y1="130" x2="164" y2="130" stroke="var(--border-subtle)" />
            <text x="90" y="149" textAnchor="middle" fill={engineStroke} fontSize="10" fontWeight="700">
              {isPartitioned
                ? 'BARRIER: DROPPING ALL'
                : hasRamp
                  ? `RAMP → ${config.end_latency_ms >= 0 ? `${config.end_latency_ms}ms` : ''}`
                  : isChaos
                    ? 'IMPAIRMENTS ACTIVE'
                    : phase === 'baseline'
                      ? 'CLEAN BASELINE PASS'
                      : phase === 'recovery'
                        ? 'RECOVERY VERIFICATION'
                        : `SEED ${config.seed}`}
            </text>
          </g>

          {/* Echo Server Node */}
          <g transform="translate(630, 48)">
            <rect
              width="170"
              height="134"
              rx="16"
              fill="var(--bg-surface)"
              stroke="var(--accent-teal-border)"
              strokeWidth="1.5"
            />
            <circle cx="28" cy="28" r="14" fill="var(--accent-teal-soft)" />
            <foreignObject x="20" y="20" width="16" height="16">
              <Server className="h-4 w-4 text-[var(--accent-teal)]" />
            </foreignObject>
            <text x="50" y="27" fill="var(--text-primary)" fontSize="12" fontWeight="700">
              Echo Server
            </text>
            <text x="50" y="40" fill="var(--text-muted)" fontSize="9.5">
              UDP responder
            </text>
            <line x1="16" y1="56" x2="154" y2="56" stroke="var(--border-subtle)" />
            <text x="16" y="76" fill="var(--text-secondary)" fontSize="10" fontFamily="monospace">
              IPv4: 192.0.2.2
            </text>
            <text x="16" y="93" fill="var(--text-secondary)" fontSize="10" fontFamily="monospace">
              IPv6: 2001:db8::2
            </text>
            <text x="16" y="114" fill="var(--accent-teal)" fontSize="10" fontWeight="600">
              Ports 8000–8003
            </text>
          </g>

          {/* Dropped counter annotation */}
          {(hasLoss || isPartitioned) && (
            <text x="410" y="218" textAnchor="middle" fill="var(--accent-rose)" fontSize="10" fontWeight="600">
              {metrics ? `Dropped: ${metrics.dropped.toLocaleString()} (${formatPercent(metrics.loss_pct)})` : 'Simulated packet loss path'}
            </text>
          )}
        </svg>

        {/* Bottom inline telemetry readout strip */}
        {metrics && (
          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[var(--border-subtle)] pt-3 sm:grid-cols-4">
            <div className="rounded-lg bg-[var(--bg-surface)] px-3 py-2 border border-[var(--border-subtle)]">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Echo RTT</div>
              <div className={`text-xs font-semibold tabular-nums ${metrics.rtt_ms === null ? 'text-[var(--text-muted)] italic' : 'text-[var(--accent-cyan)]'}`}>
                {formatMs(metrics.rtt_ms)}
              </div>
            </div>
            <div className="rounded-lg bg-[var(--bg-surface)] px-3 py-2 border border-[var(--border-subtle)]">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Residence</div>
              <div className="text-xs font-semibold tabular-nums text-[var(--accent-purple)]">
                {formatMs(metrics.processing_ms)}
              </div>
            </div>
            <div className="rounded-lg bg-[var(--bg-surface)] px-3 py-2 border border-[var(--border-subtle)]">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Loss</div>
              <div className={`text-xs font-semibold tabular-nums ${metrics.loss_pct > 0 ? 'text-[var(--accent-rose)]' : 'text-[var(--accent-teal)]'}`}>
                {formatPercent(metrics.loss_pct)}
              </div>
            </div>
            <div className="rounded-lg bg-[var(--bg-surface)] px-3 py-2 border border-[var(--border-subtle)]">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Throughput</div>
              <div className="text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                {formatMbps(metrics.throughput_mbps)}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
