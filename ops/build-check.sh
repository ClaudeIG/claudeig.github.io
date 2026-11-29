#!/usr/bin/env bash
# Runs AFTER Claude, from a copy taken before Claude started, in the job that
# holds no GitHub write token. Builds and tests the app if there is one.
# Prints "ok" or "failed" on the last line; the full log goes to $1.
set -uo pipefail
log="${1:-/dev/stdout}"

if [ ! -f app/package.json ]; then
  echo "No app yet; nothing to build." | tee -a "$log"
  echo ok
  exit 0
fi

run_build() {
  [ -f app/package-lock.json ] || { echo "app/package-lock.json is missing (npm ci needs it)"; return 1; }
  (cd app && npm ci --no-audit --no-fund && npm run build && npm run --if-present test) || return 1
  [ -f app/dist/index.html ] || { echo "The build did not produce app/dist/index.html"; return 1; }
}

if run_build >> "$log" 2>&1; then echo ok; else echo failed; fi
