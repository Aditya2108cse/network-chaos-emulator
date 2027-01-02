import { useState } from 'react'
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  FlaskConical,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  Terminal,
} from 'lucide-react'
import { describeApiError, isLoopbackUrl, NetChaosClient } from '../lib/api'
import { DEFAULT_API_BASE_URL, PUBLIC_DEMO, type AppSettings, type ThemeMode } from '../lib/storage'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card, CardHeader } from '../components/ui/Card'

interface SettingsHelpPageProps {
  settings: AppSettings
  theme: ThemeMode
  onUpdateSettings: (patch: Partial<AppSettings>) => void
  onToggleTheme: () => void
  onReconnect: () => void
}

export function SettingsHelpPage({
  settings,
  theme,
  onUpdateSettings,
  onToggleTheme,
  onReconnect,
}: SettingsHelpPageProps) {
  const [urlDraft, setUrlDraft] = useState(settings.apiBaseUrl)
  const [diag, setDiag] = useState<{
    status: 'idle' | 'running' | 'ok' | 'error'
    details: string
  }>({ status: 'idle', details: '' })

  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173'
  const isLoopback = isLoopbackUrl(urlDraft)

  const handleSaveUrl = () => {
    const clean = urlDraft.trim().replace(/\/+$/, '')
    onUpdateSettings({ apiBaseUrl: clean, demoMode: false })
    onReconnect()
  }

  const runDiagnostics = async () => {
    setDiag({ status: 'running', details: 'Checking /openapi.json, /experiments, and /metrics…' })
    const probe = new NetChaosClient(urlDraft.trim().replace(/\/+$/, ''))
    try {
      const [openapi, exps, metrics] = await Promise.all([
        probe.fetchOpenApi(),
        probe.listExperiments(1, 0),
        probe.fetchMetrics(),
      ])
      const title = String((openapi.info as { title?: string } | undefined)?.title ?? 'NetChaos')
      const lines = metrics.trim().split('\n').length
      setDiag({
        status: 'ok',
        details: `OK · API "${title}" reachable · ${exps.length} sample row(s) returned · /metrics returned ${lines} lines.`,
      })
    } catch (err) {
      setDiag({ status: 'error', details: describeApiError(err) })
    }
  }

  return (
    <div className="space-y-5">
      {/* Connection & Mode */}
      {PUBLIC_DEMO ? (
        <Card>
          <CardHeader title="Public Demo" subtitle="Explore the dashboard with recorded sample experiments." />
          <div className="space-y-3 p-5 text-xs leading-relaxed text-[var(--text-secondary)]">
            <Badge tone="amber">READ-ONLY DEMO</Badge>
            <p>This hosted version uses offline fixtures, not live measurements. It never connects to a network emulator or a visitor's local API.</p>
            <p>To run new experiments, save profiles, or generate server reports, clone the repository and follow the local setup instructions.</p>
            <a href="https://github.com/Aditya2108cse/network-chaos-emulator" target="_blank" rel="noreferrer" className="font-medium text-[var(--accent-cyan)] underline">Open project and local setup instructions</a>
          </div>
        </Card>
      ) : (
      <Card>
        <CardHeader
          title="Backend Connection"
          subtitle="Keep the unauthenticated FastAPI service bound to loopback (127.0.0.1)."
        />
        <div className="space-y-5 p-5">
          <div className="space-y-2 max-w-xl">
            <label htmlFor="api-base-url" className="text-xs font-medium text-[var(--text-primary)]">
              API Base URL
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                id="api-base-url"
                type="url"
                value={urlDraft}
                onChange={(e) => setUrlDraft(e.target.value)}
                className="nc-input flex-1 min-w-[240px] rounded-xl px-3 py-2 text-xs font-mono"
              />
              <Button variant="primary" size="sm" onClick={handleSaveUrl}>
                Save & Connect
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setUrlDraft(DEFAULT_API_BASE_URL)
                  onUpdateSettings({ apiBaseUrl: DEFAULT_API_BASE_URL })
                }}
              >
                Reset
              </Button>
            </div>
            {!isLoopback && (
              <div className="flex items-start gap-2 rounded-lg border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] px-3 py-2 text-[11px] text-[var(--accent-rose)]">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  This URL is not a loopback address. NetChaos has no authentication — do not expose the local API publicly.
                </span>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 text-xs space-y-2">
            <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
              <Terminal className="h-4 w-4 text-[var(--accent-cyan)]" />
              Exact Origin Match Required (CORS & 403)
            </div>
            <p className="text-[var(--text-muted)]">
              Your browser origin is <code className="font-mono text-[var(--accent-cyan)]">{origin}</code>.{' '}
              Note that <code className="font-mono">localhost</code> and <code className="font-mono">127.0.0.1</code>{' '}
              are distinct origins. Start the backend with:
            </p>
            <pre className="overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 font-mono text-[11px] text-[var(--text-secondary)]">
{`NETCHAOS_ORIGIN=${origin} .venv/bin/uvicorn backend.app:app --host 127.0.0.1 --port 8000 --workers 1`}
            </pre>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button size="sm" variant="secondary" onClick={runDiagnostics}>
                <RefreshCw className="h-3.5 w-3.5" />
                Run Connection Test
              </Button>
              {diag.status === 'ok' && (
                <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--accent-teal)]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {diag.details}
                </span>
              )}
              {diag.status === 'error' && (
                <span className="text-[11px] text-[var(--accent-rose)]">{diag.details}</span>
              )}
              {diag.status === 'running' && (
                <span className="text-[11px] text-[var(--text-muted)]">{diag.details}</span>
              )}
            </div>
          </div>

          {/* Demo mode toggle */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)]/50 px-4 py-3.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <FlaskConical className="mt-0.5 h-4 w-4 text-[var(--accent-amber)] shrink-0" />
              <div className="text-xs">
                <div className="font-semibold text-[var(--text-primary)]">
                  Offline Demo Fixtures Mode
                </div>
                <p className="text-[var(--text-muted)]">
                  Loads verified sample records from <code className="font-mono">docs/examples/</code> so you can explore the UI without running Uvicorn. Clearly marked as demo data.
                </p>
              </div>
            </div>
            <Button
              size="sm"
              variant={settings.demoMode ? 'amber' : 'secondary'}
              onClick={() => onUpdateSettings({ demoMode: !settings.demoMode })}
            >
              {settings.demoMode ? 'Disable Demo Mode' : 'Enable Demo Mode'}
            </Button>
          </div>
        </div>
      </Card>
      )}

      {/* Appearance & Accessibility */}
      <Card>
        <CardHeader
          title="Appearance & Accessibility"
          subtitle="Theme and display preferences are stored locally in your browser."
        />
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4">
            <div>
              <div className="text-xs font-semibold text-[var(--text-primary)]">Color Theme</div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Currently {theme === 'dark' ? 'Dark Navy' : 'Light'}
              </div>
            </div>
            <Button size="sm" variant="secondary" onClick={onToggleTheme}>
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              Switch to {theme === 'dark' ? 'Light' : 'Dark'}
            </Button>
          </div>

          <label className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 cursor-pointer">
            <div>
              <div className="text-xs font-semibold text-[var(--text-primary)]">Compact Table Rows</div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Tighter vertical spacing on Experiment History
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.compactTables}
              onChange={(e) => onUpdateSettings({ compactTables: e.target.checked })}
              className="h-4 w-4 accent-[var(--accent-cyan)]"
            />
          </label>
        </div>
      </Card>

      {/* Concept Guide */}
      <Card>
        <CardHeader
          title="NetChaos Concept Guide"
          subtitle="Key terminology, models, and security boundaries"
          action={<BookOpen className="h-4 w-4 text-[var(--accent-cyan)]" />}
        />
        <div className="grid gap-4 p-5 text-xs leading-relaxed text-[var(--text-secondary)] md:grid-cols-2">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 space-y-1.5">
            <h3 className="font-semibold text-[var(--text-primary)]">RTT vs. Residence Time</h3>
            <p>
              <strong>Echo RTT (<code className="font-mono">rtt_ms</code>)</strong> averages completed original
              request→reply pairs across both legs. With 10 ms latency each way and zero jitter, expect{' '}
              <span className="text-[var(--accent-cyan)] font-mono">20.00 ms</span> RTT.{' '}
              <strong>Residence (<code className="font-mono">processing_ms</code>)</strong> is the single-leg
              queue/link dwell time (<span className="text-[var(--accent-purple)] font-mono">10.00 ms</span>).
              When no echo pairs complete (e.g., partition), RTT is <code className="font-mono">null</code> (Unavailable),
              never zero.
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 space-y-1.5">
            <h3 className="font-semibold text-[var(--text-primary)]">Loss & Delay Models</h3>
            <p>
              <strong>Bernoulli</strong> drops each packet independently. <strong>Gilbert–Elliott</strong> uses
              a calibrated two-state Markov chain (good→bad <code className="font-mono">0.32p</code>, bad→good{' '}
              <code className="font-mono">0.32(1-p)</code>) to model realistic burst losses. Delay models include
              Gaussian, AR(1) Correlated (α = 0.85), Uniform, and centered Exponential noise clamped at ≥ 0 ms.
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 space-y-1.5">
            <h3 className="font-semibold text-[var(--text-primary)]">Synthetic UDP Echo Filters</h3>
            <p>
              The simulator generates 1200-byte UDP flows alternating{' '}
              <code className="font-mono">192.0.2.1/2</code> (IPv4) and{' '}
              <code className="font-mono">2001:db8::1/2</code> (IPv6) across ports{' '}
              <code className="font-mono">8000–8003</code>. Filters targeting <strong>TCP</strong> or{' '}
              <strong>ICMP</strong> match zero synthetic packets during simulation.
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
              <ShieldCheck className="h-4 w-4 text-[var(--accent-teal)]" />
              Safety & Live Adapter Boundary
            </div>
            <p>
              HTTP endpoints invoke only <code className="font-mono">build/chaos_emulator --simulate --paced --config -</code>.
              No shell, filesystem, TUN, or NFQUEUE privilege controls exist in this UI. Authorized Linux lab
              operators run <code className="font-mono">scripts/lab.sh</code> or{' '}
              <code className="font-mono">scripts/queue-lab.sh</code> separately inside disposable namespaces.
            </p>
          </div>
        </div>

        <div className="border-t border-[var(--border-subtle)] px-5 py-3.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
          <span className="font-semibold text-[var(--text-secondary)]">Keyboard shortcuts:</span>
          {[
            ['Alt+1', 'Overview'],
            ['Alt+2', 'Builder'],
            ['Alt+3', 'Live'],
            ['Alt+4', 'Profiles'],
            ['Alt+5', 'History'],
            ['Alt+6', 'Compare'],
            ['Alt+7', 'Reports'],
            ['Alt+8', 'Settings'],
            ['Alt+9', 'Laptop Monitor'],
          ].map(([key, label]) => (
            <Badge key={key} tone="neutral">
              <span className="font-mono">{key}</span> {label}
            </Badge>
          ))}
        </div>
      </Card>
    </div>
  )
}
