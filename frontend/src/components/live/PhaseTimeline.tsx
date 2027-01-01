import { CheckCircle2, Flame, ShieldCheck, Activity } from 'lucide-react'
import { getPhaseDurations } from '../../lib/config'
import { formatDuration } from '../../lib/format'
import { PHASE_ORDER, type Experiment, type PhaseName } from '../../types/api'

const PHASE_META: Record<
  PhaseName,
  { label: string; desc: string; color: string; icon: typeof Activity }
> = {
  baseline: {
    label: 'Baseline',
    desc: 'Unimpaired control reference',
    color: 'var(--accent-teal)',
    icon: ShieldCheck,
  },
  chaos: {
    label: 'Chaos',
    desc: 'Configured impairments active',
    color: 'var(--accent-amber)',
    icon: Flame,
  },
  recovery: {
    label: 'Recovery',
    desc: 'Impairments removed · verify heal',
    color: 'var(--accent-cyan)',
    icon: Activity,
  },
}

export function PhaseTimeline({
  experiment,
  selectedPhase,
  onSelectPhase,
}: {
  experiment: Experiment
  selectedPhase: PhaseName
  onSelectPhase: (phase: PhaseName) => void
}) {
  const durations = getPhaseDurations(experiment.config.duration)
  const currentPhase = experiment.result?.phase ?? null
  const isDone = experiment.status === 'completed'

  return (
    <div className="grid gap-3 md:grid-cols-3">
      {PHASE_ORDER.map((phase) => {
        const meta = PHASE_META[phase]
        const Icon = meta.icon
        const data = experiment.result?.[phase] ?? null
        const isCurrent = currentPhase === phase && experiment.status === 'running'
        const isSelected = selectedPhase === phase
        const hasCompleted = Boolean(data) && (isDone || currentPhase !== phase)

        return (
          <button
            key={phase}
            type="button"
            onClick={() => onSelectPhase(phase)}
            className={`group relative overflow-hidden rounded-2xl border p-4 text-left transition-all cursor-pointer ${
              isSelected
                ? 'border-[var(--accent-cyan-border)] bg-[var(--bg-surface-hover)] shadow-md'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
            }`}
          >
            <div
              className="absolute top-0 left-0 h-1 w-full transition-opacity"
              style={{
                backgroundColor: meta.color,
                opacity: isSelected || isCurrent ? 1 : data ? 0.5 : 0.16,
              }}
            />
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <div
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
                  style={{ color: meta.color }}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                    {meta.label}
                    {hasCompleted && (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-teal)]" />
                    )}
                    {isCurrent && (
                      <span className="inline-flex h-2 w-2 rounded-full bg-[var(--accent-amber)] animate-ping" />
                    )}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">{meta.desc}</div>
                </div>
              </div>
              <span className="rounded-md bg-[var(--bg-inset)] px-2 py-0.5 text-[11px] font-mono text-[var(--text-secondary)] tabular-nums">
                {formatDuration(durations[phase])}
              </span>
            </div>
            <div className="mt-3 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
              <span>
                {data ? `${data.echoes.toLocaleString()} echoes · ${data.loss_pct.toFixed(1)}% loss` : 'Not sampled yet'}
              </span>
              <span className="font-medium" style={{ color: isSelected ? meta.color : undefined }}>
                {isSelected ? 'Viewing' : 'Inspect'}
              </span>
            </div>
          </button>
        )
      })}
    </div>
  )
}
