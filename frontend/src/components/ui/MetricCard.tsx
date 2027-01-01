import type { ReactNode } from 'react'
import type { AccentTone } from './Badge'

const ACCENT_BAR: Record<AccentTone, string> = {
  neutral: 'bg-[var(--text-muted)]',
  cyan: 'bg-[var(--accent-cyan)]',
  teal: 'bg-[var(--accent-teal)]',
  purple: 'bg-[var(--accent-purple)]',
  amber: 'bg-[var(--accent-amber)]',
  rose: 'bg-[var(--accent-rose)]',
}

const ACCENT_TEXT: Record<AccentTone, string> = {
  neutral: 'text-[var(--text-primary)]',
  cyan: 'text-[var(--accent-cyan)]',
  teal: 'text-[var(--accent-teal)]',
  purple: 'text-[var(--accent-purple)]',
  amber: 'text-[var(--accent-amber)]',
  rose: 'text-[var(--accent-rose)]',
}

interface MetricCardProps {
  label: string
  value: string
  subtext?: string
  accent?: AccentTone
  icon?: ReactNode
  badge?: ReactNode
  unavailable?: boolean
}

export function MetricCard({
  label,
  value,
  subtext,
  accent = 'cyan',
  icon,
  badge,
  unavailable = false,
}: MetricCardProps) {
  return (
    <div className="nc-card relative overflow-hidden rounded-2xl px-4 py-3.5">
      <div className={`absolute top-0 left-0 h-0.5 w-full ${ACCENT_BAR[accent]} opacity-80`} />
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          {label}
        </span>
        <div className="flex items-center gap-1.5">
          {badge}
          {icon && <span className={`${ACCENT_TEXT[accent]} opacity-85`}>{icon}</span>}
        </div>
      </div>
      <div
        className={`mt-2 text-2xl font-semibold tracking-tight tabular-nums ${
          unavailable
            ? 'text-[var(--text-muted)] italic text-lg py-0.5'
            : 'text-[var(--text-primary)]'
        }`}
      >
        {value}
      </div>
      {subtext && (
        <div className="mt-1 text-xs text-[var(--text-muted)] leading-snug">{subtext}</div>
      )}
    </div>
  )
}
