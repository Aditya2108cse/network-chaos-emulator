import { useEffect, useState } from 'react'
import { ArrowUpRight, Laptop, ShieldCheck } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, CardHeader } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { type NetChaosClient, isLoopbackUrl } from '../lib/api'
import { EMPTY_RATE, nextLaptopState, type LaptopState } from '../lib/laptop'
import { PUBLIC_DEMO } from '../lib/storage'

const LOCAL_DASHBOARD = 'http://localhost:5173/#/laptop'
const fmt = (value: number | null, unit = '') =>
  value === null ? 'Unavailable' : value.toLocaleString(undefined, { maximumFractionDigits: 3 }) + unit

function LocalSetup() {
  return (
    <Card>
      <CardHeader title="Connect your own laptop" subtitle="Start NetChaos locally; the public website cannot read your network." />
      <div className="space-y-4 p-5 text-sm text-[var(--text-secondary)]">
        <Badge tone="teal"><ShieldCheck className="h-3.5 w-3.5" /> Local data stays on your laptop</Badge>
        <p>In Ubuntu/WSL, update your clone and start the local dashboard. Open the terminal in the repository root after installing dependencies from the setup guide.</p>
        <pre className="overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 font-mono text-xs">{'git pull --ff-only\nbash scripts/start-local.sh'}</pre>
        <a href={LOCAL_DASHBOARD} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-cyan)] px-4 py-2.5 text-sm font-semibold text-[#071521]">
          <Laptop className="h-4 w-4" /> Open local laptop monitor <ArrowUpRight className="h-4 w-4" />
        </a>
        <p className="text-xs">The link opens a different tab on your own computer (localhost); it does not tunnel your API or send telemetry to Vercel. For full setup, see the <a href="https://github.com/Aditya2108cse/network-chaos-emulator" target="_blank" rel="noreferrer" className="font-semibold underline">repository README</a>.</p>
      </div>
    </Card>
  )
}

function Metric({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4">
      <div className="text-xs text-[var(--text-muted)]">{label}</div>
      <div className="mt-2 break-words text-xl font-bold tabular-nums text-[var(--text-primary)]">{value}</div>
      <div className="mt-1 text-[11px] text-[var(--text-secondary)]">{note}</div>
    </div>
  )
}

function LiveLaptop({ client }: { client: NetChaosClient }) {
  const [data, setData] = useState<LaptopState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState('')
  useEffect(() => {
    let alive = true
    let nextTimer: ReturnType<typeof setTimeout> | undefined
    let activeRequest: AbortController | undefined
    const poll = async () => {
      activeRequest = new AbortController()
      const timeout = setTimeout(() => activeRequest?.abort(), 4000)
      try {
        const sample = await client.getLaptopTelemetry(activeRequest.signal)
        if (!alive) return
        setData((previous) => nextLaptopState(sample, previous))
        setError(null)
      } catch (err) {
        if (!alive) return
        setData(null)
        setError(err instanceof Error ? err.message : 'Local telemetry unavailable')
      } finally {
        clearTimeout(timeout)
        if (alive) nextTimer = setTimeout(() => void poll(), 1000)
      }
    }
    void poll()
    return () => {
      alive = false
      clearTimeout(nextTimer)
      activeRequest?.abort()
    }
  }, [client])

  const adapter = data?.snapshot.interfaces.find((item) => item.name === selected) ?? data?.snapshot.interfaces[0]
  const rate = adapter ? data?.rates[adapter.name] ?? EMPTY_RATE : EMPTY_RATE
  const probe = data?.snapshot.probe
  return (
    <div className="space-y-5">
      <Card>
        <CardHeader title="Actual laptop network" subtitle="Read-only kernel interface counters, sampled about once a second." action={
          <Badge tone={data ? 'teal' : error ? 'rose' : 'amber'} dot pulse={Boolean(data)}>
            {data ? 'LOCAL • MEASURED' : error ? 'DISCONNECTED' : 'CONNECTING'}
          </Badge>
        } />
        <div className="space-y-4 p-5">
          {error && <div role="alert" className="rounded-lg border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] p-3 text-sm text-[var(--accent-rose)]">{error}. Ensure the latest local backend is running. Retrying automatically.</div>}
          {data ? <>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <label className="block text-xs font-medium text-[var(--text-primary)]">Network interface
                <select value={adapter?.name ?? ''} onChange={(event) => setSelected(event.target.value)} className="nc-input mt-1 block min-w-40 rounded-lg px-3 py-2">
                  {data.snapshot.interfaces.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}
                </select>
              </label>
              <span className="text-xs text-[var(--text-muted)]">
                {data.snapshot.environment === 'wsl' ? 'WSL Linux network' : 'Linux network'} · Last sample {new Date(data.snapshot.measured_at * 1000).toLocaleTimeString()}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Metric label="Receive rate" value={fmt(rate.rxMbps, ' Mbps')} note="Measured byte delta / interval" />
              <Metric label="Transmit rate" value={fmt(rate.txMbps, ' Mbps')} note="Measured byte delta / interval" />
              <Metric label="Interface drops" value={fmt(rate.drops)} note="RX + TX drops since last sample" />
              <Metric label="Interface errors" value={fmt(rate.errors)} note="RX + TX errors since last sample" />
            </div>
            <div className="h-[260px] min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2" aria-label="Measured receive and transmit throughput over recent samples">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={adapter ? data.history[adapter.name] ?? [] : []} margin={{ top: 10, right: 12, bottom: 10, left: 8 }}>
                  <CartesianGrid stroke="var(--border-subtle)" strokeDasharray="3 3" />
                  <XAxis dataKey="time" tick={{ fontSize: 10, fill: 'var(--text-muted)' }} minTickGap={30} />
                  <YAxis tick={{ fontSize: 10, fill: 'var(--text-muted)' }} unit=" Mbps" width={72} />
                  <Tooltip contentStyle={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }} />
                  <Area type="monotone" dataKey="rx" name="Received (Mbps)" stroke="#2DD4BF" fill="#2DD4BF" fillOpacity={0.15} isAnimationActive={false} />
                  <Area type="monotone" dataKey="tx" name="Sent (Mbps)" stroke="#A78BFA" fill="#A78BFA" fillOpacity={0.12} isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            {adapter && <p className="text-xs text-[var(--text-secondary)]">Cumulative packets: {fmt(adapter.rx.packets)} received · {fmt(adapter.tx.packets)} transmitted.</p>}
          </> : <p className="text-sm text-[var(--text-secondary)]">Waiting for local kernel measurements; no sample values are fabricated.</p>}
          <p className="text-xs text-[var(--text-muted)]">These are counters reported by Linux, not end-to-end packet loss. WSL sees Linux/virtual adapters, not necessarily the Windows Wi-Fi adapter.</p>
        </div>
      </Card>
      <Card>
        <CardHeader title="Measured ICMP latency & unanswered probes" subtitle="Optional CLI probe · up to 20 recent actual ICMP requests" action={<Badge tone={probe ? 'teal' : 'neutral'}>{probe ? 'PROBE ACTIVE' : 'NO FRESH PROBE'}</Badge>} />
        <div className="space-y-4 p-5">
          {probe ? <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Metric label="Mean reply RTT" value={fmt(probe.rtt_ms, ' ms')} note={probe.target === 'gateway' ? 'Detected default gateway' : 'Loopback 127.0.0.1'} />
              <Metric label="Unanswered probes" value={fmt(probe.loss_pct, '%')} note="ICMP no-reply rate, not forwarding loss" />
              <Metric label="Replies" value={`${probe.received} / ${probe.sent}`} note="Rolling window of up to 20 probes" />
            </div>
            <p className="text-xs text-[var(--text-muted)]">Last probe: {new Date(probe.measured_at * 1000).toLocaleTimeString()}</p>
          </> : <p className="text-sm text-[var(--text-secondary)]">Start one optional probe in a separate WSL terminal. Data expires after eight seconds without a new sample.</p>}
          <pre className="overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 font-mono text-xs">{'python3 scripts/laptop_probe.py --loopback\n# Or, on a network you are authorized to test:\npython3 scripts/laptop_probe.py --gateway'}</pre>
          <p className="text-xs text-[var(--text-muted)]">No probes are launched by the webpage. Ctrl+C stops the CLI. ICMP may be blocked or deprioritized by a gateway; no response does not prove data loss. Loopback measures the local OS stack, not internet latency.</p>
        </div>
      </Card>
    </div>
  )
}

export function LaptopMonitorPage({ client }: { client: NetChaosClient }) {
  if (PUBLIC_DEMO || !isLoopbackUrl(window.location.origin) || !isLoopbackUrl(client.baseUrl)) return <LocalSetup />
  return <LiveLaptop client={client} />
}
