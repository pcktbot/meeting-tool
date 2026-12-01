import type { Database } from "bun:sqlite";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { homedir } from "os";
import { defaultDbPath, openDb } from "./db.ts";
import { listAccomplishments } from "./store.ts";

export function previousEntryDate(db: Database, today: string): string | null {
  const row = db
    .query("SELECT MAX(date) AS d FROM accomplishments WHERE date < ? AND source NOT LIKE 'legacy_%'")
    .get(today) as { d: string | null };
  return row.d;
}

export function buildDigest(db: Database, today: string): string | null {
  const date = previousEntryDate(db, today);
  if (!date) return null;
  const goals = new Map(
    (db.query("SELECT id, title FROM goals").all() as { id: number; title: string }[]).map((g) => [g.id, g.title]),
  );
  const items = listAccomplishments(db, { start: date, end: date });
  const lines = [`Work diary, last entries (${date}):`];
  for (const a of items) {
    const g = a.goal_ids.map((id) => goals.get(id)?.replace(/ \(priority \d\)$/, "")).filter(Boolean);
    lines.push(`- [${a.source}] ${a.title}${g.length ? ` (${g.join("; ")})` : ""}`);
  }
  return lines.join("\n");
}

export function shouldShow(markerPath: string, today: string): boolean {
  try {
    return !existsSync(markerPath) || readFileSync(markerPath, "utf8").trim() !== today;
  } catch {
    return true;
  }
}

if (import.meta.main) {
  const today = new Date().toLocaleDateString("en-CA");
  const once = process.argv.includes("--once-per-day");
  const asHook = process.argv.includes("--hook");
  const marker = join(dirname(defaultDbPath()), ".last-digest");

  if (once && !shouldShow(marker, today)) process.exit(0);
  if (!existsSync(defaultDbPath())) process.exit(0);

  const digest = buildDigest(openDb(), today);
  if (!digest) process.exit(0);

  if (once) {
    mkdirSync(dirname(marker), { recursive: true });
    writeFileSync(marker, today);
  }
  console.log(
    asHook
      ? JSON.stringify({
          systemMessage: digest,
          hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: digest },
        })
      : digest,
  );
}
