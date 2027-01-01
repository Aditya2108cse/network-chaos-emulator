# Audit and prioritized checklist
Started on clean feature/core-backend at 2f320d8. Both README files describe a two-phase TUN pipeline. The JSON example is disconnected. TUN reinjection alone provides no remote echo peer.
- [x] P0 Replace shell interpolation, unconditional success/restoration, permissive CLI and unchecked reads/writes. Bound the heap. Fix truncated IPv4 and fragment handling.
- [x] P0 Separate internal delay from RTT, stop subtracting cross-phase snapshots, calibrate burst loss, add recovery and wire standalone tests into CTest.
- [x] P1 Seeded simulation, advanced impairments, validated profiles.
- [x] P1 Rootless API, controls, history, exports, tests and handoff.
- [x] P2 Isolated lab validation, NFQUEUE, CI and review.

Initial verification passed 5 CTest groups in Release and ASan/UBSan builds and 5 API tests. Live TUN, NetEm and local services verified in disposable WSL2 namespaces. See docs/BENCHMARKS.md.
