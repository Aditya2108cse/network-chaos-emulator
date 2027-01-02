#!/usr/bin/env bash
# Rootless terminal interface. All relative paths are repository-root relative.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
if [[ $# -eq 0 ]]; then
  set -- --help
fi
exec python3 -m scripts.netchaos_cli "$@"
