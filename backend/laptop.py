"""Loopback-only HTTP adapter for shared read-only Linux telemetry."""
from __future__ import annotations

import ipaddress
from urllib.parse import urlsplit

from fastapi import HTTPException, Request

from backend.laptop_metrics import parse_net_dev, read_probe, sample_laptop as collect_laptop


def local_only(request: Request, trusted_origin: str) -> None:
    """Accept only a loopback client, loopback Host and the exact local UI origin."""
    try:
        peer = ipaddress.ip_address(request.client.host if request.client else "")
        ui = urlsplit(trusted_origin)
        valid = (
            peer.is_loopback
            and request.url.hostname in {"127.0.0.1", "localhost", "::1"}
            and ui.scheme == "http"
            and ui.hostname in {"127.0.0.1", "localhost", "::1"}
            and request.headers.get("origin") == trusted_origin
        )
    except (ValueError, TypeError):
        valid = False
    if not valid:
        raise HTTPException(403, "Laptop telemetry requires the local dashboard origin")


def sample_laptop() -> dict:
    try:
        return collect_laptop()
    except RuntimeError as exc:
        raise HTTPException(503, str(exc)) from exc
