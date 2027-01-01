"""Capture integration examples from a clean loopback-only service."""

import json
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import httpx
from websockets.sync.client import connect


def write(name, data):
    Path("docs/examples", name + ".json").write_text(json.dumps(data, indent=2) + "\n")


with tempfile.TemporaryDirectory() as tmp:
    env = dict(
        os.environ,
        NETCHAOS_DB=tmp + "/examples.sqlite",
        NETCHAOS_ORIGIN="http://localhost:5173",
    )
    server = subprocess.Popen(
        [
            sys.executable,
            "-m",
            "uvicorn",
            "backend.app:app",
            "--host",
            "127.0.0.1",
            "--port",
            "18371",
        ],
        env=env,
    )
    try:
        with httpx.Client(base_url="http://127.0.0.1:18371", trust_env=False) as c:
            for _ in range(100):
                if server.poll() is not None:
                    raise RuntimeError("server exited")
                try:
                    c.get("/openapi.json").raise_for_status()
                    break
                except httpx.ConnectError:
                    time.sleep(0.05)
            row = (
                c.post(
                    "/experiments",
                    json={
                        "duration": 3,
                        "pps": 100,
                        "loss_p": 0,
                        "latency_ms": 10,
                        "jitter_ms": 0,
                    },
                )
                .raise_for_status()
                .json()
            )
            assert row["id"] == 1
            write("created", row)
            c.post("/experiments/1/start").raise_for_status()
            with connect(
                "ws://127.0.0.1:18371/ws/1", origin="http://localhost:5173"
            ) as ws:
                while True:
                    r = json.loads(ws.recv(timeout=5))
                    if r["result"] and r["result"]["phase"] == "chaos":
                        write("stream", r)
                    if r["status"] != "running":
                        break
            assert r["status"] == "completed" and r["result"]["chaos"]["rtt_ms"] == 20
            write("completed", r)
            print(c.get("/metrics").text)
    finally:
        server.terminate()
        server.wait(timeout=5)
