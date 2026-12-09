/* The hourly check of a person's own accounts: each connected own account of the Connections screen's document
   x.connections is tested through its connector's own connect.test(), and the result is written where the screen reads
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

export const KEY = "x.connections";
/* the screen's own accounts (screen-connections.js OWN), id -> connector kind */
export const OWN_ACCOUNTS = Object.freeze({ li: "messaging", pd: "people-search" });
const CONNECTED = new Set(["ok", "fresh", "fixed"]);
const LOG_KEEP = 400;
const TEST_MS = 15000;
const FALLBACK = "the hourly check could not reach the account";

/* the stored document is { v, d } (the page's store); an older one is the document itself */
const inner = (value) => (value && typeof value === "object" && value.d && typeof value.d === "object" ? value.d : value);

/** One test of a connector: { ok, reason? }. */
export async function testAccount(connector) {
  const test = connector?.connect?.test;
  if (typeof test !== "function") return { ok: false, reason: "the connector has no test" };
  let timer;
  try {
    const r = await Promise.race([
      Promise.resolve(test.call(connector.connect, {})),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("the test did not end")), TEST_MS); }),
    ]);
    if (r && r.state === "connected") return { ok: true };
    return { ok: false, reason: String(r?.reason || FALLBACK).split("\n")[0] };
  } catch (e) {
    return { ok: false, reason: String(e?.message || FALLBACK).split("\n")[0] };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * @param {{ db: object, connectors: object, now?: Date }} o
 * @returns {Promise<{ ok: boolean, note: string }>}
 */
export async function runConnectionsCheck({ db, connectors, now = new Date() }) {
  const cur = await readDoc(db, KEY);
  const D = inner(cur?.value);
  if (!D || !D.accounts || typeof D.accounts !== "object") return { ok: true, note: "no accounts to check" };
  const due = Object.entries(OWN_ACCOUNTS).filter(([id]) => {
    const a = D.accounts[id];
    return a && CONNECTED.has(a.state) && !a.paused;
  });
  if (!due.length) return { ok: true, note: "no connected account to check" };
  const at = now.toISOString();
  const results = [];
  for (const [id, kind] of due) {
    const entry = connectors?.[kind];
    const out = entry?.connector ? await testAccount(entry.connector) : { ok: false, reason: `no ${kind} connector is loaded` };
    results.push({ id, kind, name: entry?.name ?? null, ...out });
  }
  await updateDoc(db, KEY, (value) => {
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
  const stopped = results.filter((r) => !r.ok).map((r) => r.id);
  return { ok: true, note: `${results.length} account${results.length === 1 ? "" : "s"} checked` + (stopped.length ? `; stopped: ${stopped.join(", ")}` : "") };
}
