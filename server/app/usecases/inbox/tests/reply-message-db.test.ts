/* Answering a conversation from the Inbox (reply-message.ts) on a scratch database (the Inbox harness, state J13): the
   statement's own checks, as a send-message makes them, on real rows. The messaging connector is invented: no outside service.
   Invented data only.
   Run: DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" node --test server/app/usecases/inbox/tests/reply-message-db.test.ts */
export type Thrown = { name?: string; code?: string; message: string };
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { putDoc } from "../../../schedule/tests/_scratch.ts";
import { scratch, addMessage } from "./_harness.ts";
import { replyMessage, keepServiceThread } from "../reply-message.ts";

const LENA = "member-lena";
const NOW = new Date("2026-12-21T10:00:00Z");

describe("reply-message on a database: who may be answered", () => {
  let s;
  let n = 0;
  before(async () => {
    s = await scratch();
    await s.db.query(
      "insert into connection (id, member_id, provider, product, provider_account_id, state, sample) values ('conn-zz-li', $1, 'linkedin', 'LinkedIn', 'acc_zz', 'connected', false)",
      [LENA]
    );
  });
  after(async () => {
    if (s) assert.equal(await s.drop(), 0, "0 scratch databases left");
  });

  /** An open conversation on Lena's own LinkedIn account with a new invented person at `handle`, its service thread kept. */
  async function open(handle: string | null, channel = "LinkedIn") {
    n += 1;
    const person = `person-zz-rp-${n}`,
      thread = `thr-zz-rp-${n}`;
    await s.db.query(
      "insert into person (id, first_name, last_name, headline, location, profile_url, languages, experiences, education, notice, fetched_at, sample) values ($1, 'Invented', $2, null, null, $3, '[]', '[]', '[]', null, $4, false)",
      [person, `Replycase${n}`, handle && `https://www.linkedin.com/in/${handle}/`, NOW.toISOString()]
    );
    await s.db.query(
      "insert into thread (id, connection_id, person_id, channel, source_kind, owner_member_id, status, sample) values ($1, 'conn-zz-li', $2, $4, null, $3, 'open', false)",
      [thread, person, LENA, channel]
    );
    await addMessage(s.db, {
      id: `m-zz-rp-${n}`,
      threadId: thread,
      connectionId: "conn-zz-li",
      direction: "in",
      at: "2026-12-20T09:00:00Z",
      text: "Invented: happy to talk."
    });
    await keepServiceThread(s.db, thread, { threadId: `thr_svc_${n}`, accountId: "acc_zz" });
    return { person, thread };
  }
  const connector = () => {
    const asked: { account: string; threadId: string; text: string; key: string }[] = [];
    return {
      asked,
      reply: async (x: (typeof asked)[number]) => {
        asked.push(x);
        return { id: `msg_svc_${asked.length}_${n}`, state: "sent" as const };
      }
    };
  };
  const ask = threadId => ({
    memberId: LENA,
    teamId: null,
    threadId,
    text: "Invented answer.",
    key: `reply-invented-key-${n}`,
    now: NOW
  });

  it("someone who opted out of e-mail in the CRM: an e-mail is refused with its reason, on LinkedIn the answer goes", async () => {
    await s.db.query(
      "insert into crm_person (id, kind, crm_id, first_name, linkedin_url, no_email, removed_at) values ('candidate:zz-mail', 'candidate', 'zz-mail', 'Invented', 'https://linkedin.com/in/No-Mail-Invented', true, now())"
    );
    const refusedWith = async (handle: string | null, words: RegExp, db = s.db) => {
      const m = connector(),
        { thread } = await open(handle, "email");
      await assert.rejects(replyMessage({ db, publish: () => {}, messaging: m }, ask(thread)), (e: Thrown) =>
        words.test(e.message)
      );
      assert.equal(m.asked.length, 0);
    };
    await refusedWith("no-mail-invented", /^Not sent: opted out of e-mail in the CRM\.$/);
    await s.db.query("insert into file_opt_out (import_id, key) values ('0a1b2c3d', 'link:no-mail-by-file')");
    await refusedWith("no-mail-by-file", /^Not sent: opted out of e-mail in an imported file\.$/);
    await refusedWith(null, /^Not sent: no CRM record, LinkedIn address or e-mail address says who this is/);
    const down = {
      ...s.db,
      query: (sql: string, params?: unknown[]) =>
        /no_email/.test(sql) ? Promise.reject(new Error("connection lost")) : s.db.query(sql, params)
    };
    await refusedWith("someone-else-by-mail", /connection lost/, down);
    for (const [handle, channel] of [
      ["no-mail-invented", "LinkedIn"],
      ["someone-else-by-mail", "email"]
    ]) {
      const m = connector(),
        { thread } = await open(handle, channel);
      await replyMessage({ db: s.db, publish: () => {}, messaging: m }, ask(thread));
      assert.equal(m.asked.length, 1, `${handle} on ${channel}`);
    }
  });

  it("an e-mail opt-out is known without a LinkedIn address: by the record of the CRM the pages name, or by any address", async () => {
    await s.db.query(
      `insert into crm_person (id, kind, crm_id, first_name, emails, no_email) values
         ('candidate:zz-r', 'candidate', 'zz-r', 'Invented', '[]', true),
         ('candidate:zz-a', 'candidate', 'zz-a', 'Invented', '["Home.Invented@example.com"]', true),
         ('candidate:zz-ok', 'candidate', 'zz-ok', 'Invented', '["fine.invented@example.com"]', null)`
    );
    for (const [known, sent] of [
      [{ bo: { id: "candidate:zz-r" } }, false],
      [{ contact: { workEmail: "work@example.com", personalEmails: ["home.invented@example.com"] } }, false],
      [{ bo: { id: "candidate:zz-ok" } }, true],
      [{ contact: { workEmail: "work@example.com" } }, true]
    ] as const) {
      const m = connector(),
        { thread, person } = await open(null, "email");
      await putDoc(s.db, "data", { d: { people: [{ id: person, name: "Invented", ...known }] } });
      const reply = replyMessage({ db: s.db, publish: () => {}, messaging: m }, ask(thread));
      if (sent) await reply;
      else await assert.rejects(reply, (e: Thrown) => /^Not sent: opted out of e-mail in the CRM\.$/.test(e.message));
      assert.equal(m.asked.length, sent ? 1 : 0, JSON.stringify(known));
    }
    await s.db.query("delete from app_state where key = 'data'");
  });

  it("a person the CRM marks Do not contact, in a conversation still open: refused, 0 connector calls", async () => {
    const { thread } = await open("crm-marked-invented");
    await s.db.query(
      "insert into crm_person (id, kind, crm_id, first_name, last_name, linkedin_url, do_not_contact) values ('candidate:zz-1', 'candidate', 'zz-1', 'Invented', 'Marked', 'https://linkedin.com/in/CRM-Marked-Invented', true)"
    );
    const m = connector();
    await assert.rejects(
      replyMessage({ db: s.db, publish: () => {}, messaging: m }, ask(thread)),
      (e: Thrown) => e.code === "refused" && /CRM marks this person Do not contact/.test(e.message)
    );
    assert.equal(m.asked.length, 0);
  });

  it("a firm rule of contact on the person: refused in the rule's words, 0 connector calls", async () => {
    const { person, thread } = await open("ruled-invented");
    await s.db.query(
      "insert into rule_of_contact (id, target, reason, scope, team_id, set_by, at, sample) values ('rule-zz-1', $1, 'Invented: placed last year', 'firm', null, $2, $3, false)",
      [JSON.stringify({ kind: "person", personId: person }), LENA, NOW.toISOString()]
    );
    const m = connector();
    await assert.rejects(
      replyMessage({ db: s.db, publish: () => {}, messaging: m }, ask(thread)),
      (e: Thrown) => e.code === "refused" && /Do not contact: Invented: placed last year/.test(e.message)
    );
    assert.equal(m.asked.length, 0);
  });

  it("a person who said no in another conversation within the window: refused, 0 connector calls", async () => {
    const { person, thread } = await open("said-no-elsewhere-invented");
    await s.db.query(
      "insert into thread (id, connection_id, person_id, channel, source_kind, owner_member_id, status, sample) values ('thr-zz-no', 'conn-zz-li', $1, 'email', null, $2, 'refused', false)",
      [person, LENA]
    );
    await addMessage(s.db, {
      id: "m-zz-no",
      threadId: "thr-zz-no",
      connectionId: "conn-zz-li",
      direction: "in",
      at: "2026-11-02T09:00:00Z",
      text: "Invented: no thank you."
    });
    const m = connector();
    await assert.rejects(
      replyMessage({ db: s.db, publish: () => {}, messaging: m }, ask(thread)),
      (e: Thrown) => e.code === "refused" && /Said no on 2026-11-02/.test(e.message)
    );
    assert.equal(m.asked.length, 0);
  });

  it("a person with no block: sent from Lena's own account into the kept thread, and written to the conversation once", async () => {
    const { thread } = await open("clear-invented");
    const m = connector();
    const out = await replyMessage({ db: s.db, publish: () => {}, messaging: m }, ask(thread));
    assert.equal(out.sendMode, "live");
    assert.deepEqual(
      m.asked.map(x => [x.account, x.threadId]),
      [["acc_zz", `thr_svc_${n}`]]
    );
    const { rows } = await s.db.query(
      "select direction, send_mode, provider_message_id, text from message where thread_id = $1 order by at",
      [thread]
    );
    assert.deepEqual(
      rows.map(r => [r.direction, r.sendMode, r.text]),
      [
        ["in", null, "Invented: happy to talk."],
        ["out", "live", "Invented answer."]
      ]
    );
  });
});

describe("a LinkedIn address written with capitals is the same person, in every check", () => {
  let s;
  before(async () => {
    s = await scratch();
    await s.db.query(
      "insert into connection (id, member_id, provider, product, provider_account_id, state, sample) values ('conn-zz-li', $1, 'linkedin', 'LinkedIn', 'acc_zz', 'connected', false)",
      [LENA]
    );
    await s.db.query(
      "insert into crm_person (id, kind, crm_id, first_name, last_name, linkedin_url, do_not_contact) values ('candidate:zz-cap', 'candidate', 'zz-cap', 'Invented', 'Capitals', 'https://www.LinkedIn.com/in/Ines', true)"
    );
  });
  after(async () => {
    if (s) assert.equal(await s.drop(), 0, "0 scratch databases left");
  });

  it("the CRM marks https://www.LinkedIn.com/in/Ines Do not contact: an answer to https://www.linkedin.com/in/ines is refused, 0 connector calls", async () => {
    await s.db.query(
      "insert into person (id, first_name, last_name, headline, location, profile_url, languages, experiences, education, notice, fetched_at, sample) values ('person-zz-cap', 'Ines', 'Invented', null, null, 'https://www.linkedin.com/in/ines', '[]', '[]', '[]', null, $1, false)",
      [NOW.toISOString()]
    );
    await s.db.query(
      "insert into thread (id, connection_id, person_id, channel, source_kind, owner_member_id, status, sample) values ('thr-zz-cap', 'conn-zz-li', 'person-zz-cap', 'LinkedIn', null, $1, 'open', false)",
      [LENA]
    );
    await keepServiceThread(s.db, "thr-zz-cap", { threadId: "thr_svc_cap", accountId: "acc_zz" });
    const asked: { account: string; threadId: string; text: string; key: string }[] = [];
    await assert.rejects(
      replyMessage(
        {
          db: s.db,
          publish: () => {},
          messaging: {
            reply: async x => {
              asked.push(x);
              return { id: "msg_svc_cap", state: "sent" };
            }
          }
        },
        {
          memberId: LENA,
          teamId: null,
          threadId: "thr-zz-cap",
          text: "Invented answer.",
          key: "reply-invented-key-cap",
          now: NOW
        }
      ),
      (e: Thrown) => e.code === "refused" && /CRM marks this person Do not contact/.test(e.message)
    );
    assert.equal(asked.length, 0);
  });

  it("the rules of contact every sequence step reads (contactRules) refuse the same person", async () => {
    const { contactRules } = await import("../../../routes/v3/similar.ts");
    const { refusal } = await contactRules(s.db, NOW);
    assert.equal(
      await refusal({ url: "https://www.linkedin.com/in/ines" }),
      "marked do not contact in the CRM",
      "a capitalised CRM address blocks"
    );
    assert.equal(await refusal({ url: "https://www.linkedin.com/in/someone-else-invented" }), null);
  });
});
