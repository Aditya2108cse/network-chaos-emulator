#!/bin/bash
# Enter fresh user and network namespaces before any network changes.
set -euo pipefail
exec unshare -Urn bash -eu <<'LAB'
set -o pipefail
export LC_ALL=C
dir=$(mktemp -d)
children=()
cleanup(){
 for pid in "${children[@]}"; do kill "$pid" 2>/dev/null || true; done
 wait || true
}
trap cleanup EXIT
echo "Logs: $dir"
ip link set lo up
build/chaos_emulator --lab --duration 18 --loss-p 0 --latency-ms 10 --jitter-ms 0 --report "$dir/report.json" >"$dir/out" 2>"$dir/log" &
engine=$!
children+=("$engine")
for i in {1..100}; do grep -q baseline "$dir/log" && break; sleep .02; done
grep -q baseline "$dir/log" || { cat "$dir/log"; exit 1; }
ns=(nsenter -t "$engine" -n)
"${ns[@]}" bash -eu <<'ROUTES'
ip link set lo up
ip address add 10.8.0.2/32 dev lo
ip rule add pref 100 lookup local
ip rule del pref 0
ip rule add pref 10 iif lo to 10.8.0.0/24 lookup 101
ip route add table 101 10.8.0.0/24 dev tun0
sysctl -qw net.ipv4.conf.tun0.accept_local=1 net.ipv4.conf.all.rp_filter=0 net.ipv4.conf.tun0.rp_filter=0
ROUTES
probe(){
 local host=$1 source=$2
 shift 2
 "$@" python3 -m http.server 8181 --bind "$host" --directory "$dir" 2>>"$dir/http" &
 children+=("$!")
 "$@" iperf3 -s -1 -B "$host" >"$dir/iperf" &
 children+=("$!")
 sleep .2
 "$@" ping -I "$source" -i .1 -c 5 -W 1 "$host" | tail -2
 "$@" curl --noproxy '*' --interface "$source" -fsS --max-time 2 -o /dev/null -w 'HTTP %{http_code} %{time_total}s\n' "http://$host:8181/"
 "$@" iperf3 -B "$source" -c "$host" -t 1 -b 5M | grep receiver
}
"${ns[@]}" ping -I 10.8.0.1 -c 2 -W 1 10.8.0.2
for i in {1..100}; do grep -q '^chaos' "$dir/log" && break; sleep .1; done
echo TUN
probe 10.8.0.2 10.8.0.1 "${ns[@]}"
wait "$engine"
cat "$dir/report.json"
echo NetEm
tc qdisc add dev lo root netem delay 10ms
probe 127.0.0.1 127.0.0.1
tc qdisc del dev lo root
LAB
