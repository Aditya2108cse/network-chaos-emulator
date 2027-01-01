import type { ReactNode } from 'react'

export type AccentTone = 'neutral' | 'cyan' | 'teal' | 'purple' | 'amber' | 'rose'

const TONE_STYLES: Record<AccentTone, string> = {
  neutral:
    'bg-[var(--bg-inset)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
  cyan:
    'bg-[var(--accent-cyan-soft)] text-[var(--accent-cyan)] border-[var(--accent-cyan-border)]',
  teal:
    'bg-[var(--accent-teal-soft)] text-[var(--accent-teal)] border-[var(--accent-teal-border)]',
  purple:
    'bg-[var(--accent-purple-soft)] text-[var(--accent-purple)] border-[var(--accent-purple-border)]',
  amber:
    'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] border-[var(--accent-amber-border)]',
  rose:
    'bg-[var(--accent-rose-soft)] text-[var(--accent-rose)] border-[var(--accent-rose-border)]',
}

interface BadgeProps {
  tone?: AccentTone
  children: ReactNode
  className?: string
  dot?: boolean
  pulse?: boolean
}

export function Badge({
  tone = 'neutral',
  children,
  className = '',
  dot = false,
  pulse = false,
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide whitespace-nowrap ${TONE_STYLES[tone]} ${className}`}
    >
      {dot && (
        <span className="relative flex h-1.5 w-1.5 shrink-0">
          {pulse && (
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-75" />
          )}
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-current" />
        </span>
      )}
      {children}
    </span>
  )
}
