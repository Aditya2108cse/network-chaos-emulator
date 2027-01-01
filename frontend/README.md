# NetChaos Frontend

A responsive React + TypeScript dashboard for the local **NetChaos** simulation API.

> **Simulation Boundary:** Browser runs invoke only the rootless C++17 virtual-time UDP echo simulator (`--simulate --paced`). Live TUN and NFQUEUE adapters remain isolated CLI lab tools (`scripts/lab.sh`, `scripts/queue-lab.sh`) and are never exposed through the UI or HTTP API.

## Stack

- **React 18** + **TypeScript (strict)** + **Vite 6**
- **Tailwind CSS v4** with custom **Dark Navy** (default) and **Light** themes
- **Motion** (`motion/react`) with full `prefers-reduced-motion` support
- **Recharts** for cumulative telemetry & phase comparison charts
- **Lucide React** icons
- **Vitest** + **React Testing Library** + **ESLint**

## Local Setup

1. Start the C++ engine build and local FastAPI backend from the repository root (see [root README](../README.md)):

   ```sh
   cmake -S . -B build && cmake --build build -j2
   NETCHAOS_ORIGIN=http://localhost:5173 .venv/bin/uvicorn backend.app:app --host 127.0.0.1 --port 8000 --workers 1
   ```

   > `localhost` and `127.0.0.1` are distinct browser origins. Match `NETCHAOS_ORIGIN` exactly without a trailing slash.

2. Install dependencies and start the frontend dev server:

   ```sh
   cd frontend
   cp .env.example .env   # optional; defaults to http://127.0.0.1:8000
   npm install
   npm run dev
   ```

   Open <http://localhost:5173>.

## Environment Variables

| Variable | Default | Purpose |
|---|---|---|
| `VITE_API_BASE_URL` | `http://127.0.0.1:8000` | Default loopback base URL for REST and WebSocket connections |

You can also override the API URL at runtime from **Settings & Help** (stored in browser `localStorage`).

## Views & Capabilities

- **Overview** — KPI summary, quick launch presets (including the 3s acceptance check and partition test), phase summary chart, and animated synthetic UDP echo topology.
- **Experiment Builder** — Full typed form covering all 23 `Config` fields from [docs/API.md](../docs/API.md), client-side validation + server `422` field error mapping, directional overrides (`-1` inherit), linear chaos ramps, UDP filter warnings for TCP/ICMP, JSON preview, and Save as Profile.
- **Live Monitor** — Real-time `WS /ws/{id}` streaming with bounded exponential backoff (only for nonterminal rows) and `GET` refresh after disconnect. Lifecycle controls (`Start`, `Pause`, `Resume`, `Stop`, `Cancel`) are driven strictly by the outer `status`. Displays cumulative per-phase charts (never summing cumulative ticks), `Unavailable` for `null` RTT, valid `0.00 ms`, and the packet accounting invariant (`sent + duplicates = received + dropped + in_flight`).
- **Saved Profiles** — Create, replace (`PUT`), delete (`DELETE`), load in builder, edit JSON, and launch reusable configs.
- **History** — Paginated experiment list with status filters, search, row controls, replay, and two-row comparison selection.
- **Phase Comparison** — Side-by-side metrics from `GET /compare?left=A&right=B` with client-computed deltas preserving `null` values, grouped charts, and configuration diff table.
- **Report Export** — Download & preview `JSON`, `CSV`, `TXT`, and `PDF` reports plus read-only `/metrics` Prometheus scrape inspection.
- **Settings & Help** — Loopback URL config, exact-origin diagnostics, theme toggle, compact density toggle, offline Demo Fixtures mode (`docs/examples/*.json` clearly labeled as demo data), concept guide, and keyboard shortcuts (`Alt+1`–`Alt+8`).

## Scripts

```sh
npm run dev        # Start Vite dev server on http://localhost:5173
npm run typecheck  # Run tsc --noEmit
npm run lint       # Run ESLint
npm run test       # Run Vitest unit & component tests
npm run build      # Typecheck + production bundle into dist/
npm run preview    # Preview production bundle on http://localhost:5173
```

## Offline Demo Fixtures

If the local API is not running, click **Explore with offline demo fixtures** (or toggle it in **Settings & Help**). The UI loads captured records from `docs/examples/` with an unmistakable striped **Offline Demo Mode** banner and `DEMO FIXTURE` badges so sample data is never mistaken for live measurements.

## Upgrade Next Steps

- Upgrade Recharts v2 → v3 once stable tooltip/axis types match.
- Add Playwright browser E2E suite in CI against the compiled `chaos_emulator` + Uvicorn backend.
- Keep any public portfolio demo strictly sandboxed/rootless with rate limiting and read/simulation-only hardening.
