import type { Database } from "bun:sqlite";

export type Goal = { id: number; year: number; title: string; description: string; status: string };
export type Accomplishment = {
  id: number;
  date: string;
  source: string;
  source_ref: string | null;
  title: string;
  detail: string;
  goal_ids: number[];
};

const now = () => Date.now();

export function setGoals(
  db: Database,
  year: number,
  goals: { title: string; description?: string }[],
): Goal[] {
  const tx = db.transaction(() => {
    for (const g of goals) {
      const existing = db
        .query("SELECT id FROM goals WHERE year = ? AND title = ?")
        .get(year, g.title) as { id: number } | null;
      if (existing) {
        db.query("UPDATE goals SET description = ? WHERE id = ?").run(g.description ?? "", existing.id);
      } else {
        db.query("INSERT INTO goals (year, title, description, created_at) VALUES (?, ?, ?, ?)").run(
          year,
          g.title,
          g.description ?? "",
          now(),
        );
      }
    }
  });
  tx();
  return getGoals(db, { year });
}

export function getGoals(db: Database, opts: { year?: number; status?: string } = {}): Goal[] {
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (opts.year !== undefined) {
    where.push("year = ?");
    params.push(opts.year);
  }
  if (opts.status) {
    where.push("status = ?");
    params.push(opts.status);
  }
  const sql = `SELECT id, year, title, description, status FROM goals ${
    where.length ? "WHERE " + where.join(" AND ") : ""
  } ORDER BY year, id`;
  return db.query(sql).all(...params) as Goal[];
}

export function updateGoalStatus(db: Database, id: number, status: "active" | "done" | "dropped"): void {
  db.query("UPDATE goals SET status = ? WHERE id = ?").run(status, id);
}

export function recordAccomplishment(
  db: Database,
  input: {
    date: string;
    source: string;
    source_ref?: string;
    title: string;
    detail?: string;
    goal_ids?: number[];
  },
): { id: number; created: boolean } {
  let id: number;
  let created = true;
  const tx = db.transaction(() => {
    const existing = input.source_ref
      ? (db
          .query("SELECT id FROM accomplishments WHERE source = ? AND source_ref = ?")
          .get(input.source, input.source_ref) as { id: number } | null)
      : null;
    if (existing) {
      created = false;
      id = existing.id;
      db.query("UPDATE accomplishments SET date = ?, title = ?, detail = ? WHERE id = ?").run(
        input.date,
        input.title,
        input.detail ?? "",
        id,
      );
    } else {
      const res = db
        .query(
          "INSERT INTO accomplishments (date, source, source_ref, title, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        )
        .run(input.date, input.source, input.source_ref ?? null, input.title, input.detail ?? "", now());
      id = Number(res.lastInsertRowid);
    }
    if (input.goal_ids?.length) linkGoals(db, id, input.goal_ids);
  });
  tx();
  return { id: id!, created };
}

export function linkGoals(db: Database, accomplishmentId: number, goalIds: number[], rationale = ""): void {
  const stmt = db.query(
    `INSERT INTO accomplishment_goals (accomplishment_id, goal_id, rationale) VALUES (?, ?, ?)
     ON CONFLICT(accomplishment_id, goal_id) DO UPDATE SET rationale = excluded.rationale`,
  );
  for (const gid of goalIds) stmt.run(accomplishmentId, gid, rationale);
}

export function listAccomplishments(
  db: Database,
  opts: { start: string; end: string; goal_id?: number; source?: string },
): Accomplishment[] {
  const where = ["a.date >= ?", "a.date <= ?"];
  const params: (string | number)[] = [opts.start, opts.end];
  if (opts.source) {
    where.push("a.source = ?");
    params.push(opts.source);
  }
  if (opts.goal_id !== undefined) {
    where.push("EXISTS (SELECT 1 FROM accomplishment_goals ag WHERE ag.accomplishment_id = a.id AND ag.goal_id = ?)");
    params.push(opts.goal_id);
  }
  const rows = db
    .query(
      `SELECT a.id, a.date, a.source, a.source_ref, a.title, a.detail,
              (SELECT group_concat(goal_id) FROM accomplishment_goals WHERE accomplishment_id = a.id) AS goals
       FROM accomplishments a WHERE ${where.join(" AND ")} ORDER BY a.date, a.id`,
    )
    .all(...params) as (Omit<Accomplishment, "goal_ids"> & { goals: string | null })[];
  return rows.map(({ goals, ...r }) => ({
    ...r,
    goal_ids: goals ? goals.split(",").map(Number) : [],
  }));
}

export function goalCoverage(
  db: Database,
  opts: { start: string; end: string; year?: number },
): { goal_id: number; title: string; count: number }[] {
  const year = opts.year ?? Number(opts.start.slice(0, 4));
  return db
    .query(
      `SELECT g.id AS goal_id, g.title,
              COUNT(a.id) AS count
       FROM goals g
       LEFT JOIN accomplishment_goals ag ON ag.goal_id = g.id
       LEFT JOIN accomplishments a ON a.id = ag.accomplishment_id AND a.date >= ? AND a.date <= ?
       WHERE g.year = ? AND g.status = 'active'
       GROUP BY g.id ORDER BY count ASC, g.id`,
    )
    .all(opts.start, opts.end, year) as { goal_id: number; title: string; count: number }[];
}

export function saveReport(
  db: Database,
  input: { kind: string; period_start: string; period_end: string; body_markdown: string },
): number {
  const res = db
    .query("INSERT INTO reports (kind, period_start, period_end, body_markdown, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(input.kind, input.period_start, input.period_end, input.body_markdown, now());
  return Number(res.lastInsertRowid);
}

export function listReports(db: Database, opts: { kind?: string; limit?: number } = {}) {
  const params: (string | number)[] = [];
  let sql = "SELECT id, kind, period_start, period_end, created_at FROM reports";
  if (opts.kind) {
    sql += " WHERE kind = ?";
    params.push(opts.kind);
  }
  sql += " ORDER BY period_start DESC, id DESC LIMIT ?";
  params.push(opts.limit ?? 20);
  return db.query(sql).all(...params);
}

export function getReport(db: Database, id: number) {
  return db.query("SELECT * FROM reports WHERE id = ?").get(id);
}

export function recordNote(
  db: Database,
  input: { date: string; title: string; body: string; source: string; source_ref?: string },
): { id: number; created: boolean } {
  const existing = input.source_ref
    ? (db
        .query("SELECT id FROM notes WHERE source = ? AND source_ref = ?")
        .get(input.source, input.source_ref) as { id: number } | null)
    : null;
  if (existing) {
    db.query("UPDATE notes SET date = ?, title = ?, body = ? WHERE id = ?").run(
      input.date,
      input.title,
      input.body,
      existing.id,
    );
    return { id: existing.id, created: false };
  }
  const res = db
    .query("INSERT INTO notes (date, title, body, source, source_ref, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run(input.date, input.title, input.body, input.source, input.source_ref ?? null, now());
  return { id: Number(res.lastInsertRowid), created: true };
}

export function searchNotes(db: Database, opts: { query: string; limit?: number }) {
  const like = `%${opts.query.replace(/[%_\\]/g, "\\$&")}%`;
  return db
    .query(
      `SELECT id, date, title, source, substr(body, 1, 300) AS snippet FROM notes
       WHERE title LIKE ? ESCAPE '\\' OR body LIKE ? ESCAPE '\\'
       ORDER BY date DESC LIMIT ?`,
    )
    .all(like, like, opts.limit ?? 20);
}

export function getNote(db: Database, id: number) {
  return db.query("SELECT * FROM notes WHERE id = ?").get(id);
}
