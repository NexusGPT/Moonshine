/* The opt-outs job's said-no statement on a scratch database (the Inbox harness, state J13, whose rows are all sample): who reaches
   the team's own do-not-contact list. The messaging connector is invented: no outside service. Invented data only.
   Run: DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" node --test server/app/schedule/tests/opt-outs-db.test.ts */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { scratch } from "../../usecases/inbox/tests/_harness.ts";
import { runOptOuts } from "../opt-outs.ts";
import { closeThread } from "../../usecases/inbox/close-thread.ts";
import { addRuleOfContact } from "../../usecases/team/add-rule-of-contact.ts";

const LENA = "member-lena";
const NOW = new Date("2026-12-21T10:00:00Z");
const at = h => `https://www.linkedin.com/in/${h}`;

describe("opt-outs on a database: who said no", () => {
  let s;
  before(async () => {
    s = await scratch();
    const person = (id, handle, sample = false) =>
      s.db.query(
        "insert into person (id, first_name, last_name, headline, location, profile_url, languages, experiences, education, notice, fetched_at, sample) values ($1, 'Invented', $1, null, null, $2, '[]', '[]', '[]', null, $3, $4)",
        [id, handle ? at(handle) : null, NOW.toISOString(), sample]
      );
    const thread = (id, personId, status, sample = false) =>
      s.db.query(
        "insert into thread (id, connection_id, person_id, channel, source_kind, owner_member_id, status, sample) values ($1, 'conn-zz', $2, 'LinkedIn', null, $3, $4, $5)",
        [id, personId, LENA, status, sample]
      );
    const rule = (id, personId, scope, teamId: string | null = null) =>
      s.db.query(
        "insert into rule_of_contact (id, target, reason, scope, team_id, set_by, at, sample) values ($1, $2, 'Invented reason', $3, $4, $5, $6, false)",
        [id, JSON.stringify({ kind: "person", personId }), scope, teamId, LENA, NOW.toISOString()]
      );
    await person("p-refused", "refused-invented");
    await thread("t-1", "p-refused", "refused");
    await person("p-open", "open-invented");
    await thread("t-2", "p-open", "open");
    await person("p-firm", "firm-rule-invented");
    await rule("r-1", "p-firm", "firm");
    await person("p-team", "team-rule-invented");
    await rule("r-2", "p-team", "team", "team-zz");
    await person("p-sample", "sample-invented", true);
    await thread("t-3", "p-sample", "refused", true);
    await person("p-nolink", null);
    await thread("t-4", "p-nolink", "refused");
    await s.db.query(
      "insert into crm_person (id, kind, crm_id, first_name, last_name, linkedin_url, do_not_contact) values ('candidate:zz-1', 'candidate', 'zz-1', 'Invented', 'Marked', $1, true), ('candidate:zz-2', 'candidate', 'zz-2', 'Invented', 'Clear', $2, false)",
      [at("crm-marked-invented"), at("crm-clear-invented")]
    );
    await s.db.query(
      "insert into crm_person (id, kind, crm_id, linkedin_url, no_email, no_calls) values ('candidate:zz-3', 'candidate', 'zz-3', $1, true, true)",
      [at("crm-no-email-invented")]
    );
  });
  after(async () => {
    if (s) assert.equal(await s.drop(), 0, "0 scratch databases left");
  });

  it("a thread closed as refused, a firm rule on the person and the CRM's mark reach the list; an e-mail opt-out, an open thread, a team's own rule, a sample and no address do not", async () => {
    const asked: string[] = [];
    const out = await runOptOuts({
      db: s.db,
      messaging: {
        optOut: async ({ person }) => {
          asked.push(person);
          return { id: `opt_${asked.length}` };
        }
      },
      crm: { mode: "real" },
      now: NOW
    });
    assert.deepEqual(asked.sort(), [at("crm-marked-invented"), at("firm-rule-invented"), at("refused-invented")]);
    assert.match(out.note, /^3 people added to your team's do-not-contact list/);
    const again: string[] = [];
    await runOptOuts({
      db: s.db,
      messaging: {
        optOut: async ({ person }) => {
          again.push(person);
          return { id: "opt_x" };
        }
      },
      crm: { mode: "real" },
      now: NOW
    });
    assert.deepEqual(again, [], "kept: never asked twice");
  });
  it("a no recorded, then undone before the job ran (the conversation reopened, the rule taken off), still reaches the list", async () => {
    const add = (id, handle) =>
      s.db.query(
        "insert into person (id, first_name, last_name, headline, location, profile_url, languages, experiences, education, notice, fetched_at, sample) values ($1, 'Invented', $1, null, null, $2, '[]', '[]', '[]', null, $3, false)",
        [id, at(handle), NOW.toISOString()]
      );
    await add("p-reopened", "reopened-invented");
    await s.db.query(
      "insert into thread (id, connection_id, person_id, channel, source_kind, owner_member_id, status, sample) values ('t-reopened', 'conn-zz', 'p-reopened', 'LinkedIn', null, $1, 'open', false)",
      [LENA]
    );
    await closeThread({ db: s.db, publish: () => {} }, { memberId: LENA, threadId: "t-reopened", refused: true });
    await s.db.query("update thread set status = 'open' where id = 't-reopened'");
    await add("p-lifted", "rule-lifted-invented");
    await s.db.transaction(tx =>
      addRuleOfContact({
        tx,
        me: {
          member: { id: LENA, nexusIdentity: "invented-lena", name: "Lena Invented", unit: null, sample: false },
          team: { id: "team-zz", name: "Invented team", entityId: "invented", partnerId: null, sample: false },
          role: "member",
          access: "member"
        },
        input: {
          target: { kind: "person", personId: "p-lifted" },
          reason: "Invented reason",
          scope: "firm",
          teamId: null
        },
        at: NOW.toISOString()
      })
    );
    await s.db.query("delete from rule_of_contact where target->>'personId' = 'p-lifted'");
    const asked: string[] = [];
    await runOptOuts({
      db: s.db,
      messaging: {
        optOut: async ({ person }) => {
          asked.push(person);
          return { id: `opt_${asked.length}` };
        }
      },
      crm: { mode: "real" },
      now: NOW
    });
    assert.ok(asked.includes(at("reopened-invented")), "the conversation's no, though it was reopened");
    assert.ok(asked.includes(at("rule-lifted-invented")), "the firm rule's no, though the rule was taken off");
  });

  it("closing a conversation as said no is one write with its outbox entry: when the entry cannot be written, the conversation is not closed", async () => {
    await s.db.query(
      "insert into person (id, first_name, last_name, headline, location, profile_url, languages, experiences, education, notice, fetched_at, sample) values ('p-atomic', 'Invented', 'Atomic', null, null, $1, '[]', '[]', '[]', null, $2, false)",
      [at("atomic-invented"), NOW.toISOString()]
    );
    await s.db.query(
      "insert into thread (id, connection_id, person_id, channel, source_kind, owner_member_id, status, sample) values ('t-atomic', 'conn-zz', 'p-atomic', 'LinkedIn', null, $1, 'open', false)",
      [LENA]
    );
    await s.db.query(
      `create function zz_outbox_fails() returns trigger language plpgsql as $f$ begin raise exception 'invented: the outbox cannot be written'; end $f$`
    );
    await s.db.query(
      "create trigger zz_outbox_fails before insert or update on app_state for each row when (new.key = '@server/opt-outs') execute function zz_outbox_fails()"
    );
    try {
      await assert.rejects(
        closeThread({ db: s.db, publish: () => {} }, { memberId: LENA, threadId: "t-atomic", refused: true })
      );
      const { rows } = await s.db.query("select status from thread where id = 't-atomic'");
      assert.equal(rows[0].status, "open", "nothing written: the no and its outbox entry go together");
    } finally {
      await s.db.query("drop trigger zz_outbox_fails on app_state");
      await s.db.query("drop function zz_outbox_fails()");
    }
  });
});
