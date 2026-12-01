# Work Diary

Headless MCP server that stores engineering accomplishments, yearly goals, notes, and reports. All AI work happens in Claude Code; this package only stores data. Design: `../docs/superpowers/specs/2026-11-30-work-diary-service-design.md`.

## Setup

```sh
bun install
bun test
claude mcp add --scope user work-diary -- bun run <repo>/diary/src/index.ts
bun run import-legacy   # optional, one-time, from the old Tauri app DB
```

DB lives at `~/.work-diary/diary.db` (override with `WORK_DIARY_DB_PATH`).

## Runtime dependencies

The server itself has none. The scheduled collection runs (`scripts/run.sh`, prompts in `prompts/`) depend on external connectors being installed, authenticated, and allowlisted in the runner:

| Source | Used for | Provided by | Allowlist entry in `scripts/run.sh` |
| --- | --- | --- | --- |
| GitHub | PRs authored, PRs reviewed | `gh` CLI, logged in (`gh auth status`) | `Bash(gh search prs:*)`, `Bash(gh pr view:*)`, `Bash(gh api:*)` |
| ADO / TFS | Work items closed or commented on | `ado_workitems` MCP server | `mcp__ado_workitems__*` |
| Confluence | Pages created or edited | `confluence` MCP server | `mcp__confluence__*` |
| Work diary | Goals in, accomplishments and reports out | this package (`work-diary` MCP server) | `mcp__work-diary__*` |

Also required: the `claude` CLI on `PATH`, and `bun`.

## Failure modes

- **A connector is down, unauthenticated, or not allowlisted:** the daily run does not fail. The agent reports zero items for that source and exits 0, so a missing source looks like a quiet day. Check `~/.work-diary/logs/daily-<date>.log` if a source is suspiciously empty.
- **Preflight:** `scripts/run.sh` checks `gh auth status` and `claude mcp list` before each run. It aborts (exit 1) if the work-diary server is down, and for any other unavailable source it logs a `PREFLIGHT WARNING` and tells the agent to report that source as UNAVAILABLE instead of zero.
- **Headless runs cannot prompt for permission:** any tool not in the allowlist is denied. When adding a source, add its tool pattern to `scripts/run.sh`.
- **VPN or token expiry:** ADO and Confluence need network access to on-prem or internal hosts; an expired token produces the same silent zero.
- **Reruns are safe:** accomplishments upsert on `(source, source_ref)`, so rerunning a date after fixing a connector fills the gap without duplicates.

## Layout

- `src/` server, store, schema, legacy import
- `prompts/` collection and report prompts
- `scripts/run.sh` headless runner (`daily|weekly [date]`)
- `test/` bun tests

## Scheduling

`scripts/install-launchd.sh` installs two LaunchAgents: `com.work-diary.daily` (weekdays 15:00) and `com.work-diary.weekly` (Friday 15:30). Logs: `~/.work-diary/logs/`. Remove with `launchctl bootout gui/$(id -u)/com.work-diary.daily` (and `.weekly`) and delete the plists in `~/Library/LaunchAgents/`. The Mac must be awake; missed runs fire on wake, and `run.sh <kind> <date>` backfills a day.

## Secrets under launchd

Scheduled runs do not inherit your interactive shell environment. When `TFS_PAT_TOKEN` is unset, `scripts/run.sh` reads it from a non-interactive `zsh` (which sources `~/.zshenv` and your `~/.zsh_env` token files), so the token has a single source of truth. The preflight marks ADO UNAVAILABLE when it is missing.
