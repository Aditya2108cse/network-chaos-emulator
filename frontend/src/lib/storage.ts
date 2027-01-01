export type ThemeMode = 'dark' | 'light'

export interface AppSettings {
  apiBaseUrl: string
  demoMode: boolean
  compactTables: boolean
}

export const PUBLIC_DEMO = import.meta.env.VITE_PUBLIC_DEMO === 'true'

export const DEFAULT_API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL as string | undefined
)?.replace(/\/+$/, '') || 'http://127.0.0.1:8000'

const SETTINGS_KEY = 'netchaos.settings.v1'
const THEME_KEY = 'netchaos.theme.v1'

export function loadSettings(): AppSettings {
  const defaults: AppSettings = {
    apiBaseUrl: DEFAULT_API_BASE_URL,
    demoMode: PUBLIC_DEMO,
    compactTables: false,
  }
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY)
    if (!raw) return defaults
    const parsed = JSON.parse(raw) as Partial<AppSettings>
    return {
      apiBaseUrl:
        typeof parsed.apiBaseUrl === 'string' && parsed.apiBaseUrl.trim()
          ? parsed.apiBaseUrl.trim().replace(/\/+$/, '')
          : defaults.apiBaseUrl,
      demoMode: PUBLIC_DEMO || parsed.demoMode === true,
      compactTables: typeof parsed.compactTables === 'boolean' ? parsed.compactTables : false,
    }
  } catch {
    return defaults
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    // Ignore storage quota or privacy errors
  }
}

export function loadTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_KEY)
    if (saved === 'dark' || saved === 'light') return saved
  } catch {
    // Ignore
  }
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches) {
    return 'light'
  }
  return 'dark'
}

export function saveTheme(theme: ThemeMode): void {
  try {
    window.localStorage.setItem(THEME_KEY, theme)
  } catch {
    // Ignore
  }
}
