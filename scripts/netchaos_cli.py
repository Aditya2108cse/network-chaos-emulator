"""Rootless terminal dashboard for real Linux counters and C++ simulations.

Run from the repository root: python3 -m scripts.netchaos_cli --help
"""
from __future__ import annotations

import argparse
import json
import math
import os
import platform
import shutil
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path

from backend.laptop_metrics import COUNTERS, sample_laptop

ROOT = Path(__file__).resolve().parents[1]
ENGINE = ROOT / "build" / "chaos_emulator"
PHASES = ("baseline", "chaos", "recovery")
DEFAULTS = {"duration": 3, "pps": 100, "latency_ms": 10.0, "jitter_ms": 0.0,
            "loss_p": 0.0, "seed": 42}


def bounded(low, high, convert=float):
    def parse(value):
        try:
            number = convert(value)
        except ValueError:
            raise argparse.ArgumentTypeError("expected a number") from None
        if not math.isfinite(number) or not low <= number <= high:
            raise argparse.ArgumentTypeError(f"expected {low}–{high}")
        return number
    return parse


def rates_for(previous, current, interface, max_gap):
    """Return deltas only for a continuous, non-reset kernel counter sample."""
    if previous is None:
        return None
    elapsed = current["sample_time"] - previous["sample_time"]
    if not 0 < elapsed <= max_gap:
        return None
    before = next((i for i in previous["interfaces"] if i["name"] == interface), None)
    after = next((i for i in current["interfaces"] if i["name"] == interface), None)
    if before is None or after is None:
        return None
    values = {}
    for direction in ("rx", "tx"):
        delta = {key: after[direction][key] - before[direction][key] for key in COUNTERS}
        if any(value < 0 for value in delta.values()):
            return None
        values[direction] = {"mbps": delta["bytes"] * 8e-6 / elapsed,
                             "packets": delta["packets"], "errors": delta["errors"],
                             "drops": delta["drops"]}
    return values


def monitor(args):
    previous = None
    interface = args.interface
    if not args.json:
        print("REAL Linux/WSL kernel counters | Ctrl+C to stop", flush=True)
        print("Drops/errors are interface-counter deltas, NOT end-to-end packet loss.", flush=True)
    count = 0
    while args.count == 0 or count < args.count:
        current = sample_laptop()
        if interface is None:
            interface = current["interfaces"][0]["name"]
        device = next((i for i in current["interfaces"] if i["name"] == interface), None)
        if device is None and previous is None:
            raise RuntimeError(f"Interface {interface!r} not found. Available: " +
                               ", ".join(i["name"] for i in current["interfaces"]))
        rates = rates_for(previous, current, interface, max(5, args.interval * 3))
        row = {"source": current["source"], "environment": current["environment"],
               "measured_at": current["measured_at"], "interface": interface,
               "counters": device, "rates": rates, "probe": current["probe"]}
        if args.json:
            print(json.dumps(row, allow_nan=False), flush=True)
        else:
            stamp = datetime.fromtimestamp(current["measured_at"]).strftime("%H:%M:%S")
            line = f"{stamp} {interface} ({current['environment']})"
            if rates is None:
                line += " | rate unavailable (first sample, interface missing/reset or gap)"
            else:
                rx, tx = rates["rx"], rates["tx"]
                line += (f" | RX {rx['mbps']:.3f} Mbps / TX {tx['mbps']:.3f} Mbps"
                         f" | drops RX/TX {rx['drops']}/{tx['drops']}"
                         f" | errors RX/TX {rx['errors']}/{tx['errors']}")
            probe = current["probe"]
            if probe is not None:
                line += (f" | {probe['target']} probe RTT {fmt(probe['rtt_ms'])} ms"
                         f", loss {probe['loss_pct']:.1f}%")
            print(line, flush=True)
        previous = current
        count += 1
        if args.count == 0 or count < args.count:
            time.sleep(args.interval)
    return 0


def fmt(value):
    return "N/A" if value is None else f"{value:.2f}"


def engine_command(args):
    command = [str(ENGINE), "--simulate"]
    if args.profile:
        command += ["--config", str(args.profile.resolve())]
    for field, default in DEFAULTS.items():
        value = getattr(args, field)
        if value is None and not args.profile:
            value = default
        if value is not None:
            command += ["--" + field.replace("_", "-"), str(value)]
    if args.partition:
        command += ["--partition", "true"]
    if args.paced:
        command += ["--paced"]
    return command


def require_engine():
    if not ENGINE.is_file() or not os.access(ENGINE, os.X_OK):
        raise RuntimeError("C++ engine not built. See README: create .venv, install requirements, "
                           "then cmake -S . -B build && cmake --build build -j2.")


def run_engine(args):
    require_engine()
    result = None
    last_phase = None
    with subprocess.Popen(engine_command(args), stdout=subprocess.PIPE,
                          text=True, cwd=ROOT) as process:
        try:
            for line in process.stdout:
                result = json.loads(line)
                phase = result.get("phase")
                if args.paced and phase != last_phase:
                    print(f"Running {phase} phase...", file=sys.stderr, flush=True)
                    last_phase = phase
            code = process.wait()
        except BaseException:
            if process.poll() is None:
                process.terminate()
                try:
                    process.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait()
            raise
    if code != 0 or not isinstance(result, dict) or result.get("status") != "completed":
        raise RuntimeError(f"Simulation did not complete (engine exit {code})")
    return result


def print_result(result):
    print(f"SIMULATION (synthetic UDP echo; not host network) | seed {result['seed']}")
    print(f"{'Phase':<10} {'RTT ms':>10} {'Residence':>10} {'Loss %':>9}"
          f" {'Mbps':>9} {'Echoes':>8} {'Sent':>8} {'Recv':>8} {'Dropped':>8}")
    for phase in PHASES:
        m = result[phase]
        print(f"{phase:<10} {fmt(m['rtt_ms']):>10} {fmt(m['processing_ms']):>10}"
              f" {m['loss_pct']:>9.2f} {m['throughput_mbps']:>9.3f}"
              f" {m['echoes']:>8} {m['sent']:>8} {m['received']:>8} {m['dropped']:>8}")


def simulate(args):
    if args.json_out and args.json_out.exists():
        raise RuntimeError("Report already exists; choose a new --json-out path.")
    result = run_engine(args)
    print_result(result)
    if args.json_out:
        with args.json_out.open("x", encoding="utf-8") as handle:
            json.dump(result, handle, indent=2, allow_nan=False)
            handle.write("\n")
        print(f"JSON report: {args.json_out}")
    return 0


def acceptance_checks(result, partition):
    failures = []
    for phase in PHASES:
        m = result[phase]
        if m["sent"] + m["duplicates"] != m["received"] + m["dropped"] + m["in_flight"]:
            failures.append(f"{phase}: packet balance")
        if m["in_flight"] != 0:
            failures.append(f"{phase}: packets left in flight")
        if phase != "chaos":
            if m["rtt_ms"] != 0 or m["loss_pct"] != 0 or m["echoes"] != 100:
                failures.append(f"{phase}: expected 100 echoes, zero RTT/loss")
        elif partition:
            if m["rtt_ms"] is not None or m["loss_pct"] != 100 or m["echoes"] != 0:
                failures.append("chaos: expected partition, 100% loss and unavailable RTT")
        elif (m["rtt_ms"] is None or abs(m["rtt_ms"] - 20) > 1e-6 or
              abs(m["processing_ms"] - 10) > 1e-6 or m["loss_pct"] != 0 or m["echoes"] != 100):
            failures.append("chaos: expected 20 ms RTT, 10 ms residence, 100 echoes and zero loss")
    return failures


def test_engine(_args):
    failures = []
    for partition in (False, True):
        options = argparse.Namespace(**DEFAULTS, profile=None, partition=partition, paced=False)
        result = run_engine(options)
        name = "Partition" if partition else "Fixed delay"
        print(f"\n{name} acceptance test:")
        print_result(result)
        errors = acceptance_checks(result, partition)
        print("PASS" if not errors else "FAIL: " + "; ".join(errors))
        failures.extend(errors)
    print("\nAcceptance tests " + ("FAILED" if failures else "PASSED"))
    return int(bool(failures))


def doctor(_args):
    checks = [("Linux/WSL", platform.system() == "Linux", "Run inside Ubuntu/WSL"),
              ("Python 3.10+", sys.version_info >= (3, 10), "Install Python 3.12"),
              ("Kernel counters", Path("/proc/net/dev").is_file(), "Use Linux/WSL"),
              ("C++ engine", ENGINE.is_file() and os.access(ENGINE, os.X_OK), "Build with CMake"),
              ("CMake (build only)", bool(shutil.which("cmake")), "Install cmake"),
              ("ping (optional)", bool(shutil.which("ping")), "Install iputils-ping")]
    for name, ready, hint in checks:
        print(f"{'OK' if ready else 'MISSING':<8} {name}" + ("" if ready else f" — {hint}"))
    print("Monitoring needs only Python + Linux counters; simulation/testing also need the built engine.")
    return int(not all(ready for _, ready, _ in checks[:4]))


def parser():
    cli = argparse.ArgumentParser(description=__doc__)
    sub = cli.add_subparsers(dest="command", required=True)
    sub.add_parser("doctor", help="Check local prerequisites").set_defaults(func=doctor)
    mon = sub.add_parser("monitor", help="Read real local interface counters")
    mon.add_argument("--interface", help="Interface name; default first non-loopback if available")
    mon.add_argument("--interval", type=bounded(.25, 60), default=1.0, help="Sampling interval in seconds")
    mon.add_argument("--count", type=bounded(0, 100000, int), default=0, help="Samples, 0 until Ctrl+C")
    mon.add_argument("--json", action="store_true", help="Emit JSON Lines instead of text")
    mon.set_defaults(func=monitor)
    sim = sub.add_parser("simulate", help="Run the rootless C++ simulator")
    sim.add_argument("--profile", type=Path, help="Existing JSON config; specified flags override it")
    sim.add_argument("--duration", type=bounded(3, 3600, int), help="Total simulated seconds")
    sim.add_argument("--pps", type=bounded(1, 100000, int), help="Synthetic requests per second")
    sim.add_argument("--latency-ms", type=bounded(0, 3000), help="One-way base delay")
    sim.add_argument("--jitter-ms", type=bounded(0, 1000))
    sim.add_argument("--loss-p", type=bounded(0, 100), help="Loss percentage")
    sim.add_argument("--seed", type=bounded(0, 4294967295, int))
    sim.add_argument("--partition", action="store_true", help="Drop all matched synthetic chaos traffic")
    sim.add_argument("--paced", action="store_true", help="Run in real time and print phase progress")
    sim.add_argument("--json-out", type=Path, help="Save final JSON to a new file")
    sim.set_defaults(func=simulate)
    sub.add_parser("test", help="Run deterministic delay and partition acceptance tests").set_defaults(func=test_engine)
    return cli


def main(argv=None):
    args = parser().parse_args(argv)
    try:
        return args.func(args)
    except KeyboardInterrupt:
        print("\nStopped.", file=sys.stderr)
        return 130
    except (OSError, RuntimeError, ValueError, KeyError, TypeError) as exc:
        print(f"NetChaos: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
