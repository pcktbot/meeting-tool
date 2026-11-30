import { openDb } from "./db.ts";
import { getGoals, goalCoverage, listAccomplishments } from "./store.ts";

const iso = (d: Date) => d.toLocaleDateString("en-CA");
const daysAgo = (n: number) => iso(new Date(Date.now() - n * 86_400_000));

const USAGE = `usage: diary <command>
  goals              active goals with ids
  today              today's entries
  yesterday          yesterday's entries
  week               last 7 days of entries
  coverage [days]    entries per goal (default 30 days)
  list <start> <end> entries in a date range (YYYY-MM-DD)`;

function printEntries(start: string, end: string) {
  const db = openDb();
  const titles = new Map(getGoals(db).map((g) => [g.id, g.title.replace(/ \(priority \d\)$/, "")]));
  const rows = listAccomplishments(db, { start, end });
  if (!rows.length) return console.log(`No entries for ${start}${start === end ? "" : ` to ${end}`}.`);
  let current = "";
  for (const a of rows) {
    if (a.date !== current) {
      current = a.date;
      console.log(`\n${a.date}`);
    }
    const g = a.goal_ids.map((id) => titles.get(id)).filter(Boolean).join("; ");
    console.log(`  #${a.id} [${a.source}] ${a.title}${g ? `  → ${g}` : ""}`);
  }
}

const [cmd, a, b] = process.argv.slice(2);
const db = openDb();

switch (cmd) {
  case "goals":
    for (const g of getGoals(db, { status: "active" })) console.log(`${g.id}. ${g.title}\n   ${g.description}`);
    break;
  case "today":
    printEntries(iso(new Date()), iso(new Date()));
    break;
  case "yesterday":
    printEntries(daysAgo(1), daysAgo(1));
    break;
  case "week":
    printEntries(daysAgo(6), iso(new Date()));
    break;
  case "coverage": {
    const days = Number(a ?? 30);
    for (const c of goalCoverage(db, { start: daysAgo(days), end: iso(new Date()) }))
      console.log(`${String(c.count).padStart(3)}  ${c.title}`);
    break;
  }
  case "list":
    if (!a || !b) console.log(USAGE);
    else printEntries(a, b);
    break;
  default:
    console.log(USAGE);
}
