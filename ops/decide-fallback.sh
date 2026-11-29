#!/usr/bin/env bash
# Runs after Claude's step failed. Decides whether to retry once on the
# fallback model, from the run log that the Claude Code action saves.
#
#   decide-fallback.sh <claude-execution-output.json>
#
# Retry: the run stopped on an error, such as a used-up usage limit, a model
# that is unavailable, or a crash before any result.
# No retry: the run simply reached its turn, budget or time cap. The work it
# did is kept, and a second run would only double the usage.
#
# Optional: CLAUDE_STARTED (epoch seconds when the run began) and
# CLAUDE_LIMIT_MINUTES (its time limit), to recognise a run that timed out.
#
# Writes use=true|false, flags=<flags> and reason=<text> to $GITHUB_OUTPUT.
set -uo pipefail

file="${1:-}"
here="$(cd "$(dirname "$0")" && pwd)"
out="${GITHUB_OUTPUT:-/dev/null}"

subtype=""
reason="no result was recorded"
if [ -n "$file" ] && [ -s "$file" ]; then
  last=$(jq -c '[.[] | select(.type == "result")] | last // empty' "$file" 2>/dev/null || true)
  if [ -n "$last" ]; then
    subtype=$(jq -r '.subtype // ""' <<< "$last")
    reason=$(jq -r '(.result // (.errors // [] | join("; ")) // "") | tostring' <<< "$last" | tr '\r\n\t' '   ' | cut -c1-200)
    [ -n "$reason" ] || reason="$subtype"
  fi
fi
reason=$(printf '%s' "$reason" | tr -d '\000-\037')

# A run that was stopped by its time limit leaves no result behind.
started="${CLAUDE_STARTED:-}"
limit="${CLAUDE_LIMIT_MINUTES:-}"
if [ -z "$subtype" ] && [[ "$started" =~ ^[0-9]+$ ]] && [[ "$limit" =~ ^[0-9]+$ ]]; then
  if [ $(($(date +%s) - started)) -ge $((limit * 60 - 60)) ]; then
    subtype="time_limit"
  fi
fi

case "$subtype" in
  error_max_turns | error_max_budget_usd | time_limit)
    echo "use=false" >> "$out"
    echo "reason=the run reached its cap (${subtype})" >> "$out"
    echo "No fallback: the run reached its cap (${subtype}). Its work is kept."
    exit 0
    ;;
esac

flags=$(bash "$here/model-flags.sh" fallback)
if [ -z "$flags" ]; then
  echo "use=false" >> "$out"
  echo "reason=${reason}" >> "$out"
  echo "Claude's run failed (${reason}) and no fallback model is set."
  exit 0
fi

{
  echo "use=true"
  echo "flags=${flags}"
  echo "reason=${reason}"
} >> "$out"
msg="Claude's run stopped: ${reason}. Retrying once with ${flags}."
echo "$msg"
echo "$msg" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
