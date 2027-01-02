#!/usr/bin/env python3
"""Optional local-only ICMP measurement. No HTTP command/control or arbitrary target."""
from __future__ import annotations

import argparse
from collections import deque
import ipaddress
import json
import os
from pathlib import Path
import re
import shutil
import socket
import struct
import subprocess
import tempfile
import time

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / ".netchaos" / "laptop-probe.json"
WINDOW = 20


def default_gateway(route_text: str) -> str:
    candidates = []
    for row in route_text.splitlines()[1:]:
        fields = row.split()
        if len(fields) < 8 or fields[1] != "00000000" or fields[7] != "00000000":
            continue
        try:
            flags = int(fields[3], 16)
            if flags & 3 != 3:
                continue
            address = ipaddress.IPv4Address(socket.inet_ntoa(struct.pack("<I", int(fields[2], 16))))
            if not address.is_unspecified and not address.is_multicast and not address.is_loopback:
                candidates.append((int(fields[6]), str(address)))
        except (ValueError, OSError, struct.error):
            continue
    if not candidates:
        raise RuntimeError("No IPv4 default gateway detected; use --loopback instead.")
    return min(candidates)[1]


def ping_once(executable: str, address: str) -> float | None:
    result = subprocess.run(
        [executable, "-n", "-c", "1", "-W", "1", address],
        capture_output=True, text=True, timeout=3,
        env={**os.environ, "LC_ALL": "C"},
    )
    if result.returncode == 1:
        return None  # No ICMP reply, not proof of forwarding loss.
    if result.returncode != 0:
        raise RuntimeError("ping failed (permission, configuration or network error); no loss reported.")
    match = re.search(r"time[=<]([0-9.]+)\s*ms", result.stdout)
    if not match:
        raise RuntimeError("Unable to read ping RTT; no measurement reported.")
    return float(match.group(1))


def write_summary(path: Path, target: str, samples: deque, measured_at: float) -> None:
    replies = [v for v in samples if v is not None]
    sample = {
        "target": target,
        "measured_at": measured_at,
        "sent": len(samples),
        "received": len(replies),
        "rtt_ms": sum(replies) / len(replies) if replies else None,
    }
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    # Use an exclusive temporary file and atomic rename (0600 by default).
    with tempfile.NamedTemporaryFile(mode="w", dir=path.parent, delete=False, encoding="utf-8") as tmp:
        tmp_name = tmp.name
        json.dump(sample, tmp)
    try:
        os.replace(tmp_name, path)
    finally:
        Path(tmp_name).unlink(missing_ok=True)


def main() -> int:
    parser = argparse.ArgumentParser(description="Measure actual ICMP RTT and unanswered probes locally.")
    target = parser.add_mutually_exclusive_group()
    target.add_argument("--gateway", action="store_true", help="Probe the detected IPv4 default gateway only.")
    target.add_argument("--loopback", action="store_true", help="Probe 127.0.0.1 (default).")
    args = parser.parse_args()
    executable = shutil.which("ping")
    if not executable:
        parser.exit(1, "Linux ping is not installed. Install iputils-ping in WSL; do not run as root.\n")
    try:
        address = default_gateway(Path("/proc/net/route").read_text()) if args.gateway else "127.0.0.1"
        kind = "gateway" if args.gateway else "loopback"
        samples: deque[float | None] = deque(maxlen=WINDOW)
        print(f"Measuring {kind}, one probe per second at most. Ctrl+C to stop.", flush=True)
        while True:
            start = time.monotonic()
            sample = ping_once(executable, address)
            samples.append(sample)
            write_summary(OUTPUT, kind, samples, time.time())
            print("No ICMP reply" if sample is None else f"RTT {sample:.3f} ms", flush=True)
            time.sleep(max(1.0 - (time.monotonic() - start), 0.0))
    except KeyboardInterrupt:
        print("\nProbe stopped; dashboard will mark data stale.")
        return 0
    except (RuntimeError, OSError, subprocess.TimeoutExpired) as exc:
        print(f"Probe unavailable: {exc}")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
