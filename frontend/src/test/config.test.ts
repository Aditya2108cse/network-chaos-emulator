import { describe, expect, it } from 'vitest'
import {
  DEFAULT_CONFIG,
  EXPERIMENT_PRESETS,
  getPhaseDurations,
  isValidIpAddress,
  summarizeConfigDiff,
  validateConfig,
  validateProfileName,
} from '../lib/config'

describe('config validation and helpers', () => {
  it('accepts default config and all built-in presets', () => {
    expect(validateConfig(DEFAULT_CONFIG)).toEqual({})
    for (const preset of EXPERIMENT_PRESETS) {
      expect(validateConfig(preset.config)).toEqual({})
    }
  })

  it('calculates phase durations matching engine rules', () => {
    expect(getPhaseDurations(3)).toEqual({ baseline: 1, chaos: 1, recovery: 1 })
    expect(getPhaseDurations(10)).toEqual({ baseline: 3, chaos: 4, recovery: 3 })
    expect(getPhaseDurations(60)).toEqual({ baseline: 20, chaos: 20, recovery: 20 })
  })

  it('rejects out-of-range numbers, fractional ints, and invalid overrides', () => {
    const errors = validateConfig({
      ...DEFAULT_CONFIG,
      duration: 2,
      pps: 0,
      seed: -1,
      port: 70000,
      loss_p: 101,
      download_loss_p: -0.1,
      end_latency_ms: -0.5,
      address: 'fe80::1%eth0',
    })
    expect(errors.duration).toBeDefined()
    expect(errors.pps).toBeDefined()
    expect(errors.seed).toBeDefined()
    expect(errors.port).toBeDefined()
    expect(errors.loss_p).toBeDefined()
    expect(errors.download_loss_p).toBeDefined()
    expect(errors.end_latency_ms).toBeDefined()
    expect(errors.address).toContain('scope')
  })

  it('validates IPv4 and IPv6 addresses strictly', () => {
    expect(isValidIpAddress('')).toBe(true)
    expect(isValidIpAddress('192.0.2.1')).toBe(true)
    expect(isValidIpAddress('2001:db8::1')).toBe(true)
    expect(isValidIpAddress('::1')).toBe(true)
    expect(isValidIpAddress('999.0.0.1')).toBe(false)
    expect(isValidIpAddress('xyz')).toBe(false)
    expect(isValidIpAddress('fe80::1%eth0')).toBe(false)
  })

  it('validates profile names per API contract', () => {
    expect(validateProfileName('slow_link-1')).toBeNull()
    expect(validateProfileName('')).not.toBeNull()
    expect(validateProfileName('bad name with spaces')).not.toBeNull()
    expect(validateProfileName('a'.repeat(65))).not.toBeNull()
  })

  it('summarizes configuration differences accurately', () => {
    const diff = summarizeConfigDiff(DEFAULT_CONFIG, {
      ...DEFAULT_CONFIG,
      latency_ms: 250,
      partition: true,
    })
    const changed = diff.filter((row) => row.changed).map((row) => row.key)
    expect(changed.sort()).toEqual(['latency_ms', 'partition'])
  })
})
