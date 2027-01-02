import json
import os
from collections import deque
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend.app import app, origin
from backend.laptop import parse_net_dev, read_probe
from scripts.laptop_probe import default_gateway, ping_once, write_summary


class LaptopTelemetryTests(unittest.TestCase):
    def test_counter_parser(self):
        device = "eth0: 100 10 2 3 0 0 0 0 400 20 5 6 0 0 0 0\nlo: 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0\ninvalid: 1\n"
        rows = parse_net_dev(device)
        self.assertEqual([i["name"] for i in rows], ["eth0", "lo"])
        self.assertEqual(rows[0]["rx"], {"bytes": 100, "packets": 10, "errors": 2, "drops": 3})
        self.assertEqual(rows[0]["tx"], {"bytes": 400, "packets": 20, "errors": 5, "drops": 6})

    def test_probe_summary_fresh_and_stale(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "private" / "probe.json"
            write_summary(path, "loopback", deque([0.2, None, 0.4]), 100)
            result = read_probe(path, 101)
            self.assertEqual(result["sent"], 3)
            self.assertEqual(result["received"], 2)
            self.assertAlmostEqual(result["rtt_ms"], 0.3)
            self.assertAlmostEqual(result["loss_pct"], 100 / 3)
            self.assertIsNone(read_probe(path, 109))
            write_summary(path, "gateway", deque([None, None]), 100)
            self.assertIsNone(read_probe(path, 101)["rtt_ms"])
            path.write_text(json.dumps({"target": "gateway", "measured_at": 100, "sent": 2, "received": 3, "rtt_ms": 1}))
            self.assertIsNone(read_probe(path, 101))
            path.write_text("not json")
            self.assertIsNone(read_probe(path, 101))

    def test_default_route_selects_lowest_metric(self):
        data = "Iface Destination Gateway Flags RefCnt Use Metric Mask MTU Window IRTT\neth1 00000000 0100A8C0 0003 0 0 100 00000000 0 0 0\neth0 00000000 0100000A 0003 0 0 10 00000000 0 0 0\n"
        self.assertEqual(default_gateway(data), "10.0.0.1")
        with self.assertRaises(RuntimeError):
            default_gateway("Iface Destination Gateway Flags\n")

    def test_probe_result_never_fabricates_rtt(self):
        with patch("scripts.laptop_probe.subprocess.run") as run:
            run.return_value.returncode = 0
            run.return_value.stdout = "64 bytes: time=0.125 ms"
            self.assertEqual(ping_once("/usr/bin/ping", "127.0.0.1"), 0.125)
            run.return_value.returncode = 1
            self.assertIsNone(ping_once("/usr/bin/ping", "127.0.0.1"))
            run.return_value.returncode = 2
            with self.assertRaises(RuntimeError):
                ping_once("/usr/bin/ping", "127.0.0.1")

    def test_local_only_endpoint(self):
        with TemporaryDirectory() as tmp, patch.dict(os.environ, {"NETCHAOS_DB": str(Path(tmp) / "db")}):
            with TestClient(app, base_url="http://127.0.0.1:8000", client=("127.0.0.1", 50000)) as client:
                headers = {"origin": origin}
                sample = client.get("/local/telemetry", headers=headers)
                self.assertEqual(sample.status_code, 200)
                self.assertEqual(sample.headers["cache-control"], "no-store")
                self.assertEqual(sample.json()["source"], "linux_kernel")
                self.assertTrue(sample.json()["interfaces"])
                for bad in ({}, {"origin": "https://network-chaos-emulator.vercel.app"}, {"origin": origin, "host": "external.test"}):
                    self.assertEqual(client.get("/local/telemetry", headers=bad).status_code, 403)
            with TestClient(app, base_url="http://127.0.0.1:8000", client=("192.0.2.10", 50000)) as remote:
                self.assertEqual(remote.get("/local/telemetry", headers={"origin": origin}).status_code, 403)


if __name__ == "__main__":
    unittest.main()
