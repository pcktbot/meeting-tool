#!/usr/bin/env bash
set -euo pipefail

kind="${1:?usage: run.sh daily|weekly [date]}"
here="$(cd "$(dirname "$0")/.." && pwd)"
today="${2:-$(date +%F)}"

case "$kind" in
  daily)
    next="$(date -j -v+1d -f %F "$today" +%F)"
    prompt="$(sed -e "s/{{DATE}}/$today/g" -e "s/{{NEXT_DATE}}/$next/g" "$here/prompts/daily.md")"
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

log="$HOME/.work-diary/logs/$kind-$today.log"
mkdir -p "$HOME/.work-diary/logs"

if [ -z "${TFS_PAT_TOKEN:-}" ]; then
  TFS_PAT_TOKEN="$(zsh -c 'printf %s "$TFS_PAT_TOKEN"' 2>/dev/null || true)"
  export TFS_PAT_TOKEN
fi

mcp_list="$(claude mcp list 2>&1 || true)"
mcp_ok() { grep -E "^$1: .*✔ Connected" <<<"$mcp_list" >/dev/null; }

if ! mcp_ok work-diary; then
  echo "PREFLIGHT FAILED: work-diary MCP server is not connected; aborting" | tee -a "$log" >&2
  exit 1
fi

unavailable=()
if [ "$kind" = daily ]; then
  gh auth status >/dev/null 2>&1 || unavailable+=("GitHub (gh not authenticated)")
  mcp_ok ado_workitems || unavailable+=("ADO (ado_workitems MCP not connected)")
  [ -n "${TFS_PAT_TOKEN:-}" ] || unavailable+=("ADO (TFS_PAT_TOKEN not available from non-interactive zsh)")
  mcp_ok confluence || unavailable+=("Confluence (confluence MCP not connected)")
fi

if [ "${#unavailable[@]}" -gt 0 ]; then
  list="$(printf '%s; ' "${unavailable[@]}")"
  echo "PREFLIGHT WARNING: unavailable sources: $list" | tee -a "$log" >&2
  prompt="$prompt

PREFLIGHT: these sources are unavailable and must be skipped, not treated as empty: $list
Name each one as UNAVAILABLE in your final reply."
fi

claude -p "$prompt" \
  --allowedTools "mcp__work-diary__*" "mcp__ado_workitems__*" "mcp__confluence__*" "Bash(gh search prs:*)" "Bash(gh pr view:*)" "Bash(gh api:*)" \
  >> "$log" 2>&1
