import type { ExperimentStatus, PhaseName } from '../../types/api'
import { Badge, type AccentTone } from './Badge'

const STATUS_META: Record<
  ExperimentStatus,
  { label: string; tone: AccentTone; dot: boolean; pulse: boolean }
> = {
  created: { label: 'Created', tone: 'purple', dot: true, pulse: false },
  running: { label: 'Running', tone: 'cyan', dot: true, pulse: true },
  paused: { label: 'Paused', tone: 'amber', dot: true, pulse: false },
  completed: { label: 'Completed', tone: 'teal', dot: true, pulse: false },
  stopped: { label: 'Stopped', tone: 'amber', dot: true, pulse: false },
  cancelled: { label: 'Cancelled', tone: 'neutral', dot: true, pulse: false },
  failed: { label: 'Failed', tone: 'rose', dot: true, pulse: false },
}

export function StatusBadge({ status }: { status: ExperimentStatus }) {
  const meta = STATUS_META[status]
  return (
    <Badge tone={meta.tone} dot={meta.dot} pulse={meta.pulse}>
      {meta.label}
    </Badge>
  )
}

const PHASE_META: Record<PhaseName, { label: string; tone: AccentTone }> = {
  baseline: { label: 'Baseline', tone: 'teal' },
  chaos: { label: 'Chaos', tone: 'amber' },
  recovery: { label: 'Recovery', tone: 'cyan' },
}

export function PhaseBadge({ phase }: { phase: PhaseName }) {
  const meta = PHASE_META[phase]
  return <Badge tone={meta.tone}>{meta.label}</Badge>
}
