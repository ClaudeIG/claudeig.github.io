#!/usr/bin/env bash
# Runs in the ship job from a copy of ops/ taken from main, before Claude's
# commits are applied. It only reads git; it never runs Claude's code.
# Exit 0: ok to ship. Exit 2: limits broken (keep the work on a branch).
# Exit 3: protected files touched (refuse entirely).
set -uo pipefail
: "${BASE_SHA:?BASE_SHA must be set}"

changed=$(git diff --name-only "$BASE_SHA" HEAD)
added=$(git diff --name-only --diff-filter=A "$BASE_SHA" HEAD)
echo "Files changed in this run:"
echo "${changed:-(none)}" | sed 's/^/  /'

protected=$(printf '%s\n' "$changed" | grep -E '^(MISSION\.md|\.github/|ops/|\.claude/settings(\.local)?\.json$)' || true)
if [ -n "$protected" ]; then
  echo "::error::The run changed protected files: $(echo "$protected" | tr '\n' ' ')"
  exit 3
fi

problems=()
count() { printf '%s\n' "$added" | grep -cE "$1" || true; }
[ "$(count '^outbox/bluesky/[^/]+$')" -le 1 ] || problems+=("more than 1 Bluesky post queued")
[ "$(count '^outbox/issues/[^/]+$')" -le 3 ] || problems+=("more than 3 issues queued")
[ "$(count '^outbox/comments/[^/]+$')" -le 5 ] || problems+=("more than 5 comments queued")

while IFS= read -r f; do
  [ -n "$f" ] && [ -f "$f" ] || continue
  if [ "$(stat -c%s "$f")" -gt 2000000 ]; then problems+=("file over 2 MB: $f"); fi
done <<< "$(git diff --name-only --diff-filter=AM "$BASE_SHA" HEAD)"

if [ -n "$(git ls-files context)" ]; then problems+=("context/ must not be committed"); fi

if [ "${#problems[@]}" -gt 0 ]; then
  for p in "${problems[@]}"; do echo "::warning::$p"; done
  printf '%s\n' "${problems[@]}" > "${GUARD_REPORT:-/dev/null}"
  exit 2
fi
echo "Guard passed."
