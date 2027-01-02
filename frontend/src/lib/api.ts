import type {
  Config,
  ControlAction,
  Experiment,
  ProfilesMap,
  ReportFormat,
  ValidationIssue,
} from '../types/api'
import { sanitizeConfig } from './config'
import type { LaptopTelemetry } from './laptop'

export class ApiError extends Error {
  readonly status: number
  readonly detail: string | ValidationIssue[]
  readonly fieldErrors: Record<string, string>

  constructor(status: number, detail: string | ValidationIssue[], fallbackMessage?: string) {
    const fieldErrors: Record<string, string> = {}
    let message = fallbackMessage ?? `Request failed (${status})`

    if (typeof detail === 'string') {
      message = detail
    } else if (Array.isArray(detail)) {
      const parts = detail.map((issue) => {
        const loc = issue.loc.filter((seg) => seg !== 'body').join('.')
        if (loc) {
          fieldErrors[loc] = issue.msg
        }
        return loc ? `${loc}: ${issue.msg}` : issue.msg
      })
      message = parts.length > 0 ? parts.join(' · ') : message
    }

    super(message)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
    this.fieldErrors = fieldErrors
  }
}

export function describeApiError(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.status) {
      case 0:
        return `Unable to reach the local API. Verify Uvicorn is running on loopback (${error.message}).`
      case 403:
        return `Browser origin rejected (403). Start the backend with NETCHAOS_ORIGIN=${window.location.origin}.`
      case 404:
        return `Resource not found (404): ${error.message}`
      case 409:
        return `Conflict (409): ${error.message}. History has been refreshed.`
      case 422:
        return `Validation error (422): ${error.message}`
      case 503:
        return `Simulation engine unavailable (503): ${error.message}. Confirm build/chaos_emulator exists.`
      default:
        return error.message
    }
  }
  if (error instanceof Error) return error.message
  return 'An unexpected error occurred.'
}

export function toWebSocketUrl(apiBaseUrl: string, id: number): string {
  const clean = apiBaseUrl.replace(/\/+$/, '')
  const wsBase = clean.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:')
  return `${wsBase}/ws/${id}`
}

export function isLoopbackUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    return (
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === 'localhost' ||
      parsed.hostname === '[::1]'
    )
  } catch {
    return false
  }
}

export class NetChaosClient {
  readonly baseUrl: string

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, '')
  }

  private async request<T>(path: string, options?: RequestInit): Promise<T> {
    let response: Response
    try {
      response = await fetch(`${this.baseUrl}${path}`, options)
    } catch (err) {
      throw new ApiError(
        0,
        err instanceof Error ? err.message : 'Network error',
        `Cannot reach ${this.baseUrl}`,
      )
    }

    if (response.status === 204) {
      return undefined as T
    }

    const contentType = response.headers.get('content-type') ?? ''
    if (!response.ok) {
      if (contentType.includes('application/json')) {
        const body = (await response.json()) as { detail?: string | ValidationIssue[] }
        throw new ApiError(response.status, body.detail ?? `HTTP ${response.status}`)
      }
      const text = await response.text()
      throw new ApiError(response.status, text || `HTTP ${response.status}`)
    }

    if (contentType.includes('application/json')) {
      return (await response.json()) as T
    }
    return (await response.text()) as T
  }

  getLaptopTelemetry(signal?: AbortSignal): Promise<LaptopTelemetry> {
    if (!isLoopbackUrl(this.baseUrl)) {
      return Promise.reject(new Error('Laptop telemetry requires a loopback API URL.'))
    }
    return this.request<LaptopTelemetry>('/local/telemetry', { signal, cache: 'no-store' })
  }

  listExperiments(limit = 25, offset = 0): Promise<Experiment[]> {
    return this.request<Experiment[]>(`/experiments?limit=${limit}&offset=${offset}`)
  }

  getExperiment(id: number): Promise<Experiment> {
    return this.request<Experiment>(`/experiments/${id}`)
  }

  createExperiment(config: Partial<Config>): Promise<Experiment> {
    const clean = sanitizeConfig(config)
    return this.request<Experiment>('/experiments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(clean),
    })
  }

  controlExperiment(id: number, action: ControlAction): Promise<Experiment> {
    return this.request<Experiment>(`/experiments/${id}/${action}`, {
      method: 'POST',
    })
  }

  compareExperiments(left: number, right: number): Promise<[Experiment, Experiment]> {
    return this.request<[Experiment, Experiment]>(`/compare?left=${left}&right=${right}`)
  }

  listProfiles(limit = 100, offset = 0): Promise<ProfilesMap> {
    return this.request<ProfilesMap>(`/profiles?limit=${limit}&offset=${offset}`)
  }

  saveProfile(name: string, config: Config): Promise<Config> {
    return this.request<Config>(`/profiles/${encodeURIComponent(name)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sanitizeConfig(config)),
    })
  }

  deleteProfile(name: string): Promise<void> {
    return this.request<void>(`/profiles/${encodeURIComponent(name)}`, {
      method: 'DELETE',
    })
  }

  getReportUrl(id: number, fmt: ReportFormat): string {
    return `${this.baseUrl}/experiments/${id}/report/${fmt}`
  }

  async fetchReportBlob(id: number, fmt: ReportFormat): Promise<{ blob: Blob; filename: string }> {
    let response: Response
    try {
      response = await fetch(this.getReportUrl(id, fmt))
    } catch (err) {
      throw new ApiError(0, err instanceof Error ? err.message : 'Network error')
    }
    if (!response.ok) {
      const contentType = response.headers.get('content-type') ?? ''
      if (contentType.includes('application/json')) {
        const body = (await response.json()) as { detail?: string | ValidationIssue[] }
        throw new ApiError(response.status, body.detail ?? `HTTP ${response.status}`)
      }
      throw new ApiError(response.status, `HTTP ${response.status}`)
    }
    const blob = await response.blob()
    return {
      blob,
      filename: `netchaos-experiment-${id}.${fmt}`,
    }
  }

  fetchMetrics(): Promise<string> {
    return this.request<string>('/metrics')
  }

  fetchOpenApi(): Promise<Record<string, unknown>> {
    return this.request<Record<string, unknown>>('/openapi.json')
  }
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
