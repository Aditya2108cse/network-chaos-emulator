import { useState } from 'react'
import { Download, ExternalLink, FileDown, FileText, RefreshCw } from 'lucide-react'
import { describeApiError, NetChaosClient, triggerBlobDownload } from '../lib/api'
import { formatDuration, formatInt, formatMbps, formatMs, formatPercent } from '../lib/format'
import {
  PHASE_ORDER,
  REPORT_FORMATS,
  type Experiment,
  type ReportFormat,
} from '../types/api'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card, CardHeader } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { ErrorBanner } from '../components/ui/ErrorBanner'
import { StatusBadge } from '../components/ui/StatusBadge'

interface ReportsPageProps {
  client: NetChaosClient
  experiments: Experiment[]
  demoMode: boolean
  onToast: (tone: 'info' | 'success' | 'warning' | 'error', title: string, desc?: string) => void
}

export function ReportsPage({ client, experiments, demoMode, onToast }: ReportsPageProps) {
  const [selectedId, setSelectedId] = useState<number | undefined>(experiments[0]?.id)
  const [previewFmt, setPreviewFmt] = useState<'json' | 'csv' | 'txt' | 'metrics' | null>(null)
  const [previewText, setPreviewText] = useState<string>('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const selected = experiments.find((e) => e.id === selectedId) ?? experiments[0] ?? null

  if (!selected) {
    return (
      <EmptyState
        icon={<FileDown className="h-5 w-5" />}
        title="No experiments to export"
        description="Run a simulation first to generate JSON, CSV, TXT, and PDF reports from the backend."
      />
    )
  }

  const handleDownload = async (fmt: ReportFormat) => {
    setError(null)
    if (demoMode) {
      if (fmt === 'json' || fmt === 'txt') {
        const blob = new Blob([JSON.stringify(selected, null, 2)], {
          type: fmt === 'json' ? 'application/json' : 'text/plain',
        })
        triggerBlobDownload(blob, `netchaos-demo-fixture-${selected.id}.${fmt}`)
        onToast('info', `Downloaded demo ${fmt.toUpperCase()}`, 'Offline fixture data only.')
      } else {
        onToast('warning', 'Live backend required', `Use the live local backend to download server-generated ${fmt.toUpperCase()} reports.`)
      }
      return
    }
    try {
      setLoading(true)
      const { blob, filename } = await client.fetchReportBlob(selected.id, fmt)
      triggerBlobDownload(blob, filename)
      onToast('success', `Downloaded ${fmt.toUpperCase()} report`, filename)
    } catch (err) {
      const msg = describeApiError(err)
      setError(msg)
      onToast('error', 'Download failed', msg)
    } finally {
      setLoading(false)
    }
  }

  const handlePreview = async (kind: 'json' | 'csv' | 'txt' | 'metrics') => {
    setError(null)
    setPreviewFmt(kind)
    if (demoMode) {
      if (kind === 'json' || kind === 'txt') {
        setPreviewText(JSON.stringify(selected, null, 2))
      } else if (kind === 'csv') {
        setPreviewText('Run NetChaos locally to generate server CSV exports.')
      } else {
        setPreviewText('Run NetChaos locally to inspect live /metrics Prometheus exposition text.')
      }
      return
    }
    try {
      setLoading(true)
      if (kind === 'metrics') {
        const text = await client.fetchMetrics()
        setPreviewText(text)
      } else {
        const { blob } = await client.fetchReportBlob(selected.id, kind)
        setPreviewText(await blob.text())
      }
    } catch (err) {
      setError(describeApiError(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader
          title="Export Experiment Reports"
          subtitle="Direct downloads from GET /experiments/{id}/report/{json|csv|txt|pdf}"
          action={
            <select
              aria-label="Select experiment for report export"
              value={selected.id}
              onChange={(e) => {
                setSelectedId(Number(e.target.value))
                setPreviewFmt(null)
                setPreviewText('')
              }}
              className="nc-input rounded-xl px-3 py-1.5 text-xs font-mono"
            >
              {experiments.map((e) => (
                <option key={e.id} value={e.id}>
                  #{e.id} · {e.status} · {formatDuration(e.config.duration)}
                </option>
              ))}
            </select>
          }
        />
        <div className="p-5 space-y-5">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <span className="font-mono font-bold text-[var(--text-primary)]">
              Experiment #{selected.id}
            </span>
            <StatusBadge status={selected.status} />
            <Badge tone="amber">SIMULATION</Badge>
            <span className="text-[var(--text-muted)] font-mono">
              Seed {selected.config.seed} · Created {selected.created} UTC
            </span>
          </div>

          {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {REPORT_FORMATS.map((item) => (
              <div
                key={item.format}
                className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-[var(--text-primary)]">{item.label}</span>
                    <Badge tone="cyan">{item.mime.split('/')[1]}</Badge>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
                    {item.description}
                  </p>
                </div>
                <div className="mt-4 flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="primary"
                    className="flex-1"
                    disabled={loading}
                    onClick={() => handleDownload(item.format)}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </Button>
                  {item.format !== 'pdf' ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handlePreview(item.format as 'json' | 'csv' | 'txt')}
                    >
                      <FileText className="h-3.5 w-3.5" />
                      Preview
                    </Button>
                  ) : !demoMode ? (
                    <a
                      href={client.getReportUrl(selected.id, 'pdf')}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open
                    </a>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      </Card>

      {/* Phase Summary Table */}
      <Card>
        <CardHeader
          title="Report Phase Summary"
          subtitle="Matches rows exported by GET /experiments/{id}/report/csv"
        />
        <div className="overflow-x-auto p-5">
          {!selected.result ? (
            <p className="text-xs text-[var(--text-muted)]">
              No phase results exist yet for Experiment #{selected.id}.
            </p>
          ) : (
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-2 pr-3 font-medium">Phase</th>
                  <th className="py-2 pr-3 font-medium">Sent</th>
                  <th className="py-2 pr-3 font-medium">Recv</th>
                  <th className="py-2 pr-3 font-medium">Drop</th>
                  <th className="py-2 pr-3 font-medium">Echoes</th>
                  <th className="py-2 pr-3 font-medium">RTT</th>
                  <th className="py-2 pr-3 font-medium">Residence</th>
                  <th className="py-2 pr-3 font-medium">Loss</th>
                  <th className="py-2 text-right font-medium">Throughput</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] font-mono tabular-nums">
                {PHASE_ORDER.map((phase) => {
                  const m = selected.result?.[phase]
                  if (!m) return null
                  return (
                    <tr key={phase}>
                      <td className="py-2.5 pr-3 font-sans font-semibold capitalize text-[var(--text-primary)]">
                        {phase}
                      </td>
                      <td className="py-2.5 pr-3 text-[var(--text-secondary)]">{formatInt(m.sent)}</td>
                      <td className="py-2.5 pr-3 text-[var(--accent-teal)]">{formatInt(m.received)}</td>
                      <td className="py-2.5 pr-3 text-[var(--accent-rose)]">{formatInt(m.dropped)}</td>
                      <td className="py-2.5 pr-3 text-[var(--text-secondary)]">{formatInt(m.echoes)}</td>
                      <td className={`py-2.5 pr-3 ${m.rtt_ms === null ? 'font-sans italic text-[var(--text-muted)]' : 'text-[var(--accent-cyan)]'}`}>
                        {formatMs(m.rtt_ms)}
                      </td>
                      <td className="py-2.5 pr-3 text-[var(--accent-purple)]">{formatMs(m.processing_ms)}</td>
                      <td className="py-2.5 pr-3">{formatPercent(m.loss_pct)}</td>
                      <td className="py-2.5 text-right">{formatMbps(m.throughput_mbps)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      </Card>

      {/* Prometheus Metrics & Live Preview */}
      <Card>
        <CardHeader
          title={previewFmt === 'metrics' ? 'Prometheus Scrape Output (/metrics)' : previewFmt ? `${previewFmt.toUpperCase()} Report Preview` : 'Scraper & Format Preview'}
          subtitle="GET /metrics exposes text/plain 0.0.4 gauges for scrapers."
          action={
            <Button
              size="sm"
              variant="secondary"
              disabled={loading}
              onClick={() => handlePreview('metrics')}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Inspect /metrics
            </Button>
          }
        />
        <div className="p-5">
          {previewFmt ? (
            <pre className="max-h-96 overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 font-mono text-xs leading-relaxed text-[var(--text-secondary)]">
              {loading ? 'Loading preview…' : previewText}
            </pre>
          ) : (
            <p className="text-xs text-[var(--text-muted)]">
              Choose Preview on JSON, CSV, or TXT above, or click “Inspect /metrics” to view live Prometheus gauges.
            </p>
          )}
        </div>
      </Card>
    </div>
  )
}
