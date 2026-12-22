/* The contact-rules reader: the Team screen's saved values win, each rule on its own; the settings give the first values.
   The database is an in-memory stand-in that answers the reader's one statement; every value is invented. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { contactRules } from "./contact-rules.mjs";
import { routes } from "./route.mjs";

/* the settings part the reader reads, as loadSettings() gives it (invented values) */
const settings = {
  contact_rules: { days_between_contacts: 30, max_open_needs_per_person: 2, contact_own_clients_people: false }
};
const dbWith = value => ({
  query: async (text, params) => {
    assert.match(text, /from app_state where key = \$1/);
    assert.deepEqual(params, ["x.team"]);
    const found = value === undefined ? [] : [{ value }];
    return { rows: JSON.parse(JSON.stringify(found)), rowCount: found.length };
  }
});
const team = rules => dbWith({ v: 1, d: { teams: ["Data platform"], members: [], invites: [], rules } });

test("a new installation: the settings' first values, from settings", async () => {
  assert.deepEqual(await contactRules({ db: dbWith(undefined), settings }), {
    daysBetweenContacts: 30,
    maxOpenNeedsPerPerson: 2,
    contactOwnClientsPeople: false,
    from: "settings"
  });
});

test("no database: the settings' first values", async () => {
  assert.equal((await contactRules({ db: null, settings })).from, "settings");
});

test("the Team screen saved a wait: it wins over the file", async () => {
  const r = await contactRules({ db: team({ wait: 14, who: 1, free: 2 }), settings });
  assert.deepEqual(r, {
    daysBetweenContacts: 14,
    maxOpenNeedsPerPerson: 2,
    contactOwnClientsPeople: false,
    from: "team"
  });
});

test("the team's rules hold no wait (only the limits were saved): the file's wait stays", async () => {
  const r = await contactRules({
    db: team({ lim: { inv: 40, msg: 40, inm: 40, mail: 40 }, who: 1, back: [], why: {} }),
    settings
  });
  assert.equal(r.daysBetweenContacts, 30);
  assert.equal(r.from, "team");
});

test("a wait that is not a whole number of days is not a value: the file's wait", async () => {
  for (const wait of [-1, 2.5, "14", null])
    assert.equal((await contactRules({ db: team({ wait }), settings })).daysBetweenContacts, 30, String(wait));
});

test("the client card: a saved empty list lets people at the clients be contacted", async () => {
  assert.equal(
    (await contactRules({ db: team({ wait: 7, clients: [], cliEdited: true }), settings })).contactOwnClientsPeople,
    true
  );
});

test("the client card: a saved list of clients rules their people out, whatever the file says", async () => {
  const open = { contact_rules: { ...settings.contact_rules, contact_own_clients_people: true } };
  assert.equal(
    (await contactRules({ db: team({ clients: ["Brivane Group"], cliEdited: true }), settings: open }))
      .contactOwnClientsPeople,
    false
  );
});

test("the client card never saved: the file's value", async () => {
  const open = { contact_rules: { ...settings.contact_rules, contact_own_clients_people: true } };
  assert.equal(
    (await contactRules({ db: team({ wait: 7, clients: null }), settings: open })).contactOwnClientsPeople,
    true
  );
});

test("the Team screen has no card for open needs per person: always the file's value", async () => {
  assert.equal(
    (await contactRules({ db: team({ wait: 7, maxOpenNeedsPerPerson: 9 }), settings })).maxOpenNeedsPerPerson,
    2
  );
});

test("a database failure other than a missing table is thrown, not hidden", async () => {
  const db = {
    query: async () => {
      const e = new Error("connection lost");
      e.code = "08006";
      throw e;
    }
  };
  await assert.rejects(contactRules({ db, settings }), /connection lost/);
});

test("the route: GET /api/v3/rules/contact answers the reader's answer", async () => {
  assert.equal(routes.length, 1);
  const [r] = routes;
  assert.equal(r.method, "GET");
  assert.equal(r.path, "/api/v3/rules/contact");
  const out = await r.handler({ db: team({ wait: 14 }), settings });
  assert.deepEqual(out, {
    daysBetweenContacts: 14,
    maxOpenNeedsPerPerson: 2,
    contactOwnClientsPeople: false,
    from: "team"
  });
});
