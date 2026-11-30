import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { readFileSync } from "fs";
import { openDb } from "../src/db.ts";
import { importLegacy, toPlainText } from "../src/import-legacy.ts";
import * as store from "../src/store.ts";

const doc = JSON.stringify({
  type: "doc",
  content: [
    { type: "bulletList", content: [
      { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Fixed auth bug" }] }] },
      { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Reviewed PRs" }] }] },
    ] },
  ],
});

test("toPlainText flattens tiptap lists", () => {
  expect(toPlainText(doc, "tiptap")).toBe("Fixed auth bug\nReviewed PRs");
  expect(toPlainText("hello ", "plain")).toBe("hello");
});

test("importLegacy maps entries, summaries, meetings and is re-runnable", () => {
  const legacy = new Database(":memory:");
  legacy.exec(readFileSync(new URL("../../src/db/schema.sql", import.meta.url), "utf8"));
  legacy.query("INSERT INTO contribution_entries (id, content, content_format, entry_date, created_at, updated_at) VALUES ('e1', ?, 'tiptap', '2026-05-01', 1, 1)").run(doc);
  legacy.query("INSERT INTO contribution_summaries (id, content, date_from, date_to, created_at, updated_at) VALUES ('s1', 'sum', '2026-05-01', '2026-05-07', 1, 1)").run();
  legacy.query("INSERT INTO meetings (id, title, created_at, updated_at) VALUES ('m1', 'Standup', 1780000000000, 1780000000000)").run();
  legacy.query("INSERT INTO audio_files (id, meeting_id, file_path, format, created_at) VALUES ('a1', 'm1', 'x', 'wav', 1)").run();
  legacy.query("INSERT INTO transcriptions (id, meeting_id, audio_file_id, content, model_used, created_at) VALUES ('t1', 'm1', 'a1', 'we talked', 'w', 1)").run();

  const target = openDb(":memory:");
  expect(importLegacy(legacy, target)).toEqual({ entries: 1, summaries: 1, meetings: 1 });
  importLegacy(legacy, target);

  expect(store.listAccomplishments(target, { start: "2026-05-01", end: "2026-05-01" })).toHaveLength(1);
  expect(store.listReports(target, { kind: "legacy_summary" })).toHaveLength(1);
  expect(store.searchNotes(target, { query: "we talked" })).toHaveLength(1);
});
