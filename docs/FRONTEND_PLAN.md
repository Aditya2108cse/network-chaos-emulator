# NetChaos frontend development brief

The backend is merged into develop. Work on feature/frontend. Read AGENTS.md, README.md, PROJECT_STATUS.md, docs/API.md and docs/HANDOFF.md before editing. The frontend owns frontend/ and related frontend tests/docs; do not change the existing C++ engine, API contract, or SQLite schema without a separately reviewed backend change.

## Implementation
- Create a lightweight React + TypeScript frontend, with responsive original design, Tailwind CSS, Motion, and Recharts (or lightweight equivalents), keyboard accessibility, reduced-motion support, and dark/light themes.
- Use a distinctive charcoal/navy palette with cyan, teal, violet and amber signal accents, legible charts, restrained motion, and a clear experimental workflow.
- Implement overview, experiment builder, saved profiles, live monitoring, experiment history, phase comparison, report export, and settings/help. A topology visualization must describe synthetic UDP echo traffic rather than pretend to discover physical networks.
- Use docs/API.md and /openapi.json for typed requests and validation. Connect to http://127.0.0.1:8000 by default, and use exactly the configured frontend origin (default http://localhost:5173). The current API permits one active experiment and is unauthenticated; keep it on loopback.
- Create experiment, subscribe to ws://127.0.0.1:8000/ws/{id}, then start. Follow outer status for action availability. Handle 403, 404, 409, 422, 503, disconnects, and loading/empty/error states. Reconnect with bounded backoff only for nonterminal runs. Close sockets on unmount.
- Chart cumulative samples, not totals of cumulative frames. Treat null as unavailable, and zero as a valid value. Explain RTT vs residence time; identify phase changes. Keep offline fixtures explicitly marked demo, never fabricated live measurements.
- Offer duration, rate, seed, latency, jitter, loss, bandwidth, duplication, corruption, reordering, partition, directional settings, model choices, and valid filters per contract. Explain that synthetic UDP echo simulation ignores filters targeting TCP or ICMP.
- Use actual /profiles, /experiments, /compare, /report/{fmt}, and WebSocket endpoints for available functionality. Do not add buttons for unavailable actions. No privileged controls in UI. Do not expose the local API publicly.
- Include responsive accessibility and browser integration tests. Test production build, lint/type checks, frontend unit tests, API lifecycle, reconnect, report downloads, and validation using local simulation. Record actual results and skipped checks.
- Document local frontend setup, environment variables, screenshots and upgrade next steps. Commit changes to feature/frontend; open PR targeting develop, not main.

## Acceptance
A 3-second run with 100 requests/second, seed 42, 10 ms latency, zero jitter and loss should show 20 ms simulated chaos RTT and 10 ms residence, with baseline and recovery RTT zero. See docs/HANDOFF.md. A partition run should show unavailable chaos RTT and recovery, not zero RTT. Browser service runs are simulations only.

Do not attempt public deployment of the privileged engine. A future portfolio demo should use a separate rootless/sandboxed simulation deployment, clearly labeled and with public-service hardening.
