#!/usr/bin/env bash
set -euo pipefail
PY="$(command -v python3 || command -v python || true)"
if [ -z "$PY" ]; then
  echo "Error: python3 or python is required." >&2
  exit 1
fi
exec "$PY" "$(dirname "$0")/setup_aiva.py" "$@"
