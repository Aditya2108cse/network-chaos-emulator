import { AlertTriangle, X } from 'lucide-react'
import { Button } from './Button'

interface ErrorBannerProps {
  title?: string
  message: string
  onRetry?: () => void
  onDismiss?: () => void
  actionLabel?: string
}

export function ErrorBanner({
  title = 'Request issue',
  message,
  onRetry,
  onDismiss,
  actionLabel = 'Retry',
}: ErrorBannerProps) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] px-4 py-3 text-xs"
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-rose)]" />
        <div className="min-w-0">
          <div className="font-semibold text-[var(--accent-rose)]">{title}</div>
          <p className="mt-0.5 text-[var(--text-primary)] break-words">{message}</p>
        </div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {onRetry && (
          <Button size="sm" variant="secondary" onClick={onRetry}>
            {actionLabel}
          </Button>
        )}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss error"
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  )
}
