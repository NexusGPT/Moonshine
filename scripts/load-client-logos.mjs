/* Loads the clients' logo pictures into the app: one row per client in app_state, written through saveClientLogo
   (server/app/logos/client-logos.mjs), so every check of that function holds here too.

     DATABASE_URL=<postgres address> node scripts/load-client-logos.mjs <folder> <results.jsonl> [--dry]

   <results.jsonl>: one JSON object a line, { id, via, ext }: id = crm_company.crm_id, via "page" | "site" | "renidly" (a picture was found;
   "renidly" = read from the people-search connector's company record), ext the picture file's ending. A line whose via is "none" found no
   picture: it writes the client's "none" mark (saveNoneMark of server/app/logos/logo-find.mjs, reason "earlier-search", day `today`), so the
   automatic lookup after an import does not ask that client again for NONE_DAYS days; it is counted `none` (a removed or unknown client:
   `refused.no-client`). A line whose via is anything else is counted as `skipped`. The picture is <folder>/<id>.<ext>
   (id digits only, ext letters only: no other file can be named). Its type is the ext ("jpeg" is taken as jpg). `at` is today (UTC).
   --dry: every check, the client's one included, and no write (no table is made either).
   A second run gives the same rows: a picture already kept the same is left as it is (counted `same`).
   What it prints: counts only (one line), never a name, an id, a path or bytes. Exit 0 when it ran (refusals included), 1 when the database
   failed, 2 on a wrong command line. */

import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
/** @import { Queryable } from "../server/app/db/database.mjs" */
import pg from "pg";
import { saveClientLogo, REASONS } from "../server/app/logos/client-logos.mjs";
import { ensureState } from "../server/app/crm-copy/schema.mjs";
import { saveNoneMark } from "../server/app/logos/logo-find.mjs";

const LOG = "[load-client-logos]";
const ID = /^[0-9]{1,18}$/;
const EXT = /^[a-z]{2,5}$/;
const FOUND = new Set(["page", "site", "renidly"]);

/**
 * The counts of a run, in the order they are printed.
 * @returns {{ [counter: string]: number }}
 */
const emptyCounts = () => ({
  lines: 0,
  skipped: 0,
  none: 0,
  "bad-line": 0,
  "no-file": 0,
  kept: 0,
  same: 0,
  ...Object.fromEntries(REASONS.map(r => [`refused.${r}`, 0]))
});
/** The one line printed: counts only. */
/** @param {{ [counter: string]: number }} counts */
export const countsLine = (counts, /** @type {boolean} */ dry) =>
  `${LOG}${dry ? " dry=1" : ""} ${Object.entries(counts)
    .map(([k, v]) => `${k}=${v}`)
    .join(" ")}`;

/**
 * Runs the loading over `results` (the text of the jsonl file) and `folder`; `db` answers query(text, params) -> { rows }.
 * Returns the counts (emptyCounts). `today` is "YYYY-MM-DD".
 * @param {{ db: Queryable, folder: string, results: string, dry?: boolean, today?: string }} run
 */
export async function loadClientLogos({
  db,
  folder,
  results,
  dry = false,
  today = new Date().toISOString().slice(0, 10)
}) {
  const counts = emptyCounts();
  if (!dry) await ensureState(db);
  for (const raw of String(results).split("\n")) {
    if (!raw.trim()) continue;
    counts.lines++;
    let line;
    try {
      line = JSON.parse(raw);
    } catch {
      counts["bad-line"]++;
      continue;
    }
    if (!line || typeof line !== "object" || Array.isArray(line)) {
      counts["bad-line"]++;
      continue;
    }
    const id = typeof line.id === "number" && Number.isSafeInteger(line.id) && line.id >= 0 ? String(line.id) : line.id;
    if (line.via === "none") {
      if (typeof id !== "string" || !ID.test(id)) {
        counts["bad-line"]++;
        continue;
      }
      const m = await saveNoneMark(db, id, "earlier-search", today, { dry });
      if (m.ok) counts.none++;
      else counts[`refused.${m.reason === "no-client" ? "no-client" : "bad-id"}`]++;
      continue;
    }
    if (!FOUND.has(line.via)) {
      counts.skipped++;
      continue;
    }
    const ext = typeof line.ext === "string" ? line.ext.toLowerCase() : null;
    if (typeof id !== "string" || !ID.test(id) || !ext || !EXT.test(ext)) {
      counts["bad-line"]++;
      continue;
    }
    let bytes;
    try {
      bytes = await fs.readFile(path.join(folder, `${id}.${ext}`));
    } catch {
      counts["no-file"]++;
      continue;
    }
    const r = await saveClientLogo(
      db,
      id,
      { type: ext === "jpeg" ? "jpg" : ext, bytes, via: line.via, at: today },
      { dry }
    );
    if (!r.ok) counts[`refused.${r.reason}`]++;
    else if (r.changed === false) counts.same++;
    else counts.kept++;
  }
  return counts;
}

/** A database object over one pg pool: the same query(text, params) -> { rows } as the app's, and no statement log line. */
function poolDb(/** @type {string} */ connectionString) {
  const pool = new pg.Pool({ connectionString, max: 2, application_name: "load-client-logos" });
  return {
    query: async (/** @type {string} */ text, /** @type {unknown[]} */ params = []) => {
      const { rows, rowCount } = await pool.query(text, params);
      return { rows, rowCount: rowCount ?? 0 };
    },
    close: () => pool.end()
  };
}

async function main(/** @type {string[]} */ argv) {
  const args = argv.filter(a => a !== "--dry"),
    dry = argv.includes("--dry");
  if (args.length !== 2 || argv.some(a => a.startsWith("--") && a !== "--dry")) {
    console.error(`${LOG} usage: node scripts/load-client-logos.mjs <folder> <results.jsonl> [--dry]`);
    return 2;
  }
  if (!process.env.DATABASE_URL) {
    console.error(`${LOG} DATABASE_URL is not set`);
    return 2;
  }
  let results;
  try {
    results = await fs.readFile(args[1], "utf8");
  } catch {
    console.error(`${LOG} the results file cannot be read`);
    return 2;
  }
  const db = poolDb(process.env.DATABASE_URL);
  try {
    console.log(countsLine(await loadClientLogos({ db, folder: args[0], results, dry }), dry));
    return 0;
  } catch (e) {
    const code = typeof e === "object" && e !== null && "code" in e ? e.code : undefined;
    console.error(
      `${LOG} failed code=${/^[0-9A-Z]{5}$/.test(String(code)) ? code : "error"}`
    ); /* the code only: a message can carry a value */
    return 1;
  } finally {
    await db.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exitCode = await main(process.argv.slice(2));
