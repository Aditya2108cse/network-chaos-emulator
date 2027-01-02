import argparse
import contextlib
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from scripts import netchaos_cli as cli


def sample(ts, rx=100, tx=200, drops=0):
    return {
        "sample_time": ts, "measured_at": ts, "environment": "linux",
        "source": "linux_kernel", "probe": None,
        "interfaces": [{"name": "eth0",
                        "rx": {"bytes": rx, "packets": 10, "errors": 0, "drops": drops},
                        "tx": {"bytes": tx, "packets": 20, "errors": 0, "drops": 0}}]
    }


class TerminalTests(unittest.TestCase):
    def test_rate_deltas_and_unavailable(self):
        old = sample(1, 100, 200)
        new = sample(3, 250100, 500200, 3)
        result = cli.rates_for(old, new, "eth0", 5)
        self.assertAlmostEqual(result["rx"]["mbps"], 1)
        self.assertAlmostEqual(result["tx"]["mbps"], 2)
        self.assertEqual(result["rx"]["drops"], 3)
        self.assertIsNone(cli.rates_for(None, new, "eth0", 5))
        self.assertIsNone(cli.rates_for(new, old, "eth0", 5))
        self.assertIsNone(cli.rates_for(old, sample(2, 99), "eth0", 5))
        self.assertIsNone(cli.rates_for(old, sample(7), "eth0", 5))
        self.assertIsNone(cli.rates_for(old, new, "missing", 5))

    def test_json_monitor_first_sample_and_zero_rates(self):
        out = io.StringIO()
        with patch.object(cli, "sample_laptop", side_effect=[sample(1), sample(2)]), \
             patch.object(cli.time, "sleep"), contextlib.redirect_stdout(out):
            self.assertEqual(cli.main(["monitor", "--count", "2", "--json"]), 0)
        first, second = map(json.loads, out.getvalue().splitlines())
        self.assertIsNone(first["rates"])
        self.assertEqual(second["rates"]["rx"]["mbps"], 0)
        self.assertEqual(second["source"], "linux_kernel")

    def test_engine_arguments_rootless_defaults_and_profile_override(self):
        default = cli.parser().parse_args(["simulate"])
        command = cli.engine_command(default)
        self.assertEqual(command[1], "--simulate")
        self.assertEqual(command[command.index("--duration") + 1], "3")
        self.assertNotIn("--lab", command)
        options = cli.parser().parse_args(["simulate", "--profile", "config/profile.json",
                                           "--seed", "9", "--partition", "--paced"])
        command = cli.engine_command(options)
        self.assertEqual(command[2], "--config")
        self.assertNotIn("--duration", command)
        self.assertEqual(command[command.index("--seed") + 1], "9")
        self.assertIn("--partition", command)
        self.assertIn("--paced", command)

    def test_invalid_intervals_are_rejected(self):
        with contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
            cli.parser().parse_args(["monitor", "--interval", "nan"])

    def test_existing_report_is_not_overwritten(self):
        with tempfile.TemporaryDirectory() as folder, contextlib.redirect_stderr(io.StringIO()):
            path = Path(folder) / "result.json"
            path.write_text("keep me")
            with patch.object(cli, "run_engine") as run:
                self.assertEqual(cli.main(["simulate", "--json-out", str(path)]), 1)
            run.assert_not_called()
            self.assertEqual(path.read_text(), "keep me")

    @unittest.skipUnless(cli.ENGINE.is_file(), "C++ build required; CI builds first")
    def test_real_cpp_acceptance_and_json_export(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            self.assertEqual(cli.main(["test"]), 0)
            with tempfile.TemporaryDirectory() as folder:
                path = Path(folder) / "report.json"
                self.assertEqual(cli.main(["simulate", "--json-out", str(path)]), 0)
                result = json.loads(path.read_text())
                self.assertEqual(result["mode"], "simulation")
                self.assertEqual(result["chaos"]["rtt_ms"], 20)
        self.assertIn("Acceptance tests PASSED", out.getvalue())


if __name__ == "__main__":
    unittest.main()
