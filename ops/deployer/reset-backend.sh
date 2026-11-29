#!/usr/bin/env bash
# Part of "New direction": deletes the deployed Worker (and with it any
# real-time room data) and empties the database, so the next app starts clean.
# The next backend deploy recreates the Worker from the starter.
#
# D1_TARGET is --remote in the pipeline; tests use --local.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
target="${D1_TARGET:---remote}"

if [ "$target" = "--remote" ]; then
  missing=()
  [ -n "${CLOUDFLARE_API_TOKEN:-}" ] || missing+=("secret CLOUDFLARE_API_TOKEN")
  [ -n "${CLOUDFLARE_ACCOUNT_ID:-}" ] || missing+=("variable CLOUDFLARE_ACCOUNT_ID")
  [ -n "${D1_DATABASE_ID:-}" ] || missing+=("variable CLOUDFLARE_D1_DATABASE_ID")
  if [ "${#missing[@]}" -gt 0 ]; then
    echo "::warning::Backend not reset because it isn't set up. Missing: $(IFS=,; echo "${missing[*]}")"
    exit 0
  fi
fi

owner=$(printf '%s' "${GITHUB_REPOSITORY_OWNER:-claudeig}" | tr '[:upper:]' '[:lower:]')
export WORKER_NAME="${WORKER_NAME:-claudeig-api}"
export D1_DATABASE_NAME="${D1_DATABASE_NAME:-claudeig-db}"
export ALLOWED_ORIGIN="https://${owner}.github.io"
export WRANGLER_SEND_METRICS=false
export CI=true

work="${RESET_WORKDIR:-$(mktemp -d)}"
mkdir -p "$work/src" "$work/migrations"
echo 'export default { fetch() { return new Response("gone", { status: 410 }); } };' > "$work/src/worker.js"
node "$here/make-config.mjs" /nonexistent-backend.json "$work/wrangler.json"
wrangler="$here/node_modules/.bin/wrangler"
cd "$work"

if [ "$target" = "--remote" ]; then
  echo "::group::Delete the Worker"
  if ! "$wrangler" delete --config wrangler.json --force; then
    echo "::warning::The Worker was not deleted. That's expected if it was never deployed."
  fi
  echo "::endgroup::"
fi

echo "::group::Empty the database"
query() { "$wrangler" d1 execute DB "$target" --config wrangler.json --yes --json --command "$1"; }

# Views first, then tables. Internal tables (sqlite_*, _cf_*) are left alone.
objects=$(query "SELECT type, name FROM sqlite_master WHERE type IN ('view', 'table') AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY CASE type WHEN 'view' THEN 0 ELSE 1 END" \
  | jq -r '.[0].results[] | "\(.type) \(.name)"')

sql="PRAGMA defer_foreign_keys = true;"
count=0
while read -r type name; do
  [ -n "${name:-}" ] || continue
  if [[ ! "$name" =~ ^[A-Za-z0-9_]+$ ]]; then
    echo "::error::Refusing to drop an object with an unusual name: $name"
    exit 1
  fi
  if [ "$type" = "view" ]; then sql+=" DROP VIEW IF EXISTS \"$name\";"; else sql+=" DROP TABLE IF EXISTS \"$name\";"; fi
  count=$((count + 1))
done <<< "$objects"

if [ "$count" -gt 0 ]; then
  query "$sql" > /dev/null
fi
left=$(query "SELECT count(*) AS n FROM sqlite_master WHERE type IN ('view', 'table') AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'" | jq -r '.[0].results[0].n')
echo "Dropped ${count} tables and views; ${left} left."
echo "::endgroup::"
[ "$left" = "0" ] || { echo "::error::The database is not empty after the reset"; exit 1; }
