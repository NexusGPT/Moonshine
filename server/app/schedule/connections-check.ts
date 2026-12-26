/* The hourly check of every person's own accounts: each connected own account of each person's own document of the
   Connections screen (x.connections, one row per person: "own/<user id>/x.connections", routes/v3/state.ts PERSONAL) is tested through its connector's own connect.test(), and the result is written where the screen reads
   it (public/app/ui/screen-connections.ts, view, heat; connector-row.ts):

     accounts.<id>.state "down", .reason, .downAt   an account whose test failed (its row says "Stopped", why, what is
                                                    on hold, and Reconnect)
     log: { at, id, kind, name, ev: "check", ok }   one line per account checked, newest first
     log: { at, id, kind, name, ev: "stop", reason } when a connected account stops

   The own accounts are the screen's: "li" through the messaging connector, "pd" through the people search. An account
   not connected ("off"), paused, or already stopped ("down") is not tested: a stopped account is connected again from
   its row (Reconnect), never by the timer. The document is written only on the version read (docs.ts). A test that throws
   counts as a failed test. One that finds the service out for a while (unavailable, rate-limited, or no end within TEST_MS)
   says nothing of the account: its state stays, nothing is logged, and the next hour tests it again. */

import { readDoc, updateDoc } from "./docs.ts";
import { OWN } from "../routes/v3/state.ts";
import type { ConnectionsDoc, Stored } from "./stored-docs.ts";
/** A connector as its test is asked. */
export type Tested = {
  connect?: {
    test?: (
      input: Record<string, never>
    ) => Promise<{ state: string; reason?: string | null; account?: string | null; code?: string }>;
  };
};
/** The loaded connectors, by kind. */
export type TestedMap = { [kind: string]: { name?: string | null; connector?: Tested | null } | undefined };
import { ensureState } from "../crm-copy/schema.ts";
import { ConnectorError } from "../../connectors/errors.ts";
import { faultOf } from "../db/database.ts";

export const KEY = "x.connections";
/** The key of one person's own row. */
export type OwnKey = `own/${string}/x.connections`;
/* the own rows of every person, in the normal documents (a test scope's rows start with "@") */
const OWN_ROWS = `select key from app_state where left(key, ${OWN.length}) = '${OWN}' and right(key, ${KEY.length + 1}) = '/${KEY}' order by key`;
/* the screen's own accounts (screen-connections.ts OWN), id -> connector kind */
export const OWN_ACCOUNTS = Object.freeze({ li: "messaging", pd: "people-search" });
const CONNECTED = new Set(["ok", "fresh", "fixed"]);
const LOG_KEEP = 400;
const TEST_MS = 15000;
const FALLBACK = "the hourly check could not reach the account";

/* the stored document is { v, d } (the page's store); an older one is the document itself */
function inner(value: Stored<ConnectionsDoc> | undefined): ConnectionsDoc | undefined;
function inner(value: unknown): unknown {
  return value && typeof value === "object" && "d" in value && value.d && typeof value.d === "object" ? value.d : value;
}

/* the service is out for a while, as the Connect window counts it (usecases/connections/connector-keys.ts) */
const passes = (code: unknown) => code === "unavailable" || code === "rate-limited";

/** One test of a connector: { ok, reason?, passing? }; passing: it says nothing of the account. */
export async function testAccount(connector: Tested | null | undefined) {
  const test = connector?.connect?.test;
  if (typeof test !== "function") return { ok: false, reason: "the connector has no test" };
  let timer;
  try {
    const r = await Promise.race([
      Promise.resolve(test.call(connector?.connect, {})),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new ConnectorError("unavailable", "the test did not end")), TEST_MS);
      })
    ]);
    /* null: the service answers, and nobody is signed in there */
    if (r?.state === "connected" && r.account === null) return { ok: false, reason: "no account is signed in" };
    if (r && r.state === "connected") return { ok: true };
    return { ok: false, reason: String(r?.reason || FALLBACK).split("\n")[0], passing: passes(r?.code) };
  } catch (e) {
    const { code, message } = faultOf(e);
    return { ok: false, reason: String(message || FALLBACK).split("\n")[0], passing: passes(code) };
  } finally {
    clearTimeout(timer);
  }
}

export async function runConnectionsCheck({
  db,
  connectors,
  now = new Date()
}: {
  db: import("../db/database.ts").Queryable;
  connectors?: TestedMap | null;
  now?: Date;
}): Promise<{ ok: boolean; note: string }> {
  await ensureState(db);
  const { rows }: import("../db/database.ts").Rows<{ key: OwnKey }> = await db.query(OWN_ROWS);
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
async function checkOne({
  db,
  key,
  connectors,
  now
}: {
  db: import("../db/database.ts").Queryable;
  key: OwnKey;
  connectors?: TestedMap | null;
  now: Date;
}) {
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
  const results: { id: string; kind: string; name: string | null; ok: boolean; reason?: string; passing?: boolean }[] =
    [];
  for (const [id, kind] of due) {
    const entry = connectors?.[kind];
    const out = entry?.connector
      ? await testAccount(entry.connector)
      : { ok: false, reason: `no ${kind} connector is loaded` };
    results.push({ id, kind, name: entry?.name ?? null, ...out });
  }
  const told = results.filter(r => !r.passing);
  if (!told.length) return { checked: results.length, stopped: [] };
  await updateDoc(db, key, value => {
    const d = inner(value);
    if (!d || !d.accounts) return null;
    d.log = Array.isArray(d.log) ? d.log : [];
    for (const r of told) {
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
  return { checked: results.length, stopped: told.filter(r => !r.ok).map(r => r.id) };
}
