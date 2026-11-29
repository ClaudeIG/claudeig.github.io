#!/usr/bin/env bash
# Turns repository variables into Claude Code flags and prints them on stdout.
# An invalid value is ignored with a warning, so a typo can't break the run or
# smuggle in other flags.
#
#   model-flags.sh            primary: CLAUDE_MODEL and CLAUDE_EFFORT
#                             (unset means the account's default model and effort)
#   model-flags.sh fallback   fallback: CLAUDE_FALLBACK_MODEL (default
#                             claude-opus-5-5) and CLAUDE_FALLBACK_EFFORT (default
#                             xhigh). Prints nothing when the fallback is turned
#                             off ("none") or is the same model as the primary.
set -uo pipefail

trim() { # strip leading and trailing whitespace only
  local s="$1"
  s="${s#"${s%%[![:space:]]*}"}"
  s="${s%"${s##*[![:space:]]}"}"
  printf '%s' "$s"
}

valid_model() { [[ "$1" =~ ^[A-Za-z0-9][A-Za-z0-9._-]*(\[1m\])?$ ]]; }
valid_effort() { case "$1" in low | medium | high | xhigh | max) return 0 ;; *) return 1 ;; esac; }

# Short names and the default all mean the current model of that family.
canonical() {
  local m="${1%\[1m\]}"
  case "$m" in
    "" | default | opus) echo "claude-opus-5-5" ;;
    sonnet) echo "claude-sonnet-5-5" ;;
    haiku) echo "claude-haiku-5-5" ;;
    *) echo "$m" ;;
  esac
}

model=$(trim "${CLAUDE_MODEL:-}")
effort=$(trim "${CLAUDE_EFFORT:-}")
if [ -n "$model" ] && ! valid_model "$model"; then
  echo "::warning::Ignoring CLAUDE_MODEL: it is not a valid model name" >&2
  model=""
fi
if [ -n "$effort" ] && ! valid_effort "$effort"; then
  echo "::warning::Ignoring CLAUDE_EFFORT: use low, medium, high, xhigh or max" >&2
  effort=""
fi

flags=()
if [ "${1:-}" = "fallback" ]; then
  fb_model=$(trim "${CLAUDE_FALLBACK_MODEL:-claude-opus-5-5}")
  fb_effort=$(trim "${CLAUDE_FALLBACK_EFFORT:-xhigh}")
  case "$fb_model" in none | off | no | false) exit 0 ;; esac
  if ! valid_model "$fb_model"; then
    echo "::warning::Ignoring CLAUDE_FALLBACK_MODEL: it is not a valid model name. No fallback." >&2
    exit 0
  fi
  if [ "$(canonical "$fb_model")" = "$(canonical "$model")" ]; then
    echo "The fallback model is the same as the primary model, so there is no fallback." >&2
    exit 0
  fi
  flags+=(--model "$fb_model")
  if [ -n "$fb_effort" ]; then
    if valid_effort "$fb_effort"; then
      flags+=(--effort "$fb_effort")
    else
      echo "::warning::Ignoring CLAUDE_FALLBACK_EFFORT: use low, medium, high, xhigh or max" >&2
    fi
  fi
else
  [ -n "$model" ] && flags+=(--model "$model")
  [ -n "$effort" ] && flags+=(--effort "$effort")
fi

echo "${flags[*]:-}"
