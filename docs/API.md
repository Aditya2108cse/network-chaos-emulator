# NetChaos local API

Base URL http://127.0.0.1:8000. Send JSON with Content-Type application/json. No credentials. All IDs are positive integers. All examples assume a fresh database. [Created](examples/created.json), [stream update](examples/stream.json) and [completed](examples/completed.json) are captured responses.

| Method and example path | Input | Output |
|---|---|---|
| POST /experiments | Config, e.g. {"duration":3,"seed":42} | 201 Experiment in created state |
| GET /experiments?limit=25&offset=0 | Optional pagination | Experiment array newest ID first |
| GET /experiments/1 | ID | Experiment |
| POST /experiments/1/start | Created ID, empty body | Running Experiment |
| POST /experiments/1/pause | Running ID, empty body | Paused Experiment |
| POST /experiments/1/resume | Paused ID, empty body | Running Experiment |
| POST /experiments/1/stop | Running or paused ID, empty body | Stopped Experiment with available partial results |
| POST /experiments/1/cancel | Created, running or paused ID, empty body | Cancelled Experiment, retained in history |
| GET /compare?left=1&right=2 | Two required IDs | Two Experiments in query order |
| GET /profiles?limit=100&offset=0 | Optional pagination | Object mapping profile names to Config |
| PUT /profiles/slow | Config, e.g. {"latency_ms":200} | Saved Config with defaults, replacing previous value |
| DELETE /profiles/slow | Name | 204 empty |
| GET /experiments/1/report/json | ID | application/json Experiment |
| GET /experiments/1/report/csv | ID | text/csv with id, mode, status, phase and metric columns, one row per available phase |
| GET /experiments/1/report/txt | ID | text/plain formatted JSON |
| GET /experiments/1/report/pdf | ID | application/pdf printable record |
| GET /metrics | None | Prometheus text 0.0.4 |
| GET /openapi.json | None | OpenAPI schema |
| GET /docs | None | Swagger UI HTML |
| GET /redoc | None | ReDoc HTML |
| GET /docs/oauth2-redirect | None | Generated Swagger helper HTML, no OAuth configured |
| WS /ws/1 | Experiment ID | Full Experiment JSON text frames |

HTTP success defaults to 200. Profile names use 1–64 ASCII letters, digits, underscores or hyphens. Limit is 1–100, offset starts at zero. HTTP errors include 403 disallowed browser origin, 404 missing resource, 409 busy or invalid transition, 422 invalid JSON or fields and 503 unavailable executable. Example conflict body `{"detail":"Invalid transition or engine busy"}`. Validation detail is an array of objects with loc, msg and type. A worker failure after start changes status to failed. The service allows one active experiment including paused runs. Terminal rows are immutable. Create a new row from config to replay.

## Config

All fields optional. Unknown keys, numeric strings, nonfinite values and fractional integers are invalid. An empty object uses all defaults.

| Fields | Default | Accepted values |
|---|---|---|
| duration | 60 | Integer 3–3600 seconds total |
| pps | 1000 | Integer 1–100000 synthetic requests per second |
| seed | 42 | Integer 0–4294967295 |
| loss_model | bernoulli | bernoulli or gilbert-elliott |
| delay_model | gaussian | gaussian, correlated, uniform, exponential |
| loss_p | 5 | 0–100 percent |
| duplicate_p, corrupt_p, reorder_p | 0 each | 0–100 percent each |
| latency_ms, jitter_ms | 100, 20 | 0–3000 mean and 0–1000 standard deviation |
| bandwidth_mbps | 0 | 0–100000, zero unlimited |
| partition, per_flow | false each | Boolean drop all targeted traffic or shape each flow independently |
| protocol | all | all, udp, tcp, icmp. Synthetic traffic is UDP |
| address | empty string | Exact IPv4 or IPv6 endpoint, empty matches all |
| port | 0 | Integer 0–65535, zero matches all |
| direction | both | both, upload, download |
| download_loss_p, download_latency_ms, download_bandwidth_mbps | -1 each | -1 inherits the base field, otherwise same range as base |
| end_latency_ms, end_bandwidth_mbps | -1 each | -1 disables ramp, otherwise linear target for both directions in base units |

## WebSocket and response schema

Connect to ws://127.0.0.1:8000/ws/1. No subscription message is needed. The server sends current state, then changes at roughly 10 Hz. Intermediate frames can be skipped. Expect close 1000 after the terminal frame or 4404 for an unknown ID. Disallowed browser origins fail the handshake. Reconnect for the latest snapshot.

```ts
type Metrics = {
  sent: number, matched: number, received: number, dropped: number,
  overflow: number, duplicates: number, corrupted: number, reordered: number,
  in_flight: number, loss_pct: number, processing_ms: number,
  rtt_ms: number | null, echoes: number, throughput_mbps: number
}
type Snapshot = {
  mode: "simulation", seed: number, phase: "baseline" | "chaos" | "recovery",
  status: "running" | "completed" | "stopped",
  baseline: Metrics, chaos: Metrics | null, recovery: Metrics | null
}
type Experiment = {
  id: number, created: string, config: Config, result: Snapshot | null,
  status: "created" | "running" | "paused" | "stopped" |
          "cancelled" | "failed" | "completed"
}
```

Config is the expanded object above, also available under components.schemas.Config in OpenAPI. Created is UTC in YYYY-MM-DD HH:mm:ss. Top-level status controls lifecycle. Nested status describes the latest worker sample and can remain running when paused or interrupted.

Metrics accumulate within each phase. Sent counts original legs in both directions and matched counts eligible legs. Received includes copies and corrupted arrivals. Sent plus duplicates equals received plus dropped plus in_flight. Overflow is a subset of dropped. Loss is 100 × dropped / sent, zero when empty. Corrupted counts payload changes. Reordered counts original arrivals behind an already received newer sequence in that direction. Processing is mean residence of arrived packets. RTT averages completed original echoes and is null without a pair. Throughput divides received bits by simulated phase time, including deliveries drained at phase end. Prometheus exposes experiment counts by status and current phase samples such as `netchaos_simulation_sent{phase="recovery"} 200`, preferring an active row with results, otherwise the highest ID with results.

## Local laptop telemetry (read-only)

`GET /local/telemetry` returns real Linux kernel interface counters, not simulated engine statistics.
The peer and HTTP Host must be loopback, and the request must have the exact configured
local HTTP `NETCHAOS_ORIGIN` (normally `http://localhost:5173`). Public origins,
missing Origin and non-loopback peers/hosts receive 403. Responses use `Cache-Control: no-store`.
Do not expose this endpoint or the unauthenticated service outside loopback.

```ts
type CounterSet = { bytes: number, packets: number, errors: number, drops: number }
type LaptopTelemetry = {
  source: "linux_kernel",
  environment: "linux" | "wsl",
  sample_time: number, // monotonic seconds for rate deltas
  measured_at: number, // Unix epoch seconds
  interfaces: { name: string, rx: CounterSet, tx: CounterSet }[],
  probe: null | {
    target: "loopback" | "gateway", measured_at: number,
    sent: number, received: number, loss_pct: number, rtt_ms: number | null
  }
}
```

The browser polls about once per second and calculates Mbps from byte-counter deltas and
elapsed monotonic time. Missing baselines, counter resets or long gaps yield unavailable rates,
not fabricated zeros. Kernel drops/errors are interface counters, not end-to-end loss. WSL
reports its Linux network namespace. No IP addresses or packet payloads are returned.
The optional CLI `scripts/laptop_probe.py` invokes the Linux ping executable locally, at most
once per second, against loopback or the detected IPv4 default gateway only. It writes a
private rolling summary of up to 20 probes; the API reads it only while fresh (8 seconds).
The API does not start pings or privileged adapters. A missing ICMP reply is not proof of
packet-forwarding loss. RTT is the mean of successful replies and null with no replies.
