# NetChaos

<img src="frontend/public/netchaos-logo.svg" alt="NetChaos network logo" width="64" height="64">

NetChaos runs seeded network resilience experiments using the original C++17 statistical engine. The local FastAPI service manages rootless simulations and saved reports. Authorized Linux lab operators can separately test real traffic through TUN or an optional NFQUEUE adapter. The React + TypeScript dashboard in `frontend/` provides experiment controls, real-time simulation charts, profiles, comparisons and report exports.

## Public dashboard demo

**[Open the live NetChaos dashboard](https://network-chaos-emulator.vercel.app)**

The hosted frontend is a read-only walkthrough of sample experiment records. It does not connect to a public API, run the C++ engine, or manipulate live traffic. For live rootless simulation, follow the local setup below.

## Build and verify

Use a Linux shell with CMake, a C++17 compiler, Python 3.12 and venv. Tested on Ubuntu 24.04 WSL2. Run from the repository root.

```sh
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cmake -S . -B build
cmake --build build -j2
ctest --test-dir build --output-on-failure
.venv/bin/python -m pytest -q
build/chaos_emulator --simulate --config config/profile.json
```

An engine-only build can use installed nlohmann/json.hpp or the nlohmann_json wheel in .venv. Use --validate to check a profile without running it. Simulation is the default. Use --paced to stream newline-delimited JSON at roughly 10 Hz. Without pacing the simulation prints a single final result. A sample run with 20 ms simulated echo RTT follows.

```sh
build/chaos_emulator --duration 3 --latency-ms 10 --jitter-ms 0 --loss-p 0 --seed 42
```

## Start the local API

```sh
.venv/bin/uvicorn backend.app:app --host 127.0.0.1 --port 8000 --workers 1
```

Use an ordinary user account. Keep the API on loopback with one worker per database. The API has no authentication and must not be publicly deployed; only the static demo is hosted. Open [Swagger UI](http://127.0.0.1:8000/docs). See [the contract](docs/API.md), [frontend handoff](docs/HANDOFF.md), [architecture](docs/ARCHITECTURE.md) and [status](PROJECT_STATUS.md).

## Run the dashboard locally (two terminals)

Use native Linux Node.js 22 and npm inside the **same WSL distribution** as the repository. Verify `node -p "process.platform"` returns `linux`; Windows Node/npm on WSL files can fail with UNC path and esbuild errors. See [frontend setup and troubleshooting](frontend/README.md).

After building the C++ engine and installing Python dependencies above, start the backend in terminal 1 from the repository root:

```sh
NETCHAOS_ORIGIN=http://localhost:5173 .venv/bin/uvicorn backend.app:app --host 127.0.0.1 --port 8000 --workers 1
```

In terminal 2, from the repository root:

```sh
cd frontend
npm ci
npm run dev
```

Visit [the dashboard](http://localhost:5173). The browser runs rootless simulations only; live TUN/NFQUEUE experiments remain isolated CLI tools. Offline demo fixtures are clearly labeled; they are not live measurements.

Verify frontend changes with `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` from `frontend/`.

## Connect Laptop: real-time measured network

From the public dashboard choose **Connect Laptop** to open the local dashboard at
[http://localhost:5173/#/laptop](http://localhost:5173/#/laptop) after starting it yourself.
The hosted site never connects to the laptop API, uploads telemetry, or changes network settings.

In WSL/Ubuntu, from the repository root after installing the Python and native Linux Node.js
dependencies above:

```sh
bash scripts/start-local.sh
```

The script starts both loopback services, and Ctrl+C stops both. Choose **Laptop Monitor**
(Alt+9). It reads actual Linux/WSL receive/transmit interface counters and plots rates about
once per second. The C++ **Live Monitor** still shows independently labeled seeded simulation
outputs; these are not host measurements. WSL shows its virtual interfaces, not all Windows adapters.

Optional — in a second WSL terminal from the repository root, run exactly one local probe:

```sh
python3 scripts/laptop_probe.py --loopback
# OR, if authorized to test the local network, probe the detected IPv4 gateway:
python3 scripts/laptop_probe.py --gateway
```

Requires the Linux `ping` executable (Ubuntu package `iputils-ping`) and ordinary-user ICMP
permission. No root is needed. Ctrl+C stops the probe; the dashboard clears stale data.
Loopback measures the local stack; in WSL the gateway may be a virtual gateway. Unanswered
ICMP probes may reflect filtering rather than actual forwarding loss. The browser cannot
start these probes or real-network impairments, select arbitrary destinations, or expose the
API. See [API contract](docs/API.md#local-laptop-telemetry-read-only).

## Authorized isolated labs

Only use on a lab machine with user and network namespaces enabled. Never grant the API or its binary elevated capabilities. All live runs require --lab and create a fresh network namespace. A standalone TUN has no peer. The included lab harness sets up both endpoints, runs local traffic and compares the same delay against Linux NetEm.

```sh
scripts/lab.sh
# Optional with libnetfilter-queue-dev and nftables available
cmake -S . -B build-nfq -DNETCHAOS_NFQUEUE=ON
cmake --build build-nfq -j2
scripts/queue-lab.sh
```

See [benchmarks and prerequisites](docs/BENCHMARKS.md). Ctrl+C or SIGTERM stops capture. The scheduler drains for up to five seconds and the TUN closes. The default live report is JSON in chaos_report.txt. Use --report PATH to override. The namespace disappears when its last process exits. Never run lab changes on a host interface.

Original author Aditya Krishna
