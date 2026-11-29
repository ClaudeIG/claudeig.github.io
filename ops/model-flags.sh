#!/usr/bin/env bash
# Turns the repository variables CLAUDE_MODEL and CLAUDE_EFFORT into Claude
# Code flags. Prints the flags on stdout. An invalid value is ignored with a
# warning, so a typo can't break the run or smuggle in other flags.
set -uo pipefail

trim() { # strip leading and trailing whitespace only
  local s="$1"
  s="${s#"${s%%[![:space:]]*}"}"
  s="${s%"${s##*[![:space:]]}"}"
  printf '%s' "$s"
}
model=$(trim "${CLAUDE_MODEL:-}")
effort=$(trim "${CLAUDE_EFFORT:-}")
flags=()

if [ -n "$model" ]; then
  if [[ "$model" =~ ^[A-Za-z0-9][A-Za-z0-9._-]*(\[1m\])?$ ]]; then
    flags+=(--model "$model")
  else
    echo "::warning::Ignoring CLAUDE_MODEL: it is not a valid model name" >&2
  fi
fi

case "$effort" in
  "") ;;
  low | medium | high | xhigh | max) flags+=(--effort "$effort") ;;
  *) echo "::warning::Ignoring CLAUDE_EFFORT: use low, medium, high, xhigh or max" >&2 ;;
esac

echo "${flags[*]:-}"
