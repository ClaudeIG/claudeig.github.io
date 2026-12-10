#!/usr/bin/env bash
# Deploys the backend to Cloudflare. Runs in a job that holds the Cloudflare
# token and executes no code written by Claude: it uploads the bundle that a
# separate, secret-free job built, and applies the SQL migrations.
#
#   deploy.sh <dir with worker.js, backend.json (optional) and migrations/>
#
# Exit 0 also when the backend isn't set up yet (nothing to do).
set -euo pipefail

in_dir="${1:?usage: deploy.sh <input dir>}"
here="$(cd "$(dirname "$0")" && pwd)"

missing=()
[ -n "${CLOUDFLARE_API_TOKEN:-}" ] || missing+=("secret CLOUDFLARE_API_TOKEN")
[ -n "${CLOUDFLARE_ACCOUNT_ID:-}" ] || missing+=("variable CLOUDFLARE_ACCOUNT_ID")
[ -n "${D1_DATABASE_ID:-}" ] || missing+=("variable CLOUDFLARE_D1_DATABASE_ID")
if [ "${#missing[@]}" -gt 0 ]; then
  echo "::warning::Backend not deployed. Still missing: $(IFS=,; echo "${missing[*]}")"
  echo "deployed=false" >> "${GITHUB_OUTPUT:-/dev/null}"
  exit 0
fi

[ -f "$in_dir/worker.js" ] || { echo "::error::No worker.js in $in_dir"; exit 1; }

owner=$(printf '%s' "${GITHUB_REPOSITORY_OWNER:-idangibauto}" | tr '[:upper:]' '[:lower:]')
export WORKER_NAME="${WORKER_NAME:-claudeig-api}"
export D1_DATABASE_NAME="${D1_DATABASE_NAME:-claudeig-db}"
export ALLOWED_ORIGIN="https://${owner}.github.io"
export WRANGLER_SEND_METRICS=false
export CI=true

work=$(mktemp -d)
mkdir -p "$work/src" "$work/migrations"
cp "$in_dir/worker.js" "$work/src/worker.js"
if compgen -G "$in_dir/migrations/*.sql" > /dev/null; then
  cp "$in_dir"/migrations/*.sql "$work/migrations/"
fi
node "$here/make-config.mjs" "$in_dir/backend.json" "$work/wrangler.json"

wrangler="$here/node_modules/.bin/wrangler"
cd "$work"

echo "::group::Apply database migrations"
"$wrangler" d1 migrations apply DB --remote --config wrangler.json
echo "::endgroup::"

echo "::group::Deploy the Worker"
"$wrangler" deploy --config wrangler.json
echo "::endgroup::"

if [ -n "${BACKEND_URL:-}" ]; then
  url="${BACKEND_URL%/}/health"
  echo "Checking $url"
  ok=false
  for _ in 1 2 3 4 5 6; do
    if curl -sS --fail --max-time 15 "$url" | jq -e '.ok == true' > /dev/null; then ok=true; break; fi
    sleep 10
  done
  if [ "$ok" != true ]; then
    echo "::error::The backend deployed but $url does not answer {\"ok\": true}"
    exit 1
  fi
  echo "Health check passed."
else
  echo "::warning::Variable BACKEND_URL is not set, so the health check was skipped and the app doesn't know the API address yet."
fi
echo "deployed=true" >> "${GITHUB_OUTPUT:-/dev/null}"
