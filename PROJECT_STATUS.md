# NetChaos project status

## Audit

Started on clean feature/core-backend at 2f320d8, also the original develop and main tip. Reviewed both READMEs, build file, example configuration, source modules and standalone tests. The original two-phase program mislabeled capture-to-release latency as RTT, subtracted cross-phase packet counts, read no JSON and always reported completion and restoration. Its TUN shell commands interpolated arguments. Other gaps included unbounded queued allocations, permissive parsing, uncalibrated burst loss, ignored packet I/O failures and tests absent from the build.

## Prioritized checklist

- [x] P0 Isolate live network setup, remove shell interpolation and verify exclusive TUN removal. Bound queue memory and handle aborts and failed I/O.
- [x] P0 Separate ICMP RTT, residence, losses, copies and outstanding events. Calibrate the Gilbert–Elliott model, validate CLI and JSON, add recovery and integrate CTest.
- [x] P1 Share directional loss, shaping, jitter and ramps. Support partitions, duplication, corruption, reordering, filters, basic IPv6, profiles and virtual-time echo simulation.
- [x] P1 Provide local lifecycle controls, SQLite records, profiles, WebSockets, comparison, Prometheus, four report formats and [Antigravity handoff](docs/HANDOFF.md).
- [x] P2 Exercise private TUN, NetEm and NFQUEUE namespaces on Ubuntu 24.04 WSL2. Add GitHub Actions for unprivileged builds and tests.
- [ ] Review and merge into develop through the repository's normal review process. Frontend remains with Antigravity.

## Verification

Five Release CTest groups and five ASan/UBSan CTest groups passed, including the original statistical tests. Five pytest tests passed with one Starlette warning about the httpx TestClient adapter. The actual Uvicorn WebSocket smoke run produced the [fixtures](docs/examples). Ruff passed on Python sources. GCC -fanalyzer checked PacketParser.cpp. GitHub Actions passed the push at c71c98b. See [measured lab results](docs/BENCHMARKS.md).

## Limits and pending coverage

- The local service has one active worker, one trusted browser origin and no authentication. Keep it on loopback. History retains final phase summaries, not a time series. SQLite file retention is operator-managed.
- Simulation generates UDP echo traffic. Its simplified corruption marker, virtual throughput and RTT do not predict host application behavior. Profiles are reproducible with the same build. Live arrival timing is external.
- IPv6 supports direct base-header protocols. Extension-chain traversal, fragment reassembly and ICMPv6 RTT matching remain pending. The live IPv6 direction convention uses address ordering.
- Optional NFQUEUE only accepts or drops original packets. Kernel tests covered delayed IPv4 ICMP acceptance and IPv6 partition and recovery. Kernel drop-path stress, high-rate saturation, long-duration soak tests and the full cross-product of live impairments remain unverified. CI does not run privileged labs.
- The older nested JSON example never had a loader. Current profiles use the flat API schema. CLI defaults to simulation. Live mode requires --lab. Live reports now contain structured JSON.
