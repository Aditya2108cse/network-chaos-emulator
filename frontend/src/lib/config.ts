import type { Config } from '../types/api'

export const DEFAULT_CONFIG: Config = {
  duration: 60,
  pps: 1000,
  seed: 42,
  loss_model: 'bernoulli',
  delay_model: 'gaussian',
  latency_ms: 100,
  jitter_ms: 20,
  bandwidth_mbps: 0,
  loss_p: 5,
  duplicate_p: 0,
  corrupt_p: 0,
  reorder_p: 0,
  partition: false,
  per_flow: false,
  protocol: 'all',
  port: 0,
  address: '',
  direction: 'both',
  download_loss_p: -1,
  download_latency_ms: -1,
  download_bandwidth_mbps: -1,
  end_latency_ms: -1,
  end_bandwidth_mbps: -1,
}

export const PROFILE_NAME_PATTERN = /^[A-Za-z0-9_-]{1,64}$/

export interface PresetDefinition {
  id: string
  name: string
  badge: string
  accent: 'cyan' | 'teal' | 'purple' | 'amber' | 'rose'
  description: string
  expected: string
  config: Config
}

export const EXPERIMENT_PRESETS: PresetDefinition[] = [
  {
    id: 'acceptance-3s',
    name: 'Acceptance Check (3s)',
    badge: 'Baseline',
    accent: 'cyan',
    description: 'Exact handoff acceptance test: 3s, 100 pps, 10 ms latency, 0 jitter/loss.',
    expected: '100 echoes/phase · 20 ms chaos RTT · 10 ms residence · 0 ms baseline/recovery',
    config: {
      ...DEFAULT_CONFIG,
      duration: 3,
      pps: 100,
      seed: 42,
      latency_ms: 10,
      jitter_ms: 0,
      loss_p: 0,
    },
  },
  {
    id: 'partition-recovery',
    name: 'Partition & Recovery',
    badge: 'Outage',
    accent: 'rose',
    description: 'Drops 100% of targeted UDP echo packets during chaos, then restores cleanly.',
    expected: '100% chaos loss · unavailable (null) chaos RTT · full recovery',
    config: {
      ...DEFAULT_CONFIG,
      duration: 3,
      pps: 100,
      seed: 42,
      partition: true,
      latency_ms: 20,
      jitter_ms: 0,
      loss_p: 0,
    },
  },
  {
    id: 'gilbert-burst',
    name: 'Gilbert–Elliott Burst',
    badge: 'Burst Loss',
    accent: 'amber',
    description: 'Two-state Markov burst loss with correlated AR(1) delay (matches config/profile.json).',
    expected: '~3.75% expected burst loss · correlated ~50 ms delay legs',
    config: {
      ...DEFAULT_CONFIG,
      duration: 12,
      pps: 500,
      seed: 42,
      loss_model: 'gilbert-elliott',
      loss_p: 3.75,
      delay_model: 'correlated',
      latency_ms: 50,
      jitter_ms: 10,
    },
  },
  {
    id: 'asymmetric-ramp',
    name: 'Asymmetric Latency Ramp',
    badge: 'Ramp',
    accent: 'purple',
    description: 'Upload vs download override with linear latency ramp from 40 ms to 240 ms.',
    expected: 'Directional link asymmetry · progressive chaos latency slope',
    config: {
      ...DEFAULT_CONFIG,
      duration: 9,
      pps: 250,
      seed: 7,
      loss_p: 2,
      latency_ms: 40,
      jitter_ms: 8,
      bandwidth_mbps: 10,
      download_latency_ms: 80,
      download_loss_p: 0.5,
      end_latency_ms: 240,
      end_bandwidth_mbps: 2,
    },
  },
  {
    id: 'udp-port-filter',
    name: 'Targeted Port 8001',
    badge: 'Filter',
    accent: 'teal',
    description: 'Impairs only UDP service port 8001 (1 of 4 rotating simulated ports 8000–8003).',
    expected: '25% matched legs · 75% unaffected traffic passes cleanly',
    config: {
      ...DEFAULT_CONFIG,
      duration: 6,
      pps: 200,
      seed: 42,
      protocol: 'udp',
      port: 8001,
      address: '2001:db8::1',
      partition: true,
      latency_ms: 30,
      jitter_ms: 0,
      loss_p: 0,
    },
  },
]

export function getPhaseDurations(duration: number): {
  baseline: number
  chaos: number
  recovery: number
} {
  const safe = Math.max(3, Math.floor(duration || 3))
  const baseline = Math.floor(safe / 3)
  const recovery = Math.floor(safe / 3)
  const chaos = safe - baseline - recovery
  return { baseline, chaos, recovery }
}

export function isValidIpv4(value: string): boolean {
  const parts = value.split('.')
  if (parts.length !== 4) return false
  return parts.every((part) => {
    if (!/^\d{1,3}$/.test(part)) return false
    if (part.length > 1 && part.startsWith('0')) return false
    const num = Number(part)
    return num >= 0 && num <= 255
  })
}

export function isValidIpv6(value: string): boolean {
  if (!value.includes(':') || value.includes('%') || value.length > 45) return false
  // Handle optional IPv4 tail
  const ipv6Parts = value.split('::')
  if (ipv6Parts.length > 2) return false
  const validateGroup = (g: string) => /^[0-9a-fA-F]{1,4}$/.test(g)
  const left = ipv6Parts[0] ? ipv6Parts[0].split(':') : []
  const right = ipv6Parts.length === 2 && ipv6Parts[1] ? ipv6Parts[1].split(':') : []
  if (right.length > 0 && right[right.length - 1].includes('.')) {
    const tail = right.pop()!
    if (!isValidIpv4(tail)) return false
    if (!left.every(validateGroup) || !right.every(validateGroup)) return false
    return ipv6Parts.length === 2 ? left.length + right.length < 6 : left.length + right.length === 6
  }
  if (!left.every(validateGroup) || !right.every(validateGroup)) return false
  if (ipv6Parts.length === 2) {
    return left.length + right.length < 8
  }
  return left.length === 8
}

export function isValidIpAddress(value: string): boolean {
  if (value === '') return true
  if (value.includes('%')) return false
  return isValidIpv4(value) || isValidIpv6(value)
}

export type FieldErrors = Partial<Record<keyof Config | 'profileName' | '_form', string>>

export function validateConfig(config: Config): FieldErrors {
  const errors: FieldErrors = {}

  const checkInt = (key: keyof Config, min: number, max: number, label: string) => {
    const v = config[key] as number
    if (typeof v !== 'number' || !Number.isFinite(v) || !Number.isInteger(v)) {
      errors[key] = `${label} must be a whole number.`
    } else if (v < min || v > max) {
      errors[key] = `${label} must be between ${min} and ${max}.`
    }
  }

  const checkFloat = (key: keyof Config, min: number, max: number, label: string) => {
    const v = config[key] as number
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      errors[key] = `${label} must be a finite number.`
    } else if (v < min || v > max) {
      errors[key] = `${label} must be between ${min} and ${max}.`
    }
  }

  const checkOverride = (key: keyof Config, max: number, label: string) => {
    const v = config[key] as number
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      errors[key] = `${label} must be a finite number.`
    } else if (v > -1 && v < 0) {
      errors[key] = `${label} must be -1 (disabled/inherit) or >= 0.`
    } else if (v < -1 || v > max) {
      errors[key] = `${label} must be -1 or between 0 and ${max}.`
    }
  }

  checkInt('duration', 3, 3600, 'Duration')
  checkInt('pps', 1, 100000, 'Packet rate')
  checkInt('seed', 0, 4294967295, 'Seed')
  checkInt('port', 0, 65535, 'Port')

  checkFloat('latency_ms', 0, 3000, 'Latency')
  checkFloat('jitter_ms', 0, 1000, 'Jitter')
  checkFloat('bandwidth_mbps', 0, 100000, 'Bandwidth')
  checkFloat('loss_p', 0, 100, 'Loss')
  checkFloat('duplicate_p', 0, 100, 'Duplicate')
  checkFloat('corrupt_p', 0, 100, 'Corrupt')
  checkFloat('reorder_p', 0, 100, 'Reorder')

  checkOverride('download_loss_p', 100, 'Download loss')
  checkOverride('download_latency_ms', 3000, 'Download latency')
  checkOverride('download_bandwidth_mbps', 100000, 'Download bandwidth')
  checkOverride('end_latency_ms', 3000, 'End latency')
  checkOverride('end_bandwidth_mbps', 100000, 'End bandwidth')

  if (config.address.includes('%')) {
    errors.address = 'IPv6 scope IDs (e.g. %eth0) are unsupported.'
  } else if (config.address.length > 45) {
    errors.address = 'Address must be 45 characters or fewer.'
  } else if (!isValidIpAddress(config.address.trim())) {
    errors.address = 'Enter a valid IPv4 or IPv6 address, or leave empty for all.'
  }

  return errors
}

export function validateProfileName(name: string): string | null {
  if (!name) return 'Profile name is required.'
  if (!PROFILE_NAME_PATTERN.test(name)) {
    return 'Use 1–64 ASCII letters, digits, underscores, or hyphens.'
  }
  return null
}

export function sanitizeConfig<T extends Partial<Config>>(config: T): T {
  if (typeof config.address === 'string') {
    return {
      ...config,
      address: config.address.trim(),
    }
  }
  return { ...config }
}

export function summarizeConfigDiff(left: Config, right: Config): Array<{
  key: keyof Config
  left: string | number | boolean
  right: string | number | boolean
  changed: boolean
}> {
  const keys = Object.keys(DEFAULT_CONFIG) as Array<keyof Config>
  return keys.map((key) => ({
    key,
    left: left[key],
    right: right[key],
    changed: left[key] !== right[key],
  }))
}

export const CONFIG_FIELD_LABELS: Record<keyof Config, string> = {
  duration: 'Duration (s)',
  pps: 'Rate (req/s)',
  seed: 'Seed',
  loss_model: 'Loss Model',
  delay_model: 'Delay Model',
  latency_ms: 'Latency (ms)',
  jitter_ms: 'Jitter (ms)',
  bandwidth_mbps: 'Bandwidth (Mbps)',
  loss_p: 'Loss (%)',
  duplicate_p: 'Duplicate (%)',
  corrupt_p: 'Corrupt (%)',
  reorder_p: 'Reorder (%)',
  partition: 'Partition',
  per_flow: 'Per-Flow Shaping',
  protocol: 'Protocol Filter',
  port: 'Port Filter',
  address: 'Address Filter',
  direction: 'Direction',
  download_loss_p: 'Download Loss (%)',
  download_latency_ms: 'Download Latency (ms)',
  download_bandwidth_mbps: 'Download Bandwidth (Mbps)',
  end_latency_ms: 'End Latency Ramp (ms)',
  end_bandwidth_mbps: 'End Bandwidth Ramp (Mbps)',
}
