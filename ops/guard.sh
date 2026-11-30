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

# The site is a store of apps, and people must never lose one: every app that
# is on main stays listed in app/apps.json and keeps its page. (Idan removes an
# app by hand if he ever wants to.)
if git cat-file -e "$BASE_SHA:app/apps.json" 2> /dev/null; then
  before=$(git show "$BASE_SHA:app/apps.json" | jq -r '.apps[]?.slug // empty' 2> /dev/null || true)
  after=$(git show "HEAD:app/apps.json" 2> /dev/null | jq -r '.apps[]?.slug // empty' 2> /dev/null || true)
  for slug in $before; do
    printf '%s\n' "$after" | grep -qxF -- "$slug" || problems+=("app \"$slug\" was removed from app/apps.json (apps are never removed)")
    git cat-file -e "HEAD:app/$slug/index.html" 2> /dev/null || problems+=("app/$slug/index.html is gone (apps are never removed)")
  done
fi

# Pass the Card's card links from before the store (/card/#...) live in group
# chats for a year: app/card/index.html forwards them.
if git cat-file -e "$BASE_SHA:app/card/index.html" 2> /dev/null && ! git cat-file -e "HEAD:app/card/index.html" 2> /dev/null \
  && [[ "$(date -u +%F)" < "2028-01-01" ]]; then
  problems+=("app/card/index.html forwards old Pass the Card links; keep it until 2028-01-01")
fi

# Idan's Google Search Console verification tags stay on the home page.
if git cat-file -e "HEAD:app/index.html" 2> /dev/null; then
  for token in VLggYZMFdEfIuKBPd70NtVpqQX-PVGxG_rbzrk9CiCM wcyHG1LcH6Hv_zRN3Ty_rSJpC6wX8V_0sS1IyYbStWQ; do
    git show HEAD:app/index.html | grep -qF -- "$token" || problems+=("a Search Console verification tag ($token) is missing from app/index.html")
  done
fi

if [ "${#problems[@]}" -gt 0 ]; then
  for p in "${problems[@]}"; do echo "::warning::$p"; done
  printf '%s\n' "${problems[@]}" > "${GUARD_REPORT:-/dev/null}"
  exit 2
fi
echo "Guard passed."
