import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, describeApiError, NetChaosClient, toWebSocketUrl } from '../lib/api'
import { formatShortTime } from '../lib/format'
import {
  isTerminalStatus,
  PHASE_ORDER,
  type Experiment,
  type PhaseName,
  type TelemetrySample,
} from '../types/api'

export type SocketState =
  | 'idle'
  | 'connecting'
  | 'open'
  | 'reconnecting'
  | 'closed'
  | 'error'
  | 'demo'

const MAX_RECONNECT_ATTEMPTS = 5
const MAX_SAMPLES = 360

function buildSampleFromExperiment(exp: Experiment, seq: number): TelemetrySample | null {
  if (!exp.result) return null
  const phase: PhaseName = exp.result.phase
  const metrics = exp.result[phase]
  if (!metrics) return null
  const now = Date.now()
  return {
    seq,
    timestamp: now,
    timeLabel: formatShortTime(now),
    phase,
    rtt_ms: metrics.rtt_ms,
    processing_ms: metrics.processing_ms,
    loss_pct: metrics.loss_pct,
    throughput_mbps: metrics.throughput_mbps,
    sent: metrics.sent,
    received: metrics.received,
    dropped: metrics.dropped,
    overflow: metrics.overflow,
    duplicates: metrics.duplicates,
    corrupted: metrics.corrupted,
    reordered: metrics.reordered,
    in_flight: metrics.in_flight,
    echoes: metrics.echoes,
  }
}

function seedSamplesFromResult(exp: Experiment): TelemetrySample[] {
  if (!exp.result) return []
  const now = Date.now()
  const samples: TelemetrySample[] = []
  let seq = 1
  for (const phase of PHASE_ORDER) {
    const metrics = exp.result[phase]
    if (!metrics) continue
    samples.push({
      seq: seq++,
      timestamp: now - (PHASE_ORDER.length - seq) * 1000,
      timeLabel: phase.toUpperCase(),
      phase,
      rtt_ms: metrics.rtt_ms,
      processing_ms: metrics.processing_ms,
      loss_pct: metrics.loss_pct,
      throughput_mbps: metrics.throughput_mbps,
      sent: metrics.sent,
      received: metrics.received,
      dropped: metrics.dropped,
      overflow: metrics.overflow,
      duplicates: metrics.duplicates,
      corrupted: metrics.corrupted,
      reordered: metrics.reordered,
      in_flight: metrics.in_flight,
      echoes: metrics.echoes,
    })
  }
  return samples
}

interface UseExperimentStreamOptions {
  client: NetChaosClient
  experimentId: number | undefined
  demoMode: boolean
  demoExperiment?: Experiment | null
  onUpdate?: (exp: Experiment) => void
}

export function useExperimentStream({
  client,
  experimentId,
  demoMode,
  demoExperiment,
  onUpdate,
}: UseExperimentStreamOptions) {
  const [experiment, setExperiment] = useState<Experiment | null>(null)
  const [samples, setSamples] = useState<TelemetrySample[]>([])
  const [socketState, setSocketState] = useState<SocketState>('idle')
  const [reconnectAttempt, setReconnectAttempt] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const seqRef = useRef(1)
  const onUpdateRef = useRef(onUpdate)
  const lastSignatureRef = useRef<string>('')
  const wsRef = useRef<WebSocket | null>(null)
  const reconnectTimerRef = useRef<number | null>(null)
  const activeIdRef = useRef<number | undefined>(undefined)

  useEffect(() => {
    onUpdateRef.current = onUpdate
  }, [onUpdate])

  const appendSample = useCallback((exp: Experiment) => {
    if (!exp.result) return
    const phase = exp.result.phase
    const m = exp.result[phase]
    if (!m) return
    const sig = `${exp.status}|${phase}|${m.sent}|${m.received}|${m.dropped}|${m.in_flight}|${m.rtt_ms}|${m.processing_ms}|${m.duplicates}|${m.corrupted}|${m.reordered}`
    if (sig === lastSignatureRef.current) return
    lastSignatureRef.current = sig
    const next = buildSampleFromExperiment(exp, seqRef.current++)
    if (!next) return
    setSamples((prev) => [...prev.slice(-(MAX_SAMPLES - 1)), next])
  }, [])

  const applyExperiment = useCallback(
    (exp: Experiment, seedIfEmpty = false) => {
      setExperiment(exp)
      onUpdateRef.current?.(exp)
      if (seedIfEmpty && exp.result) {
        setSamples((prev) => {
          if (prev.length > 0) return prev
          const seeded = seedSamplesFromResult(exp)
          seqRef.current = seeded.length + 1
          return seeded
        })
      } else {
        appendSample(exp)
      }
    },
    [appendSample],
  )

  const refresh = useCallback(async () => {
    if (!experimentId || demoMode) return null
    try {
      const latest = await client.getExperiment(experimentId)
      setError(null)
      applyExperiment(latest, true)
      return latest
    } catch (err) {
      setError(describeApiError(err))
      return null
    }
  }, [applyExperiment, client, demoMode, experimentId])

  // Demo mode handler
  useEffect(() => {
    if (!demoMode) return
    setLoading(false)
    setError(null)
    setReconnectAttempt(0)
    if (demoExperiment) {
      setExperiment(demoExperiment)
      setSamples(seedSamplesFromResult(demoExperiment))
      setSocketState('demo')
    } else {
      setExperiment(null)
      setSamples([])
      setSocketState('idle')
    }
  }, [demoExperiment, demoMode])

  // Live REST + WebSocket lifecycle
  useEffect(() => {
    if (demoMode) return

    // Clear previous state when changing experiment
    if (activeIdRef.current !== experimentId) {
      activeIdRef.current = experimentId
      setSamples([])
      seqRef.current = 1
      lastSignatureRef.current = ''
      setError(null)
      setReconnectAttempt(0)
    }

    if (!experimentId) {
      setExperiment(null)
      setSocketState('idle')
      setLoading(false)
      return
    }

    let cancelled = false
    let attempts = 0

    const clearTimer = () => {
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current)
        reconnectTimerRef.current = null
      }
    }

    const closeSocket = () => {
      if (wsRef.current) {
        const ws = wsRef.current
        wsRef.current = null
        ws.onopen = null
        ws.onmessage = null
        ws.onerror = null
        ws.onclose = null
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.close()
        }
      }
    }

    const connectWs = () => {
      if (cancelled) return
      closeSocket()
      setSocketState(attempts > 0 ? 'reconnecting' : 'connecting')
      const url = toWebSocketUrl(client.baseUrl, experimentId)
      let ws: WebSocket
      try {
        ws = new WebSocket(url)
      } catch {
        setSocketState('error')
        return
      }
      wsRef.current = ws

      ws.onopen = () => {
        if (cancelled) {
          ws.close()
          return
        }
        attempts = 0
        setReconnectAttempt(0)
        setSocketState('open')
        setError(null)
      }

      ws.onmessage = (event) => {
        if (cancelled) return
        try {
          const parsed = JSON.parse(event.data as string) as Experiment
          applyExperiment(parsed, false)
          if (isTerminalStatus(parsed.status)) {
            setSocketState('closed')
          }
        } catch {
          // Ignore malformed frame
        }
      }

      ws.onerror = () => {
        if (cancelled) return
        setSocketState('error')
      }

      ws.onclose = async (event) => {
        if (cancelled) return
        wsRef.current = null
        if (event.code === 4404) {
          setSocketState('error')
          setError(`Experiment #${experimentId} was not found (WebSocket 4404).`)
          return
        }
        if (event.code === 1008) {
          setSocketState('error')
          setError(
            `WebSocket origin rejected (1008). Start backend with NETCHAOS_ORIGIN=${window.location.origin}.`,
          )
          return
        }

        // Refresh latest state via GET after disconnect (per HANDOFF.md)
        try {
          const latest = await client.getExperiment(experimentId)
          if (cancelled) return
          applyExperiment(latest, true)
          if (isTerminalStatus(latest.status)) {
            setSocketState('closed')
            return
          }
        } catch (err) {
          if (cancelled) return
          if (err instanceof ApiError && err.status === 404) {
            setSocketState('error')
            setError(describeApiError(err))
            return
          }
        }

        // Bounded exponential backoff ONLY for nonterminal runs
        if (attempts < MAX_RECONNECT_ATTEMPTS) {
          attempts += 1
          setReconnectAttempt(attempts)
          setSocketState('reconnecting')
          const delay = Math.min(8000, 600 * 2 ** (attempts - 1))
          reconnectTimerRef.current = window.setTimeout(connectWs, delay)
        } else {
          setSocketState('error')
          setError('WebSocket disconnected after multiple retries. Use Refresh to check status.')
        }
      }
    }

    const bootstrap = async () => {
      setLoading(true)
      try {
        const initial = await client.getExperiment(experimentId)
        if (cancelled) return
        setError(null)
        applyExperiment(initial, true)
        setLoading(false)
        if (isTerminalStatus(initial.status)) {
          setSocketState('closed')
        } else {
          connectWs()
        }
      } catch (err) {
        if (cancelled) return
        setLoading(false)
        setError(describeApiError(err))
        setSocketState('error')
      }
    }

    void bootstrap()

    return () => {
      cancelled = true
      clearTimer()
      closeSocket()
    }
  }, [applyExperiment, client, demoMode, experimentId])

  const clearSamples = useCallback(() => {
    setSamples([])
    lastSignatureRef.current = ''
    seqRef.current = 1
  }, [])

  return {
    experiment,
    setExperiment: (exp: Experiment | null) => {
      if (exp) applyExperiment(exp, false)
      else setExperiment(null)
    },
    samples,
    clearSamples,
    socketState,
    reconnectAttempt,
    loading,
    error,
    refresh,
  }
}
