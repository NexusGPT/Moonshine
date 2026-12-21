/* The opt-outs job (opt-outs.mjs) on an in-memory stand-in of its rows and an invented connector: no database, no outside service.
   The said-no statement itself runs on a database in opt-outs-db.test.mjs. Invented data only.
   Run: node --test server/app/schedule/tests/opt-outs.test.mjs */

import { test } from "node:test";
import assert from "node:assert/strict";
import { runOptOuts, LEDGER_KEY, PER_TICK } from "../opt-outs.mjs";

const NOW = new Date("2026-12-21T10:00:00Z");
const at = (h) => `https://www.linkedin.com/in/${h}`;

/** app_state and the said-no rows (`people`: the persons' addresses; `crm`: the CRM's, when its copy is there). */
function rows({ people = [], crm = [], crmTable = true } = {}) {
  const t = { state: new Map(), asked: [] };
  const query = async (sql, p = []) => {
    const s = sql.replace(/\s+/g, " ").trim();
    t.asked.push(s);
    if (s.startsWith("create table if not exists app_state")) return { rows: [] };
    if (s.startsWith("select value, updated_at")) return { rows: t.state.has(p[0]) ? [{ value: t.state.get(p[0]), at: "x" }] : [] };
    if (s.startsWith("insert into app_state")) { t.state.set(p[0], JSON.parse(p[1])); return { rowCount: 1 }; }
    if (s.startsWith("select to_regclass")) return { rows: [{ crm: crmTable }] };
    if (s.startsWith("select p.profile_url as url")) return { rows: [...people, ...(/crm_person/.test(s) ? crm : [])].map((url) => ({ url })) };
    throw new Error(`a statement the stand-in does not know: ${s.slice(0, 60)}`);
  };
  return { ...t, query, t };
}
/** A messaging connector whose optOut() answers by the person asked: `fail` (a function of the person) throws its error. */
const connector = (fail = () => null) => {
  const asked = [];
  return { asked, optOut: async ({ person }) => { asked.push(person); const e = fail(person); if (e) throw e; return { id: `opt_${asked.length}` }; } };
};
const err = (code) => Object.assign(new Error(`invented ${code}`), { name: "ConnectorError", code });

test("a messaging connector with no do-not-contact list: nothing to do, no statement", async () => {
  const out = await runOptOuts({ db: { query: () => { throw new Error("asked"); } }, messaging: { send: async () => ({}) }, now: NOW });
  assert.deepEqual(out, { ok: true, note: "the messaging connector keeps no do-not-contact list" });
});

test("each person said no reaches the team's own list once, by their LinkedIn address; the next tick asks nothing again", async () => {
  const db = rows({ people: [at("Ines-Vandaal-Invented"), "https://linkedin.com/in/bram-nowadays-invented/", at("ines-vandaal-invented")], crm: [at("cora-crm-invented")] });
  const c = connector();
  const out = await runOptOuts({ db, messaging: c, crm: { mode: "real" }, now: NOW });
  assert.deepEqual(c.asked, [at("ines-vandaal-invented"), at("bram-nowadays-invented"), at("cora-crm-invented")], "one ask a person, the same handle once");
  assert.match(out.note, /^3 people added to your team's do-not-contact list/);
  assert.deepEqual(Object.keys(db.state.get(LEDGER_KEY).sent).sort(), ["bram-nowadays-invented", "cora-crm-invented", "ines-vandaal-invented"]);
  await runOptOuts({ db, messaging: c, crm: { mode: "real" }, now: NOW });
  assert.equal(c.asked.length, 3, "a person on the list is never asked again");
});

test("the CRM's mark counts only with a real CRM: in sample mode its rows are not read", async () => {
  const db = rows({ people: [], crm: [at("cora-crm-invented")] }), c = connector();
  await runOptOuts({ db, messaging: c, crm: { mode: "sample" }, now: NOW });
  assert.deepEqual(c.asked, []);
  assert.ok(!db.asked.some((s) => /crm_person/.test(s)));
});

test("the service unreachable: the tick stops, nothing is written for the person, and the next tick asks again", async () => {
  const db = rows({ people: [at("a-invented"), at("b-invented")] });
  let down = true;
  const c = connector(() => (down ? err("unavailable") : null));
  const out = await runOptOuts({ db, messaging: c, now: NOW });
  assert.deepEqual(c.asked, [at("a-invented")], "stopped at the first outage");
  assert.match(out.note, /^0 people added .*2 wait for the next tick/);
  assert.deepEqual(db.state.get(LEDGER_KEY)?.sent ?? {}, {});
  down = false;
  await runOptOuts({ db, messaging: c, now: NOW });
  assert.deepEqual(Object.keys(db.state.get(LEDGER_KEY).sent).sort(), ["a-invented", "b-invented"]);
});

test("a person the service refused goes last at the next tick, so one address never holds up the others; an address the connector refuses is not asked again", async () => {
  const db = rows({ people: [at("a-invented"), at("b-invented"), at("c-invented")] });
  const c = connector((p) => (p === at("a-invented") ? err("refused") : p === at("c-invented") ? err("invalid") : null));
  await runOptOuts({ db, messaging: c, now: NOW });
  assert.deepEqual(c.asked, [at("a-invented")]);
  c.asked.length = 0;
  await runOptOuts({ db, messaging: c, now: NOW });
  assert.deepEqual(c.asked, [at("b-invented"), at("c-invented"), at("a-invented")]);
  const L = db.state.get(LEDGER_KEY);
  assert.deepEqual([Object.keys(L.sent), Object.keys(L.refused)], [["b-invented"], ["c-invented"]]);
  c.asked.length = 0;
  await runOptOuts({ db, messaging: c, now: NOW });
  assert.deepEqual(c.asked, [at("a-invented")], "c is not asked again; a waits for its own next try");
});

test("at most PER_TICK asks a tick; the rest at the next one", async () => {
  const db = rows({ people: Array.from({ length: PER_TICK + 3 }, (_, i) => at(`person-${i}-invented`)) }), c = connector();
  const out = await runOptOuts({ db, messaging: c, now: NOW });
  assert.equal(c.asked.length, PER_TICK);
  assert.match(out.note, /3 wait for the next tick/);
  await runOptOuts({ db, messaging: c, now: NOW });
  assert.equal(c.asked.length, PER_TICK + 3);
});
