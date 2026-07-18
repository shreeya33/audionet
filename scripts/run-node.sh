#!/usr/bin/env bash
# Run a production AudioNet node over ultrasonic audio.
# Usage: ./scripts/run-node.sh <name> [extra args...]
set -euo pipefail
cd "$(dirname "$0")/../backend"
NAME="${1:-node}"; shift || true
exec python3 -m audionet.main --name "$NAME" "$@"
