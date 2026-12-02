#!/usr/bin/env bash
# Runs AFTER Claude, from a copy taken before Claude started, in the job that
# holds no GitHub write token. Builds and tests the app and the backend, if
# they exist.
# Prints "ok" or "failed" on the last line; the full log goes to $1.
set -uo pipefail
log="${1:-/dev/stdout}"

here="$(cd "$(dirname "$0")" && pwd)"

build_app() {
  if [ ! -f app/package.json ]; then echo "No app yet; nothing to build."; return 0; fi
  [ -f app/package-lock.json ] || { echo "app/package-lock.json is missing (npm ci needs it)"; return 1; }
  (cd app && npm ci --no-audit --no-fund && npm run build && npm run --if-present test) || return 1
  [ -f app/dist/index.html ] || { echo "The build did not produce app/dist/index.html"; return 1; }
  # Google Search Console reads these two; without them it finds no pages.
  [ -s app/dist/sitemap.xml ] || { echo "The build did not produce app/dist/sitemap.xml"; return 1; }
  [ -s app/dist/robots.txt ] || { echo "The build did not produce app/dist/robots.txt"; return 1; }
}

build_backend() {
  if [ ! -f backend/package.json ]; then echo "No backend; nothing to build."; return 0; fi
  [ -f backend/package-lock.json ] || { echo "backend/package-lock.json is missing (npm ci needs it)"; return 1; }
  node "$here/deployer/make-config.mjs" --check backend/backend.json || return 1
  (cd backend && npm ci --no-audit --no-fund && npm run build && npm run --if-present test) || return 1
  [ -f backend/dist/worker.js ] || { echo "The build did not produce backend/dist/worker.js"; return 1; }
  size=$(stat -c%s backend/dist/worker.js)
  [ "$size" -le 3000000 ] || { echo "backend/dist/worker.js is $size bytes; the free plan allows about 3 MB"; return 1; }
}

if { build_app && build_backend; } >> "$log" 2>&1; then echo ok; else echo failed; fi
