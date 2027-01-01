import { useEffect, useState, type ReactNode } from 'react'
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Dices,
  Play,
  PlusCircle,
  RotateCcw,
} from 'lucide-react'
import {
  DEFAULT_CONFIG,
  EXPERIMENT_PRESETS,
  getPhaseDurations,
  sanitizeConfig,
  validateConfig,
  validateProfileName,
  type FieldErrors,
} from '../lib/config'
import { ApiError, describeApiError } from '../lib/api'
import { formatDuration } from '../lib/format'
import type { Config, DelayModel, DirectionFilter, LossModel, ProtocolFilter } from '../types/api'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card, CardHeader } from '../components/ui/Card'
import { ErrorBanner } from '../components/ui/ErrorBanner'
import { EchoTopology } from '../components/topology/EchoTopology'

interface BuilderPageProps {
  initialConfig: Config
  onCreate: (config: Config, startImmediately: boolean) => Promise<void>
  onSaveProfile: (name: string, config: Config) => Promise<void>
  backendStatus: 'connected' | 'offline' | 'demo'
}

function Field({
  label,
  hint,
  error,
  htmlFor,
  className = '',
  children,
}: {
  label: string
  hint?: string
  error?: string
  htmlFor?: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={htmlFor} className="text-xs font-medium text-[var(--text-primary)]">
          {label}
        </label>
        {hint && <span className="text-[10px] text-[var(--text-muted)]">{hint}</span>}
      </div>
      {children}
      {error && (
        <p role="alert" className="text-[11px] font-medium text-[var(--accent-rose)]">
          {error}
        </p>
      )}
    </div>
  )
}

export function BuilderPage({
  initialConfig,
  onCreate,
  onSaveProfile,
  backendStatus,
}: BuilderPageProps) {
  const [config, setConfig] = useState<Config>(initialConfig)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState<'start' | 'create' | 'profile' | null>(null)
  const [showAdvanced, setShowAdvanced] = useState(
    initialConfig.download_loss_p >= 0 ||
      initialConfig.download_latency_ms >= 0 ||
      initialConfig.download_bandwidth_mbps >= 0 ||
      initialConfig.end_latency_ms >= 0 ||
      initialConfig.end_bandwidth_mbps >= 0,
  )
  const [profileName, setProfileName] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    setConfig(initialConfig)
  }, [initialConfig])

  const update = <K extends keyof Config>(key: K, value: Config[K]) => {
    setConfig((prev) => ({ ...prev, [key]: value }))
    setErrors((prev) => {
      if (!prev[key]) return prev
      const copy = { ...prev }
      delete copy[key]
      return copy
    })
  }

  const updateNumber = (key: keyof Config, raw: string, isInt = false) => {
    const parsed = raw === '' ? Number.NaN : isInt ? Number(raw) : Number(raw)
    update(key, parsed as Config[typeof key])
  }

  const phases = getPhaseDurations(config.duration)
  const estimatedRequests = Number.isFinite(config.duration * config.pps)
    ? Math.round(config.duration * config.pps)
    : 0
  const isTcpOrIcmp = config.protocol === 'tcp' || config.protocol === 'icmp'

  const runValidation = () => {
    const next = validateConfig(config)
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const handleSubmit = async (startImmediately: boolean) => {
    setServerError(null)
    if (!runValidation()) return
    setSubmitting(startImmediately ? 'start' : 'create')
    try {
      await onCreate(sanitizeConfig(config), startImmediately)
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        setErrors((prev) => ({ ...prev, ...err.fieldErrors }))
      }
      setServerError(describeApiError(err))
    } finally {
      setSubmitting(null)
    }
  }

  const handleSaveProfile = async () => {
    setServerError(null)
    const nameErr = validateProfileName(profileName.trim())
    const cfgErrors = validateConfig(config)
    if (nameErr) cfgErrors.profileName = nameErr
    setErrors(cfgErrors)
    if (Object.keys(cfgErrors).length > 0) return

    setSubmitting('profile')
    try {
      await onSaveProfile(profileName.trim(), sanitizeConfig(config))
      setProfileName('')
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        setErrors((prev) => ({ ...prev, ...err.fieldErrors }))
      }
      setServerError(describeApiError(err))
    } finally {
      setSubmitting(null)
    }
  }

  const jsonPreview = JSON.stringify(sanitizeConfig(config), null, 2)

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(jsonPreview)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // ignore
    }
  }

  const toggleOverride = (
    key:
      | 'download_loss_p'
      | 'download_latency_ms'
      | 'download_bandwidth_mbps'
      | 'end_latency_ms'
      | 'end_bandwidth_mbps',
    fallbackValue: number,
  ) => {
    const currentlyDisabled = config[key] === -1
    update(key, currentlyDisabled ? fallbackValue : -1)
  }

  return (
    <div className="space-y-6">
      {/* Header + Presets */}
      <Card>
        <CardHeader
          title="Experiment Presets"
          subtitle="Load a validated configuration or customize every parameter below (matches docs/API.md Config schema)"
          action={
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setConfig(DEFAULT_CONFIG)
                setErrors({})
                setServerError(null)
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Defaults
            </Button>
          }
        />
        <div className="flex flex-wrap gap-2 px-5 py-3.5">
          {EXPERIMENT_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setConfig({ ...preset.config })
                setErrors({})
                setServerError(null)
                setShowAdvanced(
                  preset.config.download_loss_p >= 0 ||
                    preset.config.download_latency_ms >= 0 ||
                    preset.config.end_latency_ms >= 0 ||
                    preset.config.end_bandwidth_mbps >= 0,
                )
              }}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--accent-cyan-border)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
            >
              {preset.name}
            </button>
          ))}
        </div>
      </Card>

      {serverError && (
        <ErrorBanner
          title="Unable to submit experiment"
          message={serverError}
          onDismiss={() => setServerError(null)}
        />
      )}

      <div className="grid gap-6 xl:grid-cols-12">
        {/* Left: Form sections */}
        <div className="space-y-5 xl:col-span-8">
          {/* Core Timing & Models */}
          <Card>
            <CardHeader
              title="1. Schedule & Stochastic Models"
              subtitle="Baseline and recovery each receive floor(duration/3) seconds; chaos gets the remainder."
            />
            <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
              <Field
                label="Duration (seconds)"
                hint="3–3600 int"
                htmlFor="cfg-duration"
                error={errors.duration}
              >
                <input
                  id="cfg-duration"
                  type="number"
                  min={3}
                  max={3600}
                  step={1}
                  value={Number.isNaN(config.duration) ? '' : config.duration}
                  onChange={(e) => updateNumber('duration', e.target.value, true)}
                  className="nc-input w-full rounded-xl px-3 py-2 text-sm tabular-nums"
                />
              </Field>

              <Field
                label="Packet Rate (req/s)"
                hint="1–100000 int"
                htmlFor="cfg-pps"
                error={errors.pps}
              >
                <input
                  id="cfg-pps"
                  type="number"
                  min={1}
                  max={100000}
                  step={1}
                  value={Number.isNaN(config.pps) ? '' : config.pps}
                  onChange={(e) => updateNumber('pps', e.target.value, true)}
                  className="nc-input w-full rounded-xl px-3 py-2 text-sm tabular-nums"
                />
              </Field>

              <Field label="Seed" hint="0–4294967295" htmlFor="cfg-seed" error={errors.seed}>
                <div className="flex gap-1.5">
                  <input
                    id="cfg-seed"
                    type="number"
                    min={0}
                    max={4294967295}
                    step={1}
                    value={Number.isNaN(config.seed) ? '' : config.seed}
                    onChange={(e) => updateNumber('seed', e.target.value, true)}
                    className="nc-input w-full rounded-xl px-3 py-2 text-sm font-mono tabular-nums"
                  />
                  <Button
                    size="md"
                    variant="secondary"
                    aria-label="Randomize seed"
                    title="Randomize seed"
                    onClick={() => update('seed', Math.floor(Math.random() * 1000000))}
                  >
                    <Dices className="h-4 w-4" />
                  </Button>
                </div>
              </Field>

              <Field label="Loss Model" htmlFor="cfg-loss-model">
                <select
                  id="cfg-loss-model"
                  value={config.loss_model}
                  onChange={(e) => update('loss_model', e.target.value as LossModel)}
                  className="nc-input w-full rounded-xl px-3 py-2 text-sm"
                >
                  <option value="bernoulli">Bernoulli (independent drops)</option>
                  <option value="gilbert-elliott">Gilbert–Elliott (Markov bursts)</option>
                </select>
              </Field>

              <Field label="Delay Model" htmlFor="cfg-delay-model" className="lg:col-span-2">
                <select
                  id="cfg-delay-model"
                  value={config.delay_model}
                  onChange={(e) => update('delay_model', e.target.value as DelayModel)}
                  className="nc-input w-full rounded-xl px-3 py-2 text-sm"
                >
                  <option value="gaussian">Gaussian (normal around mean)</option>
                  <option value="correlated">Correlated (AR(1), α = 0.85)</option>
                  <option value="uniform">Uniform (bounded spread)</option>
                  <option value="exponential">Exponential (centered tail)</option>
                </select>
              </Field>
            </div>
          </Card>

          {/* Chaos Impairments */}
          <Card>
            <CardHeader
              title="2. Chaos Phase Impairments"
              subtitle="Applied exclusively during the middle chaos phase."
              action={
                config.partition ? <Badge tone="rose" dot>Partition active</Badge> : undefined
              }
            />
            <div className="space-y-5 p-5">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Field
                  label="Latency (ms)"
                  hint="0–3000"
                  htmlFor="cfg-latency"
                  error={errors.latency_ms}
                >
                  <input
                    id="cfg-latency"
                    type="number"
                    min={0}
                    max={3000}
                    step="any"
                    value={Number.isNaN(config.latency_ms) ? '' : config.latency_ms}
                    onChange={(e) => updateNumber('latency_ms', e.target.value)}
                    className="nc-input w-full rounded-xl px-3 py-2 text-sm tabular-nums"
                  />
                </Field>

                <Field
                  label="Jitter σ (ms)"
                  hint="0–1000"
                  htmlFor="cfg-jitter"
                  error={errors.jitter_ms}
                >
                  <input
                    id="cfg-jitter"
                    type="number"
                    min={0}
                    max={1000}
                    step="any"
                    value={Number.isNaN(config.jitter_ms) ? '' : config.jitter_ms}
                    onChange={(e) => updateNumber('jitter_ms', e.target.value)}
                    className="nc-input w-full rounded-xl px-3 py-2 text-sm tabular-nums"
                  />
                </Field>

                <Field
                  label="Bandwidth (Mbps)"
                  hint="0 = unlimited"
                  htmlFor="cfg-bandwidth"
                  error={errors.bandwidth_mbps}
                >
                  <input
                    id="cfg-bandwidth"
                    type="number"
                    min={0}
                    max={100000}
                    step="any"
                    value={Number.isNaN(config.bandwidth_mbps) ? '' : config.bandwidth_mbps}
                    onChange={(e) => updateNumber('bandwidth_mbps', e.target.value)}
                    className="nc-input w-full rounded-xl px-3 py-2 text-sm tabular-nums"
                  />
                </Field>

                <Field
                  label="Packet Loss (%)"
                  hint="0–100"
                  htmlFor="cfg-loss"
                  error={errors.loss_p}
                >
                  <input
                    id="cfg-loss"
                    type="number"
                    min={0}
                    max={100}
                    step="any"
                    value={Number.isNaN(config.loss_p) ? '' : config.loss_p}
                    onChange={(e) => updateNumber('loss_p', e.target.value)}
                    className="nc-input w-full rounded-xl px-3 py-2 text-sm tabular-nums"
                  />
                </Field>

                <Field
                  label="Duplicate (%)"
                  hint="0–100"
                  htmlFor="cfg-dup"
                  error={errors.duplicate_p}
                >
                  <input
                    id="cfg-dup"
                    type="number"
                    min={0}
                    max={100}
                    step="any"
                    value={Number.isNaN(config.duplicate_p) ? '' : config.duplicate_p}
                    onChange={(e) => updateNumber('duplicate_p', e.target.value)}
                    className="nc-input w-full rounded-xl px-3 py-2 text-sm tabular-nums"
                  />
                </Field>

                <Field
                  label="Corrupt (%)"
                  hint="0–100"
                  htmlFor="cfg-corrupt"
                  error={errors.corrupt_p}
                >
                  <input
                    id="cfg-corrupt"
                    type="number"
                    min={0}
                    max={100}
                    step="any"
                    value={Number.isNaN(config.corrupt_p) ? '' : config.corrupt_p}
                    onChange={(e) => updateNumber('corrupt_p', e.target.value)}
                    className="nc-input w-full rounded-xl px-3 py-2 text-sm tabular-nums"
                  />
                </Field>

                <Field
                  label="Reorder (%)"
                  hint="0–100"
                  htmlFor="cfg-reorder"
                  error={errors.reorder_p}
                >
                  <input
                    id="cfg-reorder"
                    type="number"
                    min={0}
                    max={100}
                    step="any"
                    value={Number.isNaN(config.reorder_p) ? '' : config.reorder_p}
                    onChange={(e) => updateNumber('reorder_p', e.target.value)}
                    className="nc-input w-full rounded-xl px-3 py-2 text-sm tabular-nums"
                  />
                </Field>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 cursor-pointer hover:border-[var(--accent-rose-border)] transition-colors">
                  <input
                    type="checkbox"
                    checked={config.partition}
                    onChange={(e) => update('partition', e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded accent-[var(--accent-rose)]"
                  />
                  <div>
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      Network Partition
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Drops 100% of targeted traffic during chaos. Yields unavailable (null) chaos RTT.
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 cursor-pointer hover:border-[var(--accent-cyan-border)] transition-colors">
                  <input
                    type="checkbox"
                    checked={config.per_flow}
                    onChange={(e) => update('per_flow', e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded accent-[var(--accent-cyan)]"
                  />
                  <div>
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      Per-Flow Shaping
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Independent token bucket per flow (capped at 4,096 buckets per direction).
                    </div>
                  </div>
                </label>
              </div>
            </div>
          </Card>

          {/* Traffic Filters */}
          <Card>
            <CardHeader
              title="3. Targeting Filters"
              subtitle="Synthetic flows alternate 192.0.2.1/2 (IPv4) and 2001:db8::1/2 (IPv6) on UDP ports 8000–8003."
            />
            <div className="space-y-4 p-5">
              {isTcpOrIcmp && (
                <div className="flex items-start gap-2.5 rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] px-3.5 py-2.5 text-xs text-[var(--accent-amber)]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    <strong>Synthetic traffic is UDP only.</strong> Selecting{' '}
                    <code className="font-mono">{config.protocol.toUpperCase()}</code> matches zero simulated echo packets — all packets pass unimpaired.
                  </span>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Protocol" htmlFor="cfg-proto">
                  <select
                    id="cfg-proto"
                    value={config.protocol}
                    onChange={(e) => update('protocol', e.target.value as ProtocolFilter)}
                    className="nc-input w-full rounded-xl px-3 py-2 text-sm"
                  >
                    <option value="all">all</option>
                    <option value="udp">udp</option>
                    <option value="tcp">tcp (0 match in sim)</option>
                    <option value="icmp">icmp (0 match in sim)</option>
                  </select>
                </Field>

                <Field label="Direction" htmlFor="cfg-dir">
                  <select
                    id="cfg-dir"
                    value={config.direction}
                    onChange={(e) => update('direction', e.target.value as DirectionFilter)}
                    className="nc-input w-full rounded-xl px-3 py-2 text-sm"
                  >
                    <option value="both">both</option>
                    <option value="upload">upload</option>
                    <option value="download">download</option>
                  </select>
                </Field>

                <Field
                  label="Port"
                  hint="0 = all"
                  htmlFor="cfg-port"
                  error={errors.port}
                >
                  <input
                    id="cfg-port"
                    type="number"
                    min={0}
                    max={65535}
                    step={1}
                    value={Number.isNaN(config.port) ? '' : config.port}
                    onChange={(e) => updateNumber('port', e.target.value, true)}
                    className="nc-input w-full rounded-xl px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </Field>

                <Field
                  label="Endpoint Address"
                  hint="Optional IPv4/IPv6"
                  htmlFor="cfg-addr"
                  error={errors.address}
                >
                  <input
                    id="cfg-addr"
                    type="text"
                    placeholder="Empty = all endpoints"
                    value={config.address}
                    onChange={(e) => update('address', e.target.value)}
                    className="nc-input w-full rounded-xl px-3 py-2 text-sm font-mono"
                  />
                </Field>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                <span>Quick targets:</span>
                {[
                  { label: 'All ports', port: 0 },
                  { label: 'Port 8000', port: 8000 },
                  { label: 'Port 8001', port: 8001 },
                  { label: 'Port 8002', port: 8002 },
                  { label: 'Port 8003', port: 8003 },
                ].map((item) => (
                  <button
                    key={item.port}
                    type="button"
                    onClick={() => update('port', item.port)}
                    className={`rounded-md border px-2 py-0.5 font-mono cursor-pointer ${
                      config.port === item.port
                        ? 'border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)] text-[var(--accent-cyan)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => update('address', config.address === '192.0.2.1' ? '' : '192.0.2.1')}
                  className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 py-0.5 font-mono text-[var(--text-secondary)] hover:border-[var(--border-strong)] cursor-pointer"
                >
                  192.0.2.1
                </button>
                <button
                  type="button"
                  onClick={() => update('address', config.address === '2001:db8::1' ? '' : '2001:db8::1')}
                  className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 py-0.5 font-mono text-[var(--text-secondary)] hover:border-[var(--border-strong)] cursor-pointer"
                >
                  2001:db8::1
                </button>
              </div>
            </div>
          </Card>

          {/* Advanced: Directional Overrides & Linear Ramps */}
          <Card>
            <button
              type="button"
              onClick={() => setShowAdvanced((prev) => !prev)}
              className="flex w-full items-center justify-between px-5 py-4 text-left cursor-pointer hover:bg-[var(--bg-surface-hover)] rounded-2xl transition-colors"
            >
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  4. Directional Overrides & Chaos Ramps
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Asymmetric download overrides (-1 inherits base) and linear ramp targets (-1 disables).
                </p>
              </div>
              {showAdvanced ? (
                <ChevronUp className="h-4 w-4 text-[var(--text-muted)]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
              )}
            </button>

            {showAdvanced && (
              <div className="space-y-5 border-t border-[var(--border-subtle)] p-5">
                <div className="grid gap-4 sm:grid-cols-3">
                  {(
                    [
                      {
                        key: 'download_loss_p',
                        label: 'Download Loss (%)',
                        max: 100,
                        fallback: config.loss_p,
                      },
                      {
                        key: 'download_latency_ms',
                        label: 'Download Latency (ms)',
                        max: 3000,
                        fallback: config.latency_ms,
                      },
                      {
                        key: 'download_bandwidth_mbps',
                        label: 'Download BW (Mbps)',
                        max: 100000,
                        fallback: config.bandwidth_mbps || 10,
                      },
                    ] as const
                  ).map((item) => {
                    const enabled = config[item.key] !== -1
                    return (
                      <div
                        key={item.key}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 space-y-2.5"
                      >
                        <label className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--text-primary)] cursor-pointer">
                          <span>{item.label}</span>
                          <input
                            type="checkbox"
                            checked={enabled}
                            onChange={() => toggleOverride(item.key, item.fallback)}
                            className="h-3.5 w-3.5 accent-[var(--accent-cyan)]"
                          />
                        </label>
                        {enabled ? (
                          <input
                            type="number"
                            min={0}
                            max={item.max}
                            step="any"
                            value={Number.isNaN(config[item.key]) ? '' : config[item.key]}
                            onChange={(e) => updateNumber(item.key, e.target.value)}
                            className="nc-input w-full rounded-lg px-2.5 py-1.5 text-sm tabular-nums"
                          />
                        ) : (
                          <div className="rounded-lg border border-dashed border-[var(--border-subtle)] px-2.5 py-1.5 text-[11px] text-[var(--text-muted)] font-mono">
                            -1 (inherit base)
                          </div>
                        )}
                        {errors[item.key] && (
                          <p className="text-[11px] text-[var(--accent-rose)]">{errors[item.key]}</p>
                        )}
                      </div>
                    )
                  })}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  {(
                    [
                      {
                        key: 'end_latency_ms',
                        label: 'Ramp End Latency (ms)',
                        max: 3000,
                        fallback: Math.min(3000, config.latency_ms + 100),
                      },
                      {
                        key: 'end_bandwidth_mbps',
                        label: 'Ramp End Bandwidth (Mbps)',
                        max: 100000,
                        fallback: 2,
                      },
                    ] as const
                  ).map((item) => {
                    const enabled = config[item.key] !== -1
                    return (
                      <div
                        key={item.key}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 space-y-2.5"
                      >
                        <label className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--text-primary)] cursor-pointer">
                          <span>{item.label}</span>
                          <input
                            type="checkbox"
                            checked={enabled}
                            onChange={() => toggleOverride(item.key, item.fallback)}
                            className="h-3.5 w-3.5 accent-[var(--accent-purple)]"
                          />
                        </label>
                        {enabled ? (
                          <input
                            type="number"
                            min={0}
                            max={item.max}
                            step="any"
                            value={Number.isNaN(config[item.key]) ? '' : config[item.key]}
                            onChange={(e) => updateNumber(item.key, e.target.value)}
                            className="nc-input w-full rounded-lg px-2.5 py-1.5 text-sm tabular-nums"
                          />
                        ) : (
                          <div className="rounded-lg border border-dashed border-[var(--border-subtle)] px-2.5 py-1.5 text-[11px] text-[var(--text-muted)] font-mono">
                            -1 (ramp disabled)
                          </div>
                        )}
                        {errors[item.key] && (
                          <p className="text-[11px] text-[var(--accent-rose)]">{errors[item.key]}</p>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </Card>
        </div>

        {/* Right Sticky Summary Panel */}
        <div className="space-y-5 xl:col-span-4">
          <div className="xl:sticky xl:top-20 space-y-5">
            <Card>
              <CardHeader
                title="Phase Plan & Launch"
                subtitle="POST /experiments → WS /ws/{id} → POST /start"
              />
              <div className="space-y-4 p-5">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl border border-[var(--accent-teal-border)] bg-[var(--accent-teal-soft)] p-2.5">
                    <div className="text-[10px] uppercase tracking-wider text-[var(--accent-teal)] font-semibold">
                      Baseline
                    </div>
                    <div className="mt-1 text-sm font-bold font-mono text-[var(--text-primary)] tabular-nums">
                      {formatDuration(phases.baseline)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] p-2.5">
                    <div className="text-[10px] uppercase tracking-wider text-[var(--accent-amber)] font-semibold">
                      Chaos
                    </div>
                    <div className="mt-1 text-sm font-bold font-mono text-[var(--text-primary)] tabular-nums">
                      {formatDuration(phases.chaos)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)] p-2.5">
                    <div className="text-[10px] uppercase tracking-wider text-[var(--accent-cyan)] font-semibold">
                      Recovery
                    </div>
                    <div className="mt-1 text-sm font-bold font-mono text-[var(--text-primary)] tabular-nums">
                      {formatDuration(phases.recovery)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3.5 py-2.5 text-xs">
                  <span className="text-[var(--text-muted)]">Estimated echo requests</span>
                  <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                    {estimatedRequests.toLocaleString()}
                  </span>
                </div>

                <div className="flex flex-col gap-2">
                  <Button
                    variant="primary"
                    size="lg"
                    className="w-full"
                    disabled={submitting !== null || backendStatus === 'offline'}
                    onClick={() => handleSubmit(true)}
                  >
                    <Play className="h-4 w-4" />
                    {submitting === 'start' ? 'Starting…' : 'Create & Start Simulation'}
                  </Button>
                  <Button
                    variant="secondary"
                    size="md"
                    className="w-full"
                    disabled={submitting !== null || backendStatus === 'offline'}
                    onClick={() => handleSubmit(false)}
                  >
                    <PlusCircle className="h-4 w-4" />
                    {submitting === 'create' ? 'Creating…' : 'Create in Queue (created state)'}
                  </Button>
                </div>

                {/* Save as profile */}
                <div className="border-t border-[var(--border-subtle)] pt-4 space-y-2">
                  <label htmlFor="profile-save-name" className="text-xs font-medium text-[var(--text-secondary)]">
                    Save configuration as profile
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="profile-save-name"
                      type="text"
                      placeholder="e.g. mobile-3g-loss"
                      value={profileName}
                      onChange={(e) => {
                        setProfileName(e.target.value)
                        if (errors.profileName) {
                          setErrors((prev) => {
                            const copy = { ...prev }
                            delete copy.profileName
                            return copy
                          })
                        }
                      }}
                      className="nc-input flex-1 min-w-0 rounded-xl px-3 py-1.5 text-xs font-mono"
                    />
                    <Button
                      variant="teal"
                      size="sm"
                      disabled={submitting !== null || backendStatus === 'offline'}
                      onClick={handleSaveProfile}
                    >
                      <BookmarkPlus className="h-3.5 w-3.5" />
                      Save
                    </Button>
                  </div>
                  {errors.profileName && (
                    <p className="text-[11px] text-[var(--accent-rose)]">{errors.profileName}</p>
                  )}
                </div>
              </div>
            </Card>

            <EchoTopology config={config} phase="chaos" compact />

            <Card>
              <CardHeader
                title="JSON Payload Preview"
                action={
                  <Button size="sm" variant="ghost" onClick={handleCopyJson}>
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-[var(--accent-teal)]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copied ? 'Copied' : 'Copy'}
                  </Button>
                }
              />
              <pre className="max-h-60 overflow-auto p-4 text-[11px] leading-relaxed font-mono text-[var(--text-secondary)]">
                {jsonPreview}
              </pre>
            </Card>
          </div>
        </div>
      </div>
    </div>
  )
}
