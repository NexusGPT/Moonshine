/* The e-mail steps of a sequence for someone who opted out of e-mail in the CRM (usecases/outreach/no-email.ts): skipped, never
   sent, and the next step goes. A scratch database, a stand-in messaging connector, invented data.
   Run: DATABASE_URL="postgres://app@127.0.0.1:54397/app_test" node --test server/app/schedule/tests/no-email-step.test.ts */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import type { Queryable, Rows } from "../../db/database.ts";
import { routes } from "../../routes/v3/state.ts";
import { sendsByAccount } from "../../usecases/connections/team-accounts.ts";
import { runSequences, sentOf, usedOn } from "../sequences.ts";
import type { JobPerson, PersonRun, Sequence, SequencesDoc } from "../stored-docs.ts";
import { getDoc, putDoc, scratchDatabase } from "./_scratch.ts";

const HOURS = { start: "09:00", end: "17:00", time_zone: "Europe/Brussels" };
const WEDNESDAY = new Date("2026-12-09T11:03:00Z");
const DAY = 864e5;
const SKIPPED = "opted out of e-mail in the CRM";

let s: Awaited<ReturnType<typeof scratchDatabase>>;
before(async () => {
  s = await scratchDatabase();
  await s.db.query(
    "insert into member (id, identity, identity_kind, name, unit, sample) values ('member-1', 'user-1', 'local', 'Ines Vandaal', null, false)"
  );
  await s.db.query(
    `insert into connection (id, member_id, provider, product, provider_account_id, state, sample)
     values ('c-mail', 'member-1', 'microsoft', 'Outlook', 'acc-mail', 'connected', false),
            ('c-li', 'member-1', 'linkedin', 'LinkedIn', 'acc-li', 'connected', false)`
  );
});
after(() => s?.drop());
beforeEach(() => s.db.query("truncate app_state, crm_person, file_opt_out"));

const person = (name: string, more: JobPerson = {}): JobPerson => ({
  id: name,
  firstName: name,
  email: `${name}@example.com`,
  linkedin: `https://www.linkedin.com/in/${name}-invented`,
  ...more
});
const line = (
  n: string,
  emails: string[],
  {
    noEmail = true,
    dnc = false,
    removed = null
  }: { noEmail?: boolean | null; dnc?: boolean; removed?: string | null } = {}
) =>
  s.db.query(
    `insert into crm_person (id, kind, crm_id, first_name, emails, no_email, do_not_contact, removed_at, raw_list)
     values ('candidate:' || $1, 'candidate', $1, 'Ada', $2::jsonb, $3, $4, $5, '{"connector":"invented"}')`,
    [n, JSON.stringify(emails), noEmail, dnc, removed]
  );
/** a first e-mail, then a message on LinkedIn two days later */
const STEPS = [
  { ch: "out", d: 0, b: "Hello {first}, a planner role.", subj: "A planner role" },
  { ch: "msg", d: 2, b: "{first}, a follow-up." }
];
const enrol = async (people: JobPerson[], seq: Partial<Sequence> = {}, runs: { [person: string]: PersonRun } = {}) => {
  await putDoc(s.db, "data", { v: 1, d: { people } });
  await putDoc(s.db, "x.sequences", {
    v: 1,
    d: {
      list: [
        { id: "s1", name: "Planners", need: null, owner: "user-1", state: "active", sent: 0, steps: STEPS, ...seq }
      ],
      enrolled: { s1: people.map(p => p.id) },
      runs: { s1: runs }
    }
  });
};
type Send = { channel: string; to: string };
/** the messaging service: really sending, unless said; onSend: what happens while a message goes */
const service = ({
  live = true,
  onSend = async () => {}
}: {
  live?: boolean;
  onSend?: (x: Send) => Promise<unknown>;
} = {}) => {
  const sent: string[] = [];
  return {
    sent,
    live: async () => ({ live }),
    channels: async () => ["email", "network"].map(id => ({ id, label: id })),
    send: async (x: Send) => {
      sent.push(`${x.channel} ${x.to}`);
      await onSend(x);
      return { id: "m", state: live ? ("sent" as const) : ("dry-run" as const) };
    },
    repliedSince: async () => ({ replied: false }),
    connectedWith: async () => ({ connected: false, invited: false })
  };
};
const run = (messaging: ReturnType<typeof service>, now = WEDNESDAY, db: Queryable = s.db) =>
  runSequences({ db, messaging, now, hours: HOURS });
const doc = async (): Promise<SequencesDoc> => (await getDoc(s.db, "x.sequences"))?.value.d;
const runOf = async (name: string) => (await doc()).runs.s1[name];

describe("an e-mail step for someone who opted out", () => {
  it("is skipped and says so, and the next step goes on its day; it counts as no contact, in no limit and in no figure", async () => {
    await line("1", ["other@example.com", " ADA@Example.com"]);
    await enrol([person("ada")]);
    const m = service();
    const { note } = await run(m);
    assert.deepEqual(m.sent, []);
    assert.match(note, /^1 step due: 0 dry run, 0 sent, 0 held, 1 skipped$/);
    const r = await runOf("ada");
    assert.deepEqual(r.steps[0], {
      ch: "out",
      at: "12:03",
      on: WEDNESDAY.toISOString(),
      by: "timer",
      dry: false,
      skipped: SKIPPED
    });
    const D = await doc();
    assert.equal(usedOn(D, WEDNESDAY, HOURS.time_zone).mail, 0);
    assert.equal(sentOf(D, "s1"), 0);
    Object.assign(r.steps[0], { account: "acc-mail" });
    assert.equal(sendsByAccount(D, WEDNESDAY, HOURS.time_zone).size, 0);

    await run(m, new Date(+WEDNESDAY + DAY));
    assert.deepEqual(m.sent, [], "the message waits for its own day");
    await run(m, new Date(+WEDNESDAY + 2 * DAY));
    assert.deepEqual(m.sent, ["network https://www.linkedin.com/in/ada-invented"], "LinkedIn stays possible");
  });

  it("one in no CRM whom an imported file opted out, by the id of the page, is skipped with that reason", async () => {
    await s.db.query("insert into file_opt_out (import_id, key) values ('0a1b2c3d', 'app:ada')");
    await enrol([person("ada"), person("bea")]);
    const m = service();
    await run(m);
    assert.deepEqual(m.sent, ["email bea@example.com"]);
    assert.equal((await runOf("ada")).steps[0].skipped, "opted out of e-mail in an imported file");
  });

  it("nobody is left out by one who opted out: the other person's e-mail goes, and a limit of one a day is not used up", async () => {
    await line("1", ["ada@example.com"]);
    await enrol([person("ada"), person("bea")]);
    await putDoc(s.db, "x.team", { v: 1, d: { rules: { lim: { mail: 1 } } } });
    const m = service();
    await run(m);
    assert.deepEqual(m.sent, ["email bea@example.com"]);
  });

  it("someone found on the web is known by the record a duplicate was settled on", async () => {
    await line("1", ["at.work@example.com"]);
    await enrol([person("ada", { bo: { id: "candidate:1" } })]);
    const m = service();
    await run(m);
    assert.deepEqual([m.sent, (await runOf("ada")).steps[0].skipped], [[], SKIPPED]);
  });

  it("'Do not contact' still stops every channel, for someone found on the web who shares their second address with the CRM", async () => {
    await line("1", ["ada.home@example.com"], { noEmail: null, dnc: true });
    const ada = person("ada", { contact: { workEmail: "ada@example.com", personalEmails: ["ada.home@example.com"] } });
    for (const steps of [STEPS, [{ ch: "msg", d: 0, b: "Hello {first}." }]]) {
      await enrol([ada], { steps });
      const m = service();
      await run(m);
      assert.deepEqual([m.sent, (await runOf("ada")).held], [[], "marked do not contact in the CRM"]);
    }
  });

  it("a line removed from the CRM still counts; the record of an earlier dry run gives way once sending is real", async () => {
    await line("1", ["ada@example.com"], { removed: "2026-12-01" });
    const dry = { ch: "out", on: "2026-12-08T10:00:00.000Z", dry: true, by: "timer" };
    await enrol([person("ada")], {}, { ada: { steps: { 0: dry } } });
    const m = service();
    await run(m);
    assert.deepEqual([m.sent, (await runOf("ada")).steps[0].skipped], [[], SKIPPED]);
  });

  it("wins over any other reason to wait, but not over a stop, a person removed, or a step that may have gone", async () => {
    await line("1", ["ada@example.com"]);
    const skipped = async (p: JobPerson, seq: Partial<Sequence> = {}, runs = {}) => {
      await enrol([p], seq, runs);
      const m = service();
      await run(m);
      assert.deepEqual(m.sent, []);
      return (await runOf("ada"))?.steps[0]?.skipped === SKIPPED;
    };
    const ada = person("ada", { bo: { id: "candidate:1" } });
    assert.equal(await skipped(ada, { rules: [true, true, true, true] }), true, "asked before each send");
    assert.equal(await skipped({ ...ada, email: undefined }), true, "no address");
    assert.equal(await skipped(ada, { owner: "nobody" }), true, "no account to send from");
    assert.equal(await skipped({ ...ada, linkedin: undefined }), true, "no LinkedIn address");
    assert.equal(await skipped(ada, {}, { ada: { steps: {}, held: "no e-mail address" } }), true);
    assert.equal((await runOf("ada")).held, undefined);
    assert.equal(await skipped(ada, {}, { ada: { steps: {}, stopped: true } }), false, "stopped");
    assert.equal(await skipped({ ...ada, stage: "Replied" }), false, "they replied");
    assert.equal((await runOf("ada")).stopped, "replied");
    const claim = { ch: "out", on: "2026-12-08T10:00:00.000Z", by: "timer" };
    assert.equal(await skipped(ada, {}, { ada: { steps: { 0: claim } } }), false, "it may have gone");
    await putDoc(s.db, "ui.people", { v: 1, d: { removed: { ada: 1 } } });
    assert.equal(await skipped(ada), false, "removed on the People screen");
  });

  it("an opt-out that arrives after the claim: the claim is taken back, nothing goes, and the next run skips", async () => {
    await enrol([person("ada"), person("bea")]);
    const m = service({ onSend: () => line("1", ["bea@example.com"]) });
    const { note } = await run(m);
    assert.deepEqual(m.sent, ["email ada@example.com"]);
    assert.match(note, /1 back to wait/);
    assert.deepEqual((await runOf("bea")).steps, {});
    await run(m);
    assert.equal(m.sent.length, 1);
    assert.equal((await runOf("bea")).steps[0].skipped, SKIPPED);
  });

  it("a check that cannot be made sends nothing: the step waits, and goes once the database answers", async () => {
    await enrol([person("ada"), person("bea")]);
    let down = false;
    const db: Queryable = {
      ...s.db,
      query: <R>(sql: string, params?: unknown[]): Promise<Rows<R>> =>
        down && /file_opt_out/.test(sql) ? Promise.reject(new Error("connection lost")) : s.db.query(sql, params)
    };
    const m = service({
      onSend: async () => {
        down = true;
      }
    });
    await run(m, WEDNESDAY, db);
    assert.deepEqual(m.sent, ["email ada@example.com"]);
    assert.deepEqual((await runOf("bea")).steps, {});
    assert.equal((await runOf("ada")).steps[0].dry, false, "what went is written");
    await assert.rejects(run(m, WEDNESDAY, db), /connection lost/, "nor is anything planned");
    down = false;
    await run(m);
    assert.deepEqual(m.sent, ["email ada@example.com", "email bea@example.com"]);
  });
});

describe("an e-mail step for someone of the CRM, whom the app keeps with no address", () => {
  const ada = person("ada", { email: undefined, bo: { id: "candidate:1" } });

  it("goes to the first valid address the CRM holds; their own address wins", async () => {
    await line("1", ["not an address", "ada@example.com", "ada.home@example.com"], { noEmail: null });
    await line("2", ["bea.crm@example.com"], { noEmail: false });
    await enrol([ada, person("bea", { bo: { id: "candidate:2" } })]);
    const m = service();
    await run(m);
    assert.deepEqual(m.sent, ["email ada@example.com", "email bea@example.com"]);
  });

  it("one who opted out is skipped, one the CRM no longer lists gets no address from it", async () => {
    await line("1", ["ada@example.com"]);
    await line("2", ["bea@example.com"], { noEmail: null, removed: "2026-12-01" });
    await enrol([ada, person("bea", { email: undefined, bo: { id: "candidate:2" } })]);
    const m = service();
    await run(m);
    assert.deepEqual([m.sent, (await runOf("ada")).steps[0].skipped], [[], SKIPPED]);
    assert.equal((await runOf("bea")).held, "no e-mail address");
  });

  it("no page is given the address: not in the sequence's records, nor in the words of a send that failed", async () => {
    await line("1", ["ada@example.com"], { noEmail: null });
    await enrol([ada]);
    const m = service({
      onSend: () => Promise.reject(new Error("550 <ada@example.com>: mailbox ada@example.com is full\nmore"))
    });
    const { note } = await run(m);
    assert.deepEqual(m.sent, ["email ada@example.com"]);
    assert.equal((await runOf("ada")).steps[0].to, "ada@example.com", "a later step asks there whether they replied");
    assert.equal((await runOf("ada")).steps[0].failed, "550 <their address>: mailbox their address is full");
    assert.doesNotMatch(note, /@/);
    const get = (path: string, params: { [name: string]: string } = {}) =>
      routes
        .find(r => r.method === "GET" && r.path === path)
        ?.handler({
          requestId: "test",
          twin: false,
          db: s.db,
          query: new URLSearchParams(),
          params,
          req: { headers: { "x-vibe-auth-via": "session", "x-vibe-user-id": "user-1" } },
          readJson: async () => ({}),
          json: () => undefined,
          fail: (code, message) => assert.fail(`${code}: ${message}`)
        });
    for (const answer of [await get("/api/v3/state"), await get("/api/v3/state/:key", { key: "x.sequences" })]) {
      const said = JSON.stringify(answer);
      assert.match(said, /their address/);
      assert.doesNotMatch(said, /@example/);
    }
  });
});
