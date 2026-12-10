#!/usr/bin/env bash
# Runs BEFORE Claude, with the GoatCounter token in its environment.
# Claude never sees the token; it reads the JSON files this script writes.
set -uo pipefail

today=$(date -u +%F)
owner=$(printf '%s' "${GITHUB_REPOSITORY_OWNER:-idangibauto}" | tr '[:upper:]' '[:lower:]')
repo="${GITHUB_REPOSITORY#*/}"
repo_lc=$(printf '%s' "$repo" | tr '[:upper:]' '[:lower:]')
if [ "$repo_lc" = "${owner}.github.io" ]; then
  site_url="https://${owner}.github.io/"
else
  site_url="https://${owner}.github.io/${repo}/"
fi

endpoint=""
if [ -n "${GOATCOUNTER_SITE:-}" ]; then
  endpoint="https://${GOATCOUNTER_SITE}.goatcounter.com/count"
fi

# Bluesky counts as unlocked once both the handle and the app password are
# set. Claude sees only the handle (public) and that a password exists.
bsky_handle=""
if [ -n "${BSKY_HANDLE:-}" ] && [ "${BSKY_READY:-}" = "true" ]; then
  bsky_handle="${BSKY_HANDLE#@}"
fi

# The same for Mastodon: the handle (name@server) once the token is saved.
masto_handle=""
if [ -n "${MASTODON_HANDLE:-}" ] && [ "${MASTODON_READY:-}" = "true" ]; then
  masto_handle="${MASTODON_HANDLE#@}"
  # Servers whose rules ban AI-run accounts (the list in ops/mastodon.mjs):
  # the outbox won't post there, so the channel isn't open.
  case "${masto_handle,,}" in
    *@mastodon.social | *@mastodon.online | *@mstdn.social) masto_handle="" ;;
  esac
fi

# The same for Threads: the username once the token is saved.
threads_handle=""
if [ -n "${THREADS_HANDLE:-}" ] && [ "${THREADS_READY:-}" = "true" ]; then
  threads_handle=$(printf '%s' "${THREADS_HANDLE#@}" | tr '[:upper:]' '[:lower:]')
fi

# The same for DEV (dev.to): the username once the API key is saved.
devto_username=""
if [ -n "${DEVTO_USERNAME:-}" ] && [ "${DEVTO_READY:-}" = "true" ]; then
  devto_username=$(printf '%s' "${DEVTO_USERNAME#@}" | tr '[:upper:]' '[:lower:]')
fi

# The same for Telegram: the channel's public username once the bot token is
# saved ("@idangibauto" or "https://t.me/idangibauto" become "idangibauto").
telegram_channel=""
if [ -n "${TELEGRAM_CHANNEL:-}" ] && [ "${TELEGRAM_READY:-}" = "true" ]; then
  telegram_channel=$(printf '%s' "$TELEGRAM_CHANNEL" | sed -E 's#^[[:space:]]+##; s#[[:space:]]+$##; s#^https?://##; s#^(www\.)?(t|telegram)\.me/##; s#^@##; s#/+$##' | tr '[:upper:]' '[:lower:]')
fi

# The same for itch.io: the account's name once its API key is saved
# ("idangibauto", as in idangibauto.itch.io; "@idangibauto" or the address work too).
itchio_user=""
if [ -n "${ITCHIO_USER:-}" ] && [ -n "${BUTLER_API_KEY:-}" ]; then
  itchio_user=$(printf '%s' "$ITCHIO_USER" | sed -E 's#^[[:space:]]+##; s#[[:space:]]+$##; s#^https?://##; s#\.itch\.io/?$##; s#^@##' | tr '[:upper:]' '[:lower:]' | tr '_' '-')
fi

mkdir -p metrics/latest
jq -n --arg site_url "$site_url" --arg endpoint "$endpoint" --arg today "$today" \
  --arg api_url "${BACKEND_URL:-}" --arg bsky "$bsky_handle" --arg masto "$masto_handle" --arg threads "$threads_handle" \
  --arg devto "$devto_username" --arg telegram "$telegram_channel" --arg itchio "$itchio_user" \
  '{site_url: $site_url, goatcounter_endpoint: $endpoint, api_url: ($api_url | sub("/+$"; "")), bluesky_handle: $bsky, mastodon_handle: $masto, threads_handle: $threads, devto_username: $devto, telegram_channel: $telegram, itchio_user: $itchio, snapshot_date: $today}' > metrics/config.json

# itch.io: which apps have a page on the account, and each page's views and
# plays (itch.io's own counts). Read with the key, which Claude never sees.
# The API can't create pages: Claude asks Idan for each one (outbox/README.md).
# An account with no pages gets "games": {} rather than [] (itch.io's API
# writes an empty list as an empty object), so both mean a list.
if [ -n "$itchio_user" ]; then
  if games=$(curl -sS --fail --retry 2 --max-time 30 -H "Authorization: Bearer ${BUTLER_API_KEY}" \
      https://api.itch.io/profile/games) && printf '%s' "$games" | jq -e '.games | type == "array" or type == "object"' > /dev/null 2>&1; then
    printf '%s' "$games" | jq --arg d "$today" --arg user "$itchio_user" --slurpfile apps app/apps.json '
      [.games[] | select((.url // "") | ascii_downcase | startswith("https://\($user).itch.io/"))
        | {slug: (.url | ascii_downcase | sub("^https://[^/]+/"; "") | split("/")[0]), title, url, published,
           kind: .type, views: .views_count, plays_or_downloads: .downloads_count, published_at}] as $pages
      | {date: $d, account: "https://\($user).itch.io/", pages: $pages,
         apps_without_page: [$apps[0].apps[].slug | select(. as $s | ($pages | map(.slug) | index($s)) == null)]}' \
      > metrics/latest/itchio.json
  else
    reason=$(printf '%s' "${games:-}" | jq -c '.errors // "games is \(.games | type)"' 2>/dev/null || true)
    echo "itch.io: could not list the pages (${reason:-no answer from api.itch.io})"
    jq -n --arg d "$today" '{date: $d, error: "could not list the itch.io pages (Actions → itch.io says why)"}' > metrics/latest/itchio.json
  fi
else
  rm -f metrics/latest/itchio.json
fi

# How the recent posts did (likes, reposts, replies; DEV views with the key,
# which Claude never sees). Visits from them are in toprefs under the
# channel's name (the outbox marks links ?ref=<channel>).
BSKY_HANDLE="$bsky_handle" MASTODON_HANDLE="$masto_handle" DEVTO_USERNAME="$devto_username" \
  node "$(dirname "$0")/post-stats.mjs" metrics/latest/posts.json \
  || echo "Post statistics could not be written."

if [ -z "${GOATCOUNTER_SITE:-}" ] || [ -z "${GOATCOUNTER_TOKEN:-}" ]; then
  jq -n --arg d "$today" '{status: "analytics not configured", date: $d}' > metrics/latest/status.json
  echo "Analytics not configured; wrote config only."
  exit 0
fi

api="https://${GOATCOUNTER_SITE}.goatcounter.com/api/v0"
d7=$(date -u -d '7 days ago' +%F)
d28=$(date -u -d '28 days ago' +%F)
failures=0

fetch() { # <name> <path>
  local out="metrics/latest/$1.json"
  if ! curl -sS --fail --retry 2 --max-time 30 \
      -H "Authorization: Bearer ${GOATCOUNTER_TOKEN}" \
      -H 'Content-Type: application/json' \
      "$api/$2" -o "$out"; then
    jq -n --arg p "$2" '{error: "request failed", path: $p}' > "$out"
    failures=$((failures + 1))
  fi
  sleep 1
}

fetch total-7d       "stats/total?start=${d7}&end=${today}"
fetch total-28d      "stats/total?start=${d28}&end=${today}"
fetch hits-7d        "stats/hits?start=${d7}&end=${today}&limit=100"
fetch hits-28d-daily "stats/hits?start=${d28}&end=${today}&limit=100&daily=true"
fetch toprefs-7d     "stats/toprefs?start=${d7}&end=${today}"
fetch locations-7d   "stats/locations?start=${d7}&end=${today}"
fetch languages-7d   "stats/languages?start=${d7}&end=${today}"
fetch sizes-7d       "stats/sizes?start=${d7}&end=${today}"

jq -n --arg d "$today" --argjson f "$failures" \
  '{status: (if $f == 0 then "ok" else "partial" end), failed_requests: $f, date: $d}' > metrics/latest/status.json

mkdir -p "metrics/history/${today}"
cp metrics/latest/*.json "metrics/history/${today}/"
echo "Analytics snapshot written (${failures} failed requests)."
