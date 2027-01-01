# Local validation on Ubuntu 24.04 WSL2
Run scripts/lab.sh from the repository root with iproute2, util-linux, ping, iperf3, curl and Python available. User namespaces, TUN and sch_netem are required. The script exits on setup failure. It uses ephemeral namespaces, including a separate inner namespace for TUN. Both addresses belong to that namespace. Policy routing sends locally originated packets through TUN in both directions and delivers reinjected packets locally. NetEm runs on the outer disposable loopback. All probes stay inside these namespaces.

First successful run on kernel 6.6.87.2, 10 ms each way, no jitter or loss, five ping samples per path, iperf3 paced at 5 Mbps for one second.

| Path | Mean ping RTT | Absolute error vs 20 ms | HTTP GET | iperf3 receiver |
|---|---:|---:|---:|---:|
| TUN |21.217 ms|1.217 ms|200 in 45.182 ms|5.13 Mbps|
| NetEm |20.439 ms|0.439 ms|200 in 42.515 ms|5.14 Mbps|

The TUN chaos window recorded 763 forwarded packets, zero drops, mean residence 10.385 ms, 0.497% process CPU and 4.25 MiB ending RSS. Interface removal verified. This short run includes idle time and measures a paced load. It cannot establish maximum capacity or statistical superiority.

Rootless Release benchmark at dbd26b7

    /usr/bin/time -f 'wall=%e cpu=%P maxRSS=%M KiB' build/chaos_emulator --duration 30 --pps 50000 --loss-p 0 --jitter-ms 0 --latency-ms 10

Three million simulated legs in 0.24 wall seconds, 96% CPU, 3968 KiB maximum RSS. Chaos RTT 20 ms, residence 10 ms, aggregate simulated throughput 960 Mbps. Virtual time excludes host scheduling.
