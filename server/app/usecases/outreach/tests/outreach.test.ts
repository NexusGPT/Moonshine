/* Contract tests of the outreach part, against the REAL router over HTTP (port 0, the port it got read back) on a scratch
   database `ms_scratch_core_messaging_outreach_<pid>_<hex>` (created, migrated, seeded with state J22, dropped).
   Run: DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" node --test server/app/usecases/outreach/tests/outreach.test.ts
   AI: the step write-message runs through server/ai/step.ts runStep with the invented runner of
   _write-message-double.ts, or the fixture settings' runner; no model and no outside address.
   Unipile: never called; every send is a dry run and outboundSendCount() must stay 0. */

import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import type { Queryable } from "../../../db/database.ts";
import http from "node:http";
import path from "node:path";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { createDatabase } from "../../../db/index.ts";
import { createAppRouter } from "../../../router.ts";
import { loadState } from "../../../seed/index.ts";
import { outboundSendCount } from "../../../../../connectors/messaging/unipile/lib/index.ts";
import { startWriteMessageDouble } from "./_write-message-double.ts";
import { StepError, promptText } from "../../../../ai/step.ts";
import { loadSettings } from "../../../../settings/load.ts";
import { currentConnectors } from "../../../../connectors/registry.ts";
import { useStepRunner } from "../write-step.ts";
import { readOutreach } from "../read-outreach.ts";
import { readOutreachSend } from "../read-outreach-send.ts";
import { withSignature } from "../write-drafts.ts";
import { writeMessageInputSchema } from "../../../../../src/contracts/screens/api-outreach.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROUTES = path.resolve(HERE, "../../../routes/outreach");
const MIGRATE = path.resolve(HERE, "../../../migrations/run.ts");
const FIXTURE_SETTINGS = path.resolve(HERE, "../../../../connectors/fixtures/settings.yaml");
const startNexus = (opts = {}) => startWriteMessageDouble(opts);
const LENA = "member-lena";
const RUBEN = "member-ruben";
const NEED = "need-hollisant";
const P = { matheo: "test-person-01", ines: "test-person-03", pj: "test-person-04", tibo: "test-person-10" };
const SIGNATURE = "Lena Marivaux, Business Manager";
const DRY = /^Not sent: dry run\. Would go from your LinkedIn at \d{2}:\d{2}$/;

let adminUrl;
let scratch;
let db;
let server;
let base;
let nexus;
const outside: string[] = [];

async function call(method: string, route: string, { person = LENA, body }: { person?: string; body?: unknown } = {}) {
  const res = await fetch(`${base}${route}`, {
    method,
    headers: { "x-app-test-person": person, ...(body === undefined ? {} : { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  return { status: res.status, body: await res.json(), sql: res.headers.get("x-app-sql") };
}
const one = async (sql, params: string[] = []) => (await db.query(sql, params)).rows[0];
const count = async (sql, params: string[] = []) => Number((await one(sql, params)).n);
const confirm = (by = LENA) => ({ confirmed: true, by, at: new Date().toISOString().replace(/\.\d{3}Z$/, "Z") });
const countingDb = (): Queryable & { readonly n: number } => {
  let n = 0;
  return {
    get n() {
      return n;
    },
    query: (text, params) => {
      n += 1;
      return db.query(text, params);
    }
  };
};
/** The company of the person's open experience (no end date), read from the stored record in JS. */
const openCompany = async personId => {
  const { experiences } = await one("select experiences from person where id = $1", [personId]);
  return (experiences ?? []).find(e => e.endDate === null || e.endDate === undefined)?.company ?? null;
};
const closeEveryExperience = personId =>
  db.query(
    "update person set experiences = (select coalesce(jsonb_agg(e || jsonb_build_object('endDate', '2024-06')), '[]'::jsonb) from jsonb_array_elements(experiences) e) where id = $1",
    [personId]
  );
/** The write-message bodies the double received, keyed by person id (matched on first and last name). */
type Sent = { role: string | null; sector: string | null; person: { currentCompany: string | null } };
const bodiesByPerson = async (calls, personIds) => {
  const out: Record<string, Sent> = {};
  for (const id of personIds) {
    const p = await one("select first_name, last_name from person where id = $1", [id]);
    const hits = calls.filter(
      c => c.input?.person?.firstName === p.firstName && c.input?.person?.lastName === p.lastName
    );
    assert.equal(hits.length, 1, `one body for ${id}`);
    out[id] = hits[0].input;
  }
  return out;
};

describe("api-outreach", () => {
  before(async () => {
    assert.equal(process.env.APP_LIVE_SENDS, undefined, "APP_LIVE_SENDS must stay unset");
    adminUrl = process.env.DATABASE_URL;
    assert.ok(adminUrl && ["127.0.0.1", "localhost"].includes(new URL(adminUrl).hostname), "local Postgres only");
    scratch = `ms_scratch_core_messaging_outreach_${process.pid}_${randomBytes(3).toString("hex")}`;
    const u = new URL(adminUrl);
    u.pathname = `/${scratch}`;
    const admin = new pg.Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`create database "${scratch}"`);
    await admin.end();
    const m = spawnSync(process.execPath, [MIGRATE, "up"], {
      env: { ...process.env, DATABASE_URL: u.toString() },
      encoding: "utf8"
    });
    assert.equal(m.status, 0, m.stderr);
    db = createDatabase({ connectionString: u.toString(), applicationName: "app-outreach-test" });
    const router = await createAppRouter({ db, twin: true, roots: [ROUTES] });
    assert.equal(router.report().failed.length, 0, JSON.stringify(router.report().failed));
    server = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
    await new Promise(r => server.listen(0, "127.0.0.1", () => r(undefined)));
    const address = server.address();
    base = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;
    /* the step runner and the messaging connector are the fixture settings' ones until a test puts the double in place */
    Object.assign(process.env, { MOONSHINE_SETTINGS: FIXTURE_SETTINGS });
    const realFetch = globalThis.fetch;
    globalThis.fetch = (url, opts) => {
      const host = new URL(String(url)).host;
      if (host !== new URL(base).host) outside.push(host);
      return realFetch(url, opts);
    };
  });

  beforeEach(async () => {
    await loadState("J22", { db, now: new Date(), env: { APP_TWIN: "1" } });
    outside.length = 0;
  });

  after(async () => {
    if (nexus) await nexus.close();
    if (server)
      await new Promise(r => {
        server.closeAllConnections();
        server.close(() => r(undefined));
      });
    if (db) await db.close();
    const admin = new pg.Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`drop database if exists "${scratch}" with (force)`);
    const left = await admin.query("select count(*)::int as n from pg_database where datname = $1", [scratch]);
    await admin.end();
    assert.equal(left.rows[0].n, 0, "a scratch database is left");
    assert.equal(outboundSendCount(), 0, "a request reached a Unipile send route");
  });

  it("serves outreach in one statement: drafts, the do-not-contact block, the colleague warning, languages, account and credits", async () => {
    const r = await call("GET", "/api/screens/outreach");
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.sql, "2", "one statement for who is calling, one for the screen");
    const counted = countingDb();
    await readOutreach(counted, {
      memberId: LENA,
      teamId: "team-harbour",
      personIds: null,
      needId: null,
      now: new Date()
    });
    assert.equal(counted.n, 1);
    const rows = r.body.data.rows;
    const by = id => rows.find(x => x.person.id === id);
    assert.equal(rows.filter(x => x.draft).length, 3);
    assert.equal(by(P.tibo).draft, null);
    assert.equal(by(P.tibo).block.label, "Do not contact: Asked not to be contacted again");
    assert.equal(by(P.ines).warning.label, "a colleague wrote this calendar month");
    assert.equal(by(P.ines).block, null, "a colleague's message never blocks");
    assert.equal(by(P.matheo).warning, null);
    assert.equal(by(P.pj).personLanguageName, "Dutch");
    assert.equal(by(P.matheo).personLanguageName, "French");
    assert.equal(r.body.data.account.from, "from your LinkedIn");
    assert.equal(r.body.data.creditsLeft, 120);
    assert.deepEqual(
      r.body.data.steps.map(s => s.label),
      ["first message", "day 3", "day 7"]
    );
    const narrowed = await call("GET", `/api/screens/outreach?people=${P.matheo},${P.ines}`);
    assert.deepEqual(narrowed.body.data.rows.map(x => x.person.id).sort(), [P.matheo, P.ines]);
  });

  it("writes a draft with the write-message task in the person's language, with the signature, and never sends the client's name", async () => {
    nexus = await startNexus({ dropSignature: true });
    try {
      const r = await call("POST", "/api/actions/write-message-draft", {
        body: { personIds: [P.matheo, P.pj], needId: NEED, templateId: null, channel: "LinkedIn" }
      });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      assert.equal(nexus.calls.length, 2);
      const read = await call("GET", "/api/screens/outreach");
      const by = id => read.body.data.rows.find(x => x.person.id === id).draft;
      assert.equal(by(P.matheo).language, "fr");
      assert.match(by(P.matheo).text, /^Bonjour Mathéo/);
      assert.equal(by(P.pj).languageName, "Dutch");
      assert.match(by(P.pj).text, /^Hallo Pieter-Jan/);
      for (const d of [by(P.matheo), by(P.pj)]) {
        assert.ok(d.text.endsWith(SIGNATURE), d.text);
        assert.equal(d.status, "draft");
      }
      const client = await one("select c.name from need n join client c on c.id = n.client_id where n.id = $1", [NEED]);
      assert.ok(client?.name, "the need has a client");
      for (const c of nexus.calls) assert.ok(!c.raw.includes(client.name), "the client's name went to the AI step");
      const picked = await call("POST", "/api/actions/write-message-draft", {
        body: { personIds: [P.ines], needId: NEED, templateId: "tpl-specific-mission-nl", channel: "LinkedIn" }
      });
      assert.equal(picked.status, 200);
      assert.equal(JSON.parse(nexus.calls.at(-1).raw).input.language, "nl");
    } finally {
      await nexus.close();
      nexus = null;
    }
  });

  it("a blocked person gets no draft, and the task's answer in another language is refused", async () => {
    nexus = await startNexus();
    try {
      const r = await call("POST", "/api/actions/write-message-draft", {
        body: { personIds: [P.tibo], needId: NEED, templateId: null, channel: "LinkedIn" }
      });
      assert.equal(r.status, 422);
      assert.match(r.body.error.message, /Do not contact/);
      assert.equal(nexus.calls.length, 0);
    } finally {
      await nexus.close();
      nexus = null;
    }
    nexus = await startNexus({ answerLanguage: "en" });
    try {
      const before = (await one("select text from message_draft where id = 'draft-pieter-jan'")).text;
      const r = await call("POST", "/api/actions/write-message-draft", {
        body: { personIds: [P.pj], needId: NEED, templateId: null, channel: "LinkedIn" }
      });
      assert.equal(r.status, 500);
      assert.match(r.body.error.message, /answered in en; it was asked for nl/);
      assert.equal((await one("select text from message_draft where id = 'draft-pieter-jan'")).text, before);
    } finally {
      await nexus.close();
      nexus = null;
    }
  });

  it("T1 the first message sends the company of the person's open experience, null without one, and role and sector null", async () => {
    await closeEveryExperience(P.pj);
    const expected = await openCompany(P.matheo);
    assert.ok(expected, "the seed gives Mathéo an open experience with a company");
    assert.equal(await openCompany(P.pj), null);
    nexus = await startNexus();
    try {
      const r = await call("POST", "/api/actions/write-message-draft", {
        body: { personIds: [P.matheo, P.pj], needId: NEED, templateId: null, channel: "LinkedIn" }
      });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      const sent = await bodiesByPerson(nexus.calls, [P.matheo, P.pj]);
      assert.equal(sent[P.matheo].person.currentCompany, expected, "the open experience's company");
      assert.ok("currentCompany" in sent[P.pj].person, "the key is sent when there is no open experience");
      assert.equal(sent[P.pj].person.currentCompany, null);
      for (const b of Object.values(sent)) {
        assert.equal(b.role, null);
        assert.equal(b.sector, null);
        assert.equal(writeMessageInputSchema.safeParse(b).success, true, JSON.stringify(b));
      }
    } finally {
      await nexus.close();
      nexus = null;
    }
  });

  it("T3 the write-message input accepts today's shape and the richer one, and refuses an unknown key", () => {
    const today = {
      language: "en",
      step: 1,
      channel: "LinkedIn",
      template: { case: "specific mission", text: "Hello {firstName}" },
      person: { firstName: "Invented", lastName: "Person", headline: null, currentRole: null },
      criteria: ["5 years in procurement"],
      signature: "",
      today: "2026-12-03"
    };
    assert.equal(
      writeMessageInputSchema.safeParse(today).success,
      true,
      "today's shape: no currentCompany, role or sector"
    );
    const richer = {
      ...today,
      person: { ...today.person, currentCompany: "Invented Works" },
      role: "Contract Manager",
      sector: "energy infrastructure"
    };
    assert.equal(writeMessageInputSchema.safeParse(richer).success, true, "the richer shape");
    const nulls = { ...today, person: { ...today.person, currentCompany: null }, role: null, sector: null };
    assert.equal(writeMessageInputSchema.safeParse(nulls).success, true, "the three facts as null");
    assert.equal(
      writeMessageInputSchema.safeParse({ ...today, clientName: "Invented Client" }).success,
      false,
      "an unknown key at the root is refused"
    );
    assert.equal(
      writeMessageInputSchema.safeParse({ ...today, person: { ...today.person, employer: "x" } }).success,
      false,
      "an unknown key in person is refused"
    );
  });

  it("T4 the signature ends the draft exactly once: appended when the task left it out, never doubled", async () => {
    const occurrences = text => text.split(SIGNATURE).length - 1;
    const appended = withSignature("Hello Invented,\n\nWould you send me your CV?", SIGNATURE);
    assert.ok(appended.endsWith(`\n\n${SIGNATURE}`), appended);
    assert.equal(occurrences(appended), 1);
    const kept = withSignature(`Hello Invented,\n\nWould you send me your CV?\n\n${SIGNATURE}\n`, SIGNATURE);
    assert.ok(kept.endsWith(SIGNATURE), kept);
    assert.equal(occurrences(kept), 1, "a text that already ends with the signature is not doubled");
    for (const dropSignature of [true, false]) {
      nexus = await startNexus({ dropSignature });
      try {
        const r = await call("POST", "/api/actions/write-message-draft", {
          body: { personIds: [P.matheo], needId: NEED, templateId: null, channel: "LinkedIn" }
        });
        assert.equal(r.status, 200, JSON.stringify(r.body));
        const text = (
          await one("select text from message_draft where person_id = $1 and need_id = $2 and step = 1", [
            P.matheo,
            NEED
          ])
        ).text;
        assert.ok(text.endsWith(SIGNATURE), text);
        assert.equal(occurrences(text), 1, `dropSignature ${dropSignature}: ${text}`);
      } finally {
        await nexus.close();
        nexus = null;
      }
    }
  });

  it("with the step not ready the write answers unavailable naming the step, and writes nothing", async () => {
    useStepRunner(async () => {
      throw new StepError("write-message", "no folder ai-steps/write-message/");
    });
    try {
      const r = await call("POST", "/api/actions/write-message-draft", {
        body: { personIds: [P.matheo], needId: NEED, templateId: null, channel: "LinkedIn" }
      });
      assert.equal(r.status, 503);
      assert.equal(r.body.ok, false);
      assert.match(r.body.error.message, /The AI step "write-message" is not ready on this server/);
      assert.equal(await count("select count(*) as n from message_draft"), 3);
    } finally {
      useStepRunner();
    }
  });

  it("a runner answers write-message outside its shape: the write is refused and nothing is stored", async t => {
    useStepRunner(async () => ({ output: {}, sample: false }));
    t.after(() => useStepRunner());
    const before = (await one("select text from message_draft where id = 'draft-matheo'")).text;
    const r = await call("POST", "/api/actions/write-message-draft", {
      body: { personIds: [P.matheo], needId: NEED, templateId: null, channel: "LinkedIn" }
    });
    assert.equal(r.status, 500);
    assert.match(r.body.error.message, /outside its schema/);
    assert.equal((await one("select text from message_draft where id = 'draft-matheo'")).text, before);
  });

  it("a runner's sample answer writes the draft marked sample; the step's own folder is used", async () => {
    await db.query("update message_draft set sample = false where person_id = $1", [P.matheo]);
    nexus = await startNexus({ sample: true });
    try {
      const r = await call("POST", "/api/actions/write-message-draft", {
        body: { personIds: [P.matheo], needId: NEED, templateId: null, channel: "LinkedIn" }
      });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      assert.equal(nexus.calls[0].step, "write-message");
      assert.equal(
        nexus.calls[0].prompt,
        promptText(readFileSync(path.resolve(HERE, "../../../../../ai-steps/write-message/prompt.md"), "utf8"))
      );
      const id = r.body.changes.find(c => c.record === "message-draft").id;
      assert.equal((await one("select sample from message_draft where id = $1", [id])).sample, true);
    } finally {
      await nexus.close();
      nexus = null;
    }
  });

  it("approve refuses a person under a rule of contact, as a whole", async () => {
    await db.query(
      "insert into message_draft (id, person_id, need_id, step, channel, text, status, template_id, sample) values ('draft-tibo', $1, $2, 1, 'LinkedIn', 'Hello', 'draft', null, true)",
      [P.tibo, NEED]
    );
    const r = await call("POST", "/api/actions/approve-message-draft", {
      body: { draftIds: ["draft-matheo", "draft-tibo"] }
    });
    assert.equal(r.status, 422, JSON.stringify(r.body));
    assert.equal(r.body.error.code, "refused");
    assert.match(r.body.error.message, /Tibo Vanderkelen: Do not contact/);
    assert.equal((await one("select status from message_draft where id = 'draft-matheo'")).status, "draft");
  });

  it("approve refuses a person who said no in the last 6 months, and accepts one whose no is older", async () => {
    const at = days => new Date(Date.now() - days * 86_400_000).toISOString();
    await db.query(
      "insert into thread (id, connection_id, person_id, channel, source_kind, owner_member_id, status, sample) values ('thread-no', 'conn-member-ruben-li', $1, 'LinkedIn', null, 'member-ruben', 'refused', true)",
      [P.matheo]
    );
    await db.query(
      "insert into message (id, connection_id, thread_id, text, at, sample, direction, send_mode, provider_message_id) values ('msg-no', 'conn-member-ruben-li', 'thread-no', 'No thank you', $1, true, 'in', null, 'sample-unipile-no')",
      [at(30)]
    );
    const r = await call("POST", "/api/actions/approve-message-draft", { body: { draftIds: ["draft-matheo"] } });
    assert.equal(r.status, 422, JSON.stringify(r.body));
    assert.match(r.body.error.message, /Said no on \d{4}-\d{2}-\d{2}: no message for 6 months/);
    await db.query("update message set at = $1 where id = 'msg-no'", [at(200)]);
    const ok = await call("POST", "/api/actions/approve-message-draft", { body: { draftIds: ["draft-matheo"] } });
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
  });

  it("a colleague's message this month is a warning in the review data and does not block approve", async () => {
    const r = await call("POST", "/api/actions/approve-message-draft", { body: { draftIds: ["draft-ines"] } });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.deepEqual(r.body.changes, [
      { record: "message-draft", id: "draft-ines", field: "status", before: "draft", after: "approved" }
    ]);
    const review = await call("GET", "/api/screens/outreach-send");
    const ines = review.body.data.recipients.find(x => x.person.id === P.ines);
    assert.equal(ines.warning.label, "a colleague wrote this calendar month");
    assert.equal(ines.warning.memberName, "Ruben Oostkamp");
  });

  it("another member cannot approve Lena's draft", async () => {
    const r = await call("POST", "/api/actions/approve-message-draft", {
      person: RUBEN,
      body: { draftIds: ["draft-matheo"] }
    });
    assert.equal(r.status, 404);
    assert.equal((await one("select status from message_draft where id = 'draft-matheo'")).status, "draft");
  });

  it("send without the confirm is refused, and a live send is refused; nothing is written", async () => {
    await call("POST", "/api/actions/approve-message-draft", { body: { draftIds: ["draft-matheo"] } });
    const noConfirm = await call("POST", "/api/actions/send-message", {
      body: { draftIds: ["draft-matheo"], sendMode: "dry run" }
    });
    assert.equal(noConfirm.status, 400);
    assert.equal(noConfirm.body.error.field, "confirm");
    const live = await call("POST", "/api/actions/send-message", {
      body: { draftIds: ["draft-matheo"], sendMode: "live", confirm: confirm() }
    });
    assert.equal(live.status, 422);
    assert.match(live.body.error.message, /every send is a dry run/);
    const other = await call("POST", "/api/actions/send-message", {
      body: { draftIds: ["draft-matheo"], sendMode: "dry run", confirm: confirm(RUBEN) }
    });
    assert.equal(other.status, 422);
    assert.equal(await count("select count(*) as n from message where thread_id <> 'thread-ruben-ines'"), 0);
    assert.equal((await one("select status from message_draft where id = 'draft-matheo'")).status, "approved");
  });

  it("the review read names the caller, and a confirm signed with that id is accepted in dry run", async () => {
    await call("POST", "/api/actions/approve-message-draft", { body: { draftIds: ["draft-matheo"] } });
    const review = await call("GET", "/api/screens/outreach-send");
    assert.equal(review.status, 200, JSON.stringify(review.body));
    assert.deepEqual(review.body.data.me, { memberId: LENA, name: "Lena Marivaux" });
    const r = await call("POST", "/api/actions/send-message", {
      body: { draftIds: ["draft-matheo"], sendMode: "dry run", confirm: confirm(review.body.data.me.memberId) }
    });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal((await one("select status from message_draft where id = 'draft-matheo'")).status, "sent");
  });

  it("an expired LinkedIn line refuses the send with its words", async () => {
    await call("POST", "/api/actions/approve-message-draft", { body: { draftIds: ["draft-matheo"] } });
    await db.query("update connection set state = 'stopped' where id = 'conn-member-lena-li'");
    const r = await call("POST", "/api/actions/send-message", {
      body: { draftIds: ["draft-matheo"], sendMode: "dry run", confirm: confirm() }
    });
    assert.equal(r.status, 422);
    assert.equal(r.body.error.message, "Your LinkedIn connection has expired. Sign in again.");
    assert.equal(await count("select count(*) as n from message where thread_id <> 'thread-ruben-ines'"), 0);
  });

  it("a dry-run send writes the messages with send mode 'dry run' and no Unipile id, moves the stage and calls no outside service", async () => {
    const ids = ["draft-matheo", "draft-ines", "draft-pieter-jan"];
    assert.equal((await call("POST", "/api/actions/approve-message-draft", { body: { draftIds: ids } })).status, 200);
    const review = await call("GET", "/api/screens/outreach-send");
    assert.equal(review.sql, "2", "one statement for who is calling, one for the screen");
    const counted = countingDb();
    await readOutreachSend(counted, {
      memberId: LENA,
      memberName: "Lena Marivaux",
      teamId: "team-harbour",
      now: new Date()
    });
    assert.equal(counted.n, 1);
    assert.equal(review.body.data.recipients.length, 3);
    assert.equal(review.body.data.account.from, "from your LinkedIn");
    assert.equal(review.body.data.creditsLeft, 120);
    outside.length = 0;
    const r = await call("POST", "/api/actions/send-message", {
      body: { draftIds: ids, sendMode: "dry run", confirm: confirm() }
    });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.deepEqual(outside, [], "the send called an outside address");
    assert.equal(outboundSendCount(), 0);
    const msgs = (
      await db.query(
        "select m.send_mode, m.provider_message_id, m.direction, t.person_id from message m join thread t on t.id = m.thread_id where t.owner_member_id = $1",
        [LENA]
      )
    ).rows;
    assert.equal(msgs.length, 3);
    for (const m of msgs) {
      assert.equal(m.sendMode, "dry run");
      assert.equal(m.providerMessageId, null);
      assert.equal(m.direction, "out");
    }
    const stages = (
      await db.query(
        "select person_id, stage from pipeline_entry where need_id = $1 and person_id = any($2::text[]) order by person_id",
        [NEED, [P.matheo, P.ines, P.pj]]
      )
    ).rows;
    assert.deepEqual(
      stages.map(s => s.stage),
      ["Contacted", "Contacted", "Contacted"]
    );
    assert.equal(await count("select count(*) as n from message_draft where status = 'sent'"), 3);
    const after = await call("GET", "/api/screens/outreach-send");
    for (const x of after.body.data.recipients) {
      assert.match(x.sent.line, DRY);
      assert.equal(x.stage, "Contacted");
    }
    const again = await call("POST", "/api/actions/send-message", {
      body: { draftIds: ["draft-matheo"], sendMode: "dry run", confirm: confirm() }
    });
    assert.equal(again.status, 409, "a sent draft is not sent twice");
  });

  it("a sample draft refuses the whole send while real sending is on, and stays a dry run while it is off", async () => {
    const ids = ["draft-matheo", "draft-ines"];
    await db.query("update message_draft set sample = (id = 'draft-ines') where id = any($1::text[])", [ids]);
    assert.equal((await call("POST", "/api/actions/approve-message-draft", { body: { draftIds: ids } })).status, 200);
    const connector = (await currentConnectors(loadSettings())).messaging.connector;
    const own = { send: connector.send, live: connector.live };
    let live = true;
    const sends: string[] = [];
    connector.live = async () => ({ live });
    connector.send = async input => {
      sends.push(input.to);
      return { id: `msg-invented-${sends.length}`, state: live ? "sent" : "dry-run" };
    };
    const send = () =>
      call("POST", "/api/actions/send-message", {
        body: { draftIds: ids, sendMode: "dry run", confirm: confirm() }
      });
    try {
      const refused = await send();
      assert.equal(sends.length, 0, "a draft left while one of them is a sample");
      assert.equal(refused.status, 422, JSON.stringify(refused.body));
      assert.equal(refused.body.error.code, "refused");
      const { firstName, lastName } = await one("select first_name, last_name from person where id = $1", [P.ines]);
      assert.ok(refused.body.error.message.startsWith(`${firstName} ${lastName}: `), refused.body.error.message);
      assert.match(refused.body.error.message, /sample text/);
      assert.equal(await count("select count(*) as n from message_draft where status = 'sent'"), 0);
      live = false;
      const rehearsed = await send();
      assert.equal(rehearsed.status, 200, JSON.stringify(rehearsed.body));
      assert.equal(sends.length, 2);
    } finally {
      Object.assign(connector, own);
    }
  });
});
