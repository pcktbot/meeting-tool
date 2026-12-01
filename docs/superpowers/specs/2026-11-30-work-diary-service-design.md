# Work Diary Service — Design

## Goal

Replace the Tauri meeting-transcription app with a headless, engineering-focused work diary. Scheduled Claude Code runs collect daily accomplishments, map them to yearly goals, and write trend reports. The service only stores data and exposes MCP tools; all AI work happens in the Claude Code harness.

## Findings that drive the design

The existing `mcp-server/` is not a clean base to expand:

- It opens the Tauri app's DB (`~/Library/Application Support/com.meeting-tool.app/meeting-tool.db`) and refuses to start without it.
- It imports the schema from the frontend (`../../src/db/schema.ts`, `schema.sql`), so it cannot be separated from the app.
- `tools/cleanup.ts` and `tools/summarization.ts` call the Claude API directly, contradicting "harness does the AI".
- `tools/contributions.ts` (908 lines) stores Tiptap JSON, a UI format with no value headless.

## Decision

New standalone package `diary/` (Bun + `bun:sqlite` + MCP SDK + zod). Own DB at `~/.work-diary/diary.db`, overridable via `WORK_DIARY_DB_PATH`. No Anthropic SDK dependency. Port nothing wholesale; reuse only the MCP server bootstrap pattern from `mcp-server/src/index.ts`. Once `diary/` works, delete `src/`, `src-tauri/`, `mcp-server/`, `sidecar/`, and the Vite/Tauri root config.

Legacy data is imported once by `diary/src/import-legacy.ts`: contribution entries become accomplishments (`legacy_entry`), contribution summaries become reports (`legacy_summary`), and meetings become notes (`legacy_meeting`, summary plus transcript).

## Data model

- `goals`: `id`, `year`, `title`, `description`, `status` (active/done/dropped), `created_at`
- `accomplishments`: `id`, `date` (YYYY-MM-DD), `source` (github_pr, commit, ado, calendar, manual), `source_ref` (URL or id, unique per source for idempotent re-runs), `title`, `detail`, `created_at`
- `accomplishment_goals`: `accomplishment_id`, `goal_id`, `rationale`
- `notes`: `id`, `date`, `title`, `body`, `source`, `source_ref` (free-form notes and imported meetings)
- `reports`: `id`, `kind` (daily, weekly, monthly, quarterly), `period_start`, `period_end`, `body_markdown`, `created_at`

## MCP tools

- `set_goals(year, goals[])`, `get_goals(year?, status?)`
- `record_accomplishment(date, source, source_ref?, title, detail?, goal_ids?)`: upserts on `(source, source_ref)`
- `link_accomplishment_goals(accomplishment_id, goal_ids[], rationale?)`
- `list_accomplishments(start, end, goal_id?, source?)`
- `goal_coverage(start, end)`: counts per goal, plus goals with zero entries
- `save_report(kind, period_start, period_end, body_markdown)`, `list_reports(kind?, limit?)`, `get_report(id)`

## Scheduling and collection

Runs are headless `claude -p` jobs triggered by launchd (or `/schedule`). Prompts live in `diary/prompts/` and are versioned in the repo.

- **Daily (weekdays, evening):** gather the day's PRs and reviews (`gh`), ADO items, and Confluence edits via existing MCP servers; call `get_goals`; call `record_accomplishment` for each item with goal links; skip anything already recorded.
- **Weekly (Friday):** read the week's accomplishments and `goal_coverage`; write and `save_report` a trend report (themes, goal progress, gaps, notable wins).
- **Monthly and quarterly:** same, rolling up from weekly reports, framed for review-cycle writeups.

## Phases

1. Scaffold `diary/`: schema, DB init, tools, typecheck, `bun test` for the tools against a temp DB.
2. Register the server with Claude Code; seed goals from the user's yearly goals.
3. Daily collection prompt and launchd job; run manually for a few days and tune.
4. Weekly and monthly report prompts and jobs.
5. Remove the Tauri app and old `mcp-server/`.

## Open questions

- Yearly goals text (needed to seed `goals` and tune the mapping prompt). Sources are decided: GitHub, ADO, Confluence.
