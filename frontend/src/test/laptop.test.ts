import { describe, expect, it, vi } from 'vitest'
import { interfaceRate, nextLaptopState, type NetworkInterface, type LaptopTelemetry } from '../lib/laptop'
import { NetChaosClient } from '../lib/api'
import { parseHash } from '../hooks/useHashRoute'

const adapter = (rx: number, tx: number, drops = 0): NetworkInterface => ({
  name: 'eth0',
  rx: { bytes: rx, packets: 1, errors: 0, drops },
  tx: { bytes: tx, packets: 2, errors: 0, drops: 0 },
})
const snapshot = (time: number, item: NetworkInterface): LaptopTelemetry => ({
  source: 'linux_kernel', environment: 'linux', sample_time: time, measured_at: 1000 + time,
  interfaces: [item], probe: null,
})

describe('real local telemetry', () => {
  it('measures throughput using actual elapsed time and counter deltas', () => {
    expect(interfaceRate(adapter(250_000, 500_000, 3), adapter(0, 0, 1), 2))
      .toEqual({ rxMbps: 1, txMbps: 2, drops: 2, errors: 0 })
  })
  it('never reports zero for a missing predecessor or reset counter', () => {
    expect(interfaceRate(adapter(1, 2), undefined, 1).rxMbps).toBeNull()
    expect(interfaceRate(adapter(1, 2), adapter(10, 20), 1).txMbps).toBeNull()
    expect(interfaceRate(adapter(1, 2), adapter(0, 0), 20).rxMbps).toBeNull()
  })
  it('bounds history and uses a fresh baseline on reconnect', () => {
    let state = nextLaptopState(snapshot(0, adapter(0, 0)), null)
    for (let n = 1; n <= 70; n++) state = nextLaptopState(snapshot(n, adapter(n * 1000, n * 1000)), state)
    expect(state.history.eth0).toHaveLength(60)
    expect(state.rates.eth0.rxMbps).toBe(0.008)
    const fresh = nextLaptopState(snapshot(100, adapter(100000, 100000)), state)
    expect(fresh.history.eth0).toHaveLength(1)
    expect(fresh.rates.eth0.rxMbps).toBeNull()
  })
  it('adds the laptop route and refuses a remote API URL without a fetch', async () => {
    expect(parseHash('#/laptop').name).toBe('laptop')
    const fetchMock = vi.spyOn(globalThis, 'fetch')
    try {
      await expect(new NetChaosClient('https://example.com').getLaptopTelemetry()).rejects.toThrow('loopback')
      expect(fetchMock).not.toHaveBeenCalled()
    } finally {
      fetchMock.mockRestore()
    }
  })
})
