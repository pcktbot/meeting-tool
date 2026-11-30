#!/usr/bin/env bash
set -euo pipefail

kind="${1:?usage: run.sh daily|weekly [date]}"
here="$(cd "$(dirname "$0")/.." && pwd)"
today="${2:-$(date +%F)}"

case "$kind" in
  daily)
    prompt="$(sed "s/{{DATE}}/$today/g" "$here/prompts/daily.md")"
    ;;
  weekly)
    start="$(date -j -v-6d -f %F "$today" +%F)"
    prompt="$(sed -e "s/{{START}}/$start/g" -e "s/{{END}}/$today/g" "$here/prompts/weekly.md")"
    ;;
  *)
    echo "unknown kind: $kind" >&2
    exit 1
    ;;
esac

mkdir -p "$HOME/.work-diary/logs"
claude -p "$prompt" \
  --allowedTools "mcp__work-diary__*" "mcp__ado_workitems__*" "mcp__confluence__*" "Bash(gh search prs:*)" "Bash(gh pr view:*)" "Bash(gh api:*)" \
  >> "$HOME/.work-diary/logs/$kind-$today.log" 2>&1
