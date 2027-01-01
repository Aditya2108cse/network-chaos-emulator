# Audit and prioritized checklist
Started on clean feature/core-backend at 2f320d8. Both README files describe a two-phase TUN pipeline. The JSON example is disconnected. TUN reinjection alone provides no remote echo peer.
- [ ] P0 Replace shell interpolation, unconditional success/restoration, permissive CLI and unchecked reads/writes. Bound the heap. Fix truncated IPv4 and fragment handling.
- [ ] P0 Separate internal delay from RTT, stop subtracting cross-phase snapshots, calibrate burst loss, add recovery and wire standalone tests into CTest.
- [ ] P1 Seeded simulation, advanced impairments, validated profiles.
- [ ] P1 Rootless API, controls, history, exports, tests and handoff.
- [ ] P2 Isolated lab validation, NFQUEUE, CI and review.
