#!/usr/bin/env bash
# Launch two AudioNet nodes over the UDP dev transport (no audio needed).
# alpha -> API :8710, bravo -> API :8711. Ctrl-C stops both.
set -euo pipefail
cd "$(dirname "$0")/../backend"
LOSS="${AUDIONET_DEV_LOSS:-0.0}"
PYTHONPATH=. python3 -m audionet.main --name alpha --node-id AAA111 --transport udp --port 8710 --udp-loss "$LOSS" &
A=$!
PYTHONPATH=. python3 -m audionet.main --name bravo --node-id BBB222 --transport udp --port 8711 --udp-loss "$LOSS" &
B=$!
trap 'kill $A $B 2>/dev/null || true' INT TERM EXIT
echo "alpha: http://127.0.0.1:8710  |  bravo: http://127.0.0.1:8711"
wait
