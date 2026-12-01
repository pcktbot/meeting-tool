import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Database } from "bun:sqlite";
import { z } from "zod";
import * as store from "./store.ts";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");

const json = (value: unknown) => ({
  content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }],
});

export function createServer(db: Database): McpServer {
  const server = new McpServer({ name: "work-diary", version: "0.1.0" });

  server.tool(
    "set_goals",
    "Create or update goals for a year (matched by title).",
    {
      year: z.number().int(),
      goals: z.array(z.object({ title: z.string(), description: z.string().optional() })),
    },
    async ({ year, goals }) => json(store.setGoals(db, year, goals)),
  );

  server.tool(
    "get_goals",
    "List goals, optionally filtered by year and status.",
    { year: z.number().int().optional(), status: z.enum(["active", "done", "dropped"]).optional() },
    async (opts) => json(store.getGoals(db, opts)),
  );

  server.tool(
    "update_goal_status",
    "Mark a goal active, done, or dropped.",
    { goal_id: z.number().int(), status: z.enum(["active", "done", "dropped"]) },
    async ({ goal_id, status }) => {
      store.updateGoalStatus(db, goal_id, status);
      return json({ ok: true });
    },
  );

  server.tool(
    "record_accomplishment",
    "Record an accomplishment. Idempotent on (source, source_ref): re-recording updates the existing entry.",
    {
      date,
      source: z.string().describe("e.g. github_pr, commit, ado, confluence, manual"),
      source_ref: z.string().optional().describe("Stable id or URL for the source item"),
      title: z.string(),
      detail: z.string().optional(),
      goal_ids: z.array(z.number().int()).optional(),
    },
    async (input) => json(store.recordAccomplishment(db, input)),
  );

  server.tool(
    "link_accomplishment_goals",
    "Link an existing accomplishment to goals.",
    {
      accomplishment_id: z.number().int(),
      goal_ids: z.array(z.number().int()),
      rationale: z.string().optional(),
    },
    async ({ accomplishment_id, goal_ids, rationale }) => {
      store.linkGoals(db, accomplishment_id, goal_ids, rationale);
      return json({ ok: true });
    },
  );

  server.tool(
    "list_accomplishments",
    "List accomplishments in a date range, optionally filtered by goal or source.",
    {
      start: date,
      end: date,
      goal_id: z.number().int().optional(),
      source: z.string().optional(),
    },
    async (opts) => json(store.listAccomplishments(db, opts)),
  );

  server.tool(
    "goal_coverage",
    "Accomplishment counts per active goal for a date range, fewest first, so gaps surface.",
    { start: date, end: date, year: z.number().int().optional() },
    async (opts) => json(store.goalCoverage(db, opts)),
  );

  server.tool(
    "save_report",
    "Save a generated report (daily, weekly, monthly, quarterly).",
    {
      kind: z.string(),
      period_start: date,
      period_end: date,
      body_markdown: z.string(),
    },
    async (input) => json({ id: store.saveReport(db, input) }),
  );

  server.tool(
    "list_reports",
    "List saved reports, newest period first.",
    { kind: z.string().optional(), limit: z.number().int().optional() },
    async (opts) => json(store.listReports(db, opts)),
  );

  server.tool("get_report", "Fetch a saved report by id.", { id: z.number().int() }, async ({ id }) =>
    json(store.getReport(db, id)),
  );

  server.tool(
    "record_note",
    "Store a free-form note (meeting notes, imported legacy entries). Idempotent on (source, source_ref).",
    {
      date,
      title: z.string(),
      body: z.string(),
      source: z.string(),
      source_ref: z.string().optional(),
    },
    async (input) => json(store.recordNote(db, input)),
  );

  server.tool(
    "search_notes",
    "Substring search across note titles and bodies.",
    { query: z.string(), limit: z.number().int().optional() },
    async (opts) => json(store.searchNotes(db, opts)),
  );

  server.tool("get_note", "Fetch a note by id.", { id: z.number().int() }, async ({ id }) =>
    json(store.getNote(db, id)),
  );

  return server;
}
