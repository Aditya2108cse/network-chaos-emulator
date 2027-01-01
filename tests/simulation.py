import json
import signal
import subprocess
import sys

engine = sys.argv[1]


def run(**kw):
    return json.loads(
        subprocess.check_output(
            [engine, "--config", "-"], input=json.dumps(dict(duration=3, **kw)).encode()
        )
    )


assert run() == run()
for field in ("seed", "duration", "pps", "loss_p", "port", "unknown"):
    assert (
        subprocess.run(
            [engine, "--validate", "--config", "-"],
            check=False,
            input=json.dumps({field: -2}).encode(),
        ).returncode
        == 2
    )
for model in ["uniform", "exponential", "gaussian", "correlated"]:
    r = run(loss_p=0, jitter_ms=0, delay_model=model, download_latency_ms=50)
    assert r["chaos"]["rtt_ms"] == 150 and r["chaos"]["processing_ms"] == 75
    assert r["baseline"] == r["recovery"]
assert run(partition=True)["chaos"]["loss_pct"] == 100
assert run(loss_p=0, corrupt_p=100)["chaos"]["echoes"] == 0
assert run(loss_p=0, duplicate_p=100)["chaos"]["duplicates"] == 2000
assert run(loss_p=0, jitter_ms=0, reorder_p=100)["chaos"]["reordered"] > 0
assert run(loss_p=0, pps=10000, latency_ms=2000)["chaos"]["overflow"] > 0
assert run(partition=True, protocol="tcp")["chaos"]["dropped"] == 0
assert run(partition=True, port=8001, address="2001:db8::1")["chaos"]["dropped"] == 250
assert (
    run(bandwidth_mbps=4, per_flow=True)["chaos"]["received"]
    > run(bandwidth_mbps=4)["chaos"]["received"]
)
with subprocess.Popen([engine, "--paced"], stdout=subprocess.PIPE) as p:
    assert json.loads(p.stdout.readline())["phase"] == "baseline"
    p.send_signal(signal.SIGTERM)
    assert (
        json.loads(p.communicate(timeout=2)[0].splitlines()[-1])["status"] == "stopped"
    )
    assert p.returncode == 130
