/* The hourly check of every person's own accounts: each connected own account of each person's own document of the
   Connections screen (x.connections, one row per person: "own/<user id>/x.connections", routes/v3/state.mjs PERSONAL) is tested through its connector's own connect.test(), and the result is written where the screen reads
   it (public/app/ui/screen-connections.js, view, banner, heat):

     accounts.<id>.state "down", .reason, .downAt   an account whose test failed (the screen draws it "stopped",
                                                    its banner, its red card and Repair)
     log: { at, id, kind, name, ev: "check", ok }   one line per account checked, newest first
     log: { at, id, kind, name, ev: "stop", reason } when a connected account stops

   The own accounts are the screen's: "li" through the messaging connector, "pd" through the people search. An account
   not connected ("off"), paused, or already stopped ("down") is not tested: a stopped account is connected again by
   Repair, never by the timer. The document is written only on the version read (docs.mjs). A test that throws or
   does not end within TEST_MS counts as a failed test. */

import { readDoc, updateDoc } from "./docs.mjs";
import { OWN } from "../routes/v3/state.mjs";
/** @import { ConnectionsDoc, Stored } from "./stored-docs.ts" */
/** A connector as its test is asked. @typedef {{ connect?: { test?: (input: {}) => Promise<{ state: string, reason?: string | null }> } }} Tested */
/** The loaded connectors, by kind. @typedef {{ [kind: string]: { name?: string | null, connector?: Tested | null } | undefined }} TestedMap */
import { ensureState } from "../crm-copy/schema.mjs";
import { faultOf } from "../db/database.mjs";

export const KEY = "x.connections";
/** The key of one person's own row. @typedef {`own/${string}/x.connections`} OwnKey */
/* the own rows of every person, in the normal documents (a test scope's rows start with "@") */
const OWN_ROWS = `select key from app_state where left(key, ${OWN.length}) = '${OWN}' and right(key, ${KEY.length + 1}) = '/${KEY}' order by key`;
/* the screen's own accounts (screen-connections.js OWN), id -> connector kind */
export const OWN_ACCOUNTS = Object.freeze({ li: "messaging", pd: "people-search" });
const CONNECTED = new Set(["ok", "fresh", "fixed"]);
const LOG_KEEP = 400;
const TEST_MS = 15000;
const FALLBACK = "the hourly check could not reach the account";

/* the stored document is { v, d } (the page's store); an older one is the document itself */
const inner =
  /** @overload @param {Stored<ConnectionsDoc> | undefined} value @returns {ConnectionsDoc | undefined} */ /** @param {{ d?: unknown } | undefined} value @returns {unknown} */ value =>
    value && typeof value === "object" && value.d && typeof value.d === "object" ? value.d : value;

/** One test of a connector: { ok, reason? }. @param {Tested | null | undefined} connector */
export async function testAccount(connector) {
  const test = connector?.connect?.test;
  if (typeof test !== "function") return { ok: false, reason: "the connector has no test" };
  let timer;
  try {
    const r = await Promise.race([
      Promise.resolve(test.call(connector?.connect, {})),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("the test did not end")), TEST_MS);
      })
    ]);
    if (r && r.state === "connected") return { ok: true };
    return { ok: false, reason: String(r?.reason || FALLBACK).split("\n")[0] };
  } catch (e) {
    return { ok: false, reason: String(faultOf(e).message || FALLBACK).split("\n")[0] };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * @param {{ db: import("../db/database.mjs").Queryable, connectors?: TestedMap | null, now?: Date }} o
 * @returns {Promise<{ ok: boolean, note: string }>}
 */
export async function runConnectionsCheck({ db, connectors, now = new Date() }) {
  await ensureState(db);
  /** @type {import("../db/database.mjs").Rows<{ key: OwnKey }>} */
  const { rows } = await db.query(OWN_ROWS);
  let checked = 0,
    people = 0;
  const stopped = [];
  for (const { key } of rows) {
    const r = await checkOne({ db, key, connectors, now });
    if (!r.checked) continue;
    people++;
    checked += r.checked;
    stopped.push(...r.stopped);
  }
  if (!checked) return { ok: true, note: rows.length ? "no connected account to check" : "no accounts to check" };
  return {
    ok: true,
    note:
      `${checked} account${checked === 1 ? "" : "s"} of ${people} ${people === 1 ? "person" : "people"} checked` +
      (stopped.length ? `; stopped: ${stopped.length}` : "")
  };
}

/* one person's own document: { checked, stopped: [id] } */
/** @param {{ db: import("../db/database.mjs").Queryable, key: OwnKey, connectors?: TestedMap | null, now: Date }} given */
async function checkOne({ db, key, connectors, now }) {
  const cur = await readDoc(db, key);
  const D = inner(cur?.value);
  if (!D || !D.accounts || typeof D.accounts !== "object") return { checked: 0, stopped: [] };
  const { accounts } = D;
  const due = Object.entries(OWN_ACCOUNTS).filter(([id]) => {
    const a = accounts[id];
    return a && CONNECTED.has(a.state) && !a.paused;
  });
  if (!due.length) return { checked: 0, stopped: [] };
  const at = now.toISOString();
  /** @type {{ id: string, kind: string, name: string | null, ok: boolean, reason?: string }[]} */
  const results = [];
  for (const [id, kind] of due) {
    const entry = connectors?.[kind];
    const out = entry?.connector
      ? await testAccount(entry.connector)
      : { ok: false, reason: `no ${kind} connector is loaded` };
    results.push({ id, kind, name: entry?.name ?? null, ...out });
  }
  await updateDoc(db, key, value => {
    const d = inner(value);
    if (!d || !d.accounts) return null;
    d.log = Array.isArray(d.log) ? d.log : [];
    for (const r of results) {
      const a = d.accounts[r.id];
      if (!a || !CONNECTED.has(a.state) || a.paused) continue; /* changed by a person since the read */
      d.log.unshift({ at, id: r.id, kind: r.kind, name: r.name, ev: "check", ok: r.ok });
      if (r.ok) continue;
      Object.assign(a, { state: "down", reason: r.reason, downAt: at });
      d.log.unshift({ at, id: r.id, kind: r.kind, name: r.name, ev: "stop", reason: r.reason });
    }
    d.log.length = Math.min(d.log.length, LOG_KEEP);
    return value;
  });
  return { checked: results.length, stopped: results.filter(r => !r.ok).map(r => r.id) };
}
