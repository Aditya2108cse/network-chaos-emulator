# NetChaos project status

## Audit

Started on clean feature/core-backend at 2f320d8, also the original develop and main tip. Reviewed both READMEs, build file, example configuration, source modules and standalone tests. The original two-phase program mislabeled capture-to-release latency as RTT, subtracted cross-phase packet counts, read no JSON and always reported completion and restoration. Its TUN shell commands interpolated arguments. Other gaps included unbounded queued allocations, permissive parsing, uncalibrated burst loss, ignored packet I/O failures and tests absent from the build.

## Prioritized checklist

- [x] P0 Isolate live network setup, remove shell interpolation and verify exclusive TUN removal. Bound queue memory and handle aborts and failed I/O.
- [x] P0 Separate ICMP RTT, residence, losses, copies and outstanding events. Calibrate the Gilbert–Elliott model, validate CLI and JSON, add recovery and integrate CTest.
- [x] P1 Share directional loss, shaping, jitter and ramps. Support partitions, duplication, corruption, reordering, filters, basic IPv6, profiles and virtual-time echo simulation.
- [x] P1 Provide local lifecycle controls, SQLite records, profiles, WebSockets, comparison, Prometheus, four report formats and [Antigravity handoff](docs/HANDOFF.md).
- [x] P2 Exercise private TUN, NetEm and NFQUEUE namespaces on Ubuntu 24.04 WSL2. Add GitHub Actions for unprivileged builds and tests.
- [x] P1 Implement responsive React + TypeScript frontend in `frontend/` with Dark Navy/Light themes, Tailwind CSS, Motion, Recharts, animated synthetic UDP echo topology, all 8 views, REST/WebSocket integration, offline demo fixture mode, and unit/component tests.
- [x] Deploy the public read-only dashboard with the new NetChaos logo and a permanent website URL: [NetChaos on Vercel](https://network-chaos-emulator.vercel.app).
- Frontend integration is tracked in [PR #2](https://github.com/Aditya2108cse/network-chaos-emulator/pull/2).

## Verification

Five Release CTest groups and five ASan/UBSan CTest groups passed, including the original statistical tests. Five pytest tests passed with one Starlette warning about the httpx TestClient adapter. The actual Uvicorn WebSocket smoke run produced the [fixtures](docs/examples). Ruff passed on Python sources. GCC -fanalyzer checked PacketParser.cpp. GitHub Actions passed the push at c71c98b. See [measured lab results](docs/BENCHMARKS.md).

Frontend verification on `feature/frontend`:
- Release CMake build (`build/chaos_emulator`): 5/5 CTest passed (1.75s) and 5/5 `pytest` passed (12.60s, 1 Starlette deprecation warning).
- Live Uvicorn + WebSocket integration check (ephemeral SQLite, `NETCHAOS_ORIGIN=http://localhost:5173`): verified 403 origin rejection, profile CRUD, 3s acceptance run (`baseline` 0 ms / 100 echoes, `chaos` 20 ms RTT / 10 ms residence / 100 echoes, `recovery` 0 ms / 100 echoes), partition run (100% loss, `null` chaos RTT, 100 recovery echoes), packet balance invariants, `/compare`, `/report/{json,csv,txt,pdf}`, and `/metrics`.
- Frontend `typecheck` (`tsc --noEmit`): passed with 0 errors. `lint` (`eslint .`): passed with 0 errors/warnings. Vitest: 18/18 passed across `config`, `format`, `api` (4/4 rerun after fixing partial config handling in `sanitizeConfig`), and `components`. Production `vite build`: passed (`dist/assets/index-B_FAKHjN.css` 7.36 kB gzip, `dist/assets/index-C96l2Zxf.js` 244.01 kB gzip; chunk size advisory for Recharts/Motion bundle).
- **Skipped checks:** Headless browser/Playwright E2E tests and UI screenshot captures were skipped because no Chromium/Firefox/Playwright binary is installed in this environment.

Deployment verification (2027-01-02):
- Vercel production build succeeded, and the public dashboard and SVG icon returned HTTP 200. Browser smoke checks confirmed offline fixture data, read-only settings, theme switching and the new logo.
- GitHub Actions frontend and rootless jobs passed on the deployed frontend changes; public-demo settings tests were added.
- The build reported five npm audit vulnerabilities (one moderate, two high, two critical) and a bundle-size warning. Review advisories and upgrade dependencies separately; the public build does not expose the local API.

## Laptop-connected monitoring

- Added an opt-in local dashboard launcher, read-only Linux/WSL interface counter polling and
  distinct measured throughput, drop and error metrics.
- Added the optional CLI-only rolling ICMP probe (loopback or detected local default gateway),
  with stale/unavailable readings instead of invented values.
- Local verification: 5 laptop-monitor unit/API tests passed; a real ephemeral Uvicorn/HTTP check measured an increasing Linux loopback byte counter and rejected the public website Origin with 403. The ICMP parser and rolling summaries were tested with deterministic mocks; Linux ping and the user's Windows/WSL gateway were not available in this execution environment.
- The public dashboard presents local setup and a user-clicked localhost link only; Vercel's
  public-demo CSP and local-only API restrictions remain in place. No privileged operations,
  arbitrary destinations or public-to-laptop tunnel are exposed.

## Terminal interface

- Added `scripts/netchaos.sh` and a standard-library CLI with doctor, real kernel counter monitoring,
  seeded C++ simulation, exclusive JSON report export and deterministic fixed-delay and partition tests.
- The CLI and HTTP API share the read-only telemetry parser and probe freshness validation.
- Local verification: five new CLI unit tests and five existing laptop/API tests passed; real loopback
  sampling produced an unavailable first rate and valid subsequent rates. The C++ acceptance integration
  test was skipped locally because CMake and the compiled engine are unavailable here; GitHub CI builds
  the engine before running pytest. No actual user laptop or external gateway was tested.
- Expanded both READMEs with repository links, setup, terminal recipes and WSL troubleshooting.

## Limits and pending coverage

- The local service has one active worker, one trusted browser origin and no authentication. Keep it on loopback. History retains final phase summaries, not a time series. SQLite file retention is operator-managed.
- Simulation generates UDP echo traffic. Its simplified corruption marker, virtual throughput and RTT do not predict host application behavior. Profiles are reproducible with the same build. Live arrival timing is external.
- IPv6 supports direct base-header protocols. Extension-chain traversal, fragment reassembly and ICMPv6 RTT matching remain pending. The live IPv6 direction convention uses address ordering.
- Optional NFQUEUE only accepts or drops original packets. Kernel tests covered delayed IPv4 ICMP acceptance and IPv6 partition and recovery. Kernel drop-path stress, high-rate saturation, long-duration soak tests and the full cross-product of live impairments remain unverified. CI does not run privileged labs.
- The older nested JSON example never had a loader. Current profiles use the flat API schema. CLI defaults to simulation. Live mode requires --lab. Live reports now contain structured JSON.
