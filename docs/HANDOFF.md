# Antigravity integration

Build the frontend separately. Treat [API.md](API.md) and /openapi.json as the contract. All browser runs are simulations. Label the mode before displaying numbers. No live adapter, shell, filesystem or privilege control belongs in the UI.

## Local setup

Follow [the build instructions](../README.md). From the root, optionally export overrides before launching the service.

```sh
set -a
. ./.env.example
set +a
.venv/bin/uvicorn backend.app:app --host 127.0.0.1 --port 8000 --workers 1
```

The defaults use netchaos.sqlite in the working directory, build/chaos_emulator and a browser origin of http://localhost:5173. Override NETCHAOS_ORIGIN with the exact frontend origin, without a trailing slash, then restart. Browser localhost and 127.0.0.1 are distinct origins. Environment files are shell examples and are not loaded automatically.

## Client flow

1. Read GET /profiles and GET /experiments. Use the numeric experiment ID as the stable key. The API expands defaults when a profile or experiment is saved. To edit a profile, replace it with PUT. To reuse a profile, submit its value to POST /experiments. Experiment configurations remain fixed.
2. Create, subscribe and start using the example below. Render the latest complete record. A new row has null result. Each phase object stays null until sampled. Display missing RTT as unavailable. Zero is valid.
3. Drive button availability from the outer status. Created permits start and cancel. Running permits pause, stop and cancel. Paused permits resume, stop and cancel. Completed, stopped, cancelled and failed are terminal. Resolve 409 by refreshing history. Show field messages for 422.
4. Store chart points locally with arrival times and phase names. The server sends cumulative snapshots and can skip ticks. Do not sum consecutive frames. Refresh GET /experiments/{id} after a disconnect, reconnect with backoff only for nonterminal rows, and close sockets on unmount. Disconnecting never stops a run.
5. Compare corresponding phases from GET /compare. Compute differences on the client and preserve nulls. Use the report URLs as download targets. GET /metrics is for scrapers.

```js
const base = "http://127.0.0.1:8000"
async function request(path, options) {
  const response = await fetch(base + path, options)
  if (response.status === 204) return
  const data = await response.json()
  if (!response.ok) throw Object.assign(new Error(JSON.stringify(data.detail)), {status: response.status})
  return data
}
const run = await request("/experiments", {
  method: "POST", headers: {"Content-Type": "application/json"},
  body: JSON.stringify({duration: 12, seed: 42, loss_p: 5})
})
const socket = new WebSocket(base.replace("http", "ws") + "/ws/" + run.id)
socket.onmessage = event => console.log(JSON.parse(event.data))
await request("/experiments/" + run.id + "/start", {method: "POST"})
```

## Fixtures and acceptance checks

Use [created](examples/created.json), [running](examples/stream.json) and [completed](examples/completed.json) for offline development. Regenerate with `.venv/bin/python -m scripts.examples` on a free loopback port 18371. This uses temporary storage and replaces those three fixtures.

A three-second experiment with 100 requests per second, 10 ms latency, zero loss and zero jitter should finish with 100 echoes per phase. Expect 20 ms simulated chaos RTT, 10 ms residence and zero baseline and recovery RTT. With partition true and default filters expect null chaos RTT and full recovery. For targeting demonstrations choose UDP and port 8001. Synthetic TCP and ICMP filters match no packets.
