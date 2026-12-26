/* The guards of money and people's data that hold for EVERY people-search connector, because they live in the core's one door
   (people-connector.ts) and its routes (people-run.ts, similar.ts), not in a connector. Each is run against the fixture connector
   (server/connectors/fixtures/people-search) and the sample connector (connectors/people-search/sample), on a real Postgres:
   a scratch database of this file (app_found_scratch_*, _harness.ts, with the app's migrations), dropped at the end.
   - pay once: a second "Get full info" of the same person makes no getProfile() call and costs 0
   - the claim: two presses at the same moment make ONE getProfile() call
   - one run per click key: two starts with the same key at the same moment are ONE run
   - out of credits: its own sentence, the people already read kept
   - the count costs nothing: on a connector whose search costs, no search is asked
   - contact: true reads no e-mail and no phone, and the cost line has no contact price
   - a bad max is refused before any call; one request reads one page, a tick at most RUN_PAGES; the tick moves only its caller's runs
   - the call budget: a run whose filter keeps nobody stops at callBudget(max) calls
   - the one-page search takes a whole page number only: a caller never hands a connector a cursor
   - a page with nobody is not the end of a run; busy waits until the connector's retryAfter, the RUN_WAITS-th busy fails the run
   - the same press asked again (a screen that got no answer) answers the run that press started; a press whose run was never
     written is never run again (only a new press starts one)
   - the similar search: the cap of MAX_PROFILES before any call, the hard stop at max, a credit only for an answered call,
     not connected stops at once, no similar() answers available false; the rule it does not apply is named
   - the CRM's do-not-contact mark drops a similar person (by the CRM's own LinkedIn link)
   - the same person is kept once (in a run, and one row of the found store by LinkedIn handle)
   - no gender, birth date or age in an answer, a document or the found store; a picture only as the contract's https address on
     the person, and neither it nor the search's fit in the found store
   - no e-mail, phone, name or key in a log line of these routes
   No outside call: any fetch outside 127.0.0.1 throws. Invented people only. */
import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { scratch } from "./_harness.ts";
import { MARK } from "../usecases/setup/start.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const V3 = path.join(HERE, "../routes/v3");
globalThis.fetch = async () => {
  throw new Error("a test asked an outside address");
};
const { ApiError } = await import(pathToFileURL(path.join(HERE, "../router.ts")).href);
const { forgetSettings } = await import(pathToFileURL(path.join(HERE, "../../settings/load.ts")).href);
const { ConnectorError } = await import(pathToFileURL(path.join(HERE, "../../connectors/errors.ts")).href);
const DOOR = await import(pathToFileURL(path.join(HERE, "people-connector.ts")).href);
const RUN = await import(pathToFileURL(path.join(V3, "people-run.ts")).href);
const PS = await import(pathToFileURL(path.join(V3, "people-search.ts")).href);
const SIM = await import(pathToFileURL(path.join(V3, "similar.ts")).href);
const ROUTES = [...PS.routes, ...RUN.routes, ...SIM.routes];
const MIGRATE = path.resolve(HERE, "../migrations/run.ts");
const SETTINGS = {
  fixture: path.join(HERE, "../../connectors/fixtures/settings.yaml"),
  sample: path.join(HERE, "settings-sample.test.yaml")
};
/* criteria each connector answers people for */
const CRIT = {
  fixture: { criteria: { fields: { loc: { inc: ["Antwerp"] } } } },
  sample: { criteria: { fields: { loc: { inc: ["Belgium"] } } } }
};

let S;
before(async () => {
  S = await scratch("core-guards", { found: false });
  const m = spawnSync(process.execPath, [MIGRATE, "up"], {
    env: { ...process.env, DATABASE_URL: S.url },
    encoding: "utf8"
  });
  assert.equal(m.status, 0, `migrations failed: ${m.stderr}`);
  /* the sample connector answers only where the sample agency was written (server/connectors/gate.ts) */
  await S.db.query("insert into app_state (key, value, updated_by) values ($1, '{}'::jsonb, 'core-guards')", [MARK]);
  RUN.WAIT.askMs = 3000;
  RUN.WAIT.pollMs = 20;
});
after(async () => {
  if (S) await S.drop();
  delete process.env.MOONSHINE_SETTINGS;
  forgetSettings();
});

async function call(method, p, body?, { params = {}, user = "u-guard" } = {}) {
  const r = ROUTES.find(x => x.method === method && x.path === p);
  if (!r) throw new Error(`no route ${method} ${p}`);
  return r.handler({
    req: { headers: { "x-vibe-auth-via": "session", "x-vibe-user-id": user } },
    res: {},
    requestId: "guard",
    twin: false,
    params,
    query: new URLSearchParams(),
    db: S.db,
    readJson: async () => body,
    json: () => {},
    fail: (c, m, f = null) => {
      throw new ApiError(c, m, f);
    }
  });
}
const fails = (code, re?) => e => e instanceof ApiError && e.code === code && (!re || re.test(e.message));
const lines: string[] = [];
const keepLogs = () => {
  const o = { log: console.log, error: console.error };
  for (const k of Object.keys(o))
    console[k] = (...a) => {
      lines.push(a.map(String).join(" "));
    };
  return () => Object.assign(console, o);
};

for (const name of ["fixture", "sample"]) {
  describe(`the core's guards on the ${name} connector`, () => {
    const calls = fn => DOOR.connectorCalls(name, fn);
    beforeEach(async () => {
      process.env.MOONSHINE_SETTINGS = SETTINGS[name];
      forgetSettings();
      DOOR.forgetConnectorCalls();
      DOOR.plantForTests();
      await S.db.query("delete from app_state where key like '@server/people%' or key like '@server/similar%'");
      if ((await S.db.query("select to_regclass('public.found_person') is not null as t")).rows[0].t) {
        await S.db.query("delete from found_person_source");
        await S.db.query("delete from found_person");
      }
    });
    const goOn = runId => call("POST", "/api/v3/people-search/run", { runId });
    /* RUN_PAGES pages of a run, a request each, as the open screen asks them: the last answer, with the people of all of them */
    const pagesOf = async a => {
      for (let i = 1; i < RUN.RUN_PAGES && a.status === "running" && !a.waiting; i++) {
        const b = await goOn(a.runId);
        a = { ...b, people: [...a.people, ...b.people] };
      }
      return a;
    };
    const startRun = async (extra = {}) =>
      pagesOf(await call("POST", "/api/v3/people-search/run", { ...CRIT[name], max: 10, ...extra }));

    it("pay once: a second Get full info of the same person makes no getProfile() call and costs 0; a list asks each person once", async () => {
      const r = await startRun();
      assert.ok(r.people.length >= 2, "the run found people");
      const [p1, p2] = r.people.map(p => p.id);
      const a = await call("POST", "/api/v3/people-search/person", { runId: r.runId, id: p1 });
      assert.equal(calls("getProfile"), 1);
      assert.equal(a.paid, 1);
      assert.equal(a.cost.amount, 1);
      const b = await call("POST", "/api/v3/people-search/person", { runId: r.runId, id: p1 });
      assert.equal(calls("getProfile"), 1, "the second press asks nothing");
      assert.equal(b.paid, 0);
      assert.equal(b.cost.amount, 0);
      assert.deepEqual(b.people[0].name, a.people[0].name);
      assert.equal(b.people[0].credits, 0);
      const c = await call("POST", "/api/v3/people-search/person", { runId: r.runId, ids: [p1, p2, p2] });
      assert.equal(calls("getProfile"), 2, "only the person not kept yet is asked, once");
      assert.equal(c.paid, 1);
      const r2 = await startRun();
      await call("POST", "/api/v3/people-search/person", { runId: r2.runId, id: p1 });
      assert.equal(calls("getProfile"), 2, "another run of the same person pays nothing either");
    });

    it("the claim: two presses (and a list) at the same moment make ONE getProfile() call; both are answered", async () => {
      const r = await startRun();
      const id = r.people[0].id,
        raw = await (await DOOR.peopleConnector()).connector.getProfile({ id });
      DOOR.forgetConnectorCalls();
      DOOR.plantForTests(name, "getProfile", async () => {
        await new Promise(ok => setTimeout(ok, 150));
        return raw;
      });
      const [a, b, c] = await Promise.all(
        [1, 2, 3].map(n =>
          call("POST", "/api/v3/people-search/person", n === 3 ? { runId: r.runId, ids: [id] } : { runId: r.runId, id })
        )
      );
      assert.equal(calls("getProfile"), 1, "one paid read in all");
      assert.deepEqual(
        [a, b, c].map(x => x.people[0].id),
        [id, id, id]
      );
      assert.equal(a.paid + b.paid + c.paid, 1);
      const { rows } = await S.db.query(
        "select count(*)::int as n from app_state where key like '@server/people.ask.%'"
      );
      assert.equal(rows[0].n, 0, "the claim is let go");
    });

    it("a claim held by another request past the wait: 409 conflict for one person, busy named in a list, no call", async () => {
      const r = await startRun();
      const id = r.people[0].id;
      await S.db.query(
        "insert into app_state (key, value) values ($1, jsonb_build_object('holder', 'other', 'at', now()))",
        [`${RUN.ASK_PREFIX}${name}:${id}.record`]
      );
      RUN.WAIT.askMs = 100;
      try {
        await assert.rejects(call("POST", "/api/v3/people-search/person", { runId: r.runId, id }), fails("conflict"));
        const l = await call("POST", "/api/v3/people-search/person", { runId: r.runId, ids: [id, r.people[1].id] });
        assert.deepEqual(l.busy, [id]);
        assert.deepEqual(
          l.people.map(p => p.id),
          [r.people[1].id]
        );
        assert.equal(calls("getProfile"), 1, "only the free person was asked");
      } finally {
        RUN.WAIT.askMs = 3000;
      }
    });

    it("one run per click key: two starts with the same key at the same moment answer ONE run and ask the search of one run", async () => {
      const solo = await startRun();
      const one = calls("search");
      DOOR.forgetConnectorCalls();
      const [a, b] = await Promise.all([startRun({ key: "click-guard-0001" }), startRun({ key: "click-guard-0001" })]);
      assert.equal(a.runId, b.runId);
      assert.notEqual(a.runId, solo.runId);
      assert.equal(calls("search"), one, "the search calls of one run");
      assert.deepEqual(
        b.people.map(p => p.id),
        a.people.map(p => p.id)
      );
      const c = await startRun({ key: "click-guard-0002" });
      assert.notEqual(c.runId, a.runId, "a new key starts a new run");
      const other = await call(
        "POST",
        "/api/v3/people-search/run",
        { ...CRIT[name], key: "click-guard-0001" },
        { user: "u-other" }
      );
      assert.notEqual(other.runId, a.runId, "a click key is its caller's: another person's same key is another run");
      await assert.rejects(startRun({ key: "bad key" }), fails("invalid"));
    });

    it("out of credits says its own sentence, keeps what arrived, and names outOfCredits; on a run and on Get full info", async () => {
      const r = await startRun();
      DOOR.plantForTests(name, "getProfile", async () => {
        throw new ConnectorError("refused", "the people search has no credits left");
      });
      await assert.rejects(
        call("POST", "/api/v3/people-search/person", { runId: r.runId, id: r.people[0].id }),
        fails("refused", /no credits left/)
      );
      DOOR.plantForTests(name, "search", async ({ page }) => {
        if (page > 1) throw new ConnectorError("refused", "402: no credits left");
        return {
          people: [
            {
              id: "inv-oc-1",
              name: "Invented Ilvar",
              headline: null,
              location: null,
              url: null,
              positions: [],
              education: [],
              skills: [],
              languages: []
            }
          ],
          total: 9,
          next: 2
        };
      });
      const s = await startRun();
      assert.equal(s.status, "failed");
      assert.equal(s.outOfCredits, true);
      assert.equal(s.error, DOOR.OUT_OF_CREDITS);
      assert.deepEqual(
        s.people.map(p => p.id),
        ["inv-oc-1"],
        "what arrived is kept"
      );
      assert.equal(
        DOOR.failOf(new ConnectorError("refused", "the key was refused")).outOfCredits,
        undefined,
        "a refused key is not out of credits"
      );
    });

    it("the count costs nothing: answered from a free search; on a connector whose search costs, no search is asked and the total is unknown", async () => {
      const a = await call("POST", "/api/v3/people-search/count", CRIT[name]);
      assert.equal(typeof a.total, "number");
      assert.equal(calls("search"), 1);
      DOOR.plantForTests(name, "cost", async ({ action }) => ({
        amount: action === "search" ? 1 : 1,
        unit: "credits"
      }));
      const b = await call("POST", "/api/v3/people-search/count", CRIT[name]);
      assert.deepEqual([b.total, b.unknown, b.why, b.credits], [null, true, RUN.COUNT_UNKNOWN, true]);
      DOOR.plantForTests(name, "cost", async () => ({ amount: null, unit: null }));
      const c = await call("POST", "/api/v3/people-search/count", CRIT[name]);
      assert.deepEqual([c.unknown, c.credits], [true, undefined], "no price named: no credits said");
      assert.equal(calls("search"), 1, "no paid page for a count");
    });

    it("contact: true reads no e-mail and no phone and says so; the cost line names no contact price", async () => {
      const r = await startRun();
      const a = await call("POST", "/api/v3/people-search/person", {
        runId: r.runId,
        id: r.people[0].id,
        contact: true
      });
      assert.deepEqual(a.contact, { read: false, line: RUN.NO_CONTACT });
      for (const k of ["email", "emails", "workEmail", "phones", "phoneNumbers"])
        assert.ok(!(k in a.people[0]), "no " + k);
      const c = await call("GET", "/api/v3/people-search/person/cost");
      assert.deepEqual([c.amount, c.unit, c.contact, c.email, c.phone], [1, "credits", false, null, null]);
    });

    it("a bad max is refused with the field named, before any call; a max is never passed", async () => {
      for (const max of [0, 10001, "5", 1.5, -1, true, [5]])
        await assert.rejects(
          startRun({ max }),
          (e: { code?: string; field?: string }) => e instanceof ApiError && e.code === "invalid" && e.field === "max",
          JSON.stringify(max)
        );
      assert.equal(calls("search"), 0);
      const r = await startRun({ max: 1 });
      assert.equal(r.people.length, 1);
      assert.equal(r.progress.taken, 1);
    });

    it("one request reads one page and a tick at most RUN_PAGES; raising the max goes on from where it stopped, no person twice; the tick moves only its caller's runs", async () => {
      const person = n => ({
        id: `inv-pg-${n}`,
        name: `Invented Person ${n}`,
        headline: null,
        location: null,
        url: null,
        positions: [],
        education: [],
        skills: [],
        languages: []
      });
      DOOR.plantForTests(name, "search", async ({ page }) => ({
        people: [person(page * 2 - 1), person(page * 2)],
        total: 1000,
        next: page + 1
      }));
      const r = await startRun({ max: 15 });
      assert.equal(calls("search"), RUN.RUN_PAGES);
      assert.equal(r.status, "running");
      assert.equal(r.people.length, 2 * RUN.RUN_PAGES);
      const none = await call("POST", "/api/v3/people-search/tick", {}, { user: "u-other" });
      assert.deepEqual(none.runs, []);
      assert.equal(calls("search"), RUN.RUN_PAGES, "another person's tick asks nothing");
      const t = await call("POST", "/api/v3/people-search/tick", {});
      assert.equal(t.runs[0].runId, r.runId);
      assert.equal(t.runs[0].progress.taken, 15);
      assert.equal(t.runs[0].status, "done", "the tick stops at the max");
      const d = await pagesOf(await call("POST", "/api/v3/people-search/run", { runId: r.runId, max: 22 }));
      assert.equal(d.progress.taken, 22);
      assert.equal(d.status, "done");
      const all = await call("GET", "/api/v3/people-search/run/:id", null, { params: { id: r.runId } });
      assert.equal(new Set(all.people.map(p => p.id)).size, 22, "no person twice");
      await assert.rejects(
        call("POST", "/api/v3/people-search/run", { runId: r.runId, max: 500 }, { user: "u-other" }),
        fails("not-found")
      );
    });

    it("a run on a connector's own checks: filtered adds up its pages, leftOutBy each check's people by label, both in the progress", async () => {
      const person = n => ({
        id: `inv-lo-${n}`,
        name: `Invented Person ${n}`,
        headline: null,
        location: null,
        url: null,
        positions: [],
        education: [],
        skills: [],
        languages: []
      });
      const ns = [{ id: "zip", label: "Postal code", values: ["9000 Ghent"], reason: "no filter for it" }];
      DOOR.plantForTests(name, "searchCriteria", async ({ page }) => ({
        people: [person(page)],
        total: null,
        next: page < 2 ? page + 1 : null,
        notSearched: ns,
        filtered: page === 1 ? 17 : 5,
        leftOutBy:
          page === 1
            ? [
                { label: "Locations: Ghent", notMet: 14, notShown: 3 },
                { label: "Years of experience, at least: 5", notMet: 6, notShown: 0 }
              ]
            : [{ label: "Locations: Ghent", notMet: 4, notShown: 1 }]
      }));
      const r = await startRun();
      assert.equal(r.status, "done");
      assert.equal(calls("searchCriteria"), 2);
      assert.equal(calls("search"), 0);
      assert.equal(r.progress.filtered, 22);
      assert.deepEqual(r.progress.leftOutBy, [
        { label: "Locations: Ghent", notMet: 18, notShown: 4 },
        { label: "Years of experience, at least: 5", notMet: 6, notShown: 0 }
      ]);
      assert.deepEqual(r.notSearched, ns);
      const again = await call("GET", "/api/v3/people-search/run/:id", null, { params: { id: r.runId } });
      assert.deepEqual(
        again.progress.leftOutBy,
        r.progress.leftOutBy,
        "kept with the run: a screen that comes back reads the same lines"
      );
    });

    it("a run asks for people whose profile does not mention a criterion only when it was started so, on every page, and says so with its progress", async () => {
      const seen: (boolean | undefined)[] = [];
      DOOR.plantForTests(name, "searchCriteria", async ({ page, notShown }) => {
        seen.push(notShown);
        return {
          people: [],
          total: null,
          next: page < 2 ? page + 1 : null,
          asksNotShown: true,
          leavesOut: "People written to before (invented)"
        };
      });
      const plain = await startRun();
      const asked = await startRun({ notShown: true });
      assert.deepEqual(seen, [undefined, undefined, true, true]);
      assert.deepEqual(
        [plain, asked].map(r => [r.progress.asksNotShown, r.progress.notShown, r.progress.leavesOut]),
        [
          [true, undefined, "People written to before (invented)"],
          [true, true, "People written to before (invented)"]
        ]
      );
    });

    it("a school, a degree or years alone start a run and are counted on a connector with searchCriteria(); without it, refused before any call", async () => {
      const crit = { criteria: { fields: { degree: { inc: ["Master"] }, years: { inc: [], range: [5, null] } } } };
      await assert.rejects(call("POST", "/api/v3/people-search/run", { ...crit, max: 10 }), fails("invalid"));
      await assert.rejects(call("POST", "/api/v3/people-search/count", crit), fails("invalid"));
      assert.equal(calls("search"), 0);
      DOOR.plantForTests(name, "searchCriteria", async () => ({ people: [], total: null, next: null }));
      const r = await call("POST", "/api/v3/people-search/run", { ...crit, max: 10 });
      assert.equal(r.status, "done");
      assert.equal(calls("searchCriteria"), 1);
      const n = await call("POST", "/api/v3/people-search/count", crit);
      assert.deepEqual([n.total, n.unknown], [null, true], "no count, and no refusal");
      assert.equal(calls("search"), 0);
      await assert.rejects(
        call("POST", "/api/v3/people-search/run", { criteria: { fields: {} }, max: 10 }),
        fails("invalid"),
        "nothing at all is refused still"
      );
    });

    it("the CRM's do-not-contact mark drops a similar person, by the CRM's own LinkedIn link; an unmarked person is kept", async () => {
      const mk = n => ({
        id: `inv-sim-${n}`,
        name: `Invented Similar ${n}`,
        headline: null,
        location: null,
        url: `https://www.linkedin.com/in/inv-sim-${n}`,
        positions: [],
        education: [],
        skills: [],
        languages: []
      });
      DOOR.plantForTests(name, "similar", async () => ({ people: [mk(1), mk(2)] }));
      await S.db.query("delete from crm_person where id like 'candidate:9%'");
      await S.db.query(
        "insert into crm_person (id, kind, crm_id, linkedin_url, do_not_contact) values ('candidate:901', 'candidate', '901', 'https://linkedin.com/in/INV-SIM-1/', true), ('candidate:902', 'candidate', '902', 'https://www.linkedin.com/in/inv-sim-2', false)"
      );
      const seed = (await startRun()).people[0].id;
      const a = await call("POST", "/api/v3/similar/run", { need: "need-guard", seeds: [{ id: seed }], max: 10 });
      await SIM.whenDone(a.runId);
      const b = await call("GET", "/api/v3/similar/run/:id", null, { params: { id: a.runId } });
      assert.equal(b.status, "done");
      assert.deepEqual(
        b.people.map(p => p.id),
        ["inv-sim-2"]
      );
      assert.equal(b.dropped.rule, 1);
    });

    it("usage: each search page a run asks writes ONE usage record (connector, people, no person)", async () => {
      await S.db.query("delete from app_state where key like '@server/people-search-usage.%'");
      const r = await startRun();
      const { rows } = await S.db.query("select value from app_state where key = $1", [PS.usageKey(new Date())]);
      const recs = rows[0].value.records;
      assert.equal(recs.length, r.progress.pages, "one record a page the run read");
      assert.equal(recs[0].vendor, name);
      assert.equal(
        recs.reduce((n, x) => n + x.profiles, 0),
        r.people.length
      );
      for (const p of r.people) assert.ok(!JSON.stringify(recs).includes(p.name), "no name in a usage record");
    });

    it("the call budget: a run whose filter keeps nobody stops at its budget of calls, done with budgetStop and its reason; nothing more is asked", async () => {
      const person = n => ({
        id: `inv-left-${n}`,
        name: `Invented Left ${n}`,
        headline: null,
        location: null,
        url: null,
        positions: [],
        education: [],
        skills: [],
        languages: []
      });
      DOOR.plantForTests(name, "search", async ({ page }) => ({
        people: [person(1), person(2)],
        total: 1000,
        next: page + 1
      }));
      const budget = RUN.callBudget(10);
      assert.deepEqual([budget, RUN.callBudget(1000)], [6, 60]);
      const a = await startRun({ exclude: ["inv-left-1", "inv-left-2"] });
      assert.equal(a.status, "running");
      assert.equal(calls("search"), RUN.RUN_PAGES);
      for (let i = 0; i < 3; i++) await call("POST", "/api/v3/people-search/tick", {});
      const g = await call("GET", "/api/v3/people-search/run/:id", null, { params: { id: a.runId } });
      assert.equal(calls("search"), budget, "the run stopped at its budget of calls");
      assert.deepEqual(
        [g.status, g.budgetStop, g.reason, g.progress.taken],
        ["done", true, RUN.budgetReason(budget), 0]
      );
      assert.deepEqual(g.budget, { calls: budget, used: budget });
      await call("POST", "/api/v3/people-search/run", { runId: a.runId, max: 500 });
      assert.equal(calls("search"), budget, "no call after the budget, a raised max included");
    });

    const runAt = id => call("GET", "/api/v3/people-search/run/:id", null, { params: { id } });
    const sleep = ms => new Promise(ok => setTimeout(ok, ms));
    const until = async ok => {
      for (let k = 0; k < 500 && !ok(); k++) await sleep(10);
      assert.ok(ok(), "the awaited moment came");
    };
    const one = tag => n => ({
      id: `inv-${tag}-${n}`,
      name: `Invented ${tag} ${n}`,
      headline: null,
      location: null,
      url: null,
      positions: [],
      education: [],
      skills: [],
      languages: []
    });

    it("a page a caller sends is a whole number from 1: a cursor never issued, other text or a bad number is refused 400 and nothing is asked; next is a page number or null", async () => {
      for (const page of [
        ["00000000", "0000", "4000", "8000", "0000000000ff"].join("-") /* a cursor never issued */,
        "x".repeat(201),
        "2",
        0,
        -1,
        1.5
      ]) {
        await assert.rejects(
          call("POST", "/api/v3/people-search", { ...CRIT[name], page }),
          fails("invalid", /whole number/),
          JSON.stringify(page).slice(0, 40)
        );
      }
      assert.equal(calls("search"), 0, "no page asked");
      const one = await call("POST", "/api/v3/people-search", { ...CRIT[name], page: 1 });
      assert.ok(one.people.length > 0 && (one.next === null || Number.isInteger(one.next)), JSON.stringify(one.next));
    });

    it("a page with nobody is not the end: the run goes on where the connector names a next page; a connector that names one forever stops at the budget", async () => {
      const person = one("empty");
      DOOR.plantForTests(name, "search", async ({ page }) => ({
        people: page === 2 ? [person(2)] : [],
        total: null,
        next: page < 3 ? page + 1 : null
      }));
      const a = await startRun();
      assert.deepEqual([a.status, a.people.map(p => p.id), calls("search")], ["done", ["inv-empty-2"], 3]);
      DOOR.forgetConnectorCalls();
      DOOR.plantForTests(name, "search", async ({ page }) => ({ people: [], total: null, next: page + 1 }));
      const b = await startRun();
      await goOn(b.runId);
      const g = await runAt(b.runId);
      assert.deepEqual([g.status, g.budgetStop, calls("search")], ["done", true, RUN.callBudget(10)]);
    });

    it("busy is a wait: the run stays running and asks nothing before the connector's retryAfter; after it, the same page again; the RUN_WAITS-th busy in a row fails the run in plain words, the people read kept", async () => {
      const person = one("busy"),
        asked: number[] = [];
      let busy = 1;
      DOOR.plantForTests(name, "search", async ({ page }) => {
        asked.push(page);
        if (page === 2 && busy-- > 0)
          throw Object.assign(new ConnectorError("busy", "invented: a search is still running"), { retryAfter: 60 });
        return { people: [person(page)], total: null, next: page === 1 ? 2 : null };
      });
      const a = await startRun();
      assert.deepEqual(
        [a.status, a.waiting, a.error, a.people.map(p => p.id)],
        ["running", true, undefined, ["inv-busy-1"]]
      );
      assert.ok(Date.parse(a.retryAt) - Date.now() > 50000, "the connector's retryAfter");
      assert.equal((await goOn(a.runId)).waiting, true);
      await call("POST", "/api/v3/people-search/tick", {});
      assert.deepEqual(asked, [1, 2], "nothing asked before retryAt, by a request or a tick");
      await S.db.query(
        "update app_state set value = jsonb_set(value, '{retryAt}', to_jsonb('2000-01-01T00:00:00.000Z'::text)) where key = $1",
        [RUN.RUN_PREFIX + a.runId]
      );
      const b = await goOn(a.runId);
      assert.deepEqual(
        [b.status, b.people.map(p => p.id), asked],
        ["done", ["inv-busy-2"], [1, 2, 2]],
        "after retryAt, the same page again"
      );
      RUN.WAIT.busyMs = 0;
      try {
        DOOR.forgetConnectorCalls();
        DOOR.plantForTests(name, "search", async ({ page }) => {
          if (page > 1) throw new ConnectorError("busy");
          return { people: [person(9)], total: null, next: 2 };
        });
        const c = await call("POST", "/api/v3/people-search/run", { ...CRIT[name], max: 10 });
        for (let k = 1; k < RUN.RUN_WAITS; k++) assert.deepEqual([(await goOn(c.runId)).status, k], ["running", k]);
        const end = await goOn(c.runId);
        assert.deepEqual(
          [end.status, end.error, calls("search") - 1],
          ["failed", RUN.BUSY_END, RUN.RUN_WAITS],
          "the RUN_WAITS-th busy fails it"
        );
        assert.deepEqual(
          (await runAt(c.runId)).people.map(p => p.id),
          ["inv-busy-9"],
          "the people read are kept"
        );
      } finally {
        RUN.WAIT.busyMs = 10000;
      }
    });

    it("a 504 on the first answer, then Run now, makes one paid run: the same press asked again answers 409 while its pages are read, then the run it started, and asks no page of its own", {
      timeout: 15000
    }, async () => {
      const person = one("press");
      let open = () => {};
      const held = new Promise(ok => {
        open = () => ok(undefined);
      });
      DOOR.plantForTests(name, "search", async ({ page }) => {
        if (page === 1) await held;
        return { people: [person(page)], total: null, next: page < 3 ? page + 1 : null };
      });
      RUN.WAIT.askMs = 100;
      try {
        const first = startRun({ key: "click-press-0001" }); /* the request whose answer the screen never got */
        await until(() => calls("search") >= 1);
        await assert.rejects(
          startRun({ key: "click-press-0001" }),
          fails("conflict"),
          "asked again while its pages are read: no second run"
        );
        open();
        const a = await first;
        const again = await startRun({ key: "click-press-0001" }); /* Run now: the same press */
        assert.deepEqual([again.runId, again.people.map(p => p.id)], [a.runId, a.people.map(p => p.id)]);
        assert.equal(calls("search"), 3, "the pages of one run");
      } finally {
        RUN.WAIT.askMs = 3000;
        open();
      }
    });

    it("a press whose run was never written (its request died) is never run again by the same press, however old: it may have paid for pages; only a new press (a new key) starts a run", async () => {
      await S.db.query(
        "insert into app_state (key, value) values ($1, jsonb_build_object('runId', 'inv-dead-run-0001', 'at', now() - interval '2 days'))",
        [`${RUN.CLICK_PREFIX}u-guard.click-dead-0001`]
      );
      RUN.WAIT.askMs = 100;
      try {
        await assert.rejects(startRun({ key: "click-dead-0001" }), fails("conflict"));
        assert.equal(calls("search"), 0, "no page asked for that press");
        assert.ok((await startRun({ key: "click-new-0002" })).runId, "a new press runs");
      } finally {
        RUN.WAIT.askMs = 3000;
      }
    });

    it("the similar search's cap and credits: over MAX_PROFILES refused before any call; the estimate asks nothing; a run keeps at most max; a credit only for an answered call; not connected stops at once; no similar(): available false", async () => {
      const mk = (seed, n) => ({
        id: `inv-cap-${seed}-${n}`,
        name: `Invented Cap ${n}`,
        headline: null,
        location: null,
        url: null,
        positions: [],
        education: [],
        skills: [],
        languages: []
      });
      const seeds = [{ id: "inv-seed-a" }, { id: "inv-seed-b" }, { id: "inv-seed-c" }];
      for (const p of ["/api/v3/similar/estimate", "/api/v3/similar/run"])
        await assert.rejects(
          call("POST", p, { need: "need-cap", seeds, max: SIM.MAX_PROFILES + 1 }),
          (e: { code?: string; field?: string }) => e instanceof ApiError && e.code === "invalid" && e.field === "max"
        );
      const e = await call("POST", "/api/v3/similar/estimate", { seeds, max: SIM.MAX_PROFILES });
      assert.equal(e.available, true);
      assert.equal(e.limits.maxProfiles, SIM.MAX_PROFILES);
      assert.deepEqual(
        ["similar", "search", "getProfile"].map(calls),
        [0, 0, 0],
        "no paid call for a refusal or an estimate"
      );
      const run = async body => {
        const a = await call("POST", "/api/v3/similar/run", { need: "need-cap", seeds, ...body });
        await SIM.whenDone(a.runId);
        return call("GET", "/api/v3/similar/run/:id", null, { params: { id: a.runId } });
      };
      DOOR.plantForTests(name, "similar", async ({ id }) => ({ people: [1, 2, 3].map(n => mk(id, n)) }));
      const a = await run({ max: 4 });
      assert.equal(a.total, 4, "the hard stop at max");
      assert.equal(calls("similar"), 2, "no seed asked once max is kept");
      assert.deepEqual([a.progress.calls, a.progress.answered, a.progress.credits], [2, 2, 2]);
      DOOR.forgetConnectorCalls();
      DOOR.plantForTests(name, "similar", async ({ id }) => {
        if (id === "inv-seed-a") throw new ConnectorError("unavailable", "the tool could not be reached");
        return { people: [mk(id, 1)] };
      });
      const b = await run({ max: 10 });
      assert.deepEqual(
        [b.progress.calls, b.progress.answered, b.progress.credits, b.seedsFailed],
        [3, 2, 2, 1],
        "a call that never left counts no credit"
      );
      DOOR.forgetConnectorCalls();
      DOOR.plantForTests(name, "similar", async () => {
        throw new ConnectorError("not-connected");
      });
      const c = await run({ max: 10 });
      assert.equal(calls("similar"), 1, "not connected: no second seed asked");
      assert.deepEqual(
        [c.status, c.error, c.progress.credits],
        ["failed", DOOR.failOf(new ConnectorError("not-connected")).message, 0]
      );
      DOOR.forgetConnectorCalls();
      DOOR.plantForTests(name, "similar", null);
      const d = await call("POST", "/api/v3/similar/run", { need: "need-cap", seeds, max: 10 });
      assert.deepEqual(d, { available: false, reason: SIM.NO_SIMILAR });
      assert.equal((await call("POST", "/api/v3/similar/estimate", { seeds, max: 10 })).available, false);
      assert.equal(calls("similar"), 0);
    });

    it("the similar answer names the rule it does not apply: max open needs per person, with its value; its rules do not claim it", async () => {
      DOOR.plantForTests(name, "similar", async () => ({ people: [] }));
      const a = await call("POST", "/api/v3/similar/run", {
        need: "need-open",
        seeds: [{ id: "inv-seed-a" }],
        max: 10
      });
      await SIM.whenDone(a.runId);
      const g = await call("GET", "/api/v3/similar/run/:id", null, { params: { id: a.runId } });
      assert.ok(!("maxOpenNeedsPerPerson" in g.rules), "not among the rules applied");
      assert.deepEqual(g.notApplied, [{ rule: "maxOpenNeedsPerPerson", value: 2, line: SIM.OPEN_NEEDS_NOT_APPLIED }]);
    });

    it("the same person is kept once: twice on a page, again on the next page, again in a second run and in a similar run: one person in the run, one row in the found store", async () => {
      const p = n => ({
        id: `inv-dup-${n}`,
        name: `Invented Dup ${n}`,
        headline: null,
        location: null,
        url: `https://www.linkedin.com/in/inv-dup-${n}`,
        positions: [],
        education: [],
        skills: [],
        languages: []
      });
      DOOR.plantForTests(name, "search", async ({ page }) =>
        page === 1 ? { people: [p(1), p(1), p(2)], total: 3, next: 2 } : { people: [p(2), p(3)], total: 3, next: null }
      );
      const a = await startRun();
      assert.deepEqual(
        a.people.map(x => x.id),
        ["inv-dup-1", "inv-dup-2", "inv-dup-3"]
      );
      await startRun();
      DOOR.plantForTests(name, "similar", async () => ({ people: [{ ...p(1), id: "inv-dup-other-id" }] }));
      const s = await call("POST", "/api/v3/similar/run", { need: "need-dup", seeds: [{ id: "inv-dup-2" }], max: 10 });
      await SIM.whenDone(s.runId);
      const { rows } = await S.db.query(
        "select key, seen_count from found_person where key like 'li:inv-dup-%' order by key"
      );
      assert.deepEqual(
        rows.map(r => r.key),
        ["li:inv-dup-1", "li:inv-dup-2", "li:inv-dup-3"],
        "one row a person, by the LinkedIn handle"
      );
      assert.equal(rows[0].seen_count, 3, "the two runs and the similar run are sightings of one row");
    });

    it("no gender, birth date or age of a person in an answer, a run document, a kept profile or the found store; the picture only as the contract's https address on the person, and neither it nor the search's fit in the found store", async () => {
      const PIC = "https://pics.invented.example/p.jpg";
      const raw = {
        id: "inv-priv-1",
        name: "Invented Private",
        headline: "Invented planner",
        location: null,
        url: "https://www.linkedin.com/in/inv-priv-1",
        positions: [],
        education: [],
        skills: [],
        languages: [],
        gender: "female",
        birth_date: "1990-01-02",
        birthYear: 1990,
        age: 36,
        picture: PIC,
        profile_pic_url: "https://pics.invented.example/q.jpg",
        fit: { score: 77, reason: "Invented fit reason.", checks: [] }
      };
      DOOR.plantForTests(name, "search", async () => ({ people: [raw], total: 1, next: null }));
      DOOR.plantForTests(name, "getProfile", async () => raw);
      const a = await startRun();
      const f = await call("POST", "/api/v3/people-search/person", { runId: a.runId, id: "inv-priv-1" });
      const docs = (
        await S.db.query("select value::text as t from app_state where key like '@server/people%'")
      ).rows.map(r => r.t);
      const store = (
        await S.db.query("select to_jsonb(f)::text as t from found_person f where key = 'li:inv-priv-1'")
      ).rows.map(r => r.t);
      assert.equal(store.length, 1);
      assert.deepEqual(
        [a.people[0].picture, f.people[0].picture],
        [PIC, PIC],
        "the picture on the person of the answers"
      );
      /* the person's picture, and nowhere else: every copy of its address is the person's own picture field */
      const elsewhere = t => t.replaceAll(`"picture": "${PIC}"`, "").replaceAll(`"picture":"${PIC}"`, "");
      for (const t of [JSON.stringify(a), JSON.stringify(f), ...docs])
        assert.doesNotMatch(elsewhere(t), /gender|female|birth|1990|"age"|picture|pics\.invented|profile_pic/i);
      for (const t of store)
        assert.doesNotMatch(
          t,
          /gender|female|birth|1990|"age"|picture|pics\.invented|profile_pic|"fit"|Invented fit reason/i
        );
    });

    it("no e-mail, phone, name or key in a log line of a run, a person read, a failure and a similar run", async () => {
      lines.length = 0;
      const restore = keepLogs();
      try {
        const r = await startRun();
        await call("POST", "/api/v3/people-search/person", { runId: r.runId, id: r.people[0].id });
        DOOR.plantForTests(name, "search", async () => {
          throw new ConnectorError("refused", "invented-key-zzq9 refused for inv@invented.example +44 7700 900077");
        });
        await startRun();
        for (const p of r.people) for (const l of lines) assert.ok(!l.includes(p.name), "no name in a line");
        for (const l of lines) assert.doesNotMatch(l, /invented-key-zzq9|@invented\.example|\+44 7700 900077/);
        assert.ok(lines.length > 0);
      } finally {
        restore();
      }
    });
  });
}

it("1,000 people of 8 KB each (the highest max at the run's DOC_MAX): no people document over DOC_MAX, every person kept once, in order", () => {
  const people = Array.from({ length: 1000 }, (_, i) => ({
    id: "inv-doc-" + i,
    name: "Invented Doc " + i,
    headline: "x".repeat(8000)
  }));
  const parts = RUN.chunks(people);
  assert.ok(parts.length > 1);
  for (const part of parts) assert.ok(JSON.stringify(part).length <= RUN.DOC_MAX, "a document under DOC_MAX");
  assert.deepEqual(
    parts.flat().map(p => p.id),
    people.map(p => p.id)
  );
});
