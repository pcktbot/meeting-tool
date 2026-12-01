# CLAUDE.md

## Project

Headless work diary. `diary/` is a Bun + `bun:sqlite` MCP server (`work-diary`) that stores goals, accomplishments, notes, and reports in `~/.work-diary/diary.db` (override with `WORK_DIARY_DB_PATH`). It makes no AI calls; Claude Code runs the collection and report prompts in `diary/prompts/` via `diary/scripts/run.sh`. Runtime/package manager is **Bun**.

## Commands (run from `diary/`)

- `bun test` — tests (temp in-memory DBs)
- `bun run typecheck`
- `bun run start` — MCP server over stdio
- `bun run import-legacy [path]` — one-time import from the old Tauri app DB
- `./scripts/run.sh daily|weekly [date]` — headless collection/report run
- `bun run src/cli.ts goals|today|yesterday|week|coverage [days]|list <start> <end>` — entry viewer; also `add <title> [--goal id] [--detail t] [--date d]` for manual entries. Launcher: `~/.local/bin/diary`
- `bun run src/digest.ts` — previous-day digest (also wired as a SessionStart hook in `~/.claude/settings.json`)

## Notes

- Collection depends on external connectors (`gh`, `ado_workitems` MCP, `confluence` MCP). A missing connector can look like a quiet day; `run.sh` runs a preflight and `diary/README.md` documents failure modes. New sources need an entry in `run.sh`'s `--allowedTools`.
- Accomplishments and notes upsert on `(source, source_ref)`; always pass a stable `source_ref` so reruns don't duplicate.
- Design docs live in `docs/superpowers/{plans,specs}/`.
