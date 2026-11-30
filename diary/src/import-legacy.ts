import { Database } from "bun:sqlite";
import { existsSync } from "fs";
import { homedir } from "os";
import { join } from "path";
import { openDb } from "./db.ts";
import * as store from "./store.ts";

type TiptapNode = { type?: string; text?: string; content?: TiptapNode[] };

const BLOCK_TYPES = new Set(["paragraph", "heading", "codeBlock"]);

function nodeText(node: TiptapNode): string {
  if (node.text) return node.text;
  const inner = (node.content ?? []).map(nodeText);
  if (node.type && BLOCK_TYPES.has(node.type)) return inner.join("") + "\n";
  return inner.join("");
}

export function toPlainText(content: string, format: string): string {
  if (format === "plain") return content.trim();
  try {
    const doc = JSON.parse(content) as TiptapNode;
    if (doc && doc.type === "doc") {
      return nodeText(doc)
        .replace(/\n{3,}/g, "\n\n")
        .trim();
    }
  } catch {}
  return content.trim();
}

const isoDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);

function firstLine(text: string, max = 120): string {
  const line = text.split("\n").find((l) => l.trim()) ?? "Untitled";
  return line.length > max ? line.slice(0, max - 1) + "…" : line;
}

export function importLegacy(legacy: Database, target: Database) {
  const counts = { entries: 0, summaries: 0, meetings: 0 };

  const entries = legacy
    .query("SELECT id, content, content_format, entry_date FROM contribution_entries")
    .all() as { id: string; content: string; content_format: string; entry_date: string }[];
  for (const e of entries) {
    const text = toPlainText(e.content, e.content_format);
    if (!text) continue;
    store.recordAccomplishment(target, {
      date: e.entry_date,
      source: "legacy_entry",
      source_ref: e.id,
      title: firstLine(text),
      detail: text,
    });
    counts.entries++;
  }

  const summaries = legacy
    .query("SELECT id, content, date_from, date_to FROM contribution_summaries")
    .all() as { id: string; content: string; date_from: string; date_to: string }[];
  for (const s of summaries) {
    const exists = target
      .query("SELECT 1 FROM reports WHERE kind = 'legacy_summary' AND period_start = ? AND period_end = ? AND body_markdown = ?")
      .get(s.date_from, s.date_to, toPlainText(s.content, "tiptap"));
    if (exists) continue;
    store.saveReport(target, {
      kind: "legacy_summary",
      period_start: s.date_from,
      period_end: s.date_to,
      body_markdown: toPlainText(s.content, "tiptap"),
    });
    counts.summaries++;
  }

  const meetings = legacy.query("SELECT id, title, created_at FROM meetings").all() as {
    id: string;
    title: string;
    created_at: number;
  }[];
  for (const m of meetings) {
    const summary = legacy
      .query("SELECT content, content_format FROM summaries WHERE meeting_id = ? ORDER BY created_at DESC LIMIT 1")
      .get(m.id) as { content: string; content_format: string } | null;
    const transcript = legacy
      .query("SELECT content, content_format FROM transcriptions WHERE meeting_id = ? ORDER BY created_at DESC LIMIT 1")
      .get(m.id) as { content: string; content_format: string } | null;
    const parts: string[] = [];
    if (summary) parts.push("## Summary\n" + toPlainText(summary.content, summary.content_format));
    if (transcript) parts.push("## Transcript\n" + toPlainText(transcript.content, transcript.content_format));
    if (!parts.length) continue;
    store.recordNote(target, {
      date: isoDate(m.created_at),
      title: m.title,
      body: parts.join("\n\n"),
      source: "legacy_meeting",
      source_ref: m.id,
    });
    counts.meetings++;
  }

  return counts;
}

if (import.meta.main) {
  const legacyPath =
    process.argv[2] ??
    join(homedir(), "Library", "Application Support", "com.meeting-tool.app", "meeting-tool.db");
  if (!existsSync(legacyPath)) {
    console.error(`Legacy DB not found at ${legacyPath}`);
    process.exit(1);
  }
  const legacy = new Database(legacyPath, { readonly: true });
  const target = openDb();
  console.log(importLegacy(legacy, target));
}
