#!/usr/bin/env bash
# Runs BEFORE Claude with a read-only token. Writes open issues, plus issues
# closed in the last 14 days, with their comments, to context/issues.json.
# from_owner marks the repository owner (OWNER_LOGIN): only those are instructions.
set -euo pipefail

: "${GITHUB_REPOSITORY:?}"
owner_login=$(printf '%s' "${OWNER_LOGIN:-IdanGib}" | tr '[:upper:]' '[:lower:]')
since=$(date -u -d '14 days ago' +%FT%TZ)
mkdir -p context
tmp=$(mktemp -d)

gh api --paginate "repos/${GITHUB_REPOSITORY}/issues?state=all&since=${since}&per_page=100" > "$tmp/raw.json"
jq -s --arg since "$since" '
  add // []
  | map(select(.pull_request | not))
  | map(select(.state == "open" or ((.closed_at // "") >= $since)))
' "$tmp/raw.json" > "$tmp/issues.json"

echo '[]' > "$tmp/out.json"
for n in $(jq -r '.[].number' "$tmp/issues.json" | head -n 60); do
  gh api --paginate "repos/${GITHUB_REPOSITORY}/issues/${n}/comments?per_page=100" > "$tmp/c.json"
  jq -s --arg o "$owner_login" '
    add // [] | map({
      author: .user.login,
      from_owner: ((.user.login | ascii_downcase) == $o),
      created_at, body
    })' "$tmp/c.json" > "$tmp/comments.json"
  jq --argjson n "$n" --arg o "$owner_login" --slurpfile c "$tmp/comments.json" '
    .[] | select(.number == $n) | {
      number, title, state, labels: [.labels[].name],
      author: .user.login,
      from_owner: ((.user.login | ascii_downcase) == $o),
      created_at, closed_at, body,
      comments: $c[0]
    }' "$tmp/issues.json" > "$tmp/one.json"
  jq --slurpfile one "$tmp/one.json" '. + $one' "$tmp/out.json" > "$tmp/next.json"
  mv "$tmp/next.json" "$tmp/out.json"
done

mv "$tmp/out.json" context/issues.json
rm -rf "$tmp"
echo "Wrote $(jq length context/issues.json) issues to context/issues.json"
