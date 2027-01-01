import { useEffect, useState } from 'react'
import { loadTheme, saveTheme, type ThemeMode } from '../lib/storage'

export function useTheme() {
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme())

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#060B16' : '#F3F6FB')
    }
    saveTheme(theme)
  }, [theme])

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))

  return { theme, setTheme, toggleTheme }
}
