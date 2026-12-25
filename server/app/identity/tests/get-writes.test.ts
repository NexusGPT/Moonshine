/* No GET route changes anything a foreign page could gain from. A GET is outside the origin rule of gate.ts, and a page of
   another site can make a person's browser send one with the cookie. Every GET route whose route file, or a module it
   imports directly, holds a write (insert, update ... set, delete, create table, a transaction) must be written below with
   the decision taken after reading it. A new GET route in such a file fails this test until it is read and written here.
   A GET that starts a paid or outside call, a run or a sync, or changes a person's data moves to a POST (MOVED). */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, statSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { DEFAULT_ROUTE_ROOTS } from "../../router.ts";

const READ = "reads only (read by hand)";
const HOUSEKEEPING_DDL = "housekeeping: create-if-not-exists of the start's own tables; no row, no call";
export const REVIEWED = new Map([
  ["GET /api/welcome", READ],
  ["GET /api/screens/team", READ],
  ["GET /api/v3/boot", READ],
  ["GET /api/v3/boot/app", READ],
  ["GET /api/v3/connections", READ],
  ["GET /api/v3/connections/choices", READ],
  ["GET /api/v3/connections/live-sends", READ],
  // two booleans per member (network, e-mail connected), for a signed-in person; no key, no e-mail, no log; its only
  // statement that is no read makes the state table when it is absent
  ["GET /api/v3/connections/team-accounts", HOUSEKEEPING_DDL],
  ["GET /api/v3/setup", HOUSEKEEPING_DDL],
  ["GET /api/v3/copy", READ],
  ["GET /api/v3/copy/person", READ],
  ["GET /api/v3/copy/request", READ],
  ["GET /api/v3/copy/logo", READ],
  ["GET /api/v3/copy/person/files", READ],
  ["GET /api/v3/copy/person/file", READ],
  ["GET /api/v3/copy/person/cv", READ],
  ["GET /api/v3/copy/person/photo", READ],
  ["GET /api/v3/copy/team", READ],
  ["GET /api/v3/copy/logos/kept", READ],
  ["GET /api/v3/copy/client", READ],
  ["GET /api/v3/copy/client/proposals", READ],
  ["GET /api/v3/copy/client/activity", READ],
  ["GET /api/v3/crm-sync", HOUSEKEEPING_DDL],
  ["GET /api/v3/crm-sync/held", HOUSEKEEPING_DDL],
  // the file name and the figures of the last import, for who may undo it; the undo itself is a POST
  ["GET /api/v3/import/last", READ],
  ["GET /api/v3/people-search/run/:id", READ],
  ["GET /api/v3/people-search/runs/:id", READ],
  ["GET /api/v3/people-search/person/cost", READ],
  ["GET /api/v3/people-search/status", READ],
  ["GET /api/v3/people-search/usage", READ],
  ["GET /api/v3/people-search/balance", READ],
  ["GET /api/v3/person/full", READ],
  [
    "GET /api/v3/similar/run/:id",
    "housekeeping: a run left running by a stopped server is marked failed; no call, no cost"
  ],
  ["GET /api/v3/state", HOUSEKEEPING_DDL],
  ["GET /api/v3/state/:key", HOUSEKEEPING_DDL]
]);
/** Moved to a POST: a GET of these must not exist. */
export const MOVED = new Map([
  [
    "GET /api/v3/copy/person/file/text",
    "POST /api/v3/copy/person/file/text { id }: it may call the file parser service and keep its answer"
  ]
]);

const WRITE = /\binsert\s+into\b|\bupdate\s+\w+\s+set\b|\bdelete\s+from\b|\bcreate\s+table\b|\.transaction\(/i;
const files = d => {
  const o: string[] = [];
  let n: string[] = [];
  try {
    n = readdirSync(d);
  } catch {
    return o;
  }
  for (const x of n) {
    const p = path.join(d, x);
    if (statSync(p).isDirectory()) o.push(...files(p));
    else if (/\.(ts|mjs)$/.test(x) && !x.startsWith("_") && !x.endsWith(".test.ts")) o.push(p);
  }
  return o;
};
const importsOf = f =>
  [
    ...readFileSync(f, "utf8")
      .replace(/^import type [^;]*;/gm, "")
      .replace(/\/\*\*[^*]*@import[^*]*\*\//g, "")
      .matchAll(/from\s+"(\.[^"]+)"/g)
  ]
    .map(m => path.resolve(path.dirname(f), m[1]))
    .filter(p => existsSync(p));

test("every GET route in a file that writes is read and decided; no moved GET is back", async () => {
  const gets: string[] = [];
  const flagged: string[] = [];
  for (const f of DEFAULT_ROUTE_ROOTS.flatMap(files)) {
    let mod;
    try {
      mod = await import(pathToFileURL(f).href);
    } catch {
      continue;
    }
    const g = (Array.isArray(mod.routes) ? mod.routes : [])
      .filter(r => r.method === "GET" && !r.twin)
      .map(r => `GET ${r.path}`);
    gets.push(...g);
    if (g.length && [f, ...importsOf(f)].some(x => WRITE.test(readFileSync(x, "utf8")))) flagged.push(...g);
  }
  console.log(
    `GET routes: ${gets.length}; in files that write: ${flagged.length}; reviewed: ${REVIEWED.size}; moved: ${MOVED.size}`
  );
  assert.deepEqual(
    flagged.filter(k => !REVIEWED.has(k)),
    [],
    "a GET route in a file that writes, not read and decided here"
  );
  assert.deepEqual(
    gets.filter(k => MOVED.has(k)),
    [],
    "a GET that was moved to a POST is back"
  );
  assert.deepEqual(
    [...REVIEWED.keys()].filter(k => !gets.includes(k)),
    [],
    "a reviewed GET route is gone: update the list"
  );
});
