import { beforeEach, describe, expect, test } from "bun:test";
import type { Database } from "bun:sqlite";
import { openDb } from "../src/db.ts";
import * as store from "../src/store.ts";

let db: Database;
beforeEach(() => {
  db = openDb(":memory:");
});

describe("goals", () => {
  test("setGoals upserts by title", () => {
    store.setGoals(db, 2026, [{ title: "Ship X" }]);
    const goals = store.setGoals(db, 2026, [{ title: "Ship X", description: "d" }, { title: "Y" }]);
    expect(goals.map((g) => g.title)).toEqual(["Ship X", "Y"]);
    expect(goals[0]!.description).toBe("d");
  });
});

describe("accomplishments", () => {
  test("record is idempotent on source_ref and links goals", () => {
    const [g] = store.setGoals(db, 2026, [{ title: "A" }]);
    const first = store.recordAccomplishment(db, {
      date: "2026-11-02",
      source: "github_pr",
      source_ref: "pr/1",
      title: "t",
      goal_ids: [g!.id],
    });
    const second = store.recordAccomplishment(db, {
      date: "2026-11-02",
      source: "github_pr",
      source_ref: "pr/1",
      title: "t2",
    });
    expect(first.created).toBe(true);
    expect(second).toEqual({ id: first.id, created: false });
    const rows = store.listAccomplishments(db, { start: "2026-11-01", end: "2026-11-30" });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.title).toBe("t2");
    expect(rows[0]!.goal_ids).toEqual([g!.id]);
  });

  test("entries without source_ref are not deduped", () => {
    for (let i = 0; i < 2; i++) {
      store.recordAccomplishment(db, { date: "2026-11-02", source: "manual", title: "x" });
    }
    expect(store.listAccomplishments(db, { start: "2026-11-02", end: "2026-11-02" })).toHaveLength(2);
  });

  test("list filters by goal and source", () => {
    const gs = store.setGoals(db, 2026, [{ title: "A" }, { title: "B" }]);
    store.recordAccomplishment(db, { date: "2026-11-02", source: "ado", title: "a", goal_ids: [gs[0]!.id] });
    store.recordAccomplishment(db, { date: "2026-11-03", source: "commit", title: "b", goal_ids: [gs[1]!.id] });
    expect(store.listAccomplishments(db, { start: "2026-11-01", end: "2026-11-30", goal_id: gs[1]!.id })).toHaveLength(1);
    expect(store.listAccomplishments(db, { start: "2026-11-01", end: "2026-11-30", source: "ado" })).toHaveLength(1);
  });

  test("goalCoverage surfaces goals with zero entries first", () => {
    const gs = store.setGoals(db, 2026, [{ title: "A" }, { title: "B" }]);
    store.recordAccomplishment(db, { date: "2026-11-02", source: "ado", title: "a", goal_ids: [gs[0]!.id] });
    store.recordAccomplishment(db, { date: "2026-12-30", source: "ado", title: "out of range", goal_ids: [gs[1]!.id] });
    const cov = store.goalCoverage(db, { start: "2026-11-01", end: "2026-11-30" });
    expect(cov.map((c) => [c.title, c.count])).toEqual([
      ["B", 0],
      ["A", 1],
    ]);
  });
});

describe("reports and notes", () => {
  test("save and fetch report", () => {
    const id = store.saveReport(db, { kind: "weekly", period_start: "2026-11-23", period_end: "2026-11-29", body_markdown: "# hi" });
    expect((store.getReport(db, id) as { body_markdown: string }).body_markdown).toBe("# hi");
    expect(store.listReports(db, { kind: "weekly" })).toHaveLength(1);
    expect(store.listReports(db, { kind: "daily" })).toHaveLength(0);
  });

  test("notes are idempotent and searchable", () => {
    const a = store.recordNote(db, { date: "2026-11-02", title: "Sync", body: "talked about 100% coverage", source: "legacy_meeting", source_ref: "m1" });
    const b = store.recordNote(db, { date: "2026-11-02", title: "Sync", body: "updated", source: "legacy_meeting", source_ref: "m1" });
    expect(b).toEqual({ id: a.id, created: false });
    store.recordNote(db, { date: "2026-11-03", title: "Other", body: "talked about 100% coverage", source: "manual" });
    expect(store.searchNotes(db, { query: "100%" })).toHaveLength(1);
    expect(store.searchNotes(db, { query: "updated" })).toHaveLength(1);
  });
});
