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
[ "$(count '^outbox/mastodon/[^/]+$')" -le 1 ] || problems+=("more than 1 Mastodon post queued")
[ "$(count '^outbox/threads/[^/]+$')" -le 1 ] || problems+=("more than 1 Threads post queued")
[ "$(count '^outbox/telegram/[^/]+$')" -le 1 ] || problems+=("more than 1 Telegram post queued")
[ "$(count '^outbox/devto/[^/]+$')" -le 1 ] || problems+=("more than 1 DEV article queued")
[ "$(count '^outbox/issues/[^/]+$')" -le 3 ] || problems+=("more than 3 issues queued")
[ "$(count '^outbox/comments/[^/]+$')" -le 5 ] || problems+=("more than 5 comments queued")
# Images for the posts: at most 4 a post, and a post per channel (Bluesky,
# Mastodon, Threads, Telegram), plus a DEV article's cover and pictures (4
# together). Usually the channels share the same pictures.
[ "$(count '^outbox/media/')" -le 20 ] || problems+=("more than 20 images added to outbox/media/")
# The cover and screenshots for one itch.io page (outbox/README.md).
[ "$(count '^outbox/itchio/')" -le 4 ] || problems+=("more than 4 pictures added to outbox/itchio/")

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

  # One new app a week (Monday to Sunday, Asia/Jerusalem time), chosen by
  # Claude, plus any app Idan asked for with "New app" (marked
  # "requested_by_idan": true). "launched" in app/apps.json is the date that
  # counts. Never two new apps in one run.
  new_slugs=$(comm -13 <(printf '%s\n' $before | sort -u) <(printf '%s\n' $after | sort -u) | grep . || true)
  new_count=$(printf '%s\n' "$new_slugs" | grep -c . || true)
  if [ "$new_count" -gt 1 ]; then
    problems+=("$new_count new apps added in one run ($(echo $new_slugs)); add one at a time")
  elif [ "$new_count" -eq 1 ]; then
    dow=$(TZ=Asia/Jerusalem date +%u)
    week_start=$(TZ=Asia/Jerusalem date -d "-$((dow - 1)) days" +%F)
    requested=$(git show "HEAD:app/apps.json" | jq -r --arg s "$new_slugs" '.apps[] | select(.slug == $s) | .requested_by_idan == true' 2> /dev/null || echo false)
    if [ "$requested" = "true" ]; then
      git show "$BASE_SHA:JOURNAL.md" 2> /dev/null | grep -q '^- \*\*New app requested by Idan on ' \
        || problems+=("new app \"$new_slugs\" is marked requested_by_idan, but the journal has no \"New app requested by Idan\" line")
    else
      weekly=$(git show "$BASE_SHA:app/apps.json" | jq -r --arg w "$week_start" '[.apps[]? | select((.launched // "") >= $w and .requested_by_idan != true) | .slug] | join(", ")' 2> /dev/null || true)
      [ -z "$weekly" ] || problems+=("new app \"$new_slugs\": this week's new app ($weekly) already launched on or after $week_start; the next one waits for Monday")
    fi
  fi
fi

# Pass the Card's card links from before the store (/card/#...) live in group
# chats for a year: app/card/index.html forwards them.
if git cat-file -e "$BASE_SHA:app/card/index.html" 2> /dev/null && ! git cat-file -e "HEAD:app/card/index.html" 2> /dev/null \
  && [[ "$(date -u +%F)" < "2028-01-01" ]]; then
  problems+=("app/card/index.html forwards old Pass the Card links; keep it until 2028-01-01")
fi

# Idan's Google Search Console verification tag stays on the home page, and the
# token he retired on 2026-12-02 (his old idangibly.dev account) stays off it.
if git cat-file -e "HEAD:app/index.html" 2> /dev/null; then
  for token in VLggYZMFdEfIuKBPd70NtVpqQX-PVGxG_rbzrk9CiCM; do
    git show HEAD:app/index.html | grep -qF -- "$token" || problems+=("the Search Console verification tag ($token) is missing from app/index.html")
  done
  git show HEAD:app/index.html | grep -F -- wcyHG1LcH6Hv_zRN3Ty_rSJpC6wX8V_0sS1IyYbStWQ > /dev/null \
    && problems+=("app/index.html brings back the Search Console token Idan retired on 2026-12-02 (wcyHG1LcH6Hv_zRN3Ty_rSJpC6wX8V_0sS1IyYbStWQ)")
fi

if [ "${#problems[@]}" -gt 0 ]; then
  for p in "${problems[@]}"; do echo "::warning::$p"; done
  printf '%s\n' "${problems[@]}" > "${GUARD_REPORT:-/dev/null}"
  exit 2
fi
echo "Guard passed."
