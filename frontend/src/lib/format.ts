import type { Config, Metrics } from '../types/api'

export function formatMs(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return 'Unavailable'
  }
  return `${value.toFixed(digits)} ms`
}

export function formatPercent(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return 'Unavailable'
  }
  return `${value.toFixed(digits)}%`
}

export function formatMbps(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return 'Unavailable'
  }
  return `${value.toFixed(digits)} Mbps`
}

export function formatInt(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '—'
  }
  return Math.round(value).toLocaleString('en-US')
}

export function formatDelta(
  left: number | null | undefined,
  right: number | null | undefined,
  unit = '',
  digits = 2,
): { text: string; direction: 'up' | 'down' | 'flat' | 'unavailable' } {
  if (
    left === null ||
    left === undefined ||
    right === null ||
    right === undefined ||
    Number.isNaN(left) ||
    Number.isNaN(right)
  ) {
    return { text: '—', direction: 'unavailable' }
  }
  const diff = right - left
  if (Math.abs(diff) < 1e-9) {
    return { text: `0${digits > 0 ? '.' + '0'.repeat(digits) : ''}${unit}`, direction: 'flat' }
  }
  const sign = diff > 0 ? '+' : '−'
  const formatted = Math.abs(diff).toFixed(digits)
  return {
    text: `${sign}${formatted}${unit}`,
    direction: diff > 0 ? 'up' : 'down',
  }
}

export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return s === 0 ? `${m}m` : `${m}m ${s}s`
}

export function formatConfigValue(key: keyof Config, value: string | number | boolean): string {
  if (typeof value === 'boolean') return value ? 'Enabled' : 'Disabled'
  if (key === 'address') return value === '' ? 'All endpoints' : String(value)
  if (key === 'port') return value === 0 ? 'All ports' : String(value)
  if (key === 'bandwidth_mbps') return value === 0 ? 'Unlimited' : `${value} Mbps`
  if (
    key === 'download_loss_p' ||
    key === 'download_latency_ms' ||
    key === 'download_bandwidth_mbps'
  ) {
    return value === -1 ? 'Inherit base' : key === 'download_loss_p' ? `${value}%` : key === 'download_latency_ms' ? `${value} ms` : `${value} Mbps`
  }
  if (key === 'end_latency_ms' || key === 'end_bandwidth_mbps') {
    return value === -1 ? 'Disabled' : key === 'end_latency_ms' ? `${value} ms` : `${value} Mbps`
  }
  return String(value)
}

export interface BalanceCheck {
  lhs: number
  rhs: number
  balanced: boolean
  diff: number
}

/**
 * Contract invariant from docs/API.md:
 * sent + duplicates === received + dropped + in_flight
 */
export function checkMetricsBalance(m: Metrics): BalanceCheck {
  const lhs = m.sent + m.duplicates
  const rhs = m.received + m.dropped + m.in_flight
  const diff = lhs - rhs
  return { lhs, rhs, balanced: diff === 0, diff }
}

export function formatShortTime(ts: number): string {
  const d = new Date(ts)
  return d.toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}
