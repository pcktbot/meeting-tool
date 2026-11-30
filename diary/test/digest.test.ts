import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { openDb } from "../src/db.ts";
import { buildDigest, previousEntryDate, shouldShow } from "../src/digest.ts";
import * as store from "../src/store.ts";

test("digest uses the most recent prior day with entries, ignoring legacy data", () => {
  const db = openDb(":memory:");
  const [g] = store.setGoals(db, 2026, [{ title: "AI tooling (priority 1)" }]);
  store.recordAccomplishment(db, { date: "2026-11-25", source: "github_pr", source_ref: "a", title: "old" });
  store.recordAccomplishment(db, { date: "2026-11-27", source: "github_pr", source_ref: "b", title: "Friday win", goal_ids: [g!.id] });
  store.recordAccomplishment(db, { date: "2026-11-28", source: "legacy_entry", source_ref: "c", title: "legacy" });
  store.recordAccomplishment(db, { date: "2026-11-30", source: "ado", source_ref: "d", title: "today" });

  expect(previousEntryDate(db, "2026-11-30")).toBe("2026-11-27");
  const digest = buildDigest(db, "2026-11-30")!;
  expect(digest).toContain("2026-11-27");
  expect(digest).toContain("Friday win (AI tooling)");
  expect(digest).not.toContain("legacy");
  expect(buildDigest(db, "2026-11-01")).toBeNull();
});

test("shouldShow is once per day", () => {
  const marker = join(mkdtempSync(join(tmpdir(), "digest-")), ".last-digest");
  expect(shouldShow(marker, "2026-11-30")).toBe(true);
  writeFileSync(marker, "2026-11-30");
  expect(shouldShow(marker, "2026-11-30")).toBe(false);
  expect(shouldShow(marker, "2026-12-01")).toBe(true);
});
