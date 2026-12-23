// node --test server/app/logos/logo-find.test.ts (DATABASE_URL: the local Postgres)
// The logo lookup of the core asks the company-logos connector the settings name, and nothing else. On a scratch database
// ms_scratch_core_files_logos_<pid> (made and dropped here), with the connector's own transports replaced by counting stubs:
// no network, nothing billed. Invented company names and example.com-style hosts only.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { makeScratch, captureConsole } from "../files/scratch-db.ts";
import { ensureCrmCopy, STATE_SQL } from "../crm-copy/schema.ts";
import * as LF from "./logo-find.ts";
import { makeSite } from "../../../connectors/company-logos/site/index.ts";
import createLookup from "../../../connectors/company-logos/people-search-lookup/index.ts";

{
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (/^https?:\/\/127\.0\.0\.1[:/]/.test(String(url))) return real(url, init);
    throw new Error("a test asked an outside address");
  };
}
const cap = captureConsole();
let scratch, db;
const NOW = () => new Date("2026-12-06T10:00:00Z");
const CLIENTS = [
  ["21", "Invented Brennholt", "https://brennholt-invented.com/"],
  ["22", "Invented Quorvin", "quorvin-invented.com"],
  ["23", "Invented Daxon", null]
];

before(async () => {
  scratch = await makeScratch();
  db = scratch.db;
  await ensureCrmCopy(db);
  await db.query(STATE_SQL);
  for (const [id, name, website] of CLIENTS)
    await db.query("insert into crm_company (crm_id, name, name_search, website) values ($1, $2, lower($2), $3)", [
      id,
      name,
      website
    ]);
});
after(async () => {
  cap.restore();
  if (scratch) await scratch.drop();
});

test('with the default settings the logo search goes through the free connector "site" and sends 0 requests to a paid address; the paid lookup chosen with its switch off answers its recorded replies and sends nothing', async () => {
  /* the default settings name the connector "site" */
  const named = await LF.logoConnector();
  assert.equal(named.name, "site");
  /* that connector, on a counting transport: every request it makes, and every call of the paid tool */
  const asked: string[] = [];
  const site = makeSite({
    get: async url => {
      asked.push(new URL(url).hostname);
      return { status: 404, headers: {}, body: Buffer.alloc(0) };
    },
    lookup: async () => [
      { address: "84.17.40.12", family: 4 }
    ] /* an invented public number: the reader refuses the TEST-NET ranges */
  });
  let paid = 0;
  createLookup({
    env: {},
    execute: async () => {
      paid += 1;
      return { data: {} };
    }
  }); /* built, never chosen: its tool is never called */
  const out = await LF.findClientLogos(db, { connector: site, name: named.name, now: NOW });
  assert.deepEqual([out.clients, out.asked, out.kept, out.none, out.failed, out.stopped], [3, 3, 0, 3, 0, null]);
  assert.deepEqual(
    [...new Set(asked)].sort(),
    ["brennholt-invented.com", "quorvin-invented.com"],
    "only the clients' own web sites were read"
  );
  assert.equal(paid, 0, "a call of the paid tool");
  const marks = (
    await db.query(
      "select key, value->>'why' as why from app_state where key like '@server/client-logo.none.%' order by key"
    )
  ).rows;
  assert.deepEqual(
    marks.map(m => m.why),
    ["no-picture", "no-picture", "no-picture"]
  );
  /* the paid lookup chosen, its switch off (MS_LOGOS_LOOKUP_LIVE not 1): the connector answers its recorded invented replies,
     nothing leaves this machine (the fetch above throws on any outside address), and the core keeps what it says */
  await db.query("delete from app_state");
  const lookup = createLookup({ env: {} });
  const off = await LF.findClientLogos(db, { connector: lookup, name: "people-search-lookup", now: NOW });
  assert.deepEqual([off.asked, off.kept, off.failed, off.stopped], [3, 0, 0, null]);
  const one = await lookup.find({ company: "Invented Brennholt", site: null });
  assert.match(one.via, /recorded invented replies/);
});
