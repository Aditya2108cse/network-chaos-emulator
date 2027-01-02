"""Shared rootless Linux/WSL telemetry for the terminal and local HTTP API."""
from __future__ import annotations

import json
import math
import os
import time
from pathlib import Path

COUNTERS = ("bytes", "packets", "errors", "drops")
PROBE_FILE = Path(__file__).resolve().parents[1] / ".netchaos/laptop-probe.json"
MAX_PROBE_AGE_SECONDS = 8


def parse_net_dev(raw: str) -> list[dict]:
    """Parse the Linux kernel's cumulative interface counters (not wire loss)."""
    interfaces = []
    for row in raw.splitlines():
        if ":" not in row:
            continue
        name, values = row.rsplit(":", 1)
        name = name.strip()
        fields = values.split()
        if not name or len(fields) != 16:
            continue
        try:
            numbers = [int(v) for v in fields]
        except ValueError:
            continue
        if any(v < 0 for v in numbers):
            continue
        interfaces.append(
            {
                "name": name,
                "rx": dict(zip(COUNTERS, numbers[:4])),
                "tx": dict(zip(COUNTERS, numbers[8:12])),
            }
        )
    return sorted(interfaces, key=lambda interface: (interface["name"] == "lo", interface["name"]))


def read_probe(path: Path = PROBE_FILE, now: float | None = None) -> dict | None:
    """Return only fresh validated summaries, never the destination address."""
    now = time.time() if now is None else now
    try:
        # The CLI atomically replaces this small private file. Bound reads.
        with path.open("r", encoding="utf-8") as file:
            raw = file.read(8193)
        if len(raw) > 8192:
            return None
        sample = json.loads(raw)
        if not isinstance(sample, dict):
            return None
        stamp, sent, received = (sample[k] for k in ("measured_at", "sent", "received"))
        target, rtt = sample["target"], sample["rtt_ms"]
        if (
            target not in {"loopback", "gateway"}
            or type(stamp) not in (float, int)
            or not math.isfinite(stamp)
            or not 0 <= now - stamp <= MAX_PROBE_AGE_SECONDS
            or type(sent) is not int
            or type(received) is not int
            or not 1 <= sent <= 20
            or not 0 <= received <= sent
            or (received == 0 and rtt is not None)
            or (received > 0 and (type(rtt) not in (float, int) or not math.isfinite(rtt) or rtt < 0))
        ):
            return None
        return {
            "target": target,
            "measured_at": stamp,
            "sent": sent,
            "received": received,
            "loss_pct": 100 * (sent - received) / sent,
            "rtt_ms": rtt,
        }
    except (OSError, ValueError, KeyError, TypeError, UnicodeError, OverflowError):
        return None


def sample_laptop() -> dict:
    try:
        interfaces = parse_net_dev(Path("/proc/net/dev").read_text(encoding="utf-8"))
    except OSError as exc:
        raise RuntimeError("Linux interface counters unavailable") from exc
    if not interfaces:
        raise RuntimeError("No Linux interface counters available")
    return {
        "source": "linux_kernel",
        "environment": "wsl" if "microsoft" in os.uname().release.lower() else "linux",
        "sample_time": time.monotonic(),
        "measured_at": time.time(),
        "interfaces": interfaces,
        "probe": read_probe(),
    }
