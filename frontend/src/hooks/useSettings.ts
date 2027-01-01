import { useCallback, useState } from 'react'
import { loadSettings, saveSettings, type AppSettings } from '../lib/storage'

export function useSettings() {
  const [settings, setSettingsState] = useState<AppSettings>(() => loadSettings())

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettingsState((prev) => {
      const next: AppSettings = {
        ...prev,
        ...patch,
        apiBaseUrl: (patch.apiBaseUrl ?? prev.apiBaseUrl).trim().replace(/\/+$/, ''),
      }
      saveSettings(next)
      return next
    })
  }, [])

  return { settings, updateSettings }
}
