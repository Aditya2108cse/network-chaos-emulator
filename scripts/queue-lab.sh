#!/bin/bash
set -euo pipefail
exec unshare -Urn bash -eu <<'LAB'
dir=$(mktemp -d)
build-nfq/chaos_emulator --lab --nfqueue --duration 9 --latency-ms 10 --loss-p 0 --jitter-ms 0 --report "$dir/report.json" >"$dir/out" 2>"$dir/log" &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
for i in {1..100};do grep -q baseline "$dir/log" && break; sleep .03;done
grep -q baseline "$dir/log" || { cat "$dir/log"; exit 1; }
ns=(nsenter -t "$pid" -n)
"${ns[@]}" ip link set lo up
"${ns[@]}" nft -f - <<'NFT'
table ip netchaos {
 chain out {
 type filter hook output priority 0; policy accept;
 oifname "lo" ip protocol icmp queue num 0 bypass
 }
}
NFT
for i in {1..80};do grep -q '^chaos' "$dir/log" && break; sleep .05;done
grep -q '^chaos' "$dir/log"
"${ns[@]}" ping -c 5 -i .1 -W 1 127.0.0.1
"${ns[@]}" nft delete table ip netchaos
wait "$pid"
trap - EXIT
python3 - "$dir/report.json" <<'PY'
import json,sys
r=json.load(open(sys.argv[1]))
print(r['chaos'])
assert r['status']=='completed' and r['chaos']['forwarded']==10
PY
LAB
