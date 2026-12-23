/* The SQL errors of a run, counted by table.
   With MOONSHINE_SQL_LOG=1 (app-server.ts sets it) the app logs one line per statement: "[sql] req=<id> n=<n> ms=<ms> <outcome> <statement text>",
   where the outcome is "ok" or "error:<code>" (server/app/db/sql-log.ts). This reads those lines
   from the server log and groups the failed ones by the table the statement names. */

const LINE = /^\[sql\] req=(\S+) n=(\d+) ms=([\d.]+) (\S+) (.*)$/;
const QUOTED = /[«"“]\s*([A-Za-z_][\w.]*)\s*[»"”]/;
const TABLE_AFTER = [
  /\binsert\s+into\s+("?)([a-z_][a-z0-9_.]*)\1/i,
  /\bupdate\s+("?)([a-z_][a-z0-9_.]*)\1\s+set\b/i,
  /\bdelete\s+from\s+("?)([a-z_][a-z0-9_.]*)\1/i,
  /\bfrom\s+("?)([a-z_][a-z0-9_.]*)\1/i,
  /\bcreate\s+table\s+(?:if\s+not\s+exists\s+)?("?)([a-z_][a-z0-9_.]*)\1/i
];

/** The table a statement names, or "(none named)" (a statement text is cut at 200 characters in the log). */
export function tableOf(text) {
  for (const re of TABLE_AFTER) {
    const m = re.exec(text);
    if (m) return m[2].toLowerCase();
  }
  return "(none named)";
}

/** @param logText the server's whole log */
export function summarizeSqlErrors(logText: string): {
  statements: number;
  errors: number;
  byTable: Record<string, { count: number; codes: Record<string, number>; first: string }>;
} {
  const out = { statements: 0, errors: 0, byTable: {} };
  let pending: { outcome: string; text: string } | null = null; // the last failed statement, until its "[db]" line (the database's own message) comes
  const settle = dbLine => {
    if (!pending) return;
    let table = tableOf(pending.text);
    // The statement text is cut at 200 characters in the log: when it names no table, the database's own
    // message does for a missing table (code 42P01): 'relation "x" does not exist', in the server's language.
    if (table === "(none named)" && dbLine && pending.outcome === "error:42P01") {
      const q = QUOTED.exec(dbLine);
      if (q) table = q[1].toLowerCase();
    }
    const entry = (out.byTable[table] ??= { count: 0, codes: {}, first: pending.text });
    entry.count += 1;
    entry.codes[pending.outcome] = (entry.codes[pending.outcome] ?? 0) + 1;
    pending = null;
  };
  for (const raw of String(logText).split("\n")) {
    const line = raw.trimEnd();
    const m = LINE.exec(line);
    if (m) {
      settle(null);
      out.statements += 1;
      if (m[4] === "ok") continue;
      out.errors += 1;
      pending = { outcome: m[4], text: m[5] };
    } else if (pending && line.startsWith("[db] ")) {
      settle(line);
    }
  }
  settle(null);
  return out;
}

/** The lines the runner prints for a summary. */
export function sqlErrorLines(summary: ReturnType<typeof summarizeSqlErrors>) {
  if (!summary.errors) return [`sql: ${summary.statements} statements, 0 errors`];
  const lines = [`sql: ${summary.statements} statements, ${summary.errors} errors, by table:`];
  for (const [table, e] of Object.entries(summary.byTable).sort((a, b) => b[1].count - a[1].count)) {
    lines.push(
      `  ${table}: ${e.count} (${Object.entries(e.codes)
        .map(([c, n]) => `${c} x${n}`)
        .join(", ")})`
    );
  }
  return lines;
}
