export type LossModel = 'bernoulli' | 'gilbert-elliott'
export type DelayModel = 'gaussian' | 'correlated' | 'uniform' | 'exponential'
export type ProtocolFilter = 'all' | 'udp' | 'icmp' | 'tcp'
export type DirectionFilter = 'both' | 'upload' | 'download'
export type PhaseName = 'baseline' | 'chaos' | 'recovery'

export type ExperimentStatus =
  | 'created'
  | 'running'
  | 'paused'
  | 'stopped'
  | 'cancelled'
  | 'failed'
  | 'completed'

export type SnapshotStatus = 'running' | 'completed' | 'stopped'
export type ControlAction = 'start' | 'pause' | 'resume' | 'stop' | 'cancel'
export type ReportFormat = 'json' | 'csv' | 'txt' | 'pdf'

export interface Config {
  duration: number
  pps: number
  seed: number
  loss_model: LossModel
  delay_model: DelayModel
  latency_ms: number
  jitter_ms: number
  bandwidth_mbps: number
  loss_p: number
  duplicate_p: number
  corrupt_p: number
  reorder_p: number
  partition: boolean
  per_flow: boolean
  protocol: ProtocolFilter
  port: number
  address: string
  direction: DirectionFilter
  download_loss_p: number
  download_latency_ms: number
  download_bandwidth_mbps: number
  end_latency_ms: number
  end_bandwidth_mbps: number
}

export interface Metrics {
  sent: number
  matched: number
  received: number
  dropped: number
  overflow: number
  duplicates: number
  corrupted: number
  reordered: number
  in_flight: number
  loss_pct: number
  processing_ms: number
  rtt_ms: number | null
  echoes: number
  throughput_mbps: number
}

export interface Snapshot {
  mode: 'simulation'
  seed: number
  phase: PhaseName
  status: SnapshotStatus
  baseline: Metrics
  chaos: Metrics | null
  recovery: Metrics | null
}

export interface Experiment {
  id: number
  created: string
  status: ExperimentStatus
  config: Config
  result: Snapshot | null
}

export interface ValidationIssue {
  loc: Array<string | number>
  msg: string
  type: string
}

export interface TelemetrySample {
  seq: number
  timestamp: number
  timeLabel: string
  phase: PhaseName
  rtt_ms: number | null
  processing_ms: number
  loss_pct: number
  throughput_mbps: number
  sent: number
  received: number
  dropped: number
  overflow: number
  duplicates: number
  corrupted: number
  reordered: number
  in_flight: number
  echoes: number
}

export type ProfilesMap = Record<string, Config>

export const TERMINAL_STATUSES: ReadonlySet<ExperimentStatus> = new Set([
  'completed',
  'stopped',
  'cancelled',
  'failed',
])

export function isTerminalStatus(status: ExperimentStatus): boolean {
  return TERMINAL_STATUSES.has(status)
}

export function getAllowedActions(status: ExperimentStatus): ControlAction[] {
  switch (status) {
    case 'created':
      return ['start', 'cancel']
    case 'running':
      return ['pause', 'stop', 'cancel']
    case 'paused':
      return ['resume', 'stop', 'cancel']
    default:
      return []
  }
}

export const PHASE_ORDER: readonly PhaseName[] = ['baseline', 'chaos', 'recovery']

export const REPORT_FORMATS: ReadonlyArray<{
  format: ReportFormat
  label: string
  mime: string
  description: string
}> = [
  {
    format: 'json',
    label: 'JSON',
    mime: 'application/json',
    description: 'Full structured experiment record with config and phase summaries.',
  },
  {
    format: 'csv',
    label: 'CSV',
    mime: 'text/csv',
    description: 'One flat row per available phase with all metric columns.',
  },
  {
    format: 'txt',
    label: 'TXT',
    mime: 'text/plain',
    description: 'Formatted plain-text JSON record suitable for archiving.',
  },
  {
    format: 'pdf',
    label: 'PDF',
    mime: 'application/pdf',
    description: 'Printable ReportLab-generated document of the experiment record.',
  },
]
