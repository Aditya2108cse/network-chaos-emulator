import { useCallback, useRef, useState } from 'react'

export type ToastTone = 'info' | 'success' | 'warning' | 'error'

export interface ToastItem {
  id: number
  tone: ToastTone
  title: string
  description?: string
}

export function useToast() {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const push = useCallback(
    (tone: ToastTone, title: string, description?: string, durationMs = 4500) => {
      const id = nextId.current++
      setToasts((prev) => [...prev.slice(-4), { id, tone, title, description }])
      if (durationMs > 0) {
        window.setTimeout(() => dismiss(id), durationMs)
      }
      return id
    },
    [dismiss],
  )

  return { toasts, push, dismiss }
}
