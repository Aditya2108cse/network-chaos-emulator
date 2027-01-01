import { describe, expect, it } from 'vitest'
import { FIXTURE_COMPLETED, FIXTURE_PARTITION } from '../lib/fixtures'
import {
  checkMetricsBalance,
  formatDelta,
  formatMs,
  formatPercent,
} from '../lib/format'
import { getAllowedActions, isTerminalStatus } from '../types/api'

describe('formatting and contract invariants', () => {
  it('distinguishes null (unavailable) from valid zero ms', () => {
    expect(formatMs(null)).toBe('Unavailable')
    expect(formatMs(undefined)).toBe('Unavailable')
    expect(formatMs(0)).toBe('0.00 ms')
    expect(formatMs(20)).toBe('20.00 ms')
    expect(formatPercent(0)).toBe('0.00%')
  })

  it('preserves null when computing comparison deltas', () => {
    expect(formatDelta(null, 20, ' ms')).toEqual({ text: '—', direction: 'unavailable' })
    expect(formatDelta(20, null, ' ms')).toEqual({ text: '—', direction: 'unavailable' })
    expect(formatDelta(10, 20, ' ms')).toEqual({ text: '+10.00 ms', direction: 'up' })
    expect(formatDelta(20, 10, ' ms')).toEqual({ text: '−10.00 ms', direction: 'down' })
    expect(formatDelta(10, 10, ' ms')).toEqual({ text: '0.00 ms', direction: 'flat' })
  })

  it('verifies packet balance invariant on real fixtures', () => {
    const baselineCheck = checkMetricsBalance(FIXTURE_COMPLETED.result!.baseline)
    expect(baselineCheck.balanced).toBe(true)

    const partCheck = checkMetricsBalance(FIXTURE_PARTITION.result!.chaos!)
    expect(partCheck.balanced).toBe(true)
    expect(FIXTURE_PARTITION.result!.chaos!.rtt_ms).toBeNull()
  })

  it('drives button availability strictly from outer status', () => {
    expect(getAllowedActions('created')).toEqual(['start', 'cancel'])
    expect(getAllowedActions('running')).toEqual(['pause', 'stop', 'cancel'])
    expect(getAllowedActions('paused')).toEqual(['resume', 'stop', 'cancel'])
    expect(getAllowedActions('completed')).toEqual([])
    expect(getAllowedActions('stopped')).toEqual([])
    expect(getAllowedActions('cancelled')).toEqual([])
    expect(getAllowedActions('failed')).toEqual([])
    expect(isTerminalStatus('completed')).toBe(true)
    expect(isTerminalStatus('paused')).toBe(false)
  })
})
