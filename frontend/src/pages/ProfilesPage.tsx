import { useMemo, useState } from 'react'
import {
  Bookmark,
  Edit3,
  Play,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
import {
  DEFAULT_CONFIG,
  EXPERIMENT_PRESETS,
  validateProfileName,
} from '../lib/config'
import { formatDuration } from '../lib/format'
import type { Config, ProfilesMap } from '../types/api'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card, CardHeader } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'

interface ProfilesPageProps {
  profiles: ProfilesMap
  backendStatus: 'connected' | 'offline' | 'demo'
  onSaveProfile: (name: string, config: Config) => Promise<void>
  onDeleteProfile: (name: string) => Promise<void>
  onLoadInBuilder: (config: Config) => void
  onRunProfile: (config: Config, label: string) => Promise<void>
}

export function ProfilesPage({
  profiles,
  backendStatus,
  onSaveProfile,
  onDeleteProfile,
  onLoadInBuilder,
  onRunProfile,
}: ProfilesPageProps) {
  const [search, setSearch] = useState('')
  const [newName, setNewName] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [editing, setEditing] = useState<{ name: string; json: string } | null>(null)
  const [editError, setEditError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const entries = useMemo(() => {
    const q = search.trim().toLowerCase()
    return Object.entries(profiles).filter(([name]) => !q || name.toLowerCase().includes(q))
  }, [profiles, search])

  const handleQuickCreate = async () => {
    const trimmed = newName.trim()
    const err = validateProfileName(trimmed)
    if (err) {
      setNameError(err)
      return
    }
    setNameError(null)
    setBusy('create')
    try {
      await onSaveProfile(trimmed, DEFAULT_CONFIG)
      setNewName('')
    } finally {
      setBusy(null)
    }
  }

  const handleSeedPreset = async (id: string, cfg: Config) => {
    setBusy(id)
    try {
      await onSaveProfile(id, cfg)
    } finally {
      setBusy(null)
    }
  }

  const handleSaveEdit = async () => {
    if (!editing) return
    setEditError(null)
    try {
      const parsed = JSON.parse(editing.json) as Config
      setBusy(`edit:${editing.name}`)
      await onSaveProfile(editing.name, parsed)
      setEditing(null)
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Invalid JSON configuration')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="Saved Profiles"
          subtitle="PUT /profiles/{name} replaces a profile; reusing submits its config to POST /experiments."
          action={
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter profiles…"
                className="nc-input h-8 rounded-lg pl-8 pr-3 text-xs w-48"
              />
            </div>
          }
        />
        <div className="flex flex-wrap items-end gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] px-5 py-4">
          <div className="flex-1 min-w-[220px] max-w-sm space-y-1">
            <label htmlFor="new-profile-name" className="text-[11px] font-medium text-[var(--text-secondary)]">
              Quick create default profile
            </label>
            <input
              id="new-profile-name"
              type="text"
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value)
                setNameError(null)
              }}
              placeholder="alpha_beta-1 (1–64 chars)"
              className="nc-input w-full rounded-xl px-3 py-1.5 text-xs font-mono"
            />
            {nameError && <p className="text-[11px] text-[var(--accent-rose)]">{nameError}</p>}
          </div>
          <Button
            variant="primary"
            size="sm"
            disabled={busy !== null || backendStatus === 'offline'}
            onClick={handleQuickCreate}
          >
            <Plus className="h-3.5 w-3.5" />
            Create Profile
          </Button>
          <div className="flex flex-wrap gap-1.5">
            {EXPERIMENT_PRESETS.slice(0, 3).map((p) => (
              <Button
                key={p.id}
                variant="secondary"
                size="sm"
                disabled={busy !== null || backendStatus === 'offline'}
                onClick={() => handleSeedPreset(p.id, p.config)}
              >
                Save “{p.id}”
              </Button>
            ))}
          </div>
        </div>

        <div className="p-5">
          {entries.length === 0 ? (
            <EmptyState
              icon={<Bookmark className="h-5 w-5" />}
              title={search ? 'No profiles match your filter' : 'No saved profiles yet'}
              description="Create a named profile above, save one of the curated presets, or save directly from the Experiment Builder."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {entries.map(([name, cfg]) => (
                <div
                  key={name}
                  className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 hover:border-[var(--border-strong)] transition-colors"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-mono text-sm font-semibold text-[var(--text-primary)] break-all">
                        {name}
                      </h3>
                      {cfg.partition ? (
                        <Badge tone="rose">Partition</Badge>
                      ) : (
                        <Badge tone="cyan">{cfg.loss_model}</Badge>
                      )}
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                      <div className="rounded-lg bg-[var(--bg-surface)] px-2.5 py-1.5 border border-[var(--border-subtle)]">
                        <span className="text-[var(--text-muted)]">Duration</span>
                        <div className="font-mono font-semibold text-[var(--text-primary)]">
                          {formatDuration(cfg.duration)} · {cfg.pps} pps
                        </div>
                      </div>
                      <div className="rounded-lg bg-[var(--bg-surface)] px-2.5 py-1.5 border border-[var(--border-subtle)]">
                        <span className="text-[var(--text-muted)]">Seed</span>
                        <div className="font-mono font-semibold text-[var(--text-primary)]">
                          {cfg.seed}
                        </div>
                      </div>
                      <div className="rounded-lg bg-[var(--bg-surface)] px-2.5 py-1.5 border border-[var(--border-subtle)]">
                        <span className="text-[var(--text-muted)]">Latency / Jitter</span>
                        <div className="font-mono font-semibold text-[var(--text-primary)]">
                          {cfg.latency_ms} / {cfg.jitter_ms} ms
                        </div>
                      </div>
                      <div className="rounded-lg bg-[var(--bg-surface)] px-2.5 py-1.5 border border-[var(--border-subtle)]">
                        <span className="text-[var(--text-muted)]">Loss / Delay</span>
                        <div className="font-mono font-semibold text-[var(--text-primary)]">
                          {cfg.loss_p}% · {cfg.delay_model}
                        </div>
                      </div>
                    </div>

                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      <Badge tone="neutral">{cfg.protocol.toUpperCase()}</Badge>
                      <Badge tone="neutral">{cfg.direction}</Badge>
                      {cfg.port > 0 && <Badge tone="purple">port {cfg.port}</Badge>}
                      {cfg.bandwidth_mbps > 0 && <Badge tone="amber">{cfg.bandwidth_mbps} Mbps</Badge>}
                      {cfg.end_latency_ms >= 0 && <Badge tone="purple">ramp → {cfg.end_latency_ms}ms</Badge>}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-[var(--border-subtle)] pt-3">
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={busy !== null || backendStatus === 'offline'}
                      onClick={async () => {
                        setBusy(`run:${name}`)
                        try {
                          await onRunProfile(cfg, name)
                        } finally {
                          setBusy(null)
                        }
                      }}
                    >
                      <Play className="h-3 w-3" />
                      Run
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => onLoadInBuilder(cfg)}>
                      Load
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Edit JSON for ${name}`}
                      onClick={() => {
                        setEditError(null)
                        setEditing({ name, json: JSON.stringify(cfg, null, 2) })
                      }}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </Button>
                    {confirmDelete === name ? (
                      <div className="ml-auto flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={busy !== null}
                          onClick={async () => {
                            setBusy(`del:${name}`)
                            try {
                              await onDeleteProfile(name)
                              setConfirmDelete(null)
                            } finally {
                              setBusy(null)
                            }
                          }}
                        >
                          Confirm
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(null)}>
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="ml-auto text-[var(--accent-rose)]"
                        aria-label={`Delete profile ${name}`}
                        disabled={backendStatus === 'offline'}
                        onClick={() => setConfirmDelete(name)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>

      {/* Edit JSON Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={`Edit profile ${editing.name}`}
          onClick={() => setEditing(null)}
        >
          <div
            className="w-full max-w-xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="border-b border-[var(--border-subtle)] px-5 py-4">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Replace profile <code className="font-mono text-[var(--accent-cyan)]">{editing.name}</code>
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Sends PUT /profiles/{editing.name}. Server validates strictly and expands omitted defaults.
              </p>
            </div>
            <div className="p-5 space-y-3">
              <textarea
                rows={16}
                value={editing.json}
                onChange={(e) => setEditing({ ...editing, json: e.target.value })}
                className="nc-input w-full rounded-xl p-3 font-mono text-xs leading-relaxed"
              />
              {editError && (
                <p role="alert" className="text-xs text-[var(--accent-rose)]">
                  {editError}
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] px-5 py-3.5">
              <Button variant="ghost" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                disabled={busy !== null}
                onClick={handleSaveEdit}
              >
                Save Replacement
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
