#!/usr/bin/env bash
# Resets the repository so Claude starts over with a new app idea. Runs only
# from the "New direction" workflow, which only the owner can start.
# It works on files and git; it never runs anything from app/ or backend/.
#
# What it does, in one commit:
#   - tags the current code as archive/<date>-<n>, so nothing is lost
#   - removes app/ and puts the starter backend back
#   - archives JOURNAL.md under history/ and writes a fresh one that lists the
#     past apps and tells Claude to start again from research
#   - drops queued outbox items and old analytics snapshots
# The caller pushes the commit and the tag.
set -euo pipefail

: "${GITHUB_REPOSITORY:?}"
here="$(cd "$(dirname "$0")" && pwd)"
today=$(date -u +%F)

# One line, no control characters, at most 500 characters.
note=$(printf '%s' "${DIRECTION_NOTE:-}" | tr '\r\n\t' '   ' | tr -d '\000-\037' | cut -c1-500)
note="${note#"${note%%[![:space:]]*}"}"

owner=$(printf '%s' "${GITHUB_REPOSITORY_OWNER:-${GITHUB_REPOSITORY%%/*}}" | tr '[:upper:]' '[:lower:]')
repo="${GITHUB_REPOSITORY#*/}"
if [ "$(printf '%s' "$repo" | tr '[:upper:]' '[:lower:]')" = "${owner}.github.io" ]; then
  site_url="https://${owner}.github.io/"
else
  site_url="https://${owner}.github.io/${repo}/"
fi

app_name=""
channels=""
past=""
if [ -f JOURNAL.md ]; then
  app_name=$(sed -n 's/^- App: //p' JOURNAL.md | head -n 1)
  channels=$(sed -n 's/^- Channels: //p' JOURNAL.md | head -n 1)
  past=$(awk '/^## Past apps/{f=1; next} /^## /{f=0} f && /^- /' JOURNAL.md)
fi
[ -n "$app_name" ] || app_name="unknown"
[ -n "$channels" ] || channels="search, built-in sharing and the public build log (always available); others not unlocked yet"

# 1. Archive the code as it is now.
n=1
while git rev-parse -q --verify "refs/tags/archive/${today}-${n}" > /dev/null; do n=$((n + 1)); done
tag="archive/${today}-${n}"
git tag "$tag"

# 2. Keep the old journal.
mkdir -p history
journal_copy="history/${today}-${n}-journal.md"
if [ -f JOURNAL.md ]; then cp JOURNAL.md "$journal_copy"; else echo "(no journal)" > "$journal_copy"; fi

# 3. Remove the implementation and restore the starter backend.
rm -rf app backend metrics/history metrics/latest
mkdir -p backend
cp -r "$here/starter/backend/." backend/

# 4. Drop anything queued for the old app.
for d in outbox/issues outbox/comments outbox/bluesky; do
  [ -d "$d" ] && find "$d" -type f ! -name .gitkeep -delete
done

# 5. Fresh journal.
{
  cat <<EOF
# Journal

Claude's memory between daily runs. Newest entry first.

## Current state

- App: none yet (phase 0)
- New direction: on ${today} Idan asked for a new direction. Everything from the previous app was removed. Start again from idea research, and don't choose anything listed under "Past apps" or a close variant of it.
EOF
  if [ -n "$note" ]; then
    printf '%s\n' "- Note from Idan: ${note}"
  fi
  cat <<EOF
- Live at: ${site_url} (a placeholder page until the new app ships)
- Core action: not defined yet
- WAU (last 7 days): n/a
- Analytics from before ${today} belong to the previous app. Ignore them.
- Open experiment: none
- Channels: ${channels}

## Past apps

- Until ${today}: ${app_name}. Code: git tag \`${tag}\`. Journal: \`${journal_copy}\`.
EOF
  if [ -n "$past" ]; then printf '%s\n' "$past"; fi
  cat <<'EOF'

## Entry template

```
### YYYY-MM-DD
- Saw: <key numbers and feedback since last run>
- Last experiment: <what it was> → <worked / didn't / too early>, because <evidence>
- Did: <what you shipped today>
- Expect: <which number should move, by how much, by when>
- Next: <what you'd do tomorrow>
```

## Entries

(none yet)
EOF
} > JOURNAL.md

git add -A
short_name=$(printf '%s' "$app_name" | cut -c1-60)
git commit -q -m "New direction: start over (previous: ${short_name}; archived as ${tag})"

echo "tag=${tag}" >> "${GITHUB_OUTPUT:-/dev/null}"
if [ -n "${TAG_FILE:-}" ]; then printf '%s' "$tag" > "$TAG_FILE"; fi
echo "Archived \"${app_name}\" as ${tag}. The repository is back at phase 0."
