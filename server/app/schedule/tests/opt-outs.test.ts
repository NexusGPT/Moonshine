/* The opt-outs job (opt-outs.ts) on an in-memory stand-in of its rows and an invented connector: no database, no outside service.
   The said-no statement and the places that record a "no" run on a database in opt-outs-db.test.ts. Invented data only.
   Run: node --test server/app/schedule/tests/opt-outs.test.ts */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Rows } from "../../db/database.ts";
import { runOptOuts, PER_TICK } from "../opt-outs.ts";

const NOW = new Date("2026-12-21T10:00:00Z");
const KEY = "@server/opt-outs";
const at = h => `https://www.linkedin.com/in/${h}`;
const later = hours => new Date(NOW.getTime() + hours * 3600e3);

export type Messaging = import("../../../connectors/contracts/messaging.ts").MessagingConnector;
/**
 * app_state and the said-no rows (`people`: the persons' addresses; `crm`: the CRM's, when its copy is there). A whole row written, or
 * one entry of its `entries` written on its own (jsonb_set), as the statements say.
 */
function rows({
  people = [],
  crm = [],
  crmTable = true
}: {
  people?: string[];
  crm?: string[];
  crmTable?: boolean;
} = {}) {
  const said: string[] = [];
  const t = { state: new Map(), asked: said };
  const entries = () => t.state.get(KEY)?.entries ?? (t.state.get(KEY) ? (t.state.get(KEY).entries = {}) : null);
  async function answer(sql: string, p: unknown[]): Promise<{ rows?: object[]; rowCount?: number }> {
    const s = sql.replace(/\s+/g, " ").trim();
    t.asked.push(s);
    if (s.startsWith("create table if not exists app_state")) return { rows: [] };
    if (s.startsWith("select value, updated_at"))
      return { rows: t.state.has(p[0]) ? [{ value: structuredClone(t.state.get(p[0])), at: "x" }] : [] };
    if (s.startsWith("select value from app_state where key = $1"))
      return { rows: t.state.has(p[0]) ? [{ value: structuredClone(t.state.get(p[0])) }] : [] };
    if (s.startsWith("insert into app_state") && /do nothing/.test(s)) {
      if (!t.state.has(p[0])) t.state.set(p[0], { entries: {} });
      return { rowCount: 1 };
    }
    if (s.startsWith("insert into app_state")) {
      t.state.set(p[0], JSON.parse(String(p[1])));
      return { rowCount: 1 };
    }
    if (s.startsWith("update app_state set value = jsonb_set")) {
      const e = entries();
      if (!e) return { rowCount: 0 };
      if (/not coalesce/.test(s) && Object.hasOwn(e, String(p[1]))) return { rowCount: 0 };
      e[String(p[1])] = JSON.parse(String(p[2]));
      return { rowCount: 1 };
    }
    if (s.startsWith("select to_regclass")) return { rows: [{ crm: crmTable }] };
    if (s.startsWith("select p.profile_url as url"))
      return { rows: [...people, ...(/crm_person/.test(s) ? crm : [])].map(url => ({ url })) };
    throw new Error(`a statement the stand-in does not know: ${s.slice(0, 60)}`);
  }
  /* answers as plain JSON, as a real client gives them */
  const query = async <R>(text: string, params: unknown[] = []): Promise<Rows<R>> =>
    JSON.parse(JSON.stringify(await answer(text, params)));
  return { ...t, query, t };
}
/**
 * A messaging connector whose optOut() answers by the person asked: `fail` (a function of the person) throws its error; its key test
 * answers `keyState`.
 */
const connector = (
  fail: (person: string) => Error | null = () => null,
  keyState: "connected" | "failed" = "connected"
) => {
  const asked: string[] = [];
  const later: { listOf?: () => Promise<{ id: string }> } = {};
  return {
    ...later,
    asked,
    connect: {
      test: (async () =>
        keyState === "connected"
          ? { state: "connected" }
          : { state: "failed", reason: "invented: the key was refused" }) satisfies Messaging["connect"]["test"]
    },
    optOut: async ({ person }: { person: string }) => {
      asked.push(person);
      const e = fail(person);
      if (e) throw e;
      return { id: `opt_${asked.length}` };
    }
  };
};
const err = code => Object.assign(new Error(`invented ${code}`), { name: "ConnectorError", code });

test("a messaging connector with no do-not-contact list: nothing to do, no statement", async () => {
  const out = await runOptOuts({
    db: {
      query: () => {
        throw new Error("asked");
      }
    },
    messaging: {},
    now: NOW
  });
  assert.deepEqual(out, { ok: true, note: "the messaging connector keeps no do-not-contact list" });
});

test("each person said no reaches the team's own list once, by their LinkedIn address; the next tick asks nothing again", async () => {
  const db = rows({
    people: [
      at("Ines-Vandaal-Invented"),
      "https://linkedin.com/in/bram-nowadays-invented/",
      at("ines-vandaal-invented")
    ],
    crm: [at("cora-crm-invented")]
  });
  const c = connector();
  const out = await runOptOuts({ db, messaging: c, crm: { mode: "real" }, now: NOW });
  assert.deepEqual(
    c.asked.sort(),
    [at("bram-nowadays-invented"), at("cora-crm-invented"), at("ines-vandaal-invented")],
    "one ask a person, the same handle once"
  );
  assert.match(out.note, /^3 people added to your team's do-not-contact list/);
  await runOptOuts({ db, messaging: c, crm: { mode: "real" }, now: later(1) });
  assert.equal(c.asked.length, 3, "a person on the list is never asked again");
});

test("the CRM's mark counts only with a real CRM: in sample mode its rows are not read", async () => {
  const db = rows({ people: [], crm: [at("cora-crm-invented")] }),
    c = connector();
  await runOptOuts({ db, messaging: c, crm: { mode: "sample" }, now: NOW });
  assert.deepEqual(c.asked, []);
  assert.ok(!db.asked.some(s => /crm_person/.test(s)));
});

test("the service unreachable: the tick stops, the person stays to send, and the next tick asks again", async () => {
  const db = rows({ people: [at("a-invented"), at("b-invented")] });
  let down = true;
  const c = connector(() => (down ? err("unavailable") : null));
  const out = await runOptOuts({ db, messaging: c, now: NOW });
  assert.equal(c.asked.length, 1, "stopped at the first outage");
  assert.match(out.note, /^0 people added .*2 wait for the next tick/);
  down = false;
  await runOptOuts({ db, messaging: c, now: later(0.1) });
  assert.deepEqual([...new Set(c.asked)].sort(), [at("a-invented"), at("b-invented")]);
  assert.equal(c.asked.filter(x => x === at("b-invented")).length, 1);
});

test("an address the service keeps refusing never holds up the others; it is asked again later, then parked with its reason after 3 refusals", async () => {
  const db = rows({ people: [at("a-invented"), at("b-invented"), at("c-invented")] });
  const c = connector(p => (p === at("a-invented") ? err("refused") : null));
  const out = await runOptOuts({ db, messaging: c, now: NOW });
  assert.deepEqual(
    c.asked.sort(),
    [at("a-invented"), at("b-invented"), at("c-invented")],
    "a refusal of one person stops nobody else"
  );
  assert.match(out.note, /^2 people added/);
  c.asked.length = 0;
  await runOptOuts({ db, messaging: c, now: later(0.1) });
  assert.deepEqual(c.asked, [], "the refused one waits for its own next try; the two sent are never asked again");
  for (const h of [2, 8]) await runOptOuts({ db, messaging: c, now: later(h) });
  assert.equal(c.asked.length, 2, "asked again once each wait passed");
  const out2 = await runOptOuts({ db, messaging: c, now: later(100) });
  assert.equal(c.asked.length, 2, "parked: never asked again");
  assert.match(out2.note, /1 parked: the messaging service refused their address 3 times/);
});

test("a key the service refuses stops the tick before anyone is asked: no person's refusals are counted for it", async () => {
  const db = rows({ people: [at("a-invented"), at("b-invented")] }),
    c = connector(() => null, "failed");
  const out = await runOptOuts({ db, messaging: c, now: NOW });
  assert.deepEqual(c.asked, []);
  assert.match(out.note, /2 wait for the next tick \(the messaging connection's key was refused or is missing\)/);
  const ok = connector();
  await runOptOuts({ db, messaging: ok, now: later(0.1) });
  assert.equal(ok.asked.length, 2, "once the key works, both go");
});

test("at most PER_TICK asks a tick; the rest at the next one", async () => {
  const db = rows({ people: Array.from({ length: PER_TICK + 3 }, (_, i) => at(`person-${i}-invented`)) }),
    c = connector();
  const out = await runOptOuts({ db, messaging: c, now: NOW });
  assert.equal(c.asked.length, PER_TICK);
  assert.match(out.note, /3 wait for the next tick/);
  await runOptOuts({ db, messaging: c, now: later(0.1) });
  assert.equal(c.asked.length, PER_TICK + 3);
});

test("the list a person went to is the key's: switching keys (test to live) sends each person again to the new key's list, once; a parked one stays parked", async () => {
  const db = rows({ people: [at("a-invented"), at("b-invented")] });
  let list = "aaaaaaaaaaaa";
  const c = connector(p => (p === at("b-invented") ? err("refused") : null));
  c.listOf = async () => ({ id: list });
  for (const h of [0, 2, 8]) await runOptOuts({ db, messaging: c, now: later(h) });
  assert.deepEqual(c.asked.filter(x => x === at("a-invented")).length, 1, "sent once under the first key");
  c.asked.length = 0;
  await runOptOuts({ db, messaging: c, now: later(10) });
  assert.deepEqual(c.asked, [], "the same key: not sent again");
  list = "bbbbbbbbbbbb";
  await runOptOuts({ db, messaging: c, now: later(11) });
  assert.deepEqual(c.asked, [at("a-invented")], "a new key: sent again to its list; the parked one stays parked");
  await runOptOuts({ db, messaging: c, now: later(12) });
  assert.deepEqual(c.asked, [at("a-invented")], "and only once");
});

test("a person sent again to a new key's list and refused there waits for their own next try, as any refusal does", async () => {
  const db = rows({ people: [at("a-invented")] });
  let list = "aaaaaaaaaaaa",
    refuse = false;
  const c = connector(() => (refuse ? err("refused") : null));
  c.listOf = async () => ({ id: list });
  await runOptOuts({ db, messaging: c, now: NOW });
  list = "bbbbbbbbbbbb";
  refuse = true;
  await runOptOuts({ db, messaging: c, now: later(1) });
  await runOptOuts({ db, messaging: c, now: later(1.5) });
  assert.equal(c.asked.length, 2, "refused under the new key at 1 h: not asked again before its wait passes");
  refuse = false;
  await runOptOuts({ db, messaging: c, now: later(2.5) });
  assert.equal(c.asked.length, 3, "asked again once its wait passed");
});

test("the key changes between two sends of one tick: each entry keeps the list its own send went to, as the connector answers it", async () => {
  const db = rows({ people: [at("a-invented"), at("b-invented")] });
  let used = "aaaaaaaaaaaa";
  const c = connector();
  c.listOf = async () => ({ id: "aaaaaaaaaaaa" });
  const send = c.optOut;
  c.optOut = async input => {
    const r = await send(input);
    const out = { ...r, list: used };
    used = "bbbbbbbbbbbb";
    return out;
  };
  await runOptOuts({ db, messaging: c, now: NOW });
  const E = db.state.get(KEY).entries;
  assert.deepEqual(
    [E["a-invented"].list, E["b-invented"].list],
    ["aaaaaaaaaaaa", "bbbbbbbbbbbb"],
    "the list of the key each send used"
  );
  c.asked.length = 0;
  c.listOf = async () => ({ id: "bbbbbbbbbbbb" });
  await runOptOuts({ db, messaging: c, now: later(1) });
  assert.deepEqual(c.asked, [at("a-invented")], "only the one that went to the old list is sent again");
});
