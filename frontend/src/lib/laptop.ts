export interface CounterSet {
  bytes: number
  packets: number
  errors: number
  drops: number
}

export interface NetworkInterface {
  name: string
  rx: CounterSet
  tx: CounterSet
}

export interface LaptopTelemetry {
  source: 'linux_kernel'
  environment: 'linux' | 'wsl'
  sample_time: number
  measured_at: number
  interfaces: NetworkInterface[]
  probe: {
    target: 'loopback' | 'gateway'
    measured_at: number
    sent: number
    received: number
    loss_pct: number
    rtt_ms: number | null
  } | null
}

export interface InterfaceRate {
  rxMbps: number | null
  txMbps: number | null
  drops: number | null
  errors: number | null
}

export const EMPTY_RATE: InterfaceRate = { rxMbps: null, txMbps: null, drops: null, errors: null }

export function interfaceRate(current: NetworkInterface, previous: NetworkInterface | undefined, seconds: number): InterfaceRate {
  if (!previous || !Number.isFinite(seconds) || seconds <= 0 || seconds > 15) return EMPTY_RATE
  const delta = (now: number, before: number) =>
    Number.isSafeInteger(now) && Number.isSafeInteger(before) && now >= before ? now - before : null
  const rx = delta(current.rx.bytes, previous.rx.bytes)
  const tx = delta(current.tx.bytes, previous.tx.bytes)
  const total = (name: 'drops' | 'errors') => {
    const a = delta(current.rx[name], previous.rx[name])
    const b = delta(current.tx[name], previous.tx[name])
    return a === null || b === null ? null : a + b
  }
  return {
    rxMbps: rx === null ? null : rx * 8 / seconds / 1_000_000,
    txMbps: tx === null ? null : tx * 8 / seconds / 1_000_000,
    drops: total('drops'),
    errors: total('errors'),
  }
}

export interface RatePoint { time: string; rx: number | null; tx: number | null }
export interface LaptopState {
  snapshot: LaptopTelemetry
  rates: Record<string, InterfaceRate>
  history: Record<string, RatePoint[]>
}

export function nextLaptopState(snapshot: LaptopTelemetry, previous: LaptopState | null): LaptopState {
  const rates: Record<string, InterfaceRate> = Object.create(null)
  const history: Record<string, RatePoint[]> = Object.create(null)
  const elapsed = previous ? snapshot.sample_time - previous.snapshot.sample_time : 0
  const time = new Date(snapshot.measured_at * 1000).toLocaleTimeString()
  for (const adapter of snapshot.interfaces) {
    const old = previous?.snapshot.interfaces.find((item) => item.name === adapter.name)
    const rate = interfaceRate(adapter, old, elapsed)
    rates[adapter.name] = rate
    const points = elapsed > 0 && elapsed <= 15 && old ? previous?.history[adapter.name] ?? [] : []
    history[adapter.name] = [...points.slice(-59), { time, rx: rate.rxMbps, tx: rate.txMbps }]
  }
  return { snapshot, rates, history }
}
