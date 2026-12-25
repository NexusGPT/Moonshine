/* The rules of contact every send reads (similar.ts contactRules: the similar run, the sequences job and the campaign sync), on a scratch
   database (the Inbox harness, state J13): the wait between contacts counts what this app sent, never what the person sent us.
   Invented data only.
   Run: DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" node --test server/app/routes/v3/contact-rules-db.test.ts */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { scratch, addThread, addMessage } from "../../usecases/inbox/tests/_harness.ts";
import { contactRules } from "./similar.ts";

const LENA = "member-lena";
const NOW = new Date("2026-12-21T12:00:00Z");
const HOUR_AGO = "2026-12-21T11:00:00Z";
const WAIT = "contacted within the team's wait between contacts";
const at = h => `https://www.linkedin.com/in/${h}`;

describe("the wait between contacts", () => {
  let s,
    n = 0;
  before(async () => {
    s = await scratch();
  });
  after(async () => {
    if (s) assert.equal(await s.drop(), 0, "0 scratch databases left");
  });
  /** A person at `handle` with one conversation holding the messages given ({ direction, mode }), an hour ago. */
  async function person(handle, messages) {
    n += 1;
    const id = `person-zz-cr-${n}`,
      thread = `thr-zz-cr-${n}`;
    await s.db.query(
      "insert into person (id, first_name, last_name, headline, location, profile_url, languages, experiences, education, notice, fetched_at, sample) values ($1, 'Invented', $1, null, null, $2, '[]', '[]', '[]', null, $3, false)",
      [id, at(handle), NOW.toISOString()]
    );
    await addThread(s.db, {
      id: thread,
      connectionId: "conn-zz-cr",
      personId: id,
      channel: "LinkedIn",
      owner: LENA,
      status: "open"
    });
    for (const [k, m] of messages.entries())
      await addMessage(s.db, {
        id: `m-zz-cr-${n}-${k}`,
        threadId: thread,
        connectionId: "conn-zz-cr",
        direction: m.direction,
        at: HOUR_AGO,
        mode: m.mode
      });
  }

  it("Olga replied an hour ago, during a running campaign: her own reply is not us contacting her, so nothing refuses her", async () => {
    await person("olga-replied-invented", [{ direction: "in" }]);
    const { refusal } = await contactRules(s.db, NOW);
    assert.equal(await refusal({ url: at("olga-replied-invented") }), null);
  });

  it("a message this app sent an hour ago still starts the wait", async () => {
    await person("sent-to-invented", [{ direction: "out", mode: "live" }]);
    const { refusal } = await contactRules(s.db, NOW);
    assert.equal(await refusal({ url: at("sent-to-invented") }), WAIT);
  });

  it("a dry run sent nothing, so it starts no wait", async () => {
    await person("dry-run-to-invented", [{ direction: "out", mode: "dry run" }]);
    const { refusal } = await contactRules(s.db, NOW);
    assert.equal(await refusal({ url: at("dry-run-to-invented") }), null);
  });
});

describe("do not contact in the CRM", () => {
  let s;
  before(async () => {
    s = await scratch();
  });
  after(async () => {
    if (s) assert.equal(await s.drop(), 0, "0 scratch databases left");
  });

  it("is asked of all that is known of a person: their record, and each of their addresses", async () => {
    const DNC = "marked do not contact in the CRM";
    await s.db.query(
      `insert into crm_person (id, kind, crm_id, first_name, emails, do_not_contact)
       values ('candidate:zz-cr', 'candidate', 'zz-cr', 'Invented', '["Marked.Home@example.com", ""]', true)`
    );
    const { refusal } = await contactRules(s.db, NOW);
    const known = { url: at("known-to-the-web-invented") };
    assert.equal(await refusal({ ...known, crmId: "candidate:zz-cr" }), DNC);
    assert.equal(
      await refusal({ ...known, email: "work@example.com", mails: ["work@example.com", "marked.home@example.com "] }),
      DNC
    );
    assert.equal(await refusal({ ...known, email: "marked.home@example.com" }), DNC);
    assert.equal(
      await refusal({ ...known, crmId: "candidate:other", email: "work@example.com", mails: ["", "work@example.com"] }),
      null
    );
    assert.equal(await refusal(known), null);
  });
});

describe("someone with no LinkedIn address", () => {
  let s;
  const NAMED = "a rule of contact names this person",
    NO = "said no in the last 6 months";
  before(async () => {
    s = await scratch();
    for (const id of ["ruled", "refused", "written", "open"])
      await s.db.query(
        "insert into person (id, first_name, last_name, headline, location, profile_url, languages, experiences, education, notice, fetched_at, sample) values ($1, 'Invented', $1, null, null, null, '[]', '[]', '[]', null, $2, false)",
        [`zz-nolink-${id}`, NOW.toISOString()]
      );
    await s.db.query(
      "insert into rule_of_contact (id, target, reason, scope, team_id, set_by, at, sample) values ('rule-zz-nolink', $1, 'Invented reason', 'firm', null, $2, $3, false)",
      [JSON.stringify({ kind: "person", personId: "zz-nolink-ruled" }), LENA, NOW.toISOString()]
    );
    for (const [id, status, direction] of [
      ["refused", "refused", "in"],
      ["written", "open", "out"]
    ] as const) {
      const about = { threadId: `thr-zz-nolink-${id}`, connectionId: "conn-zz-cr" };
      await addThread(s.db, {
        id: about.threadId,
        connectionId: about.connectionId,
        personId: `zz-nolink-${id}`,
        channel: "email",
        owner: LENA,
        status
      });
      await addMessage(s.db, { ...about, id: `m-zz-nolink-${id}`, direction, at: HOUR_AGO, mode: "live" });
    }
  });
  after(async () => {
    if (s) assert.equal(await s.drop(), 0, "0 scratch databases left");
  });

  it("is known by their id in the app: a rule that names them, their no, and what was sent to them", async () => {
    const { refusal } = await contactRules(s.db, NOW);
    const ask = id => refusal({ url: null, email: "invented@example.com", appId: `zz-nolink-${id}` });
    assert.equal(await ask("ruled"), NAMED);
    assert.equal(await ask("refused"), NO);
    assert.equal(await ask("written"), WAIT);
    assert.equal(await ask("open"), null);
    assert.equal(await refusal({ url: null, email: "invented@example.com" }), null, "no id given: nobody is guessed");
  });
});

/* The sequences' sends, which only their run records hold (schedule/sequences.ts: a step the timer sent with the own setup, or one the
   service's campaign sent, recorded by the messaging events job or the campaign sync): they start the wait too, for every other
   sequence and for the similar run; a sequence's own steps never hold its next one. */
describe("the wait between contacts counts what a sequence sent", () => {
  let s;
  before(async () => {
    s = await scratch();
  });
  after(async () => {
    if (s) assert.equal(await s.drop(), 0, "0 scratch databases left");
  });
  const DAY1 =
    "2026-12-10T09:30:00.000Z"; /* 11 days before NOW: member A's campaign wrote to Olga, then ended on day 10 */
  /** The sequences' document with sequence "seq-a" holding one person at `to` whose steps are `steps`. */
  const runs = async (to, steps, more = {}) =>
    s.db.query(
      `insert into app_state (key, value, updated_by) values ('x.sequences', $1::jsonb, 'test')
    on conflict (key) do update set value = excluded.value`,
      [
        JSON.stringify({
          v: 1,
          d: { list: [{ id: "seq-a" }, { id: "seq-b" }], runs: { "seq-a": { "roster-olga": { to, steps, ...more } } } }
        })
      ]
    );

  it("member A's campaign sent Olga an invitation and a message, then ended: member B's sequence and the similar run are refused with the wait", async () => {
    await runs(
      at("olga-campaign-invented"),
      {
        0: { ch: "inv", at: "10:30", on: DAY1, by: "campaign", dry: false },
        1: { ch: "msg", at: "10:30", on: DAY1, by: "campaign", dry: false }
      },
      { enrolment: "enr_0", stopped: "ended in the campaign" }
    );
    const { refusal } = await contactRules(s.db, NOW);
    assert.equal(await refusal({ url: at("olga-campaign-invented") }, "seq-b"), WAIT, "another sequence");
    assert.equal(await refusal({ url: at("olga-campaign-invented") }), WAIT, "the similar run");
    assert.equal(
      await refusal({ url: at("olga-campaign-invented") }, "seq-a"),
      null,
      "her own sequence: its own steps never hold its next one"
    );
    assert.equal(await refusal({ url: at("someone-else-invented") }, "seq-b"), null);
  });

  it("a step of the own setup sent by the timer starts the wait, on LinkedIn and by e-mail", async () => {
    await runs(at("olga-timer-invented"), {
      0: {
        ch: "inv",
        at: "10:30",
        on: DAY1,
        by: "timer",
        channel: "invitation",
        to: at("olga-timer-invented"),
        dry: false
      }
    });
    assert.equal(await (await contactRules(s.db, NOW)).refusal({ url: at("olga-timer-invented") }, "seq-b"), WAIT);
    await runs(at("olga-mail-invented"), {
      0: { ch: "out", at: "10:30", on: DAY1, by: "timer", channel: "email", to: "Olga.Mail@example.test", dry: false }
    });
    assert.equal(
      await (await contactRules(s.db, NOW)).refusal(
        { url: at("olga-mail-invented"), email: " olga.mail@example.test" },
        "seq-b"
      ),
      WAIT
    );
  });

  it("a dry run, a failed send, an invitation not needed and a send before the wait start no wait", async () => {
    const OLD = "2026-10-01T09:30:00.000Z";
    for (const step of [
      { on: DAY1, by: "campaign", dry: true },
      { on: DAY1, by: "timer", to: at("olga-none-invented"), dry: false, failed: "the send failed" },
      { on: DAY1, by: "timer", to: at("olga-none-invented"), dry: false, already: "connected" },
      { on: OLD, by: "campaign", dry: false }
    ]) {
      await runs(at("olga-none-invented"), { 0: { ch: "inv", at: "10:30", ...step } });
      assert.equal(
        await (await contactRules(s.db, NOW)).refusal({ url: at("olga-none-invented") }, "seq-b"),
        null,
        JSON.stringify(step)
      );
    }
  });
});
