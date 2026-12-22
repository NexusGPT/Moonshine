#!/usr/bin/env node
/* found-store D4: the backfill. Usage: DATABASE_URL=postgres://… node server/app/found/backfill.mjs [--dry-run]
   Reads the five sources of the design from app_state, in this order:
     1 pages   every "@server/people-run.<run>.p<k>" page document (vendor and user from the run document "@server/people-run.<run>")
     2 runfull every "@server/people-run.<run>.f.<person>" document (a full profile and its email and phone parts, read for that run)
     3 store   every "@server/people-full.<id>" document (the pay-once store: renidly)
     4 found   every record of "x.found" and "x.found.<k>" (a person added to a need; only its `person` is read, never gender or birth year)
     5 pdlraw  every "x.people-raw.<id>" document (only its `people`; its `priv` part, raw records with gender and birth data, is never read)
   and writes ONLY the two tables of the found store (store.mjs savePage and saveFull), in ONE transaction that also makes them when absent
   (schema.mjs applyFoundSchema, the same statements as ensureFoundSchema). A rest document ("<run>.rest": people read
   past the run's max, never shown) is counted and skipped. Prints counts only: documents and rows read per source, people inserted and
   updated, source rows added, rows skipped by reason code. Never a name, a key of a person or a value.
   --dry-run: the same work inside a transaction that is rolled back: nothing is kept. A second run changes nothing (the store's writes are
   idempotent and carry the documents' own times). A dry run on a database without the tables leaves no table. The host must be 127.0.0.1 or localhost
   unless APP_BACKFILL_ALLOW_REMOTE=1. Exit codes: 0 done, 1 refused or failed (rolled back), 2 bad usage. */

/** @import { Queryable, Rows } from "../db/database.mjs" */
/** @import { Json, FoundRecord, Part } from "./store.mjs" */
/** What the app_state documents read here hold: each source has some of these fields (a run's document, a page's, a full profile's).
    @typedef {{ [k: string]: Json | undefined, people?: FoundRecord[], person?: FoundRecord, email?: Part, phone?: Part, readAt?: string,
      vendor?: string, userId?: string | number | null, startedAt?: string, docs?: { k: number, n?: number }[] }} Doc */
/** The x.found document: a record per id, of which only `person` and `at` are read.
    @typedef {{ [id: string]: { person?: FoundRecord, at?: string } | null | undefined }} FoundDoc */
/** An app_state row: its document and when it was written. @typedef {{ value: Doc | null, updated_at: string | Date }} StateRow */
import pg from "pg";
import { fileURLToPath } from "node:url";
import { savePage, saveFull, RUN_ID } from "./store.mjs";
import { applyFoundSchema } from "./schema.mjs";
import { handleOfValue, VENDOR } from "./identity.mjs";
import { checkTarget, MigrationError } from "../migrations/runner.mjs";
import { faultOf } from "../db/database.mjs";

const RUN_PREFIX = "@server/people-run.";
const STORE_PREFIX = "@server/people-full.";
const CHUNK = 500;
/** @param {Doc | null | undefined} run */
const vendorOfRun = run => (run && run.vendor === "renidly" ? "renidly" : "pdl");
/** F8 c: the vendor a page person's own record names (its `vendor`, else its `source`); null when it names none: then no id is filed under
    any vendor, the person is kept by its handle only, and a person with no handle either is skipped and counted ("no-vendor"). */
/** @param {FoundRecord | null | undefined} p */
const vendorOfPerson = p => {
  for (const v of [p && p.vendor, p && p.source]) if (typeof v === "string" && VENDOR.test(v)) return v;
  return null;
};
/** @param {FoundRecord | null | undefined} p */
const handleOfPerson = p => handleOfValue(p && p.handle) ?? handleOfValue(p && p.linkedin) ?? null;
/** @param {(string | number | Date | null | undefined)[]} xs */
const timeOf = (...xs) => {
  for (const x of xs) {
    if (!x) continue;
    const d = new Date(x);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  return null;
};
/** @param {Doc | null | undefined} d */
const partsOf = d => ({
  ...(d && d.email && d.email.at ? { email: d.email } : {}),
  ...(d && d.phone && d.phone.at ? { phone: d.phone } : {})
});

export const SOURCES = ["pages", "runfull", "store", "found", "pdlraw"];

/** The backfill on an open client (pg.Client: one connection, so the transaction holds every statement). -> the counts. */
export async function backfill(/** @type {Queryable} */ db, { dryRun = false } = {}) {
  /** @type {{ read: { [source: string]: { documents: number, rows: number } }, inserted: number, updated: number, sources: number,
      skipped: { [code: string]: number } }} */
  const c = {
    read: Object.fromEntries(SOURCES.map(s => [s, { documents: 0, rows: 0 }])),
    inserted: 0,
    updated: 0,
    sources: 0,
    skipped: {}
  };
  const skip = (/** @type {string} */ code, n = 1) => {
    if (n > 0) c.skipped[code] = (c.skipped[code] || 0) + n;
  };
  const add = (
    /** @type {{ inserted?: number, updated?: number, sources?: number, skipped?: { [code: string]: number } }} */ r
  ) => {
    c.inserted += r.inserted || 0;
    c.updated += r.updated || 0;
    c.sources += r.sources || 0;
    for (const [k, n] of Object.entries(r.skipped || {})) skip(k, n);
  };
  const get = async (/** @type {string} */ key) => {
    /** @type {Rows<StateRow>} */
    const answer = await db.query("select value, updated_at from app_state where key = $1", [key]);
    return answer.rows[0] || null;
  };
  const getFound = async (/** @type {string} */ key) => {
    /** @type {Rows<{ value: FoundDoc | null, updated_at: string | Date }>} */
    const answer = await db.query("select value, updated_at from app_state where key = $1", [key]);
    return answer.rows[0] || null;
  };
  const page = async (
    /** @type {{ runId: string, vendor: string | null, userId: string | number | null, searchKey: string | null, at: string | null, sighting?: string }} */ args,
    /** @type {FoundRecord[]} */ people,
    /** @type {(number | null)[]} */ places
  ) => {
    for (let i = 0; i < people.length; i += CHUNK)
      add(
        await savePage(db, {
          ...args,
          schemaReady: true,
          inTransaction: true,
          people: people.slice(i, i + CHUNK),
          places: places.slice(i, i + CHUNK)
        })
      );
  };

  await db.query("begin");
  try {
    await applyFoundSchema(db); /* inside the transaction: a dry run keeps no table either */
    /** @type {Rows<{ key: string }>} */
    const keyRows = await db.query(
      `select key from app_state where left(key, ${RUN_PREFIX.length}) = $1 or left(key, ${STORE_PREFIX.length}) = $2
      or key = 'x.found' or key ~ '^x\\.found\\.[0-9]+$' or key ~ '^x\\.people-raw\\.' order by key`,
      [RUN_PREFIX, STORE_PREFIX]
    );
    const keys = keyRows.rows.map(r => r.key);
    const runs = new Map(),
      pages = [],
      fulls = [],
      stores = [],
      founds = [],
      raws = [];
    for (const k of keys) {
      let m;
      if (k.startsWith(STORE_PREFIX)) stores.push(k);
      else if ((m = /^@server\/people-run\.([a-z0-9-]+)\.p(\d+)$/.exec(k)))
        pages.push({ key: k, run: m[1], k: Number(m[2]) });
      else if ((m = /^@server\/people-run\.([a-z0-9-]+)\.f\.(.+)$/.exec(k)))
        fulls.push({ key: k, run: m[1], pid: m[2] });
      else if (/^@server\/people-run\.[a-z0-9-]+\.rest$/.test(k)) {
        const d = await get(k);
        skip("rest-not-taken", d && d.value && Array.isArray(d.value.people) ? d.value.people.length : 0);
      } else if (k === "x.found" || k.startsWith("x.found.")) founds.push(k);
      else if (k.startsWith("x.people-raw.")) raws.push(k);
    }
    const runOf = async (/** @type {string} */ id) => {
      if (!runs.has(id)) {
        const d = await get(RUN_PREFIX + id);
        runs.set(id, d && d.value && typeof d.value === "object" ? d.value : null);
      }
      return runs.get(id);
    };

    /* 1 pages, by run and page number */
    pages.sort((a, b) => (a.run === b.run ? a.k - b.k : a.run < b.run ? -1 : 1));
    for (const pgd of pages) {
      const d = await get(pgd.key),
        run = await runOf(pgd.run);
      const people = d && d.value && Array.isArray(d.value.people) ? d.value.people : null;
      c.read.pages.documents += 1;
      if (!people) {
        skip("page-without-people");
        continue;
      }
      c.read.pages.rows += people.length;
      if (!run) {
        skip("page-without-run", people.length);
        continue;
      }
      let at0 = 0;
      for (const x of Array.isArray(run.docs) ? run.docs : []) {
        if (x.k === pgd.k) break;
        at0 += Number(x.n) || 0;
      }
      await page(
        {
          runId: pgd.run,
          vendor: vendorOfRun(run),
          userId: run.userId ?? null,
          searchKey: null,
          at: timeOf(run.startedAt, d.updated_at)
        },
        people,
        people.map((_, i) => at0 + i)
      );
    }
    /* 2 the run's full-profile documents */
    for (const f of fulls) {
      const d = await get(f.key),
        run = await runOf(f.run);
      c.read.runfull.documents += 1;
      c.read.runfull.rows += 1;
      const v = d && d.value && typeof d.value === "object" ? d.value : null;
      if (!v) {
        skip("empty-document");
        continue;
      }
      const rec = v.person && typeof v.person === "object" ? v.person : null;
      const r = await saveFull(db, {
        vendor: vendorOfRun(run),
        personId: f.pid,
        handle: rec && rec.handle,
        record: rec,
        schemaReady: true,
        inTransaction: true,
        parts: partsOf(v),
        at: timeOf(d.updated_at)
      });
      if (r.skipped) skip(r.skipped);
      else {
        c.inserted += r.inserted;
        c.updated += r.updated;
      }
    }
    /* 3 the pay-once store (renidly) */
    for (const k of stores) {
      const d = await get(k);
      c.read.store.documents += 1;
      c.read.store.rows += 1;
      const v = d && d.value && typeof d.value === "object" ? d.value : null;
      if (!v) {
        skip("empty-document");
        continue;
      }
      const rec = v.person && typeof v.person === "object" ? v.person : null;
      const r = await saveFull(db, {
        vendor: "renidly",
        personId: k.slice(STORE_PREFIX.length),
        handle: rec && rec.handle,
        record: rec,
        schemaReady: true,
        inTransaction: true,
        parts: partsOf(v),
        at: timeOf(v.readAt, d.updated_at)
      });
      if (r.skipped) skip(r.skipped);
      else {
        c.inserted += r.inserted;
        c.updated += r.updated;
      }
    }
    /* 4 x.found records: { "<id>": { person, search, at, by, gender?, birthYear? } }; only `person` and `at` are read */
    for (const k of founds) {
      const d = await getFound(k);
      c.read.found.documents += 1;
      const v = d && d.value && typeof d.value === "object" && !Array.isArray(d.value) ? d.value : {};
      /** @type {Map<string, { runId: string, vendor: string | null, at: string | null, people: FoundRecord[] }>} */
      const groups = new Map();
      for (const [id, r] of Object.entries(v)) {
        c.read.found.rows += 1;
        if (!r || typeof r !== "object" || !r.person || typeof r.person !== "object") {
          skip("found-without-person");
          continue;
        }
        /** @type {FoundRecord} */
        const p = {
          ...r.person,
          id: String(id).replace(/^pdl-/, "")
        }; /* the page's own id is "pdl-" + the vendor's id, whatever the vendor */
        const runId = typeof p.runId === "string" && RUN_ID.test(p.runId) ? p.runId : k;
        const vendor = vendorOfPerson(p),
          gk = `${runId} ${vendor} ${timeOf(r.at, d.updated_at)}`;
        if (!vendor && !handleOfPerson(p)) {
          skip("no-vendor");
          continue;
        }
        const group = groups.get(gk) ?? { runId, vendor, at: timeOf(r.at, d.updated_at), people: [] };
        groups.set(gk, group);
        group.people.push(p);
      }
      /* F8 d: a need add is not a second sighting: a source row only for a person that has none */
      for (const g of groups.values())
        await page(
          { runId: g.runId, vendor: g.vendor, userId: null, searchKey: null, at: g.at, sighting: "if-none" },
          g.people,
          g.people.map(() => null)
        );
    }
    /* 5 x.pdlraw documents: { people, priv, wd }; only `people` is read */
    for (const k of raws) {
      const d = await get(k);
      c.read.pdlraw.documents += 1;
      const people = d && d.value && Array.isArray(d.value.people) ? d.value.people : null;
      if (!people) {
        skip("pdlraw-without-people");
        continue;
      }
      c.read.pdlraw.rows += people.length;
      if (!RUN_ID.test(k)) {
        skip("pdlraw-key-shape", people.length);
        continue;
      }
      const byVendor = new Map();
      /* G4: an x.pdlraw document is the old People Data Labs path: its kind names the vendor, so a person with no vendor field is pdl's */
      people.forEach((p0, i) => {
        /** @type {FoundRecord} */
        const p =
          p0 && typeof p0 === "object" && typeof p0.id === "string" ? { ...p0, id: p0.id.replace(/^pdl-/, "") } : p0;
        const v = vendorOfPerson(p) ?? "pdl";
        if (!byVendor.has(v)) byVendor.set(v, { people: [], places: [] });
        byVendor.get(v).people.push(p);
        byVendor.get(v).places.push(i);
      });
      for (const [vendor, g] of byVendor)
        await page({ runId: k, vendor, userId: null, searchKey: null, at: timeOf(d.updated_at) }, g.people, g.places);
    }
    await db.query(dryRun ? "rollback" : "commit");
  } catch (e) {
    await db.query("rollback");
    throw e;
  }
  return c;
}

/** The printed lines: counts only. */
export function linesOf(/** @type {Awaited<ReturnType<typeof backfill>>} */ c, /** @type {boolean} */ dryRun) {
  const out = [dryRun ? "dry run: nothing is kept" : "backfill: kept"];
  for (const s of SOURCES) out.push(`read ${s}: documents ${c.read[s].documents}, rows ${c.read[s].rows}`);
  out.push(`people inserted ${c.inserted}, people updated ${c.updated}, source rows ${c.sources}`);
  const sk = Object.entries(c.skipped).sort();
  out.push(
    `skipped ${sk.reduce((n, [, x]) => n + x, 0)}${sk.length ? ": " + sk.map(([k, n]) => `${k} ${n}`).join(", ") : ""}`
  );
  return out;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.some(a => a !== "--dry-run")) {
    console.error("usage: node server/app/found/backfill.mjs [--dry-run]");
    process.exit(2);
  }
  const dryRun = args.includes("--dry-run");
  try {
    checkTarget(process.env.DATABASE_URL, { allowRemote: process.env.APP_BACKFILL_ALLOW_REMOTE === "1" });
  } catch (e) {
    console.error(String(faultOf(e).message).replace(/APP_MIGRATE_ALLOW_REMOTE/g, "APP_BACKFILL_ALLOW_REMOTE"));
    process.exit(e instanceof MigrationError ? e.exitCode : 2);
  }
  const db = new pg.Client({
    connectionString: process.env.DATABASE_URL,
    application_name: "app-found-backfill",
    connectionTimeoutMillis: 5000
  });
  try {
    await db.connect();
    const t0 = Date.now();
    const c = await backfill(db, { dryRun });
    for (const l of linesOf(c, dryRun)) console.log(l);
    console.log(`took ${Date.now() - t0} ms`);
  } catch (e) {
    const f = faultOf(e);
    if ("refused" in f && f.refused) console.error(f.message);
    else
      console.error(
        `failed, rolled back: code=${(typeof f.code === "string" && /^[A-Za-z0-9_-]{1,32}$/.test(f.code) && f.code) || f.name || "error"}`
      );
    process.exitCode = 1;
  } finally {
    try {
      await db.end();
    } catch {
      /* closed */
    }
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
