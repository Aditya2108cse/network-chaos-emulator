import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
  window.localStorage.clear()
})

describe('public demo settings', () => {
  it('forces read-only mode even if persisted settings disabled demo mode', async () => {
    vi.stubEnv('VITE_PUBLIC_DEMO', 'true')
    vi.resetModules()
    const { loadSettings, PUBLIC_DEMO } = await import('../lib/storage')
    expect(PUBLIC_DEMO).toBe(true)
    expect(loadSettings().demoMode).toBe(true)
    window.localStorage.setItem('netchaos.settings.v1', JSON.stringify({ demoMode: false, compactTables: true }))
    expect(loadSettings()).toMatchObject({ demoMode: true, compactTables: true })
  })

  it('preserves local live mode by default', async () => {
    vi.stubEnv('VITE_PUBLIC_DEMO', 'false')
    vi.resetModules()
    const { loadSettings } = await import('../lib/storage')
    expect(loadSettings().demoMode).toBe(false)
  })
})
