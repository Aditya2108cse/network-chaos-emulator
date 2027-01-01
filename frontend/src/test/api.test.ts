import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, isLoopbackUrl, NetChaosClient, toWebSocketUrl } from '../lib/api'
import { FIXTURE_CREATED } from '../lib/fixtures'

describe('NetChaosClient and URL helpers', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('converts HTTP base URLs to WebSocket URLs correctly', () => {
    expect(toWebSocketUrl('http://127.0.0.1:8000', 42)).toBe('ws://127.0.0.1:8000/ws/42')
    expect(toWebSocketUrl('https://localhost:8443/', 7)).toBe('wss://localhost:8443/ws/7')
  })

  it('detects loopback URLs accurately', () => {
    expect(isLoopbackUrl('http://127.0.0.1:8000')).toBe(true)
    expect(isLoopbackUrl('http://localhost:8000')).toBe(true)
    expect(isLoopbackUrl('https://example.com')).toBe(false)
    expect(isLoopbackUrl('not-a-url')).toBe(false)
  })

  it('maps FastAPI 422 validation arrays to fieldErrors', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          detail: [
            { loc: ['body', 'loss_p'], msg: 'Input should be <= 100', type: 'less_than_equal' },
          ],
        }),
        { status: 422, headers: { 'Content-Type': 'application/json' } },
      ),
    )
    const client = new NetChaosClient('http://127.0.0.1:8000')
    try {
      await client.createExperiment({ loss_p: 150 })
      expect.fail('Should have thrown ApiError')
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError)
      const apiErr = err as ApiError
      expect(apiErr.status).toBe(422)
      expect(apiErr.fieldErrors.loss_p).toContain('<= 100')
    }
  })

  it('handles 204 responses and returns parsed JSON on 201', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify(FIXTURE_CREATED), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }))

    const client = new NetChaosClient('http://127.0.0.1:8000')
    const created = await client.createExperiment({ duration: 3, seed: 42 })
    expect(created.id).toBe(1)
    expect(created.status).toBe('created')

    await expect(client.deleteProfile('old')).resolves.toBeUndefined()
    expect(fetchSpy).toHaveBeenCalledTimes(2)
  })
})
