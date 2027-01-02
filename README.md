# NetChaos — Network Chaos Emulator

<img src="frontend/public/netchaos-logo.svg" alt="NetChaos network logo" width="64" height="64">

## Project overview

NetChaos is a software-only network resilience testing and monitoring project for Linux and Windows Subsystem for Linux (WSL2). It lets developers, students and network engineers investigate how application traffic behaves when a link becomes slow, unreliable or temporarily unavailable — without disrupting their normal network.

### What it does

- **Emulates network problems:** configurable delay, jitter, random or burst packet loss, bandwidth limits, duplication, reordering, corruption and complete partitions.
- **Uses repeatable experiments:** the C++17 engine generates seeded synthetic UDP echo traffic and runs three phases: baseline (normal), chaos (impaired), and recovery (normal again).
- **Measures outcomes:** compare simulated round-trip time (RTT), processing delay, loss, throughput and packet counts across phases. Save, compare and export results.
- **Monitors the real machine:** the separate Laptop Monitor reads Linux/WSL network interface counters to show real RX/TX rates and interface drops/errors. An optional local ICMP probe adds measured RTT and unanswered-probe loss.
- **Supports isolated labs:** authorized Linux operators can use the TUN or optional NFQUEUE adapters in disposable network namespaces. The normal terminal monitor and dashboard do not change the host network.

### How it works

```mermaid
flowchart LR
    U[User] --> D[React dashboard]
    U --> T[Terminal CLI]
    D --> A[Local FastAPI]
    A --> E[C++17 simulation engine]
    T --> E
    E -->|JSON snapshots| A
    E -->|JSON results| T
    A --> S[SQLite history and reports]
    A --> K[Read-only Linux interface counters]
    T --> K
```

The simulator and monitor are independent: simulations generate virtual traffic, while the monitor reads existing real traffic. The hosted website is a read-only demo of captured simulation fixtures; live processing runs on your machine.

### Technology stack

| Component | Technology |
|---|---|
| Network models and engine | C++17, Linux TUN, optional NFQUEUE, CMake |
| Backend | Python, FastAPI, WebSockets, SQLite |
| Frontend | React, TypeScript, Vite, Tailwind CSS, Recharts |
| Terminal | Bash launcher and Python standard library; C++ engine for simulations |
| Tests and deployment | CTest, pytest, Vitest, GitHub Actions, Vercel static frontend |

**Start here:** [First-time setup](#windows--wsl-get-or-update-the-project) · [Terminal monitor and simulations](#terminal-version-no-browser-or-node-required) · [Local dashboard](#run-the-dashboard-locally) · [Example experiment](#try-a-complete-experiment).

## Quick links

| Resource | Link |
|---|---|
| Public website (read-only simulation demo) | [Open NetChaos](https://network-chaos-emulator.vercel.app) |
| Connect Laptop setup | [Public setup page](https://network-chaos-emulator.vercel.app/#/laptop) |
| GitHub source / issues / CI | [Repository](https://github.com/Aditya2108cse/network-chaos-emulator) · [Issues](https://github.com/Aditya2108cse/network-chaos-emulator/issues) · [Actions](https://github.com/Aditya2108cse/network-chaos-emulator/actions) |
| Local dashboard / laptop monitor | [Dashboard](http://localhost:5173) · [Laptop Monitor](http://localhost:5173/#/laptop) |
| Local experiment tools | [Builder](http://localhost:5173/#/builder) · [Live Monitor](http://localhost:5173/#/live) · [Profiles](http://localhost:5173/#/profiles) · [History](http://localhost:5173/#/history) · [Compare](http://localhost:5173/#/compare) · [Reports](http://localhost:5173/#/reports) · [Settings](http://localhost:5173/#/settings) |
| Local backend | [Swagger API](http://127.0.0.1:8000/docs) · [ReDoc](http://127.0.0.1:8000/redoc) · [OpenAPI JSON](http://127.0.0.1:8000/openapi.json) · [Prometheus metrics](http://127.0.0.1:8000/metrics) |
| Documentation | [API](docs/API.md) · [Architecture](docs/ARCHITECTURE.md) · [Benchmarks](docs/BENCHMARKS.md) · [Status and test results](PROJECT_STATUS.md) · [Frontend](frontend/README.md) · [Handoff](docs/HANDOFF.md) · [Example profile](config/profile.json) |
| Terminal tools | [Launcher](scripts/netchaos.sh) · [CLI implementation](scripts/netchaos_cli.py) · [Local probe](scripts/laptop_probe.py) · [CLI tests](tests/test_terminal_cli.py) |

Local links only work when the relevant services are running on your computer. The
hosted frontend is a read-only walkthrough of sample experiment records. It does
not connect to a public API, run the C++ engine, or manipulate live traffic.

## Choose your running mode

| Mode | What it does | Requirements |
|---|---|---|
| Public website | Explore clearly labelled offline fixtures | Web browser |
| Terminal monitor | Read actual interface throughput, packet drops and errors | Linux/WSL, Python 3.10+ |
| Terminal simulation / testing | Run original C++17 engine and deterministic tests | Linux/WSL, Python, built C++ engine |
| Local dashboard | Real laptop counter charts plus separate seeded C++ simulations | Local FastAPI + React, C++ build for simulations |
| Isolated lab CLI | Test real TUN/optional NFQUEUE traffic only in disposable namespaces | Authorized Linux lab, namespace support |

## Windows / WSL: get or update the project

Open Windows PowerShell and enter Ubuntu:

```powershell
wsl -d Ubuntu-24.04
```

Run all remaining commands **inside Ubuntu (WSL)**, not Windows PowerShell. Native
Linux users can skip the WSL command. Keep the checkout under your Linux home directory
rather than under `/mnt/c` to avoid Windows/Linux toolchain conflicts.

### Step 1 — Open the repository

If you already cloned the project, change to your actual checkout. For example:

```sh
cd ~/netchaos-ui
# OR: cd ~/network-chaos-emulator/network-chaos-emulator
git rev-parse --show-toplevel
git status --short
git switch main
git pull --ff-only origin main
```

If you have local uncommitted changes, commit or stash them yourself before switching
branches. Do not use a force reset. If this is a fresh installation, clone into an unused
directory instead (install Git with `sudo apt install -y git` inside Ubuntu first if needed):

```sh
cd ~
git clone https://github.com/Aditya2108cse/network-chaos-emulator.git netchaos-ui
cd netchaos-ui
```

### Step 2 — Install Ubuntu build dependencies (once)

```sh
sudo apt update
sudo apt install -y git build-essential cmake python3 python3-venv iputils-ping
```

For terminal-only monitoring, Python 3.10+ is sufficient. To start immediately from the repository root:

```sh
python3 --version
bash scripts/netchaos.sh monitor --count 10
```

For C++ simulations and the web dashboard, continue to Step 3.

## Build and verify

### Step 3 — Build the C++ engine and Python backend

Skip this step if you only want the terminal interface-counter monitor; that needs Python and Linux counters, not the engine. For simulation, automated tests, or the full local web dashboard, use Ubuntu 24.04 WSL2 with Python 3.12 and run from the repository root.

```sh
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cmake -S . -B build
cmake --build build -j2
```

Verify the installation (optional but recommended):

```sh
ctest --test-dir build --output-on-failure
.venv/bin/python -m pytest -q
bash scripts/netchaos.sh test
build/chaos_emulator --simulate --config config/profile.json
```

An engine-only build can use installed nlohmann/json.hpp or the nlohmann_json wheel in .venv. Use --validate to check a profile without running it. Simulation is the default. Use --paced to stream newline-delimited JSON at roughly 10 Hz. Without pacing the simulation prints a single final result. A sample run with 20 ms simulated echo RTT follows.

```sh
build/chaos_emulator --duration 3 --latency-ms 10 --jitter-ms 0 --loss-p 0 --seed 42
```

## Terminal version: no browser or Node required

Run everything from the repository root inside Ubuntu or WSL. Start with:

```sh
bash scripts/netchaos.sh
bash scripts/netchaos.sh doctor
```

The terminal launcher uses the standard Python library. Install the engine
dependencies and build it using the previous section for simulation and tests.
It does not need Uvicorn, npm, a running API or sudo.

### 1. Real-time laptop monitoring

```sh
bash scripts/netchaos.sh monitor
# Ten samples, one per second:
bash scripts/netchaos.sh monitor --count 10 --interval 1
# Explicitly choose a Linux interface (lo = loopback):
bash scripts/netchaos.sh monitor --interface lo --count 10
# Save machine-readable samples:
bash scripts/netchaos.sh monitor --count 10 --json > laptop-samples.jsonl
```

The first sample establishes a baseline; RX/TX Mbps and packet drop/error deltas
appear from the second valid sample. Missing interfaces or counter resets are
reported as unavailable, not zero. No synthetic readings or network changes.
Linux/WSL only sees its own interfaces (WSL virtual interfaces may differ from
Windows adapters). Ctrl+C stops continuous monitoring. Optional real ICMP RTT and
unanswered-probe loss appear if you start the [local probe](#connect-laptop-real-time-measured-network)
in another terminal. Interface drops are not end-to-end loss.

### 2. Run a C++ simulation and save results

```sh
bash scripts/netchaos.sh simulate --paced
bash scripts/netchaos.sh simulate --duration 15 --pps 100 --latency-ms 100 --jitter-ms 20 --loss-p 5 --seed 42 --json-out simulation.json
bash scripts/netchaos.sh simulate --profile config/profile.json
bash scripts/netchaos.sh simulate --partition
```

Without a profile the CLI uses a quick 3-second, 100-request/s, 10 ms one-way
delay, zero jitter/loss, seed 42 test. `--paced` shows phase progress in real time;
otherwise runs use fast virtual time. Profile settings are preserved unless
explicitly overridden. Each result prints baseline, chaos and recovery with
echo RTT, packet residence, loss, throughput, echoes, sent/received/dropped.
The default deterministic test should produce a 20 ms chaos echo RTT and 10 ms
residence, with zero RTT in baseline and recovery; these are simulated, not
laptop measurements. Save a new JSON report with `--json-out` (existing files
are never overwritten). Use `simulate --help` for options.

### 3. Automated terminal testing

```sh
bash scripts/netchaos.sh test
ctest --test-dir build --output-on-failure
.venv/bin/python -m pytest -q
```

The terminal test runs two reproducible C++ experiments: fixed-delay acceptance
and complete partition. It checks phase RTT, packet accounting, echoes, recovery
and 100% partition loss with unavailable RTT. A nonzero exit code means a check
failed, so the command can also be used in automation. The lower-level engine
still accepts `build/chaos_emulator --simulate --config config/profile.json`.

## Start the local API

```sh
.venv/bin/uvicorn backend.app:app --host 127.0.0.1 --port 8000 --workers 1 --no-proxy-headers
```

Use an ordinary user account. Keep the API on loopback with one worker per database. The API has no authentication and must not be publicly deployed; only the static demo is hosted. Open [Swagger UI](http://127.0.0.1:8000/docs). See [the contract](docs/API.md), [frontend handoff](docs/HANDOFF.md), [architecture](docs/ARCHITECTURE.md) and [status](PROJECT_STATUS.md).

## Run the dashboard locally

### Step 4 — Install native Linux Node.js 22 (web dashboard only)

Use native Linux Node.js and npm in the **same WSL distribution** as the repository. If Node is not installed inside Ubuntu, follow the [WSL Node.js setup](https://learn.microsoft.com/en-us/windows/dev-environment/javascript/nodejs-on-wsl) to install nvm, then run:

```sh
nvm install 22
nvm use 22
node --version
npm --version
node -p "process.platform"
```

The last command must print `linux`, not `win32`. If npm previously ran using Windows executables, follow [the frontend troubleshooting guide](frontend/README.md#wsl-troubleshooting-windows-npm--unc-paths) before reinstalling dependencies.

### Step 5 — Start the local website

After building the engine and installing Python dependencies above, install
frontend dependencies once and launch both local services:

```sh
node -p "process.platform"  # must say linux
(cd frontend && npm ci)
bash scripts/start-local.sh
```

Open [the local dashboard](http://localhost:5173) or [Laptop Monitor](http://localhost:5173/#/laptop).
Ctrl+C stops the services. See [WSL Node setup](frontend/README.md#wsl-troubleshooting-windows-npm--unc-paths)
if Node is missing or reports win32.

Alternatively, use two separate terminals. Start the backend in terminal 1 from the repository root:

```sh
NETCHAOS_ORIGIN=http://localhost:5173 .venv/bin/uvicorn backend.app:app --host 127.0.0.1 --port 8000 --workers 1 --no-proxy-headers
```

In terminal 2, from the repository root:

```sh
cd frontend
npm ci
npm run dev
```

Visit [the dashboard](http://localhost:5173). The browser runs rootless simulations only; live TUN/NFQUEUE experiments remain isolated CLI tools. Offline demo fixtures are clearly labeled; they are not live measurements.

Verify frontend changes with `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` from `frontend/`.

## Try a complete experiment

1. Start the local website, open [Experiment Builder](http://localhost:5173/#/builder), and choose duration 3 seconds, 100 packets/s, 10 ms latency, zero jitter and zero loss.
2. Start the experiment and observe the [Live Monitor](http://localhost:5173/#/live) through baseline, chaos and recovery.
3. Open the [Report Export](http://localhost:5173/#/reports) view to review and export recorded results.
4. To repeat the same fixed-delay and partition checks without the website, run:

```sh
bash scripts/netchaos.sh simulate --duration 3 --pps 100 --latency-ms 10 --jitter-ms 0 --loss-p 0 --paced
bash scripts/netchaos.sh test
```

Expected deterministic fixed-delay results (not real laptop measurements):

| Phase | Echo RTT | Mean packet residence | Loss |
|---|---:|---:|---:|
| Baseline | 0 ms | 0 ms | 0% |
| Chaos | 20 ms | 10 ms | 0% |
| Recovery | 0 ms | 0 ms | 0% |

RTT includes both directions of the synthetic echo. The partition test instead expects 100% chaos loss and unavailable chaos RTT. If you want actual interface measurements, use the next section.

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

## Troubleshooting

| Problem | Fix |
|---|---|
| `fatal: not a git repository` | Enter the cloned project folder inside WSL; run `git rev-parse --show-toplevel`. |
| `scripts/start-local.sh: No such file` | Enter the repository root and pull the latest branch. |
| `.venv/bin/uvicorn: No such file` | Create the venv and install requirements as above. |
| UNC path / esbuild / `vite` not recognized | Use native Linux Node 22/npm, not Windows executables; see [frontend setup](frontend/README.md). |
| C++ engine missing | Run the CMake build above; the real counter monitor can still run without it. |
| Port 5173 or 8000 busy | Stop the other local development process normally, then restart. |
| Public website cannot show laptop measurements | Run the local launcher and open the local browser link; the hosted demo intentionally cannot access the API. |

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
