#!/usr/bin/env bash
# Runs only from the "New app" workflow, which only the owner can start.
# Nothing is removed: the apps already in the store keep running. It adds one
# line to the "Current state" of JOURNAL.md asking Claude to research and add a
# new app, with Idan's note if he wrote one, and commits it. The caller pushes.
set -euo pipefail

today=$(date -u +%F)

# One line, no control characters, at most 500 characters.
note=$(printf '%s' "${DIRECTION_NOTE:-}" | tr '\r\n\t' '   ' | tr -d '\000-\037' | cut -c1-500)
note="${note#"${note%%[![:space:]]*}"}"
note="${note%"${note##*[![:space:]]}"}"

line="- **New app requested by Idan on ${today}.** In the next run, before other work, research, choose and build a new app for the store (this comes on top of the weekly new app: give it \`\"requested_by_idan\": true\` in \`app/apps.json\`). Don't repeat or closely copy an app that is already in \`app/apps.json\`. Remove this line once the new app has shipped."
if [ -n "$note" ]; then
  line="${line} Note from Idan: \"${note}\""
fi

touch JOURNAL.md
# Insert right under the "## Current state" heading; add the section if it's missing.
if grep -q '^## Current state[[:space:]]*$' JOURNAL.md; then
  LINE="$line" awk '
    !done && /^## Current state[[:space:]]*$/ { print; print ""; print ENVIRON["LINE"]; done = 1; skip = 1; next }
    skip && /^[[:space:]]*$/ { skip = 0; next }
    { skip = 0; print }
  ' JOURNAL.md > JOURNAL.md.new
else
  { head -n 1 JOURNAL.md; printf '\n## Current state\n\n%s\n' "$line"; tail -n +2 JOURNAL.md; } > JOURNAL.md.new
fi
mv JOURNAL.md.new JOURNAL.md

git add JOURNAL.md
git commit -q -m "New app requested by Idan (${today})"
echo "Asked Claude for a new app."
