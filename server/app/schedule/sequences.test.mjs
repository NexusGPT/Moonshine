/* The sequences job (server/app/schedule/sequences.mjs) on the documents as the pages store them ({ v, d }), held in memory:
   the job's select and its versioned update of app_state (docs.mjs), no database. The messaging connector is a stub that
   writes down each send. Invented data only.
   Run: node --test server/app/schedule/sequences.test.mjs */

import { test } from "node:test";
import assert from "node:assert/strict";
import { runSequences } from "./sequences.mjs";
import { routes as stateRoutes, MIN_GEN, SENDS } from "../routes/v3/state.mjs";
import { readFileSync } from "node:fs";
import { ConnectorError } from "../../connectors/errors.mjs";
import dryRun from "../../../connectors/messaging/dry-run/index.mjs";
import unipile from "../../../connectors/messaging/unipile/index.mjs";
import { startDouble } from "../../../connectors/messaging/unipile/lib/tests/double.mjs";

/** @import { Hours } from "./when.mjs" */
/** @import { JobPerson, PersonRun, Sequence } from "./stored-docs.ts" */
/** What the stand-in answers a send. @typedef {{ id: string, state: "sent" | "dry-run" }} Answer */
/** The account rows and the name of a member. @typedef {{ id: string, name: string, accounts: ReturnType<typeof LINE>[] }} MemberRow */
const WEDNESDAY = new Date("2026-12-09T11:03:00Z"); /* 12:03 in Brussels */
const SATURDAY = new Date("2026-12-12T11:03:00Z");

/* "@members": the members by user id, { <user id>: { id, name, accounts: [connection rows] } }: the job's two reads of them;
   "@sectors": the copy of the CRM, { <request number>: the sector of its client } */
function memoryDb({ "@members": members = {}, "@sectors": sectors = {}, ...docs }) {
  const rows = new Map(Object.entries(docs).map(([key, value]) => [key, { value, at: "0" }]));
  const byId = new Map(Object.values(members).map(m => [m.id, m]));
  let n = 0;
  const db = {
    doc: key => rows.get(key)?.value,
    dnc: new Set() /* handles the CRM marks do not contact from now on */,
    transaction: async fn => fn({ query: (sql, params) => db.query(sql, params) }),
    /**
     * @template R
     * @overload
     * @param {string} sql
     * @param {unknown[]} [params]
     * @returns {Promise<import("../db/database.mjs").Rows<R>>}
     */
    /** @param {string} sql @returns {Promise<{ rows: object[], rowCount?: number }>} */
    async query(sql, params = []) {
      const [key, value, , at] = params;
      if (/^select value, updated_at/.test(sql)) return { rows: rows.has(key) ? [structuredClone(rows.get(key))] : [] };
      if (/^update app_state/.test(sql)) {
        if (params.length > 3 && rows.get(key)?.at !== at) return { rowCount: 0, rows: [] };
        rows.set(key, { value: JSON.parse(value), at: String(++n) });
        return { rowCount: 1, rows: [{ at: String(n) }] };
      }
      /* the state route's read of the stored version and its save without base (a page) */
      if (/^select value from app_state where key/.test(sql))
        return { rows: rows.has(key) ? [{ value: structuredClone(rows.get(key)?.value) }] : [] };
      if (/^\s*insert into app_state .* do (update|nothing)/s.test(sql)) {
        if (/do nothing/.test(sql) && rows.has(key)) return { rows: [] };
        rows.set(key, { value: JSON.parse(value), at: String(++n) });
        return { rows: [{ at: String(n) }] };
      }
      if (/from member b/.test(sql)) {
        const m = members[key];
        return {
          rows: m
            ? [
                {
                  id: m.id,
                  nexusIdentity: key,
                  name: m.name,
                  unit: null,
                  sample: false,
                  membershipRole: null,
                  teamId: null
                }
              ]
            : []
        };
      }
      if (/from connection where member_id/.test(sql)) return { rows: byId.get(key)?.accounts ?? [] };
      if (/from crm_opportunity o join crm_company c/.test(sql))
        return { rows: Object.hasOwn(sectors, key) ? [{ sector: sectors[key] }] : [] };
      /* the contact rules' one read per person (routes/v3/similar.mjs ALLOWED_SQL): "dnc" in their handle ($1) or their e-mail address ($6)
         reads as do not contact in the CRM */
      if (/as crmdnc/.test(sql))
        return {
          rows: [
            { crmdnc: String(key).includes("dnc") || db.dnc.has(key), crmdncmail: String(params[5]).includes("dnc") }
          ]
        };
      return { rows: [] };
    }
  };
  return db;
}

/* A sequence of two e-mails for people with an address, stored as the Sequences screen stores it. */
const YSOLDE = {
  id: "roster-1",
  firstName: "Ysolde",
  email: "ysolde.vantreck@example.test",
  linkedin: "https://www.linkedin.com/in/inv-ysolde-vantreck",
  positions: [{ company: "Brivane", title: "Planner" }]
};
/** @type {{ [userId: string]: MemberRow }} */
const MEMBERS = { "user-1": { id: "member-1", name: "Ines Vandaal", accounts: [] } };
const LINE = (product, id) => ({
  id: `conn-${id}`,
  memberId: "member-1",
  provider: "linkedin",
  product,
  messagingAccountId: id,
  state: "connected",
  sample: false
});
/* the owner with their own accounts connected, for the tests with real sending on */
const OWNED = {
  "@members": {
    "user-1": { ...MEMBERS["user-1"], accounts: [LINE("LinkedIn", "acc-li-1"), LINE("Outlook", "acc-ol-1")] }
  }
};
/** @param {Partial<Sequence>} [seq] @param {{ [key: string]: unknown, "@members"?: { [userId: string]: MemberRow } }} [more] @param {JobPerson[]} [people] */
const world = (seq = {}, more = {}, people = [YSOLDE], runs = {}) =>
  memoryDb({
    "@members": MEMBERS,
    "x.sequences": {
      v: 1,
      d: {
        list: [
          {
            id: "s1",
            name: "Planners",
            need: null,
            owner: "user-1",
            state: "active",
            sent: 0,
            steps: [
              { ch: "out", d: 0, b: "Hello {first}, a planner role.", subj: "A planner role" },
              { ch: "out", d: 4, b: "{first}, a follow-up." }
            ],
            ...seq
          }
        ],
        enrolled: { s1: people.map(p => p.id) },
        runs: { s1: runs },
        tests: []
      }
    },
    data: { v: 1, d: { people } },
    ...more
  });
/* The messaging connector: dry runs unless live; it writes down each send. */
/** @param {(input: { channel: string, to: string, text: string, account?: string }) => Answer | Promise<Answer>} [answer] @param {string[]} [ids] @param {boolean} [live] */
const messaging = (answer = () => ({ id: "m-1", state: "dry-run" }), ids = ["email", "network"], live = false) => {
  const sends = [];
  return {
    sends,
    live: async () => ({ live }),
    channels: async () => ids.map(id => ({ id, label: id })),
    send: async input => {
      sends.push(input);
      return answer(input);
    }
  };
};
/** @returns {Answer} */
const SENT = () => ({ id: "m-1", state: "sent" });
const run = (db, m, now = WEDNESDAY, /** @type {Hours | undefined} */ hours = undefined) =>
  runSequences({ db, messaging: m, now, hours });
/* A page saves its copy of the sequences as this user; an answer that refuses it throws. */
const savePage = async (db, user, email, body) => {
  const put = stateRoutes.find(r => r.method === "PUT");
  assert.ok(put);
  const ctx = {
    requestId: "test",
    twin: false,
    db,
    query: new URLSearchParams(),
    params: { key: "x.sequences" },
    url: new URL("http://localhost/api/v3/state/x.sequences"),
    req: {
      method: "PUT",
      headers: { "x-vibe-auth-via": "session", "x-vibe-user-id": user, "x-vibe-user-email": email }
    },
    readJson: async () => body,
    json: (status, b) => {
      throw Object.assign(new Error(`json ${status}`), { sent: b });
    },
    fail: (code, message) => {
      throw Object.assign(new Error(message), { code });
    }
  };
  await put.handler(ctx);
};
const runOf = (db, id = "roster-1") => db.doc("x.sequences").d.runs.s1[id];

test("the job reads the screen's { v, d } document; with real sending off every step goes in turn as a dry run, never counted as sent", async () => {
  const db = world(),
    m = messaging();
  const out = await run(db, m);
  assert.equal(out.ok, true, out.note);
  assert.deepEqual(m.sends, [
    { channel: "email", to: "ysolde.vantreck@example.test", text: "Hello Ysolde, a planner role." }
  ]);
  assert.equal(db.doc("x.sequences").v, 1, "written back in the envelope it was read in");
  assert.deepEqual(runOf(db).steps[0], {
    ch: "out",
    at: "12:03",
    on: WEDNESDAY.toISOString(),
    dry: true,
    by: "timer",
    channel: "email",
    to: "ysolde.vantreck@example.test"
  });
  await run(db, m, new Date("2026-12-14T09:03:00Z"));
  assert.deepEqual(
    m.sends.map(x => x.text),
    ["Hello Ysolde, a planner role.", "Ysolde, a follow-up."],
    "the dry run of step 1 moves the person to step 2"
  );
  assert.equal(runOf(db).steps[1].dry, true);
  assert.equal(db.doc("x.sequences").d.list[0].sent, 0);
});

test("with real sending on, a person whose step 1 went as a dry run only gets step 1 for real, never step 2 first", async () => {
  const dryRun = { ch: "out", at: "12:03", on: "2026-12-01T11:03:00.000Z", dry: true, by: "timer" };
  const db = world({}, OWNED, [YSOLDE], { "roster-1": { steps: { 0: dryRun } } }),
    m = messaging(SENT, undefined, true);
  await run(db, m);
  assert.deepEqual(
    m.sends.map(x => x.text),
    ["Hello Ysolde, a planner role."]
  );
  assert.equal(runOf(db).steps[0].dry, false);
  assert.equal(runOf(db).steps[1], undefined);
});

test("a step claimed whose answer was never written is never sent again: it may have gone", async () => {
  const db = world({}, {}, [YSOLDE], {
    "roster-1": { steps: { 0: { ch: "out", at: "12:03", on: "2026-12-01T11:03:00.000Z", by: "timer" } } }
  });
  for (const live of [false, true]) {
    const m = messaging(SENT, undefined, live);
    await run(db, m);
    assert.equal(m.sends.length, 0);
    assert.equal(runOf(db).held, "step 1 may have gone: its answer was not written");
  }
});

test("Weekdays only: nothing on Saturday; the Monday after, step 1 goes", async () => {
  const db = world(),
    m = messaging();
  assert.match((await run(db, m, SATURDAY)).note, /0 steps due/);
  assert.equal(m.sends.length, 0);
  await run(db, m, new Date("2026-12-14T11:03:00Z"));
  assert.equal(m.sends.length, 1);
});

test("Ask me before each send on: nothing goes, the step waits with its reason", async () => {
  const db = world({ rules: [true, true, true, true] }),
    m = messaging();
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).held, 'waiting for approval: the rule "Ask me before each send" is on');
  assert.deepEqual(runOf(db).steps, {});
});

test("a {variable} with no value holds the step: nothing is sent with a variable taken out", async () => {
  const db = world({ steps: [{ ch: "out", d: 0, b: "Hello {first}, a role in {sector}." }] }),
    m = messaging();
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).held, "no value for {sector}");
});

test("a channel the connector does not offer holds the step: no other channel instead", async () => {
  const db = world({ steps: [{ ch: "msg", d: 0, b: "Hello {first}." }] }),
    m = messaging(undefined, ["email"]);
  await run(db, m);
  assert.equal(m.sends.length, 0, "no e-mail instead of the network message");
  assert.equal(runOf(db).held, "the messaging connector offers no channel for msg steps");
});

test("a need closed, or known by its place only, holds the step", async () => {
  const needs = { "x.needs": { v: "1.1", d: [{ uid: "n-1", need: "Planner", state: "closed" }] } };
  /** @type {[Partial<Sequence>, string][]} */
  const cases = [
    [{ need: 0, needId: "n-1" }, "its need is closed"],
    [{ need: 0 }, "its need is not linked for certain: make the sequence again"]
  ];
  for (const [seq, why] of cases) {
    const db = world(seq, needs),
      m = messaging();
    await run(db, m);
    assert.equal(m.sends.length, 0);
    assert.equal(runOf(db).held, why);
  }
});

test("a send that throws marks the step failed, and the next tick sends nothing", async () => {
  const db = world(),
    m = messaging(() => {
      throw new Error("the service did not answer");
    });
  const out = await run(db, m);
  assert.equal(out.ok, false);
  assert.equal(runOf(db).steps[0].failed, "the service did not answer");
  await run(db, m);
  assert.equal(m.sends.length, 1, "never sent a second time");
  assert.equal(runOf(db).held, "step 1 failed: the service did not answer");
});

test("a real send counts as sent", async () => {
  const db = world(),
    m = messaging(SENT);
  await run(db, m);
  assert.equal(runOf(db).steps[0].dry, false);
  assert.equal(db.doc("x.sequences").d.list[0].sent, 1);
});

test("the owner: {me} is the owner's first name; with real sending on a step goes from the owner's own account, else it waits", async () => {
  const steps = [{ ch: "out", d: 0, b: "Hello {first}, a planner role. {me}" }];
  const db = world({ steps }),
    m = messaging(SENT, undefined, true);
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).held, "the owner's own Outlook account is not connected");
  await run(world({ steps }, OWNED), m);
  assert.deepEqual(m.sends, [
    {
      channel: "email",
      to: "ysolde.vantreck@example.test",
      text: "Hello Ysolde, a planner role. Ines",
      account: "acc-ol-1"
    }
  ]);
});

test("the settings' hours: outside them nothing goes; inside them the step goes, its time on their zone's clock", async () => {
  const db = world(),
    hours = { start: "05:00", end: "06:30", time_zone: "America/New_York" };
  assert.match((await run(db, messaging(), SATURDAY, hours)).note, /^0 steps due/);
  await run(db, messaging(), WEDNESDAY, hours);
  assert.equal(runOf(db).steps[0].at, "06:03");
});

test("a sequence with no owner, or an owner who is not a member, waits", async () => {
  for (const [owner, why] of [
    [null, "edit and save this sequence to send it from your own account"],
    ["user-gone", "its owner is not a member of the team"]
  ]) {
    const db = world({ owner }),
      m = messaging();
    await run(db, m);
    assert.equal(m.sends.length, 0);
    assert.equal(runOf(db).held, why);
  }
});

test("{sector} is the sector of the need's client, read by ids through the need's CRM request; a need with none waits", async () => {
  const steps = [{ ch: "out", d: 0, b: "Hello {first}, a {title} role in {sector}." }];
  const need = boId => ({
    "x.needs": {
      v: "1.1",
      d: [{ uid: "n-1", need: "Planner", client: "Invented Grid", state: "open", ...(boId ? { boId } : {}) }]
    },
    "@sectors": { 7: "energy grid", 8: "-1" }
  });
  const db = world({ steps, need: 0, needId: "n-1" }, need("opportunity:7")),
    m = messaging();
  await run(db, m);
  assert.deepEqual(
    m.sends.map(x => x.text),
    ["Hello Ysolde, a Planner role in energy grid."]
  );
  for (const boId of [null, "opportunity:8", "opportunity:9"]) {
    const other = world({ steps, need: 0, needId: "n-1" }, need(boId)),
      m2 = messaging();
    await run(other, m2);
    assert.equal(
      m2.sends.length,
      0,
      `${boId}: a need made by hand names its client by name only; "-1" is none; a request the copy does not hold`
    );
    assert.equal(runOf(other).held, "no value for {sector}");
  }
});

test("two runs at once: the step goes once", async () => {
  const db = world(),
    m = messaging(async () => {
      await new Promise(r => setTimeout(r, 5));
      return { id: "m-1", state: "dry-run" };
    });
  await Promise.all([run(db, m), run(db, m)]);
  assert.equal(m.sends.length, 1);
});

test("a rule changed between the plan and the claim is read at the claim: approval turned on meanwhile, nothing goes", async () => {
  const db = world(),
    m = messaging();
  m.channels = async () => {
    db.doc("x.sequences").d.list[0].rules = [true, true, true, true];
    return [{ id: "email", label: "email" }];
  }; /* a person turns it on meanwhile */
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db)?.steps?.[0], undefined, "not claimed: the next run plans it again, and holds it");
});

test("the window is read again right before each send: past 17:00 in the middle of a run, the rest wait", async () => {
  const people = [1, 2, 3].map(k => ({ ...YSOLDE, id: `roster-${k}`, email: `inv${k}@example.test` }));
  const db = world({}, {}, people),
    m = messaging(),
    times = [new Date("2026-12-09T15:59:00Z")];
  const out = await runSequences({
    db,
    messaging: m,
    now: new Date("2026-12-09T15:58:00Z"),
    clock: () => times.shift() ?? new Date("2026-12-09T16:01:00Z")
  });
  assert.equal(m.sends.length, 1);
  assert.match(out.note, /2 back to wait/);
  assert.deepEqual(
    ["roster-2", "roster-3"].map(id => db.doc("x.sequences").d.runs.s1[id].steps[0]),
    [undefined, undefined],
    "taken back: they go at the next run inside the window"
  );
});

test("a page saving an older copy without the job's records takes none away: the step is not sent again", async () => {
  const sent = { ch: "out", at: "12:03", on: WEDNESDAY.toISOString(), by: "timer", dry: false };
  const db = world({}, {}, [YSOLDE], { "roster-1": { steps: { 0: sent } } }),
    m = messaging();
  const stale = structuredClone(db.doc("x.sequences"));
  stale.d.runs = {};
  await savePage(db, "user-1", "user-1@example.test", { value: stale, gen: MIN_GEN });
  assert.deepEqual(runOf(db).steps[0], sent);
  await run(db, m);
  assert.equal(m.sends.length, 0);
});

test("a sequence's people or runs keyed by a name an object's prototype answers to are left alone: nothing pollutes, the others go", async () => {
  const db = world(),
    m = messaging();
  db.doc("x.sequences").d.enrolled.s1 = [
    "__proto__",
    "constructor",
    "roster-1"
  ]; /* no run of theirs yet: runs.s1["__proto__"] would be Object.prototype */
  await run(db, m);
  assert.equal({}.held, undefined);
  assert.equal({}.steps, undefined);
  assert.equal("held" in Object, false);
  assert.deepEqual(
    m.sends.map(x => x.to),
    ["ysolde.vantreck@example.test"]
  );
});

test("each send is read again on fresh data right before it goes: approval turned on, or the person stopped, after the claim: it waits", async () => {
  for (const change of [
    D => {
      D.list[0].rules = [true, true, true, true];
    },
    D => {
      D.runs.s1["roster-2"].stopped = true;
    }
  ]) {
    const people = [1, 2].map(k => ({ ...YSOLDE, id: `roster-${k}`, email: `inv${k}@example.test` }));
    const db = world({}, {}, people),
      m = messaging(() => {
        change(db.doc("x.sequences").d);
        return { id: "m-1", state: "dry-run" };
      });
    await run(db, m);
    assert.equal(m.sends.length, 1, "the second send waits");
    assert.equal(db.doc("x.sequences").d.runs.s1["roster-2"].steps[0], undefined, "its claim is taken back");
  }
});

test("a person enrolled under a name an object answers to (toString) is left alone: nothing is written on its prototype", async () => {
  const db = world(),
    m = messaging();
  db.doc("x.sequences").d.enrolled.s1 = ["toString", "valueOf", "roster-1"];
  await run(db, m);
  assert.equal("held" in Object.prototype.toString, false);
  assert.equal("held" in Object.prototype.valueOf, false);
  assert.deepEqual(
    m.sends.map(x => x.to),
    ["ysolde.vantreck@example.test"]
  );
});

test("each rule keeps its own default when the saved list is short: [true] keeps Weekdays only on, nothing on Saturday", async () => {
  const db = world({ rules: [true] }),
    m = messaging();
  await run(db, m, SATURDAY);
  assert.equal(m.sends.length, 0);
});

test("two people of the data with the id a step goes to: the step waits, never picking one", async () => {
  const db = world({}, {}, [YSOLDE, { ...YSOLDE, email: "another.person@example.test" }]),
    m = messaging();
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).held, "two people share this id");
});

test("a person added on the People screen (ui.people) is one of the people: their step goes; the same id in data is that line, and an id added twice waits", async () => {
  const added = (...people) => ({
    "ui.people": { v: 1, d: { person: null, removed: {}, added: people } },
    data: { v: 1, d: { people: [] } }
  });
  const db = world({}, added(YSOLDE)),
    m = messaging();
  await run(db, m);
  assert.deepEqual(
    m.sends.map(x => x.to),
    [YSOLDE.email]
  );
  const both = world({}, { "ui.people": { v: 1, d: { added: [{ ...YSOLDE, email: "an.older.copy@example.test" }] } } }),
    m2 = messaging();
  await run(both, m2);
  assert.deepEqual(
    m2.sends.map(x => x.to),
    [YSOLDE.email],
    "the line of data is the person, as the page shows them"
  );
  const twice = world({}, added(YSOLDE, { ...YSOLDE, email: "another.person@example.test" })),
    m3 = messaging();
  await run(twice, m3);
  assert.equal(m3.sends.length, 0);
  assert.equal(runOf(twice).held, "two people share this id");
});

test("a person removed on the People screen gets nothing more: removed wins over data and the People screen's own list", async () => {
  const removed = { "roster-1": { at: "2026-12-08T10:00:00.000Z" } };
  for (const more of [
    { "ui.people": { v: 1, d: { removed } } },
    { "ui.people": { v: 1, d: { added: [YSOLDE], removed } }, data: { v: 1, d: { people: [] } } }
  ]) {
    const db = world({}, more),
      m = messaging();
    await run(db, m);
    assert.equal(m.sends.length, 0);
    assert.equal(runOf(db).held, "removed on the People screen");
  }
});

test("a person taken out of the sequence after the claim gets nothing: the claim is taken back", async () => {
  const people = [1, 2].map(k => ({ ...YSOLDE, id: `roster-${k}`, email: `inv${k}@example.test` }));
  const db = world({}, {}, people),
    m = messaging(() => {
      db.doc("x.sequences").d.enrolled.s1 = ["roster-1"];
      return { id: "m-1", state: "dry-run" };
    });
  await run(db, m);
  assert.equal(m.sends.length, 1);
  assert.equal(db.doc("x.sequences").d.runs.s1["roster-2"].steps[0], undefined);
});

test("a sequence that names its need by id only (need null) still has its need read: closed, it waits", async () => {
  const db = world(
      { need: null, needId: "n-1" },
      { "x.needs": { v: "1.1", d: [{ uid: "n-1", need: "Planner", state: "closed" }] } }
    ),
    m = messaging();
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).held, "its need is closed");
});

test("one id in two found documents: the step waits, never picking one", async () => {
  const rec = email => ({
    person: {
      name: "Ysolde Vantreck",
      firstName: "Ysolde",
      email,
      linkedin: "https://www.linkedin.com/in/inv-ysolde-vantreck"
    }
  });
  const db = world(
      {},
      {
        "x.found.0": { v: "1.1", d: { "pdl-1": rec("ysolde.vantreck@example.test") } },
        "x.found.1": { v: "1.1", d: { "pdl-1": rec("someone.else@example.test") } }
      },
      [{ id: "pdl-1", xf: 1 }]
    ),
    m = messaging();
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db, "pdl-1").held, "two people share this id");
});

test("right before each send the owner's account is read again: disconnected after the claim, the step waits", async () => {
  const members = structuredClone(OWNED["@members"]),
    people = [1, 2].map(k => ({ ...YSOLDE, id: `roster-${k}`, email: `inv${k}@example.test` }));
  const db = world({}, { "@members": members }, people);
  const m = messaging(
    () => {
      const line = members["user-1"].accounts.find(a => a.product === "Outlook");
      assert.ok(line);
      line.state = "stopped";
      return { id: "m-1", state: "sent" };
    },
    undefined,
    true
  );
  await run(db, m);
  assert.equal(m.sends.length, 1);
  assert.equal(db.doc("x.sequences").d.runs.s1["roster-2"].steps[0], undefined, "its claim is taken back");
});

test("a person a rule of contact refuses is held with that rule's words: do not contact in the CRM", async () => {
  const db = world({}, {}, [{ ...YSOLDE, linkedin: "https://www.linkedin.com/in/ysolde-dnc" }]),
    m = messaging();
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).held, "marked do not contact in the CRM");
});

test("the team's limit a day: with e-mails at 1 a day and 3 people due, 1 goes and 2 wait, today and at the next tick", async () => {
  const people = [1, 2, 3].map(k => ({
    id: `roster-${k}`,
    firstName: `Inv${k}`,
    email: `inv${k}@example.test`,
    linkedin: `https://www.linkedin.com/in/inv-${k}`
  }));
  const db = world({}, { "x.team": { v: 1, d: { rules: { lim: { inv: 20, msg: 40, inm: 25, mail: 1 } } } } }, people),
    m = messaging(SENT);
  const out = await run(db, m);
  assert.equal(m.sends.length, 1);
  assert.match(out.note, /1 sent, 2 held/);
  assert.deepEqual(
    ["roster-2", "roster-3"].map(id => db.doc("x.sequences").d.runs.s1[id].held),
    Array(2).fill("the team's limit of 1 a day is reached")
  );
  await run(db, m, new Date("2026-12-09T13:00:00Z"));
  assert.equal(m.sends.length, 1);
});

test("a person whose stage is Replied is stopped in the sequence: nothing more goes to them", async () => {
  const db = world({}, {}, [{ ...YSOLDE, stage: "Replied" }]),
    m = messaging();
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).stopped, "replied");
  assert.equal(runOf(db).held, "the person replied");
});

test("who the person is comes from every field that can hold their LinkedIn: one under linkedin_url who is do not contact gets nothing", async () => {
  const { linkedin, ...noLink } = YSOLDE;
  const db = world({}, {}, [{ ...noLink, linkedin_url: "https://www.linkedin.com/in/inv-ysolde-dnc" }]),
    m = messaging();
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).held, "marked do not contact in the CRM");
});

test("a person whose LinkedIn handle cannot be found waits: the rules of contact cannot be checked", async () => {
  const { linkedin, ...noLink } = YSOLDE;
  const db = world({}, {}, [noLink]),
    m = messaging();
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).held, "who this is is unknown, so the rules of contact cannot be checked");
});

test("an e-mail to an address the CRM marks do not contact is not sent", async () => {
  const db = world({}, {}, [{ ...YSOLDE, email: "ysolde.dnc@example.test" }]),
    m = messaging();
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).held, "marked do not contact in the CRM");
});

/* Step 1 went for real five days ago; step 2 is due. The connector answers whether the person wrote back since. */
/** @type {{ [person: string]: PersonRun }} */
const SENT_STEP1 = {
  "roster-1": {
    steps: {
      0: {
        ch: "out",
        at: "12:03",
        on: "2026-12-04T11:03:00.000Z",
        dry: false,
        by: "timer",
        channel: "email",
        to: "ysolde.vantreck@example.test",
        account: "acc-ol-1"
      }
    }
  }
};
const asking = replied => {
  const m = messaging(SENT, undefined, true);
  m.asked = [];
  m.repliedSince = async q => {
    m.asked.push(q);
    return replied(q);
  };
  return m;
};

test("before a later step, the connector is asked once whether the person wrote back: a reply stops them, no reply lets the step go", async () => {
  const stopped = world({}, OWNED, [YSOLDE], structuredClone(SENT_STEP1)),
    m = asking(() => ({ replied: true }));
  await run(stopped, m);
  assert.deepEqual(m.asked, [
    { channel: "email", to: "ysolde.vantreck@example.test", since: "2026-12-04T11:03:00.000Z", account: "acc-ol-1" }
  ]);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(stopped).stopped, "replied");
  assert.equal(runOf(stopped).held, "the person replied");
  const goes = world({}, OWNED, [YSOLDE], structuredClone(SENT_STEP1)),
    n = asking(() => ({ replied: false }));
  await run(goes, n);
  assert.deepEqual(
    n.sends.map(x => x.text),
    ["Ysolde, a follow-up."]
  );
  await run(goes, n, new Date("2026-12-09T13:00:00Z"));
  assert.equal(n.asked.length, 1, "nothing due: nothing asked");
});

test("a reply check that fails, or a connector that cannot tell, holds the step", async () => {
  const failing = world({}, OWNED, [YSOLDE], structuredClone(SENT_STEP1)),
    m = asking(() => {
      throw new Error("the service did not answer");
    });
  await run(failing, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(failing).held, "could not check for a reply: the service did not answer");
  const blind = world({}, OWNED, [YSOLDE], structuredClone(SENT_STEP1)),
    n = messaging(SENT, undefined, true);
  await run(blind, n);
  assert.equal(n.sends.length, 0);
  assert.equal(runOf(blind).held, "the messaging connector cannot tell whether they replied");
});

test("a LinkedIn step is checked on the very address messaged: a handle and a link naming two people hold the step", async () => {
  const db = world({ steps: [{ ch: "msg", d: 0, b: "Hello {first}." }] }, {}, [
      { ...YSOLDE, handle: "inv-ysolde-vantreck", linkedin: "https://www.linkedin.com/in/inv-other-dnc" }
    ]),
    m = messaging();
  await run(db, m);
  assert.equal(m.sends.length, 0, "never cleared on one person and sent to another");
  assert.equal(runOf(db).held, "this person's LinkedIn details don't agree");
});

test("a later step is claimed only when its reply check ran in this run: one freed place under the 25 a run is not filled unchecked", async () => {
  const people = Array.from({ length: 26 }, (_, k) => ({
    ...YSOLDE,
    id: `roster-${k + 1}`,
    linkedin: `https://www.linkedin.com/in/inv-${k + 1}`
  }));
  const runs = Object.fromEntries(people.map(p => [p.id, structuredClone(SENT_STEP1["roster-1"])]));
  const db = world({}, OWNED, people, runs);
  const m = asking(() => {
    db.doc("x.sequences").d.runs.s1["roster-1"].stopped = true;
    return { replied: false };
  }); /* another writer stops one person meanwhile */
  await run(db, m);
  assert.equal(m.asked.length, 25, "the 25 that may go this run are asked, no more");
  assert.equal(m.sends.length, 24);
  assert.equal(
    db.doc("x.sequences").d.runs.s1["roster-26"].steps[1],
    undefined,
    "the 26th was not checked: it waits for the next run"
  );
});

test("the reply check asks with the address and the account the first real send went with; a record without them holds the step", async () => {
  const moved = world({}, OWNED, [{ ...YSOLDE, email: "ysolde.new@example.test" }], structuredClone(SENT_STEP1)),
    m = asking(() => ({ replied: false }));
  await run(moved, m);
  assert.deepEqual(
    m.asked,
    [{ channel: "email", to: "ysolde.vantreck@example.test", since: "2026-12-04T11:03:00.000Z", account: "acc-ol-1" }],
    "the address the first step went to, not the one on the profile now"
  );
  const runs = structuredClone(SENT_STEP1);
  delete runs["roster-1"].steps[0].account;
  const unknown = world({}, OWNED, [YSOLDE], runs),
    n = asking(() => ({ replied: false }));
  await run(unknown, n);
  assert.equal(n.asked.length + n.sends.length, 0);
  assert.equal(runOf(unknown).held, "could not check for a reply: the address or the account of a send is not known");
});

test("the rules of contact are read again right before each send: a person marked do not contact after the claim gets nothing", async () => {
  const people = [1, 2].map(k => ({
    ...YSOLDE,
    id: `roster-${k}`,
    email: `inv${k}@example.test`,
    linkedin: `https://www.linkedin.com/in/inv-${k}`
  }));
  const db = world({}, {}, people),
    m = messaging(() => {
      db.dnc.add("inv-2");
      return { id: "m-1", state: "dry-run" };
    });
  await run(db, m);
  assert.equal(m.sends.length, 1);
  assert.equal(db.doc("x.sequences").d.runs.s1["roster-2"].steps[0], undefined, "its claim is taken back");
});

test("the reply check asks of every address and account a send of the sequence went with, not only the first", async () => {
  const runs = structuredClone(SENT_STEP1),
    steps = [...world().doc("x.sequences").d.list[0].steps, { ch: "out", d: 4, b: "{first}, a last word." }];
  runs["roster-1"].steps[1] = {
    ...runs["roster-1"].steps[0],
    on: "2026-12-08T11:03:00.000Z",
    to: "ysolde.second@example.test"
  };
  const db = world({ steps }, OWNED, [YSOLDE], runs),
    m = asking(() => ({ replied: false }));
  await run(db, m, new Date("2026-12-14T09:30:00Z"));
  assert.deepEqual(
    m.asked.map(q => q.to),
    ["ysolde.vantreck@example.test", "ysolde.second@example.test"]
  );
  assert.equal(m.sends.length, 1);
});

test("a teammate takes over a running sequence: a person's later step goes only from the account their earlier steps went from, else it waits with why; never from the new owner's account", async () => {
  const JORIS = {
    "user-2": {
      id: "member-2",
      name: "Joris Malden",
      accounts: [{ ...LINE("Outlook", "acc-ol-2"), memberId: "member-2" }]
    }
  };
  const moved = world(
      { owner: "user-2" },
      { "@members": { ...OWNED["@members"], ...JORIS } },
      [YSOLDE],
      structuredClone(SENT_STEP1)
    ),
    m = asking(() => ({ replied: false }));
  await run(moved, m);
  assert.deepEqual(m.sends, [], "nothing from Joris's account to a person Ines wrote to");
  assert.match(
    runOf(moved).held,
    /^their earlier steps went from another Outlook account than the owner's connected one/
  );
  const both = {
    "user-2": {
      ...JORIS["user-2"],
      accounts: [
        ...JORIS["user-2"].accounts,
        { ...LINE("Outlook", "acc-ol-1"), id: "conn-ol-1b", memberId: "member-2" }
      ]
    }
  };
  const kept = world(
      { owner: "user-2" },
      { "@members": { ...OWNED["@members"], ...both } },
      [YSOLDE],
      structuredClone(SENT_STEP1)
    ),
    k = asking(() => ({ replied: false }));
  await run(kept, k);
  assert.deepEqual(
    k.sends.map(x => x.account),
    ["acc-ol-1"],
    "the owner's own line with that account: the step goes from it"
  );
});

test("right before each send the person's stage is read again: Replied after the claim, nothing more goes to them", async () => {
  const people = [1, 2].map(k => ({
    ...YSOLDE,
    id: `roster-${k}`,
    email: `inv${k}@example.test`,
    linkedin: `https://www.linkedin.com/in/inv-${k}`
  }));
  const db = world({}, {}, people),
    m = messaging(() => {
      db.doc("data").d.people[1].stage = "Replied";
      return { id: "m-1", state: "dry-run" };
    });
  await run(db, m);
  assert.equal(m.sends.length, 1);
  assert.equal(db.doc("x.sequences").d.runs.s1["roster-2"].steps[0], undefined, "its claim is taken back");
});

test("the day's limit counts claims not answered yet: one left, two runs at once, one send", async () => {
  const people = [1, 2].map(k => ({
    ...YSOLDE,
    id: `roster-${k}`,
    email: `inv${k}@example.test`,
    linkedin: `https://www.linkedin.com/in/inv-${k}`
  }));
  const db = world({}, { "x.team": { v: 1, d: { rules: { lim: { inv: 20, msg: 40, inm: 25, mail: 1 } } } } }, people);
  const m = messaging(async () => {
    await new Promise(r => setTimeout(r, 5));
    return { id: "m-1", state: "sent" };
  });
  await Promise.all([run(db, m), run(db, m)]);
  assert.equal(m.sends.length, 1);
});

test("a person due in two sequences gets one step this run; the next run, Skip people contacted in 90 days holds the other", async () => {
  /* the team's wait between contacts at 0 days: only the sequence's own rule can hold them (the wait would hold them first) */
  const db = world({}, { ...OWNED, "x.team": { v: 1, d: { rules: { wait: 0 } } } }),
    m = messaging(SENT, undefined, true),
    D = db.doc("x.sequences").d;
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
  const steps = [
    { ch: "inv", d: 0, b: "Hello {first}, can we connect?" },
    { ch: "msg", d: 3, b: "Thank you for connecting, {first}.", cond: "Once the invitation is accepted" }
  ];
  const db = world({ steps }, OWNED);
});

const INVITE = [
  { ch: "inv", d: 0, b: "Hello {first}, can we connect?" },
  { ch: "msg", d: 3, b: "Thank you for connecting, {first}.", cond: "Once the invitation is accepted" }
];
const LINK = "https://www.linkedin.com/in/inv-ysolde-vantreck";

test("a message that waits for an accepted invitation goes only once the connector says they are connected, asked once a day", async () => {
  const db = world({ steps: INVITE }, OWNED);
  let accepted = false;
  const m = asking(() => ({ replied: false }));
  m.channels = async () => ["email", "linkedin", "invitation"].map(id => ({ id, label: id }));
  m.checked = [];
  m.connectedWith = async q => {
    m.checked.push(q);
    return { connected: accepted, invited: false };
  };
  await run(db, m);
  assert.deepEqual(m.sends, [
    { channel: "invitation", to: LINK, text: "Hello Ysolde, can we connect?", account: "acc-li-1" }
  ]);
  assert.equal(m.checked.length, 1, "asked once before the invitation: not connected, not invited");
  await run(db, m, new Date("2026-12-14T09:30:00Z"));
  assert.deepEqual(
    m.checked[1],
    { to: LINK, account: "acc-li-1" },
    "asked with the address and the account the invitation went with"
  );
  assert.equal(m.sends.length, 1);
  assert.equal(runOf(db).held, "waiting for the invitation to be accepted");
  await run(db, m, new Date("2026-12-14T15:00:00Z"));
  assert.equal(m.checked.length, 2, "asked again a day later, not at every run");
  accepted = true;
  await run(db, m, new Date("2026-12-15T09:31:00Z"));
  assert.deepEqual(
    m.sends.map(x => x.channel),
    ["invitation", "linkedin"],
    "the own accounts' connector names its network messages linkedin"
  );
  assert.equal(runOf(db).accepted, true);
  assert.equal(runOf(db).steps[1].dry, false);
});

test("with the dry-run connector a dry run stops at a step that waits for an accepted invitation: no dry-run invitation is accepted", async () => {
  const db = world({ steps: INVITE }),
    m = dryRun();
  await run(db, m);
  await run(db, m, new Date("2026-12-14T09:30:00Z"));
  assert.deepEqual(
    m.records().map(r => r.channel),
    ["invitation"]
  );
  assert.equal(runOf(db).steps[1], undefined);
  assert.equal(runOf(db).held, "waiting for the invitation to be accepted");
});

test("a network message to a person who is not a connection (not-yet) is not recorded and is asked again a day later", async () => {
  const db = world({ steps: [{ ch: "msg", d: 0, b: "Hello {first}." }] }, OWNED);
  const m = messaging(
    () => {
      throw new ConnectorError("not-yet", "not connected on LinkedIn yet: a message can go once they accept");
    },
    ["email", "linkedin"],
    true
  );
  await run(db, m);
  assert.equal(runOf(db).steps[0], undefined);
  assert.equal(runOf(db).held, "not connected on LinkedIn yet: a message can go once they accept");
  await run(db, m, new Date("2026-12-09T15:00:00Z"));
  assert.equal(m.sends.length, 1, "not asked again the same day");
});
/* An invitation step about to go for real, with the connector's answer about the person (connectedWith). */
/** @param {(asked: number) => unknown} answer @param {(input: { to: string }) => Answer | Promise<Answer>} [send] */
const inviting = (answer, send = SENT) => {
  const m = asking(() => ({ replied: false }));
  m.channels = async () => ["email", "linkedin", "invitation"].map(id => ({ id, label: id }));
  m.checked = [];
  m.connectedWith = async q => {
    m.checked.push(q);
    return answer(m.checked.length);
  };
  const answerSend = m.send;
  m.send = async x => (x.channel === "invitation" ? (m.sends.push(x), send(x)) : answerSend(x));
  return m;
};

test("an invitation to a person already connected is not sent: the step is done and accepted, and the next one goes after its reply check", async () => {
  const db = world({ steps: INVITE }, OWNED),
    m = inviting(() => ({ connected: true, invited: false }));
  await run(db, m);
  assert.equal(m.sends.length, 0, "no invitation to a connection");
  assert.deepEqual(m.checked, [{ to: LINK, account: "acc-li-1" }]);
  assert.equal(runOf(db).steps[0].already, "connected");
  assert.equal(runOf(db).accepted, true);
  assert.equal(db.doc("x.sequences").d.list[0].sent, 0, "not counted as sent");
  await run(db, m, new Date("2026-12-14T09:30:00Z"));
  assert.deepEqual(
    m.sends.map(x => x.channel),
    ["linkedin"]
  );
  assert.equal(m.asked.length, 1, "the reply check still ran");
});

test("an invitation to a person already invited is not sent again: the step counts as sent and waits for acceptance as usual", async () => {
  const db = world({ steps: INVITE }, OWNED),
    m = inviting(() => ({ connected: false, invited: true }));
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).steps[0].already, "invited");
  assert.equal(runOf(db).steps[0].dry, false);
  await run(db, m, new Date("2026-12-14T09:30:00Z"));
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).held, "waiting for the invitation to be accepted");
});

test("an invitation the provider refuses for another reason stays failed", async () => {
  const db = world({ steps: INVITE }, OWNED),
    m = inviting(
      () => ({ connected: false, invited: false }),
      () => {
        throw new ConnectorError("refused", "Unipile refused a LinkedIn invitation (422): cannot_resend_yet");
      }
    );
  await run(db, m);
  assert.equal(m.sends.length, 1);
  assert.match(runOf(db).steps[0].failed, /cannot_resend_yet/);
});

test("a live invitation through a connector that cannot tell who is already connected waits: it is never sent blind", async () => {
  const db = world({ steps: INVITE }, OWNED),
    m = messaging(SENT, ["email", "linkedin", "invitation"], true);
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).held, "this connection can't confirm who is already connected");
});

test("a live invitation waits when the connector's answer does not say whether they were already invited", async () => {
  const db = world({ steps: INVITE }, OWNED),
    m = inviting(() => ({ connected: false }));
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).held, "this connection can't confirm whether they are already invited");
});

test("through the own accounts' connector: a profile that states its relationship and no invitation gets the invitation; one that leaves its relationship out waits", async () => {
  const double = await startDouble({ port: 0, apiKey: "invented-unipile-test-key-4c2e" });
  double.acceptSends(true);
  try {
    const env = {
      APP_UNIPILE_DSN: `http://127.0.0.1:${double.port}`,
      APP_UNIPILE_API_KEY: "invented-unipile-test-key-4c2e",
      APP_UNIPILE_KEY_FILE: "/nonexistent",
      APP_LIVE_SENDS: "on"
    };
    const members = { "user-1": { ...MEMBERS["user-1"], accounts: [LINE("LinkedIn", "acc-li-ok")] } };
    /** @type {[string, number, string | undefined][]} */
    const cases = [
      ["inv-bram-tolvaneer", 1, undefined],
      ["inv-wendel-tarrow", 0, "this connection can't confirm whether they are already invited"]
    ];
    for (const [handle, sends, held] of cases) {
      const before = double.sendHits();
      const db = world({ steps: INVITE }, { "@members": members }, [
        { ...YSOLDE, linkedin: `https://www.linkedin.com/in/${handle}` }
      ]);
      await run(db, unipile({ env }));
      assert.equal(double.sendHits() - before, sends, handle);
      assert.equal(runOf(db).held, held, handle);
    }
  } finally {
    await double.close();
  }
});

/* ---------- a messaging connector that runs campaigns of steps itself: each sequence goes as its campaign ----------
   The service is a stand-in that holds what a real one holds (its campaigns, their status and people); the tests read what
   it holds after a run, as the job does: level-triggered. */
const service = (live = true) => {
  const asked = [],
    campaigns = new Map(),
    keys = new Map(),
    ask = (fn, f) => async x => {
      asked.push([fn, x]);
      return f(x);
    };
  const S = {
    asked,
    campaigns,
    on: live,
    live: async () => ({ live: S.on }),
    channels: async () => [
      { id: "network", label: "n" },
      { id: "invitation", label: "i" }
    ],
    send: async () => {
      throw new Error("the timer sent a step itself");
    },
    ensureClient: ask("ensureClient", () => ({ id: "cli_1" })),
    ensureRole: ask("ensureRole", () => ({ id: "rol_1" })),
    startCampaign: ask("startCampaign", x => {
      if (!keys.has(x.key)) {
        const id = `cmp_${keys.size + 1}`;
        keys.set(x.key, id);
        campaigns.set(id, { id, status: "active", accountId: x.accountId, metadata: x.metadata, people: [] });
      }
      return { id: keys.get(x.key), status: campaigns.get(keys.get(x.key)).status };
    }),
    readCampaign: ask("readCampaign", ({ campaignId }) => ({
      id: campaignId,
      status: campaigns.get(campaignId).status
    })),
    setCampaignStatus: ask("setCampaignStatus", ({ campaignId, status }) => {
      campaigns.get(campaignId).status = status;
      return { id: campaignId, status };
    }),
    findCampaigns: ask("findCampaigns", ({ metadata }) => ({
      campaigns: [...campaigns.values()]
        .filter(c => Object.entries(metadata).every(([k, v]) => c.metadata?.[k] === v))
        .map(c => ({ id: c.id, status: c.status, metadata: c.metadata ?? {} }))
    })),
    listPeople: ask("listPeople", ({ campaignId }) => ({
      people: campaigns.get(campaignId).people.map(x => ({
        id: x.id,
        person: x.person,
        active: x.status === "active",
        done: 0,
        state: x.status === "active" ? "going" : "ended",
        reason: x.status === "active" ? null : "taken out of the campaign",
        joinedAt: "2026-12-08T10:00:00.000Z"
      }))
    })),
    addPeople: ask("addPeople", ({ campaignId, people }) => {
      const c = campaigns.get(campaignId);
      return {
        added: people.map(x => {
          const e = { id: `enr_${c.people.length}`, person: x.person, status: "active" };
          c.people.push(e);
          return { id: e.id, person: e.person };
        }),
        skipped: []
      };
    }),
    removePerson: ask("removePerson", ({ campaignId, personId }) => {
      campaigns.get(campaignId).people.find(x => x.id === personId).status = "stopped";
      return { id: personId, status: "stopped" };
    })
  };
  /* a campaign the service holds already, as an earlier run made it */
  S.hold = (id, status, people = [], metadata = { sequence: "s1", key: "k-earlier" }) =>
    campaigns.set(id, {
      id,
      status,
      accountId: "acc-li-1",
      metadata,
      people: people.map(([pid, person, st = "active"]) => ({ id: pid, person, status: st }))
    });
  return S;
};
const NEEDS = {
  "x.needs": {
    v: 1,
    d: [{ uid: "n1", need: "Planner", client: "Brivane", state: "running", jobText: "An invented planner role." }]
  }
};
const CAMPAIGN_STEPS = [
  { ch: "inv", d: 0, b: "" },
  { ch: "msg", d: 3, b: "Hello {first}, about {title}.", cond: "Once the invitation is accepted" }
];
/** @param {Partial<Sequence>} [seq] */
const campaignWorld = (seq = {}, runs = {}, people = [YSOLDE], more = {}) =>
  world({ needId: "n1", steps: CAMPAIGN_STEPS, ...seq }, { ...OWNED, ...NEEDS, ...more }, people, runs);
const BOUND = {
  client: "cli_1",
  role: "rol_1",
  campaign: "cmp_1",
  status: "active",
  owner: "user-1",
  account: "acc-li-1",
  ownerName: "Ines"
};
const fns = m => m.asked.map(([fn]) => fn);
const statusOf = (S, id = "cmp_1") => S.campaigns.get(id).status;
const inIt = (S, id = "cmp_1") =>
  S.campaigns
    .get(id)
    .people.filter(x => x.status === "active")
    .map(x => x.person);

test("a connector that runs campaigns: the timer sends no step; the sequence's client, role and campaign are made once and its people join by their profile link", async () => {
  const db = campaignWorld(),
    S = service();
  const out = await run(db, S);
  assert.equal(out.ok, true, out.note);
  const T = service();
  await run(campaignWorld(), T, WEDNESDAY, { start: "08:30", end: "18:00", time_zone: "America/New_York" });
  const { days: _days, ...asked } = T.asked.find(([fn]) => fn === "startCampaign")[1].schedule;
  assert.deepEqual(asked, { timezone: "America/New_York", start: "08:30", end: "18:00" }, "the settings' own hours");
  const [, role] = S.asked.find(([fn]) => fn === "ensureRole"),
    [, start] = S.asked.find(([fn]) => fn === "startCampaign"),
    [, add] = S.asked.find(([fn]) => fn === "addPeople");
  const { key: roleKey, ...roleAsked } = role,
    { key: campaignKey, ...started } = start;
  assert.deepEqual(roleAsked, {
    clientId: "cli_1",
    title: "Planner",
    description: "An invented planner role.",
    mustHaves: ["Planner"]
  });
  assert.deepEqual(started, {
    roleId: "rol_1",
    accountId: "acc-li-1",
    name: "Planners",
    steps: [{ type: "invitation" }, { type: "message", text: "Hello {first}, about {title}.", delayHours: 72 }],
    schedule: { timezone: "Europe/Brussels", days: ["mon", "tue", "wed", "thu", "fri"], start: "09:00", end: "17:00" },
    metadata: { install: db.doc("@server/install").id, sequence: "s1", key: campaignKey }
  });
  assert.match(roleKey, /^[0-9a-f]{64}$/);
  assert.deepEqual(add, {
    campaignId: "cmp_1",
    people: [{ person: YSOLDE.linkedin, variables: { first: "Ysolde", title: "Planner" } }]
  });
  const runs = db.doc("x.sequences").d.runs.s1;
  assert.deepEqual(runs["@campaign"], {
    client: "cli_1",
    role: "rol_1",
    campaign: "cmp_1",
    status: "active",
    owner: "user-1",
    account: "acc-li-1",
    ownerName: "Ines"
  });
  assert.deepEqual([runs["roster-1"].enrolment, runs["roster-1"].to], ["enr_0", YSOLDE.linkedin]);
  S.asked.length = 0;
  await run(db, S);
  assert.deepEqual(
    fns(S).filter(fn => !["findCampaigns", "readCampaign", "listPeople"].includes(fn)),
    [],
    "made once: a second run only reads"
  );
  assert.deepEqual(inIt(S), [YSOLDE.linkedin]);
});

test("a running sequence whose campaign does not send says why: on the campaign's record, and on the people already in it, never cleared while it waits", async () => {
  const camp = db => db.doc("x.sequences").d.runs.s1["@campaign"];
  const db = campaignWorld({}, { "@campaign": BOUND }),
    S = service(false);
  S.hold("cmp_1", "active", [["enr_0", YSOLDE.linkedin]]);
  await run(db, S);
  assert.equal(statusOf(S), "paused");
  assert.deepEqual(
    [camp(db).status, camp(db).held],
    ["paused", "real sending is off: the campaign starts once it is on"]
  );
  assert.equal(
    runOf(db).held,
    "real sending is off: the campaign starts once it is on",
    "the person already in it is held too, not shown as going"
  );
  S.on = true;
  await run(db, S);
  assert.deepEqual(
    [statusOf(S), camp(db).status, camp(db).held, runOf(db).held],
    ["active", "active", undefined, undefined],
    "resumed: nothing waits"
  );
  const ask = world(
      { needId: "n1", steps: CAMPAIGN_STEPS, rules: [true, true, true, true] },
      { ...OWNED, ...NEEDS },
      [YSOLDE],
      { "@campaign": BOUND }
    ),
    T = service();
  T.hold("cmp_1", "active", [["enr_0", YSOLDE.linkedin]]);
  await run(ask, T);
  assert.equal(camp(ask).held, 'a campaign sends without asking: turn off "Ask me before each send"');
  assert.equal(runOf(ask).held, camp(ask).held);
});

test("a person added on the People screen joins the sequence's campaign by their profile link", async () => {
  const db = campaignWorld({}, {}, [YSOLDE], {
      "ui.people": { v: 1, d: { added: [YSOLDE] } },
      data: { v: 1, d: { people: [] } }
    }),
    S = service();
  const out = await run(db, S);
  assert.equal(out.ok, true, out.note);
  assert.deepEqual(inIt(S), [YSOLDE.linkedin]);
});

test("campaigns obey the live switch: off, nothing starts and the people wait with why; a running campaign is paused, and resumed once it is on", async () => {
  const db = campaignWorld(),
    S = service(false);
  await run(db, S);
  assert.equal(S.campaigns.size, 0);
  assert.equal(runOf(db).held, "real sending is off: the campaign starts once it is on");
  const on = campaignWorld({}, { "@campaign": BOUND }),
    S2 = service(false);
  S2.hold("cmp_1", "active");
  await run(on, S2);
  assert.equal(statusOf(S2), "paused");
  S2.on = true;
  await run(on, S2);
  assert.equal(statusOf(S2), "active");
});

test("a step a campaign cannot take, or a rule it cannot keep, holds the whole sequence with why and starts nothing", async () => {
  /** @type {[Partial<Sequence>, string][]} */
  const cases = [
    [
      { steps: [{ ch: "out", d: 0, b: "Hello {first}." }, ...CAMPAIGN_STEPS.slice(1)] },
      "an e-mail cannot go in a campaign: remove step 1"
    ],
    [{ steps: [{ ch: "inm", d: 0, b: "Hello." }] }, "a paid message cannot go in a campaign: remove step 1"],
    [
      { steps: [{ ch: "inv", d: 0, b: "A note." }, CAMPAIGN_STEPS[1]] },
      "an invitation with a note cannot go in a campaign: remove its note"
    ],
    [
      {
        steps: [
          { ch: "msg", d: 0, b: "Hello {first}." },
          { ch: "msg", d: 3, b: "Again, {first}." }
        ]
      },
      "a campaign starts with an invitation, as a message reaches only people already connected: duplicate this sequence, and its copy starts with one"
    ],
    [{ rules: [true, true, true, true] }, 'a campaign sends without asking: turn off "Ask me before each send"'],
    [{ needId: "n-gone" }, "its need is not found"]
  ];
  for (const [seq, why] of cases) {
    const db = campaignWorld(seq),
      S = service();
    await run(db, S);
    assert.equal(S.campaigns.size, 0, why);
    assert.equal(runOf(db).held, why);
  }
  const db = world({ needId: "n1", steps: CAMPAIGN_STEPS }, { ...NEEDS, "@members": MEMBERS }),
    S = service();
  await run(db, S);
  assert.equal(runOf(db).held, "the owner's own LinkedIn account is not connected");
  assert.equal(S.campaigns.size, 0);
});

test("the campaign follows the sequence: paused, a draft or any other state pauses it, archived stops it, with the switch off too; a person stopped on the page is taken out", async () => {
  for (const [state, want] of [
    ["paused", "paused"],
    ["draft", "paused"],
    ["waiting-for-review", "paused"],
    ["archived", "stopped"]
  ]) {
    const db = campaignWorld({ state }, { "@campaign": BOUND }),
      S = service(false);
    S.hold("cmp_1", "active", [["enr_0", YSOLDE.linkedin]]);
    await run(db, S);
    assert.equal(statusOf(S), want, state);
  }
  const db = campaignWorld({}, { "@campaign": BOUND, "roster-1": { steps: {}, stopped: true } }),
    S = service(false);
  S.hold("cmp_1", "active", [["enr_0", YSOLDE.linkedin]]);
  await run(db, S);
  assert.deepEqual(inIt(S), []);
});

test("a person the rules of contact refuse, or with a {variable} with no value, stays out of the campaign with why", async () => {
  const dnc = { ...YSOLDE, id: "roster-2", linkedin: "https://www.linkedin.com/in/inv-dnc-person" },
    nameless = {
      ...YSOLDE,
      id: "roster-3",
      firstName: "",
      name: "",
      linkedin: "https://www.linkedin.com/in/inv-no-name"
    };
  const db = campaignWorld({}, {}, [YSOLDE, dnc, nameless]),
    S = service();
  await run(db, S);
  assert.deepEqual(inIt(S), [YSOLDE.linkedin]);
  assert.match(runOf(db, "roster-2").held, /contact/i);
  assert.equal(runOf(db, "roster-3").held, "no value for {first}");
});

test("a person the campaign does not take is held with the campaign's own reason: said no stops them for good; another campaign is asked again a day later; any other refusal waits until the sequence or the person changes", async () => {
  const p = (n, extra = {}) => ({
    ...YSOLDE,
    id: `roster-${n}`,
    linkedin: `https://www.linkedin.com/in/inv-skip-${n}`,
    ...extra
  });
  const people = [p(1), p(2), p(3), p(4)],
    why = { 1: "said-no", 2: "in-another-campaign", 3: "text-refused", 4: "some-new-reason" };
  const db = campaignWorld({}, {}, people),
    S = service();
  S.addPeople = async x => {
    S.asked.push(["addPeople", x]);
    return { added: [], skipped: x.people.map(y => ({ person: y.person, reason: why[y.person.slice(-1)] })) };
  };
  const asked = () =>
    S.asked.filter(([fn]) => fn === "addPeople").flatMap(([, x]) => x.people.map(y => y.person.slice(-1)));
  await run(db, S);
  assert.deepEqual(asked(), ["1", "2", "3", "4"]);
  assert.deepEqual(
    [runOf(db, "roster-1").stopped, runOf(db, "roster-1").held],
    ["said no", undefined],
    "said no: stopped, as the screen draws it"
  );
  assert.equal(runOf(db, "roster-2").held, "in another campaign of the team: asked again once a day");
  assert.equal(
    runOf(db, "roster-3").held,
    "the campaign refused the text filled in for them: change the sequence's words"
  );
  assert.equal(runOf(db, "roster-4").held, "the campaign did not take them (some-new-reason): asked again once a day");
  S.asked.length = 0;
  await run(db, S);
  assert.deepEqual(asked(), [], "the same day, nobody is asked again");
  S.asked.length = 0;
  await run(db, S, new Date(WEDNESDAY.getTime() + 864e5));
  assert.deepEqual(asked(), ["2", "4"], "a day later, only the refusals that can change by themselves; said no never");
  S.asked.length = 0;
  const d = db.doc("data").d;
  d.people.find(x => x.id === "roster-3").firstName = "Ysoldé";
  await run(db, S, new Date(WEDNESDAY.getTime() + 2 * 864e5));
  assert.deepEqual(asked(), ["2", "3", "4"], "the person's values changed: asked again");
});

test("a teammate who adds people to a running campaign's sequence does not take it over: the campaign keeps running and they join", async () => {
  const db = campaignWorld({}, { "@campaign": BOUND }),
    S = service();
  S.hold("cmp_1", "active", [["enr_0", YSOLDE.linkedin]]);
  const second = { ...YSOLDE, id: "roster-2", linkedin: "https://www.linkedin.com/in/inv-second-person" };
  db.doc("data").d.people.push(second);
  const saved = structuredClone(db.doc("x.sequences"));
  saved.d.enrolled.s1.push("roster-2");
  await savePage(db, "user-2", "joris@example.test", { value: saved, base: "0", gen: MIN_GEN });
  assert.equal(db.doc("x.sequences").d.list[0].owner, "user-1", "adding people changes no owner");
  await run(db, S);
  assert.equal(statusOf(S), "active");
  assert.deepEqual(inIt(S), [YSOLDE.linkedin, second.linkedin]);
});

test("a campaign stays on the account it was started from: another owner, the owner's account signed in again as another, or disconnected, pauses it and adds nobody", async () => {
  const second = { ...YSOLDE, id: "roster-2", linkedin: "https://www.linkedin.com/in/inv-second-person" };
  const OTHER = {
    "user-2": {
      id: "member-2",
      name: "Joris Malden",
      accounts: [{ ...LINE("LinkedIn", "acc-li-2"), memberId: "member-2" }]
    }
  };
  /** @type {[Partial<Sequence>, { [userId: string]: MemberRow }, string][]} */
  const cases = [
    [
      { owner: "user-2" },
      { ...OWNED["@members"], ...OTHER },
      "Joris changed what this sequence sends, but its campaign can only send from Ines's LinkedIn, the account it started from: start a new sequence to send from Joris's"
    ],
    [
      {},
      { "user-1": { ...MEMBERS["user-1"], accounts: [LINE("LinkedIn", "acc-li-9")] } },
      "Ines's LinkedIn is signed in as another account than the one its campaign started from, and a campaign keeps its account: start a new sequence"
    ],
    [{}, MEMBERS, "the owner's own LinkedIn account is not connected"]
  ];
  for (const [seq, members, why] of cases) {
    const db = world(
        { needId: "n1", steps: CAMPAIGN_STEPS, ...seq },
        { "@members": members, ...NEEDS },
        [YSOLDE, second],
        { "@campaign": BOUND }
      ),
      S = service();
    S.hold("cmp_1", "active", [["enr_0", YSOLDE.linkedin]]);
    await run(db, S);
    assert.equal(statusOf(S), "paused", why);
    assert.deepEqual(inIt(S), [YSOLDE.linkedin], "nobody added");
    assert.equal(runOf(db, "roster-2").held, why);
  }
});

test("only ids the state route keeps are read: a sequence or a person under __proto__ or toString is left alone, and Object.prototype is untouched", async () => {
  const db = memoryDb({
    ...OWNED,
    ...NEEDS,
    data: { v: 1, d: { people: [YSOLDE] } },
    "x.sequences": {
      v: 1,
      d: {
        list: [
          { id: "toString", name: "Bad", owner: "user-1", state: "active", needId: "n1", steps: CAMPAIGN_STEPS },
          { id: "s1", name: "Planners", owner: "user-1", state: "active", needId: "n1", steps: CAMPAIGN_STEPS }
        ],
        enrolled: JSON.parse('{"toString": ["roster-1"], "s1": ["__proto__", "toString", "roster-1"]}'),
        runs: {},
        tests: []
      }
    }
  });
  const S = service();
  await run(db, S);
  assert.equal(S.campaigns.size, 1, "one campaign: s1's");
  assert.deepEqual(inIt(S), [YSOLDE.linkedin]);
  assert.deepEqual(Object.keys(db.doc("x.sequences").d.runs), ["s1"]);
  for (const k of ["held", "enrolment", "steps", "@campaign"])
    assert.equal(Object.hasOwn(Object.prototype, k), false, k);
});

test("a person the rules of contact refuse after they joined is taken out, with the switch off too, and their line says the rule's words", async () => {
  const db = campaignWorld(
      {},
      { "@campaign": BOUND, "roster-1": { steps: {}, enrolment: "enr_0", to: YSOLDE.linkedin } }
    ),
    S = service(false);
  S.hold("cmp_1", "active", [["enr_0", YSOLDE.linkedin]]);
  db.dnc.add("inv-ysolde-vantreck");
  await run(db, S);
  assert.deepEqual(inIt(S), []);
  assert.match(runOf(db).stopped, /contact/i);
});

test("a person removed on the People screen after they joined is taken out of the campaign, with the switch off too, and their line says so", async () => {
  const removed = {
    "ui.people": { v: 1, d: { added: [YSOLDE], removed: { "roster-1": { at: "2026-12-08T10:00:00.000Z" } } } },
    data: { v: 1, d: { people: [] } }
  };
  const db = campaignWorld(
      {},
      { "@campaign": BOUND, "roster-1": { steps: {}, enrolment: "enr_0", to: YSOLDE.linkedin } },
      [YSOLDE],
      removed
    ),
    S = service(false);
  S.hold("cmp_1", "active", [["enr_0", YSOLDE.linkedin]]);
  await run(db, S);
  assert.deepEqual(inIt(S), []);
  assert.equal(runOf(db).stopped, "removed on the People screen");
});

test("what the page took away stops sending: a deleted sequence's campaign is stopped, and a person taken out of a sequence is taken out of its campaign, with the switch off too", async () => {
  const deleted = memoryDb({
      ...OWNED,
      ...NEEDS,
      data: { v: 1, d: { people: [YSOLDE] } },
      "x.sequences": { v: 1, d: { list: [], enrolled: {}, runs: { s1: { "@campaign": BOUND } }, tests: [] } }
    }),
    S = service(false);
  S.hold("cmp_1", "active", [["enr_0", YSOLDE.linkedin]]);
  await run(deleted, S);
  assert.equal(statusOf(S), "stopped");
  const left = campaignWorld({}, { "@campaign": BOUND }, []),
    S2 = service(false);
  S2.hold("cmp_1", "active", [["enr_0", YSOLDE.linkedin]]);
  await run(left, S2);
  assert.deepEqual(inIt(S2), []);
});

/* ---------- a campaign is never lost, never started on stale data, never shared between sequences ---------- */
const twoSequences = (b = {}, people = [YSOLDE]) =>
  memoryDb({
    ...OWNED,
    ...NEEDS,
    data: { v: 1, d: { people } },
    "x.sequences": {
      v: 1,
      d: {
        list: [
          { id: "s1", name: "Planners", owner: "user-1", state: "active", needId: "n1", steps: CAMPAIGN_STEPS },
          { id: "s2", name: "Planners", owner: "user-1", state: "active", needId: "n1", steps: CAMPAIGN_STEPS, ...b }
        ],
        enrolled: { s1: people.map(p => p.id), s2: [] },
        runs: {},
        tests: []
      }
    }
  });

test("a campaign is never lost: its id is written as soon as it comes, though another sequence fails in the same run; a deleted sequence, even one only asked for, is stopped", async () => {
  const db = twoSequences({}, [YSOLDE]),
    S = service(),
    start = S.startCampaign;
  db.doc("x.sequences").d.enrolled.s2 = ["roster-1"];
  S.startCampaign = async x => {
    const c = await start(x);
    if (x.metadata.sequence === "s2") throw new Error("the answer was lost");
    return c;
  };
  const out = await run(db, S);
  assert.equal(out.ok, false);
  const runs = db.doc("x.sequences").d.runs;
  assert.equal(runs.s1["@campaign"].campaign, "cmp_1");
  assert.equal(runs.s2["@campaign"].campaign, undefined);
  db.doc("x.sequences").d.list = [];
  S.on = false;
  await run(db, S);
  assert.deepEqual(
    [statusOf(S, "cmp_1"), statusOf(S, "cmp_2")],
    ["stopped", "stopped"],
    "the one only asked for is found by the sequence it keeps"
  );
});

test("right before a call that starts sending, the sequence, its need and the account are read again: a need closed meanwhile starts nothing and adds nobody", async () => {
  const db = campaignWorld(),
    S = service(),
    role = S.ensureRole;
  S.ensureRole = async x => {
    await db.query("update app_state set value = $2::jsonb", [
      "x.needs",
      JSON.stringify({ v: 1, d: [{ ...NEEDS["x.needs"].d[0], state: "closed" }] })
    ]);
    return role(x);
  };
  await run(db, S);
  assert.equal(S.campaigns.size, 0);
  assert.equal(db.doc("x.sequences").d.runs.s1["@campaign"].role, "rol_1", "what was made is kept");
});

test("each sequence has its own campaign, by its own key, even with the same steps and name; pausing one never touches the other", async () => {
  const db = twoSequences(),
    S = service();
  db.doc("x.sequences").d.enrolled.s2 = [];
  db.doc("x.sequences").d.list.push({ ...db.doc("x.sequences").d.list[1], id: "s3" });
  db.doc("x.sequences").d.enrolled = { s1: ["roster-1"], s3: ["roster-1"] };
  db.doc("x.sequences").d.list[2].rules = [true, true, false, false]; /* s3 does not skip people contacted elsewhere */
  await run(db, S);
  const runs = db.doc("x.sequences").d.runs,
    a = runs.s1["@campaign"].campaign,
    b = runs.s3["@campaign"].campaign;
  assert.notEqual(a, b);
  db.doc("x.sequences").d.list.find(s => s.id === "s3").state = "paused";
  await run(db, S);
  assert.deepEqual([statusOf(S, a), statusOf(S, b)], ["active", "paused"]);
});

test("a person the own setup already sent a step of this sequence to never joins its campaign", async () => {
  const sent = {
    ch: "inv",
    at: "10:00",
    on: "2026-12-07T09:00:00.000Z",
    by: "timer",
    dry: false,
    channel: "invitation",
    to: YSOLDE.linkedin,
    account: "acc-li-1"
  };
  const db = campaignWorld({}, { "roster-1": { steps: { 0: sent } } }),
    S = service();
  await run(db, S);
  assert.equal(fns(S).includes("addPeople"), false);
  assert.equal(runOf(db).held, "already contacted by this sequence");
});

test("a person who joined one sequence's campaign counts as contacted: another campaign, and the own setup, hold them for 90 days", async () => {
  const db = twoSequences({}, [YSOLDE]),
    S = service();
  db.doc("x.sequences").d.enrolled.s2 = ["roster-1"];
  await run(db, S);
  const runs = db.doc("x.sequences").d.runs;
  assert.equal(typeof runs.s1["roster-1"].enrolment, "string");
  assert.equal(runs.s2["roster-1"].held, "contacted in the last 90 days by another sequence");
  const own = world({ steps: [{ ch: "out", d: 0, b: "Hello {first}." }] }, OWNED, [YSOLDE], {});
  own.doc("x.sequences").d.runs.s9 = {
    "roster-1": { steps: {}, enrolment: "enr_0", to: YSOLDE.linkedin, joinedOn: WEDNESDAY.toISOString() }
  };
  const mm = messaging(SENT, undefined, true);
  await run(own, mm);
  assert.deepEqual(mm.sends, []);
  assert.equal(runOf(own).held, "contacted in the last 90 days by another sequence");
});

test("the team's daily limits reach the owner's account, with the switch off too", async () => {
  const db = campaignWorld({}, {}, [YSOLDE], {
      "x.team": { v: 1, d: { rules: { lim: { inv: 15, msg: 30, inm: 25, mail: 60 } } } }
    }),
    S = service(false),
    limits = [];
  S.setDailyLimits = async input => {
    limits.push(input);
    return { invitations: input.invitations, messages: input.messages };
  };
  await run(db, S);
  assert.deepEqual(limits, [{ accountId: "acc-li-1", invitations: 15, messages: 30 }]);
});

test("an ask kept as pending goes again only when it asks the same: another account since then stops what it made, and the new campaign is the new account's", async () => {
  const db = campaignWorld(),
    S = service(),
    start = S.startCampaign;
  S.startCampaign = async x => {
    await start(x);
    throw new Error("the answer was lost");
  };
  await run(db, S);
  const oldKey = db.doc("x.sequences").d.runs.s1["@campaign"].pendingCampaign.key;
  /* the same ask again: the same key; the campaign it made is found by it */
  S.startCampaign = start;
  const again = memoryDb({
    ...OWNED,
    ...NEEDS,
    data: db.doc("data"),
    "x.sequences": structuredClone(db.doc("x.sequences")),
    "@server/install": db.doc("@server/install")
  });
  await run(again, S);
  assert.equal(again.doc("x.sequences").d.runs.s1["@campaign"].campaign, "cmp_1");
  assert.equal(S.campaigns.size, 1);
  /* the owner's account signed in again as another: the old ask is never reused, what it made is stopped */
  S.startCampaign = async x => {
    await start(x);
    throw new Error("the answer was lost");
  };
  const install = db.doc("@server/install").id;
  const moved = memoryDb({
    "@members": { "user-1": { ...MEMBERS["user-1"], accounts: [LINE("LinkedIn", "acc-li-2")] } },
    ...NEEDS,
    data: db.doc("data"),
    "x.sequences": db.doc("x.sequences"),
    "@server/install": { id: install }
  });
  S.campaigns.clear();
  S.startCampaign = start;
  const S3 = service();
  S3.hold("cmp_old", "active", [], { install, sequence: "s1", key: oldKey });
  await run(moved, S3);
  assert.equal(statusOf(S3, "cmp_old"), "stopped");
  const rec = moved.doc("x.sequences").d.runs.s1["@campaign"];
  assert.deepEqual(
    [rec.account, rec.owner, rec.pendingCampaign],
    ["acc-li-2", "user-1", undefined],
    "bound to the account it was asked from"
  );
  assert.equal(S3.campaigns.get(rec.campaign).accountId, "acc-li-2");
});

/* ---------- level-triggered: what the service holds is read and put right, whatever an earlier run asked of it ---------- */
test("(a) the messaging connector switched to another: a running campaign is paused through the one that made it; with no way to reach it, the sequence sends nothing", async () => {
  const db = campaignWorld({}, { "@campaign": { ...BOUND, by: "made-it" } }),
    S = service(false),
    mm = messaging();
  S.hold("cmp_1", "active", [["enr_0", YSOLDE.linkedin]]);
  await runSequences({
    db,
    messaging: mm,
    now: WEDNESDAY,
    name: "dry-run",
    load: async n => (n === "made-it" ? { connector: S } : null)
  });
  assert.equal(statusOf(S), "paused");
  const cut = campaignWorld({}, { "@campaign": { ...BOUND, by: "made-it" } }),
    mm2 = messaging();
  await runSequences({
    db: cut,
    messaging: mm2,
    now: WEDNESDAY,
    name: "dry-run",
    load: async () => {
      throw new Error("no key");
    }
  });
  assert.equal(cut.doc("x.sequences").d.runs.s1["@campaign"].unsafe, true);
  assert.deepEqual(mm2.sends, [], "no step goes while its campaign may still be sending");
});

test("(b) a taking out that fails never keeps an archived sequence's campaign from stopping", async () => {
  const db = campaignWorld(
      { state: "archived" },
      { "@campaign": BOUND, "roster-1": { steps: {}, enrolment: "enr_0", to: YSOLDE.linkedin, stopped: true } }
    ),
    S = service(false);
  S.hold("cmp_1", "active", [["enr_0", YSOLDE.linkedin]]);
  S.removePerson = async () => {
    throw new Error("the service did not answer");
  };
  await run(db, S);
  assert.equal(statusOf(S), "stopped");
});

test("(c) a join whose answer was lost, then a new profile link, then stopped: the person the service holds under the old link is taken out", async () => {
  const moved = { ...YSOLDE, linkedin: "https://www.linkedin.com/in/inv-ysolde-new" };
  const db = campaignWorld({}, { "@campaign": BOUND, "roster-1": { steps: {}, stopped: true } }, [moved]),
    S = service();
  S.hold("cmp_1", "active", [["enr_0", YSOLDE.linkedin]]);
  await run(db, S);
  assert.deepEqual(inIt(S), []);
});

test("(d) a join whose answer was lost, taken out and put back in the sequence, then marked do not contact: taken out of the campaign", async () => {
  const db = campaignWorld({}, { "@campaign": BOUND }),
    S = service();
  S.hold("cmp_1", "active", [["enr_0", YSOLDE.linkedin]]);
  db.dnc.add("inv-ysolde-vantreck");
  await run(db, S);
  assert.deepEqual(inIt(S), []);
});

test("the service's people are compared by LinkedIn handle: another spelling of the same link is the same person, kept, or taken out once refused", async () => {
  const jane = { ...YSOLDE, id: "roster-9", firstName: "Jane", linkedin: "https://linkedin.com/in/Jane-Doe" };
  const db = campaignWorld({}, { "@campaign": BOUND }, [jane]),
    S = service();
  S.hold("cmp_1", "active", [["enr_0", "https://www.linkedin.com/in/jane-doe/"]]);
  await run(db, S);
  assert.deepEqual(inIt(S), ["https://www.linkedin.com/in/jane-doe/"], "the same person: kept, and not added twice");
  assert.equal(fns(S).includes("addPeople"), false);
  const bare = { ...jane, linkedin: "linkedin.com/in/Jane-Doe" },
    db2 = campaignWorld({}, { "@campaign": BOUND }, [bare]),
    S2 = service();
  S2.hold("cmp_1", "active", [["enr_0", "https://www.linkedin.com/in/jane-doe/"]]);
  db2.dnc.add("jane-doe");
  await run(db2, S2);
  assert.deepEqual(inIt(S2), [], "do not contact: taken out");
});

test("a stop wins for a handle: two person ids with one LinkedIn handle, one of them stopped, and the campaign's person at that handle is taken out", async () => {
  const twin = { ...YSOLDE, id: "roster-7" };
  const db = campaignWorld({}, { "@campaign": BOUND, "roster-7": { steps: {}, stopped: true } }, [YSOLDE, twin]),
    S = service();
  S.hold("cmp_1", "active", [["enr_0", YSOLDE.linkedin]]);
  await run(db, S);
  assert.deepEqual(inIt(S), []);
  assert.equal(fns(S).includes("addPeople"), false, "and never added back for the other id");
});

test("stops read again right before a resume: a person stopped after the list was read is taken out before the campaign resumes", async () => {
  const db = campaignWorld({}, { "@campaign": { ...BOUND, status: "paused" } }),
    S = service(),
    list = S.listPeople;
  S.hold("cmp_1", "paused", [["enr_0", YSOLDE.linkedin]]);
  S.listPeople = async x => {
    const out = await list(x),
      doc = structuredClone(db.doc("x.sequences"));
    doc.d.runs.s1["roster-1"] = { steps: {}, stopped: true };
    await db.query("update app_state set value = $2::jsonb", ["x.sequences", JSON.stringify(doc)]);
    return out;
  };
  await run(db, S);
  const order = S.asked
    .filter(([fn, x]) => fn === "removePerson" || (fn === "setCampaignStatus" && x.status === "active"))
    .map(([fn]) => fn);
  assert.deepEqual(order, ["removePerson", "setCampaignStatus"]);
  assert.deepEqual(inIt(S), []);
});

test("only this installation's campaigns are touched: another installation's, with a sequence unknown here, is left running; ours of a deleted sequence is stopped", async () => {
  const db = memoryDb({
      ...OWNED,
      ...NEEDS,
      "@server/install": { id: "install-ours" },
      data: { v: 1, d: { people: [YSOLDE] } },
      "x.sequences": { v: 1, d: { list: [], enrolled: {}, runs: {}, tests: [] } }
    }),
    S = service(false);
  S.hold("cmp_theirs", "active", [["enr_0", YSOLDE.linkedin]], {
    install: "install-staging",
    sequence: "s-unknown",
    key: "k"
  });
  S.hold("cmp_untagged", "active", [], { sequence: "s-gone" });
  S.hold("cmp_ours", "active", [], { install: "install-ours", sequence: "s-gone", key: "k" });
  await run(db, S);
  assert.deepEqual(
    [statusOf(S, "cmp_theirs"), statusOf(S, "cmp_untagged"), statusOf(S, "cmp_ours")],
    ["active", "active", "stopped"]
  );
  assert.deepEqual(S.asked.find(([fn]) => fn === "findCampaigns")[1], { metadata: { install: "install-ours" } });
});

test("this installation's id is made once on the server and kept", async () => {
  const db = campaignWorld(),
    S = service(false);
  await run(db, S);
  const id = db.doc("@server/install").id;
  assert.match(id, /^[0-9a-f-]{36}$/);
  await run(db, S);
  assert.equal(db.doc("@server/install").id, id);
});

test("real sending switched off right before a campaign starts: the dry run's id is never kept as the campaign", async () => {
  const db = campaignWorld(),
    S = service();
  await run(db, { ...S, startCampaign: async () => ({ id: "dry-run-1", state: "dry-run" }) });
  assert.equal(runOf(db, "@campaign").campaign, undefined);
  assert.equal(fns(S).includes("addPeople"), false);
});

/* the fields of a sequence the job reads that do not decide what it sends, each with why: anything else it reads must be in SENDS */
const NOT_SENDS = {
  id: "the key of its people and records",
  owner: "who sends: the server sets it from a change of SENDS (routes/v3/state.mjs keepSequences)",
  name: "the campaign's label at the service and a role's title when the need has none, inside the team's own account: no person written to reads it",
  sent: "the job's own count of real sends"
};
test("guard: every field of a sequence the job reads to send is in SENDS, the one list that decides its owner and its plans; the name is not", () => {
  const read = new Set();
  for (const f of ["sequences.mjs", "sequence-campaigns.mjs", "when.mjs"]) {
    for (const m of readFileSync(new URL(`./${f}`, import.meta.url), "utf8").matchAll(
      /\b(?:s|sequence)\??\.([A-Za-z_]\w*)/g
    ))
      read.add(m[1]);
  }
  assert.ok(
    ["steps", "rules", "state", "need", "needId", "owner", "name"].every(k => read.has(k)),
    "the scan reads the job's own fields"
  );
  assert.deepEqual(
    [...read].filter(k => !SENDS.includes(k) && !Object.hasOwn(NOT_SENDS, k)),
    [],
    "a field the job reads: add it to SENDS (state.mjs), or to NOT_SENDS with why"
  );
  assert.equal(SENDS.includes("name"), false, "renaming a sequence never takes it over");
  assert.equal(
    SENDS.some(k => Object.hasOwn(NOT_SENDS, k)),
    false
  );
  for (const f of ["sequences.mjs", "sequence-campaigns.mjs"])
    assert.match(
      readFileSync(new URL(`./${f}`, import.meta.url), "utf8"),
      /const madeFrom = [^\n]*\.\.\.SENDS\.map/,
      `${f} plans from the one list`
    );
});

/* The team's wait between contacts (moonshine.settings.yaml: 30 days) counts the real sends of every other sequence, which only their
   run records hold: member A's campaign wrote to Ysolde on day 1 and ended; on day 10 member B's sequence must not take her. "Skip
   people contacted in 90 days" is turned off on B, so only the team's wait can hold her. A sequence's own steps never hold its next
   one (the test "before a later step..." above). */
const WAIT = "contacted within the team's wait between contacts";
const CAMPAIGN_A = dry => ({
  "roster-1": {
    to: YSOLDE.linkedin,
    enrolment: "enr_9",
    stopped: "ended in the campaign",
    steps: {
      0: { ch: "inv", at: "10:30", on: "2026-11-30T09:30:00.000Z", by: "campaign", dry },
      1: { ch: "msg", at: "10:30", on: "2026-11-30T09:30:00.000Z", by: "campaign", dry }
    }
  }
});

test("the team's wait counts what another sequence's campaign sent: the own setup holds the person with the wait, and a dry run holds no one", async () => {
  for (const [dry, want] of [
    [false, WAIT],
    [true, undefined]
  ]) {
    const db = world({ rules: [true, true, false, false] }, OWNED),
      m = messaging(SENT, undefined, true);
    db.doc("x.sequences").d.runs.s0 = CAMPAIGN_A(dry);
    await run(db, m);
    assert.equal(runOf(db).held, want, `a campaign step ${dry ? "dry run" : "sent"}`);
    assert.equal(m.sends.length, want ? 0 : 1);
  }
});

test("the team's wait counts what another sequence's campaign sent: a campaign of the managed service does not take the person, and says why", async () => {
  for (const [dry, want] of [
    [false, WAIT],
    [true, undefined]
  ]) {
    const db = campaignWorld({ rules: [true, true, false, false] }),
      S = service();
    db.doc("x.sequences").d.runs.s0 = CAMPAIGN_A(dry);
    await run(db, S);
    assert.equal(runOf(db).held, want, `a campaign step ${dry ? "dry run" : "sent"}`);
    assert.deepEqual(
      [...S.campaigns.values()].flatMap(c => c.people.map(x => x.person)),
      want ? [] : [YSOLDE.linkedin]
    );
  }
});

test("a campaign's own steps never take its person out of it: the team's wait counts another sequence's sends only", async () => {
  const sent = {
    "roster-1": {
      to: YSOLDE.linkedin,
      enrolment: "enr_0",
      steps: { 0: { ch: "inv", at: "10:30", on: "2026-12-08T09:30:00.000Z", by: "campaign", dry: false } }
    }
  };
  const db = campaignWorld({}, { "@campaign": BOUND, ...sent }),
    S = service();
  S.hold("cmp_1", "active", [["enr_0", YSOLDE.linkedin]]);
  await run(db, S);
  assert.deepEqual([inIt(S), fns(S).includes("removePerson"), runOf(db).held], [[YSOLDE.linkedin], false, undefined]);
});
