/* The sequences job (server/app/schedule/sequences.mjs) on the documents as the pages store them ({ v, d }), held in memory:
   the job's select and its versioned update of app_state (docs.mjs), no database. The messaging connector is a stub that
   writes down each send. Invented data only.
   Run: node --test server/app/schedule/sequences.test.mjs */

import { test } from "node:test";
import assert from "node:assert/strict";
import { runSequences } from "./sequences.mjs";
import { routes as stateRoutes, MIN_GEN } from "../routes/v3/state.mjs";
import { ConnectorError } from "../../connectors/errors.mjs";
import dryRun from "../../../connectors/messaging/dry-run/index.mjs";
import unipile from "../../../connectors/messaging/unipile/index.mjs";
import { startDouble } from "../../../connectors/messaging/unipile/lib/tests/double.mjs";

const WEDNESDAY = new Date("2026-12-09T11:03:00Z"); /* 12:03 in Brussels */
const SATURDAY = new Date("2026-12-12T11:03:00Z");

/* "@members": the members by user id, { <user id>: { id, name, accounts: [connection rows] } }: the job's two reads of them;
   "@sectors": the copy of the CRM, { <request number>: the sector of its client } */
function memoryDb({ "@members": members = {}, "@sectors": sectors = {}, ...docs }) {
  const rows = new Map(Object.entries(docs).map(([key, value]) => [key, { value, at: "0" }]));
  const byId = new Map(Object.values(members).map((m) => [m.id, m]));
  let n = 0;
  const db = {
    doc: (key) => rows.get(key)?.value, dnc: new Set(), /* handles the CRM marks do not contact from now on */
    transaction: async (fn) => fn({ query: (sql, params) => db.query(sql, params) }),
    async query(sql, params = []) {
      const [key, value, , at] = params;
      if (/^select value, updated_at/.test(sql)) return { rows: rows.has(key) ? [structuredClone(rows.get(key))] : [] };
      if (/^update app_state/.test(sql)) {
        if (params.length > 3 && rows.get(key)?.at !== at) return { rowCount: 0, rows: [] };
        rows.set(key, { value: JSON.parse(value), at: String(++n) });
        return { rowCount: 1, rows: [{ at: String(n) }] };
      }
      /* the state route's read of the stored version and its save without base (a page) */
      if (/^select value from app_state where key/.test(sql)) return { rows: rows.has(key) ? [{ value: structuredClone(rows.get(key).value) }] : [] };
      if (/^\s*insert into app_state .* do (update|nothing)/s.test(sql)) { if (/do nothing/.test(sql) && rows.has(key)) return { rows: [] }; rows.set(key, { value: JSON.parse(value), at: String(++n) }); return { rows: [{ at: String(n) }] }; }
      if (/from member b/.test(sql)) { const m = members[key]; return { rows: m ? [{ id: m.id, nexusIdentity: key, name: m.name, unit: null, sample: false, membershipRole: null, teamId: null }] : [] }; }
      if (/from connection where member_id/.test(sql)) return { rows: byId.get(key)?.accounts ?? [] };
      if (/from crm_opportunity o join crm_company c/.test(sql)) return { rows: Object.hasOwn(sectors, key) ? [{ sector: sectors[key] }] : [] };
      /* the contact rules' one read per person (routes/v3/similar.mjs ALLOWED_SQL): "dnc" in their handle ($1) or their e-mail address ($6)
         reads as do not contact in the CRM */
      if (/as crmdnc/.test(sql)) return { rows: [{ crmdnc: String(key).includes("dnc") || db.dnc.has(key), crmdncmail: String(params[5]).includes("dnc") }] };
      return { rows: [] };
    },
  };
  return db;
}

/* A sequence of two e-mails for people with an address, stored as the Sequences screen stores it. */
const YSOLDE = { id: "roster-1", firstName: "Ysolde", email: "ysolde.vantreck@example.test", linkedin: "https://www.linkedin.com/in/inv-ysolde-vantreck", positions: [{ company: "Brivane", title: "Planner" }] };
const MEMBERS = { "user-1": { id: "member-1", name: "Ines Vandaal", accounts: [] } };
const LINE = (product, id) => ({ id: `conn-${id}`, memberId: "member-1", provider: "linkedin", product, messagingAccountId: id, state: "connected", sample: false });
/* the owner with their own accounts connected, for the tests with real sending on */
const OWNED = { "@members": { "user-1": { ...MEMBERS["user-1"], accounts: [LINE("LinkedIn", "acc-li-1"), LINE("Outlook", "acc-ol-1")] } } };
const world = (seq = {}, more = {}, people = [YSOLDE], runs = {}) => memoryDb({
  "@members": MEMBERS,
  "x.sequences": { v: 1, d: {
    list: [{ id: "s1", name: "Planners", need: null, owner: "user-1", state: "active", sent: 0, steps: [{ ch: "out", d: 0, b: "Hello {first}, a planner role.", subj: "A planner role" }, { ch: "out", d: 4, b: "{first}, a follow-up." }], ...seq }],
    enrolled: { s1: people.map((p) => p.id) }, runs: { s1: runs }, tests: [] } },
  data: { v: 1, d: { people } },
  ...more,
});
/* The messaging connector: dry runs unless live; it writes down each send. */
const messaging = (answer = () => ({ id: "m-1", state: "dry-run" }), ids = ["email", "network"], live = false) => {
  const sends = [];
  return { sends, live: async () => ({ live }), channels: async () => ids.map((id) => ({ id, label: id })), send: async (input) => { sends.push(input); return answer(input); } };
};
const SENT = () => ({ id: "m-1", state: "sent" });
const run = (db, m, now = WEDNESDAY) => runSequences({ db, messaging: m, now });
const runOf = (db, id = "roster-1") => db.doc("x.sequences").d.runs.s1[id];

test("the job reads the screen's { v, d } document; with real sending off every step goes in turn as a dry run, never counted as sent", async () => {
  const db = world(), m = messaging();
  const out = await run(db, m);
  assert.equal(out.ok, true, out.note);
  assert.deepEqual(m.sends, [{ channel: "email", to: "ysolde.vantreck@example.test", text: "Hello Ysolde, a planner role." }]);
  assert.equal(db.doc("x.sequences").v, 1, "written back in the envelope it was read in");
  assert.deepEqual(runOf(db).steps[0], { ch: "out", at: "12:03", on: WEDNESDAY.toISOString(), dry: true, by: "timer", channel: "email", to: "ysolde.vantreck@example.test" });
  await run(db, m, new Date("2026-12-14T09:03:00Z"));
  assert.deepEqual(m.sends.map((x) => x.text), ["Hello Ysolde, a planner role.", "Ysolde, a follow-up."], "the dry run of step 1 moves the person to step 2");
  assert.equal(runOf(db).steps[1].dry, true);
  assert.equal(db.doc("x.sequences").d.list[0].sent, 0);
});

test("with real sending on, a person whose step 1 went as a dry run only gets step 1 for real, never step 2 first", async () => {
  const dryRun = { ch: "out", at: "12:03", on: "2026-12-01T11:03:00.000Z", dry: true, by: "timer" };
  const db = world({}, OWNED, [YSOLDE], { "roster-1": { steps: { 0: dryRun } } }), m = messaging(SENT, undefined, true);
  await run(db, m);
  assert.deepEqual(m.sends.map((x) => x.text), ["Hello Ysolde, a planner role."]);
  assert.equal(runOf(db).steps[0].dry, false);
  assert.equal(runOf(db).steps[1], undefined);
});

test("a step claimed whose answer was never written is never sent again: it may have gone", async () => {
  const db = world({}, {}, [YSOLDE], { "roster-1": { steps: { 0: { ch: "out", at: "12:03", on: "2026-12-01T11:03:00.000Z", by: "timer" } } } });
  for (const live of [false, true]) {
    const m = messaging(SENT, undefined, live);
    await run(db, m);
    assert.equal(m.sends.length, 0);
    assert.equal(runOf(db).held, "step 1 may have gone: its answer was not written");
  }
});

test("Weekdays only: nothing on Saturday; the Monday after, step 1 goes", async () => {
  const db = world(), m = messaging();
  assert.match((await run(db, m, SATURDAY)).note, /0 steps due/);
  assert.equal(m.sends.length, 0);
  await run(db, m, new Date("2026-12-14T11:03:00Z"));
  assert.equal(m.sends.length, 1);
});

test("Ask me before each send on: nothing goes, the step waits with its reason", async () => {
  const db = world({ rules: [true, true, true, true] }), m = messaging();
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).held, "waiting for approval: the rule \"Ask me before each send\" is on");
  assert.deepEqual(runOf(db).steps, {});
});

test("a {variable} with no value holds the step: nothing is sent with a variable taken out", async () => {
  const db = world({ steps: [{ ch: "out", d: 0, b: "Hello {first}, a role in {sector}." }] }), m = messaging();
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).held, "no value for {sector}");
});

test("a channel the connector does not offer holds the step: no other channel instead", async () => {
  const db = world({ steps: [{ ch: "msg", d: 0, b: "Hello {first}." }] }), m = messaging(undefined, ["email"]);
  await run(db, m);
  assert.equal(m.sends.length, 0, "no e-mail instead of the network message");
  assert.equal(runOf(db).held, "the messaging connector offers no channel for msg steps");
});

test("a need closed, or known by its place only, holds the step", async () => {
  const needs = { "x.needs": { v: "1.1", d: [{ uid: "n-1", need: "Planner", state: "closed" }] } };
  for (const [seq, why] of [[{ need: 0, needId: "n-1" }, "its need is closed"], [{ need: 0 }, "its need is not linked for certain: make the sequence again"]]) {
    const db = world(seq, needs), m = messaging();
    await run(db, m);
    assert.equal(m.sends.length, 0);
    assert.equal(runOf(db).held, why);
  }
});

test("a send that throws marks the step failed, and the next tick sends nothing", async () => {
  const db = world(), m = messaging(() => { throw new Error("the service did not answer"); });
  const out = await run(db, m);
  assert.equal(out.ok, false);
  assert.equal(runOf(db).steps[0].failed, "the service did not answer");
  await run(db, m);
  assert.equal(m.sends.length, 1, "never sent a second time");
  assert.equal(runOf(db).held, "step 1 failed: the service did not answer");
});

test("a real send counts as sent", async () => {
  const db = world(), m = messaging(SENT);
  await run(db, m);
  assert.equal(runOf(db).steps[0].dry, false);
  assert.equal(db.doc("x.sequences").d.list[0].sent, 1);
});

test("the owner: {me} is the owner's first name; with real sending on a step goes from the owner's own account, else it waits", async () => {
  const steps = [{ ch: "out", d: 0, b: "Hello {first}, a planner role. {me}" }];
  const db = world({ steps }), m = messaging(SENT, undefined, true);
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).held, "the owner's own Outlook account is not connected");
  await run(world({ steps }, OWNED), m);
  assert.deepEqual(m.sends, [{ channel: "email", to: "ysolde.vantreck@example.test", text: "Hello Ysolde, a planner role. Ines", account: "acc-ol-1" }]);
});

test("a sequence with no owner, or an owner who is not a member, waits", async () => {
  for (const [owner, why] of [[null, "edit and save this sequence to send it from your own account"], ["user-gone", "its owner is not a member of the team"]]) {
    const db = world({ owner }), m = messaging();
    await run(db, m);
    assert.equal(m.sends.length, 0);
    assert.equal(runOf(db).held, why);
  }
});

test("{sector} is the sector of the need's client, read by ids through the need's CRM request; a need with none waits", async () => {
  const steps = [{ ch: "out", d: 0, b: "Hello {first}, a {title} role in {sector}." }];
  const need = (boId) => ({ "x.needs": { v: "1.1", d: [{ uid: "n-1", need: "Planner", client: "Invented Grid", state: "open", ...(boId ? { boId } : {}) }] }, "@sectors": { 7: "energy grid", 8: "-1" } });
  const db = world({ steps, need: 0, needId: "n-1" }, need("opportunity:7")), m = messaging();
  await run(db, m);
  assert.deepEqual(m.sends.map((x) => x.text), ["Hello Ysolde, a Planner role in energy grid."]);
  for (const boId of [null, "opportunity:8", "opportunity:9"]) {
    const other = world({ steps, need: 0, needId: "n-1" }, need(boId)), m2 = messaging();
    await run(other, m2);
    assert.equal(m2.sends.length, 0, `${boId}: a need made by hand names its client by name only; "-1" is none; a request the copy does not hold`);
    assert.equal(runOf(other).held, "no value for {sector}");
  }
});

test("two runs at once: the step goes once", async () => {
  const db = world(), m = messaging(async () => { await new Promise((r) => setTimeout(r, 5)); return { id: "m-1", state: "dry-run" }; });
  await Promise.all([run(db, m), run(db, m)]);
  assert.equal(m.sends.length, 1);
});

test("a rule changed between the plan and the claim is read at the claim: approval turned on meanwhile, nothing goes", async () => {
  const db = world(), m = messaging();
  m.channels = async () => { db.doc("x.sequences").d.list[0].rules = [true, true, true, true]; return [{ id: "email", label: "email" }]; }; /* a person turns it on meanwhile */
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db)?.steps?.[0], undefined, "not claimed: the next run plans it again, and holds it");
});

test("the window is read again right before each send: past 17:00 in the middle of a run, the rest wait", async () => {
  const people = [1, 2, 3].map((k) => ({ ...YSOLDE, id: `roster-${k}`, email: `inv${k}@example.test` }));
  const db = world({}, {}, people), m = messaging(), times = [new Date("2026-12-09T15:59:00Z")];
  const out = await runSequences({ db, messaging: m, now: new Date("2026-12-09T15:58:00Z"), clock: () => times.shift() ?? new Date("2026-12-09T16:01:00Z") });
  assert.equal(m.sends.length, 1);
  assert.match(out.note, /2 back to wait/);
  assert.deepEqual(["roster-2", "roster-3"].map((id) => db.doc("x.sequences").d.runs.s1[id].steps[0]), [undefined, undefined], "taken back: they go at the next run inside the window");
});

test("a page saving an older copy without the job's records takes none away: the step is not sent again", async () => {
  const sent = { ch: "out", at: "12:03", on: WEDNESDAY.toISOString(), by: "timer", dry: false };
  const db = world({}, {}, [YSOLDE], { "roster-1": { steps: { 0: sent } } }), m = messaging();
  const stale = structuredClone(db.doc("x.sequences")); stale.d.runs = {};
  const ctx = { requestId: "test", twin: false, db, query: new URLSearchParams(), params: { key: "x.sequences" }, url: new URL("http://localhost/api/v3/state/x.sequences"),
    req: { method: "PUT", headers: { "x-vibe-auth-via": "session", "x-vibe-user-id": "user-1", "x-vibe-user-email": "user-1@example.test" } }, readJson: async () => ({ value: stale, gen: MIN_GEN }),
    json: () => { throw new Error("refused"); }, fail: (code, message) => { throw Object.assign(new Error(message), { code }); } };
  await stateRoutes.find((r) => r.method === "PUT").handler(ctx);
  assert.deepEqual(runOf(db).steps[0], sent);
  await run(db, m);
  assert.equal(m.sends.length, 0);
});

test("a sequence's people or runs keyed by a name an object's prototype answers to are left alone: nothing pollutes, the others go", async () => {
  const db = world(), m = messaging();
  db.doc("x.sequences").d.enrolled.s1 = ["__proto__", "constructor", "roster-1"]; /* no run of theirs yet: runs.s1["__proto__"] would be Object.prototype */
  await run(db, m);
  assert.equal(({}).held, undefined);
  assert.equal(({}).steps, undefined);
  assert.equal(Object.held, undefined);
  assert.deepEqual(m.sends.map((x) => x.to), ["ysolde.vantreck@example.test"]);
});

test("each send is read again on fresh data right before it goes: approval turned on, or the person stopped, after the claim: it waits", async () => {
  for (const change of [(D) => { D.list[0].rules = [true, true, true, true]; }, (D) => { D.runs.s1["roster-2"].stopped = true; }]) {
    const people = [1, 2].map((k) => ({ ...YSOLDE, id: `roster-${k}`, email: `inv${k}@example.test` }));
    const db = world({}, {}, people), m = messaging(() => { change(db.doc("x.sequences").d); return { id: "m-1", state: "dry-run" }; });
    await run(db, m);
    assert.equal(m.sends.length, 1, "the second send waits");
    assert.equal(db.doc("x.sequences").d.runs.s1["roster-2"].steps[0], undefined, "its claim is taken back");
  }
});

test("a person enrolled under a name an object answers to (toString) is left alone: nothing is written on its prototype", async () => {
  const db = world(), m = messaging();
  db.doc("x.sequences").d.enrolled.s1 = ["toString", "valueOf", "roster-1"];
  await run(db, m);
  assert.equal(Object.prototype.toString.held, undefined);
  assert.equal(Object.prototype.valueOf.held, undefined);
  assert.deepEqual(m.sends.map((x) => x.to), ["ysolde.vantreck@example.test"]);
});

test("each rule keeps its own default when the saved list is short: [true] keeps Weekdays only on, nothing on Saturday", async () => {
  const db = world({ rules: [true] }), m = messaging();
  await run(db, m, SATURDAY);
  assert.equal(m.sends.length, 0);
});

test("two people of the data with the id a step goes to: the step waits, never picking one", async () => {
  const db = world({}, {}, [YSOLDE, { ...YSOLDE, email: "another.person@example.test" }]), m = messaging();
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).held, "two people share this id");
});

test("a person taken out of the sequence after the claim gets nothing: the claim is taken back", async () => {
  const people = [1, 2].map((k) => ({ ...YSOLDE, id: `roster-${k}`, email: `inv${k}@example.test` }));
  const db = world({}, {}, people), m = messaging(() => { db.doc("x.sequences").d.enrolled.s1 = ["roster-1"]; return { id: "m-1", state: "dry-run" }; });
  await run(db, m);
  assert.equal(m.sends.length, 1);
  assert.equal(db.doc("x.sequences").d.runs.s1["roster-2"].steps[0], undefined);
});

test("a sequence that names its need by id only (need null) still has its need read: closed, it waits", async () => {
  const db = world({ need: null, needId: "n-1" }, { "x.needs": { v: "1.1", d: [{ uid: "n-1", need: "Planner", state: "closed" }] } }), m = messaging();
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).held, "its need is closed");
});

test("one id in two found documents: the step waits, never picking one", async () => {
  const rec = (email) => ({ person: { name: "Ysolde Vantreck", firstName: "Ysolde", email, linkedin: "https://www.linkedin.com/in/inv-ysolde-vantreck" } });
  const db = world({}, { "x.found.0": { v: "1.1", d: { "pdl-1": rec("ysolde.vantreck@example.test") } }, "x.found.1": { v: "1.1", d: { "pdl-1": rec("someone.else@example.test") } } }, [{ id: "pdl-1", xf: 1 }]), m = messaging();
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db, "pdl-1").held, "two people share this id");
});

test("right before each send the owner's account is read again: disconnected after the claim, the step waits", async () => {
  const members = structuredClone(OWNED["@members"]), people = [1, 2].map((k) => ({ ...YSOLDE, id: `roster-${k}`, email: `inv${k}@example.test` }));
  const db = world({}, { "@members": members }, people);
  const m = messaging(() => { members["user-1"].accounts.find((a) => a.product === "Outlook").state = "stopped"; return { id: "m-1", state: "sent" }; }, undefined, true);
  await run(db, m);
  assert.equal(m.sends.length, 1);
  assert.equal(db.doc("x.sequences").d.runs.s1["roster-2"].steps[0], undefined, "its claim is taken back");
});

test("a person a rule of contact refuses is held with that rule's words: do not contact in the CRM", async () => {
  const db = world({}, {}, [{ ...YSOLDE, linkedin: "https://www.linkedin.com/in/ysolde-dnc" }]), m = messaging();
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).held, "marked do not contact in the CRM");
});

test("the team's limit a day: with e-mails at 1 a day and 3 people due, 1 goes and 2 wait, today and at the next tick", async () => {
  const people = [1, 2, 3].map((k) => ({ id: `roster-${k}`, firstName: `Inv${k}`, email: `inv${k}@example.test`, linkedin: `https://www.linkedin.com/in/inv-${k}` }));
  const db = world({}, { "x.team": { v: 1, d: { rules: { lim: { inv: 20, msg: 40, inm: 25, mail: 1 } } } } }, people), m = messaging(SENT);
  const out = await run(db, m);
  assert.equal(m.sends.length, 1);
  assert.match(out.note, /1 sent, 2 held/);
  assert.deepEqual(["roster-2", "roster-3"].map((id) => db.doc("x.sequences").d.runs.s1[id].held), Array(2).fill("the team's limit of 1 a day is reached"));
  await run(db, m, new Date("2026-12-09T13:00:00Z"));
  assert.equal(m.sends.length, 1);
});

test("a person whose stage is Replied is stopped in the sequence: nothing more goes to them", async () => {
  const db = world({}, {}, [{ ...YSOLDE, stage: "Replied" }]), m = messaging();
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).stopped, "replied");
  assert.equal(runOf(db).held, "the person replied");
});

test("who the person is comes from every field that can hold their LinkedIn: one under linkedin_url who is do not contact gets nothing", async () => {
  const { linkedin, ...noLink } = YSOLDE;
  const db = world({}, {}, [{ ...noLink, linkedin_url: "https://www.linkedin.com/in/inv-ysolde-dnc" }]), m = messaging();
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).held, "marked do not contact in the CRM");
});

test("a person whose LinkedIn handle cannot be found waits: the rules of contact cannot be checked", async () => {
  const { linkedin, ...noLink } = YSOLDE;
  const db = world({}, {}, [noLink]), m = messaging();
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).held, "who this is is unknown, so the rules of contact cannot be checked");
});

test("an e-mail to an address the CRM marks do not contact is not sent", async () => {
  const db = world({}, {}, [{ ...YSOLDE, email: "ysolde.dnc@example.test" }]), m = messaging();
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).held, "marked do not contact in the CRM");
});

/* Step 1 went for real five days ago; step 2 is due. The connector answers whether the person wrote back since. */
const SENT_STEP1 = { "roster-1": { steps: { 0: { ch: "out", at: "12:03", on: "2026-12-04T11:03:00.000Z", dry: false, by: "timer", channel: "email", to: "ysolde.vantreck@example.test", account: "acc-ol-1" } } } };
const asking = (replied) => { const m = messaging(SENT, undefined, true); m.asked = []; m.repliedSince = async (q) => { m.asked.push(q); return replied(q); }; return m; };

test("before a later step, the connector is asked once whether the person wrote back: a reply stops them, no reply lets the step go", async () => {
  const stopped = world({}, OWNED, [YSOLDE], structuredClone(SENT_STEP1)), m = asking(() => ({ replied: true }));
  await run(stopped, m);
  assert.deepEqual(m.asked, [{ channel: "email", to: "ysolde.vantreck@example.test", since: "2026-12-04T11:03:00.000Z", account: "acc-ol-1" }]);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(stopped).stopped, "replied");
  assert.equal(runOf(stopped).held, "the person replied");
  const goes = world({}, OWNED, [YSOLDE], structuredClone(SENT_STEP1)), n = asking(() => ({ replied: false }));
  await run(goes, n);
  assert.deepEqual(n.sends.map((x) => x.text), ["Ysolde, a follow-up."]);
  await run(goes, n, new Date("2026-12-09T13:00:00Z"));
  assert.equal(n.asked.length, 1, "nothing due: nothing asked");
});

test("a reply check that fails, or a connector that cannot tell, holds the step", async () => {
  const failing = world({}, OWNED, [YSOLDE], structuredClone(SENT_STEP1)), m = asking(() => { throw new Error("the service did not answer"); });
  await run(failing, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(failing).held, "could not check for a reply: the service did not answer");
  const blind = world({}, OWNED, [YSOLDE], structuredClone(SENT_STEP1)), n = messaging(SENT, undefined, true);
  await run(blind, n);
  assert.equal(n.sends.length, 0);
  assert.equal(runOf(blind).held, "the messaging connector cannot tell whether they replied");
});

test("a LinkedIn step is checked on the very address messaged: a handle and a link naming two people hold the step", async () => {
  const db = world({ steps: [{ ch: "msg", d: 0, b: "Hello {first}." }] }, {}, [{ ...YSOLDE, handle: "inv-ysolde-vantreck", linkedin: "https://www.linkedin.com/in/inv-other-dnc" }]), m = messaging();
  await run(db, m);
  assert.equal(m.sends.length, 0, "never cleared on one person and sent to another");
  assert.equal(runOf(db).held, "this person's LinkedIn details don't agree");
});

test("a later step is claimed only when its reply check ran in this run: one freed place under the 25 a run is not filled unchecked", async () => {
  const people = Array.from({ length: 26 }, (_, k) => ({ ...YSOLDE, id: `roster-${k + 1}`, linkedin: `https://www.linkedin.com/in/inv-${k + 1}` }));
  const runs = Object.fromEntries(people.map((p) => [p.id, structuredClone(SENT_STEP1["roster-1"])]));
  const db = world({}, OWNED, people, runs);
  const m = asking(() => { db.doc("x.sequences").d.runs.s1["roster-1"].stopped = true; return { replied: false }; }); /* another writer stops one person meanwhile */
  await run(db, m);
  assert.equal(m.asked.length, 25, "the 25 that may go this run are asked, no more");
  assert.equal(m.sends.length, 24);
  assert.equal(db.doc("x.sequences").d.runs.s1["roster-26"].steps[1], undefined, "the 26th was not checked: it waits for the next run");
});

test("the reply check asks with the address and the account the first real send went with; a record without them holds the step", async () => {
  const moved = world({}, OWNED, [{ ...YSOLDE, email: "ysolde.new@example.test" }], structuredClone(SENT_STEP1)), m = asking(() => ({ replied: false }));
  await run(moved, m);
  assert.deepEqual(m.asked, [{ channel: "email", to: "ysolde.vantreck@example.test", since: "2026-12-04T11:03:00.000Z", account: "acc-ol-1" }], "the address the first step went to, not the one on the profile now");
  const runs = structuredClone(SENT_STEP1); delete runs["roster-1"].steps[0].account;
  const unknown = world({}, OWNED, [YSOLDE], runs), n = asking(() => ({ replied: false }));
  await run(unknown, n);
  assert.equal(n.asked.length + n.sends.length, 0);
  assert.equal(runOf(unknown).held, "could not check for a reply: the address or the account of a send is not known");
});

test("the rules of contact are read again right before each send: a person marked do not contact after the claim gets nothing", async () => {
  const people = [1, 2].map((k) => ({ ...YSOLDE, id: `roster-${k}`, email: `inv${k}@example.test`, linkedin: `https://www.linkedin.com/in/inv-${k}` }));
  const db = world({}, {}, people), m = messaging(() => { db.dnc.add("inv-2"); return { id: "m-1", state: "dry-run" }; });
  await run(db, m);
  assert.equal(m.sends.length, 1);
  assert.equal(db.doc("x.sequences").d.runs.s1["roster-2"].steps[0], undefined, "its claim is taken back");
});

test("the reply check asks of every address and account a send of the sequence went with, not only the first", async () => {
  const runs = structuredClone(SENT_STEP1), steps = [...world().doc("x.sequences").d.list[0].steps, { ch: "out", d: 4, b: "{first}, a last word." }];
  runs["roster-1"].steps[1] = { ...runs["roster-1"].steps[0], on: "2026-12-08T11:03:00.000Z", to: "ysolde.second@example.test" };
  const db = world({ steps }, OWNED, [YSOLDE], runs), m = asking(() => ({ replied: false }));
  await run(db, m, new Date("2026-12-14T09:30:00Z"));
  assert.deepEqual(m.asked.map((q) => q.to), ["ysolde.vantreck@example.test", "ysolde.second@example.test"]);
  assert.equal(m.sends.length, 1);
});

test("right before each send the person's stage is read again: Replied after the claim, nothing more goes to them", async () => {
  const people = [1, 2].map((k) => ({ ...YSOLDE, id: `roster-${k}`, email: `inv${k}@example.test`, linkedin: `https://www.linkedin.com/in/inv-${k}` }));
  const db = world({}, {}, people), m = messaging(() => { db.doc("data").d.people[1].stage = "Replied"; return { id: "m-1", state: "dry-run" }; });
  await run(db, m);
  assert.equal(m.sends.length, 1);
  assert.equal(db.doc("x.sequences").d.runs.s1["roster-2"].steps[0], undefined, "its claim is taken back");
});

test("the day's limit counts claims not answered yet: one left, two runs at once, one send", async () => {
  const people = [1, 2].map((k) => ({ ...YSOLDE, id: `roster-${k}`, email: `inv${k}@example.test`, linkedin: `https://www.linkedin.com/in/inv-${k}` }));
  const db = world({}, { "x.team": { v: 1, d: { rules: { lim: { inv: 20, msg: 40, inm: 25, mail: 1 } } } } }, people);
  const m = messaging(async () => { await new Promise((r) => setTimeout(r, 5)); return { id: "m-1", state: "sent" }; });
  await Promise.all([run(db, m), run(db, m)]);
  assert.equal(m.sends.length, 1);
});

test("a person due in two sequences gets one step this run; the next run, Skip people contacted in 90 days holds the other", async () => {
  const db = world({}, OWNED), m = messaging(SENT, undefined, true), D = db.doc("x.sequences").d;
  D.list.push({ ...structuredClone(D.list[0]), id: "s2", name: "Planners again" });
  D.enrolled.s2 = ["roster-1"];
  await run(db, m);
  assert.equal(m.sends.length, 1, "one step a person a run");
  assert.equal(db.doc("x.sequences").d.runs.s2?.["roster-1"]?.steps?.[0], undefined, "the other waits");
  await run(db, m, new Date("2026-12-09T13:00:00Z"));
  assert.equal(m.sends.length, 1);
  assert.equal(db.doc("x.sequences").d.runs.s2["roster-1"].held, "contacted in the last 90 days by another sequence");
});

test("an invitation goes on the invitation channel; the message after it waits until the person is a connection, asked once a day", async () => {
  const steps = [{ ch: "inv", d: 0, b: "Hello {first}, can we connect?" }, { ch: "msg", d: 3, b: "Thank you for connecting, {first}.", cond: "Once the invitation is accepted" }];
  const db = world({ steps }, OWNED);
});

const INVITE = [{ ch: "inv", d: 0, b: "Hello {first}, can we connect?" }, { ch: "msg", d: 3, b: "Thank you for connecting, {first}.", cond: "Once the invitation is accepted" }];
const LINK = "https://www.linkedin.com/in/inv-ysolde-vantreck";

test("a message that waits for an accepted invitation goes only once the connector says they are connected, asked once a day", async () => {
  const db = world({ steps: INVITE }, OWNED);
  let accepted = false;
  const m = asking(() => ({ replied: false }));
  m.channels = async () => ["email", "linkedin", "invitation"].map((id) => ({ id, label: id }));
  m.checked = []; m.connectedWith = async (q) => { m.checked.push(q); return { connected: accepted, invited: false }; };
  await run(db, m);
  assert.deepEqual(m.sends, [{ channel: "invitation", to: LINK, text: "Hello Ysolde, can we connect?", account: "acc-li-1" }]);
  assert.equal(m.checked.length, 1, "asked once before the invitation: not connected, not invited");
  await run(db, m, new Date("2026-12-14T09:30:00Z"));
  assert.deepEqual(m.checked[1], { to: LINK, account: "acc-li-1" }, "asked with the address and the account the invitation went with");
  assert.equal(m.sends.length, 1);
  assert.equal(runOf(db).held, "waiting for the invitation to be accepted");
  await run(db, m, new Date("2026-12-14T15:00:00Z"));
  assert.equal(m.checked.length, 2, "asked again a day later, not at every run");
  accepted = true;
  await run(db, m, new Date("2026-12-15T09:31:00Z"));
  assert.deepEqual(m.sends.map((x) => x.channel), ["invitation", "linkedin"], "the own accounts' connector names its network messages linkedin");
  assert.equal(runOf(db).accepted, true);
  assert.equal(runOf(db).steps[1].dry, false);
});

test("with the dry-run connector a dry run stops at a step that waits for an accepted invitation: no dry-run invitation is accepted", async () => {
  const db = world({ steps: INVITE }), m = dryRun();
  await run(db, m);
  await run(db, m, new Date("2026-12-14T09:30:00Z"));
  assert.deepEqual(m.records().map((r) => r.channel), ["invitation"]);
  assert.equal(runOf(db).steps[1], undefined);
  assert.equal(runOf(db).held, "waiting for the invitation to be accepted");
});

test("a network message to a person who is not a connection (not-yet) is not recorded and is asked again a day later", async () => {
  const db = world({ steps: [{ ch: "msg", d: 0, b: "Hello {first}." }] }, OWNED);
  const m = messaging(() => { throw new ConnectorError("not-yet", "not connected on LinkedIn yet: a message can go once they accept"); }, ["email", "linkedin"], true);
  await run(db, m);
  assert.equal(runOf(db).steps[0], undefined);
  assert.equal(runOf(db).held, "not connected on LinkedIn yet: a message can go once they accept");
  await run(db, m, new Date("2026-12-09T15:00:00Z"));
  assert.equal(m.sends.length, 1, "not asked again the same day");
});
/* An invitation step about to go for real, with the connector's answer about the person (connectedWith). */
const inviting = (answer, send = SENT) => {
  const m = asking(() => ({ replied: false }));
  m.channels = async () => ["email", "linkedin", "invitation"].map((id) => ({ id, label: id }));
  m.checked = []; m.connectedWith = async (q) => { m.checked.push(q); return answer(m.checked.length); };
  const answerSend = m.send; m.send = async (x) => (x.channel === "invitation" ? (m.sends.push(x), send(x)) : answerSend(x));
  return m;
};

test("an invitation to a person already connected is not sent: the step is done and accepted, and the next one goes after its reply check", async () => {
  const db = world({ steps: INVITE }, OWNED), m = inviting(() => ({ connected: true, invited: false }));
  await run(db, m);
  assert.equal(m.sends.length, 0, "no invitation to a connection");
  assert.deepEqual(m.checked, [{ to: LINK, account: "acc-li-1" }]);
  assert.equal(runOf(db).steps[0].already, "connected");
  assert.equal(runOf(db).accepted, true);
  assert.equal(db.doc("x.sequences").d.list[0].sent, 0, "not counted as sent");
  await run(db, m, new Date("2026-12-14T09:30:00Z"));
  assert.deepEqual(m.sends.map((x) => x.channel), ["linkedin"]);
  assert.equal(m.asked.length, 1, "the reply check still ran");
});

test("an invitation to a person already invited is not sent again: the step counts as sent and waits for acceptance as usual", async () => {
  const db = world({ steps: INVITE }, OWNED), m = inviting(() => ({ connected: false, invited: true }));
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).steps[0].already, "invited");
  assert.equal(runOf(db).steps[0].dry, false);
  await run(db, m, new Date("2026-12-14T09:30:00Z"));
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).held, "waiting for the invitation to be accepted");
});

test("an invitation the provider refuses for another reason stays failed", async () => {
  const db = world({ steps: INVITE }, OWNED), m = inviting(() => ({ connected: false, invited: false }), () => { throw new ConnectorError("refused", "Unipile refused a LinkedIn invitation (422): cannot_resend_yet"); });
  await run(db, m);
  assert.equal(m.sends.length, 1);
  assert.match(runOf(db).steps[0].failed, /cannot_resend_yet/);
});

test("a live invitation through a connector that cannot tell who is already connected waits: it is never sent blind", async () => {
  const db = world({ steps: INVITE }, OWNED), m = messaging(SENT, ["email", "linkedin", "invitation"], true);
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).held, "this connection can't confirm who is already connected");
});

test("a live invitation waits when the connector's answer does not say whether they were already invited", async () => {
  const db = world({ steps: INVITE }, OWNED), m = inviting(() => ({ connected: false }));
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).held, "this connection can't confirm whether they are already invited");
});

test("through the own accounts' connector: a profile that states its relationship and no invitation gets the invitation; one that leaves its relationship out waits", async () => {
  const double = await startDouble({ port: 0, apiKey: "invented-unipile-test-key-4c2e" });
  double.acceptSends(true);
  try {
    const env = { APP_UNIPILE_DSN: `http://127.0.0.1:${double.port}`, APP_UNIPILE_API_KEY: "invented-unipile-test-key-4c2e", APP_UNIPILE_KEY_FILE: "/nonexistent", APP_LIVE_SENDS: "on" };
    const members = { "user-1": { ...MEMBERS["user-1"], accounts: [LINE("LinkedIn", "acc-li-ok")] } };
    for (const [handle, sends, held] of [["inv-bram-tolvaneer", 1, undefined], ["inv-wendel-tarrow", 0, "this connection can't confirm whether they are already invited"]]) {
      const before = double.sendHits();
      const db = world({ steps: INVITE }, { "@members": members }, [{ ...YSOLDE, linkedin: `https://www.linkedin.com/in/${handle}` }]);
      await run(db, unipile({ env }));
      assert.equal(double.sendHits() - before, sends, handle);
      assert.equal(runOf(db).held, held, handle);
    }
  } finally {
    await double.close();
  }
});
