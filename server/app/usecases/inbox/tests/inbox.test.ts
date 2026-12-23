/* Contract tests of the Inbox part, on a scratch database seeded with state J13, through the real router.
   Run: DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" node --test 'server/app/usecases/inbox/tests/*.test.ts' */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { scratch, serve, call, addThread, addMessage, addPerson, NOW } from "./_harness.ts";
import {
  receiveMessage,
  takeApplication,
  seniorityFor,
  contactState,
  contactBlock,
  readInbox,
  readConversation,
  DEFAULT_LIMITS
} from "../index.ts";
import {
  inboxReadSchema,
  inboxMailReadSchema,
  candidateConversationReadSchema
} from "../../../../../src/contracts/screens/api-inbox.ts";

const LENA = "member-lena";
const RUBEN = "member-ruben";
const LENA_MAIL = "conn-member-lena-out";
const RUBEN_MAIL = "conn-member-ruben-out";
const count = async (db, table) => Number((await db.query(`select count(*)::int as n from ${table}`)).rows[0].n);
const delivery = (over = {}) => ({
  connectionId: LENA_MAIL,
  providerMessageId: "mail-zz-001",
  channel: "email",
  text: "Hello, I saw your post. Can we call?",
  at: "2026-12-03T08:00:00Z",
  personId: "person-zz-caller",
  newPerson: {
    id: "person-zz-caller",
    firstName: "Odette",
    lastName: "Varnier",
    headline: null,
    location: null,
    profileUrl: null,
    languages: [],
    experiences: [],
    education: [],
    notice: null,
    fetchedAt: "2026-12-03T08:00:00Z",
    sample: true
  },
  sourceKind: "proactive email",
  sample: true,
  ...over
});

describe("api-inbox", () => {
  let s;
  let srv;
  before(async () => {
    s = await scratch();
    srv = await serve(s.db);
    assert.deepEqual(srv.report().failed, [], "every inbox route file loads");
    for (const id of [LENA_MAIL, RUBEN_MAIL]) {
      const r: import("../../../db/database.ts").Rows = await s.db.query("select id from connection where id = $1", [
        id
      ]);
      assert.equal(r.rows.length, 1, `the J13 state holds account ${id}`);
    }
  });
  after(async () => {
    if (srv) await srv.close();
    if (s) assert.equal(await s.drop(), 0, "0 scratch databases left");
  });

  it("an application carries Senior from 10 years, Medior from 5, else Junior (choice 6)", async () => {
    assert.deepEqual([12, 10, 9.9, 5, 4.9, 0, null].map(seniorityFor), [
      "Senior",
      "Senior",
      "Medior",
      "Medior",
      "Junior",
      "Junior",
      "Junior"
    ]);
    const r = await call(srv.base, "GET", "/api/screens/inbox", { person: LENA });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const apps = r.body.data.items.filter(i => i.kind === "application");
    assert.equal(apps.length, 2);
    for (const a of apps)
      assert.equal(a.seniority, seniorityFor(a.yearsExperience), `${a.person.name}: tag from the years`);
  });

  it("an incoming message writes thread, message and source once, publishes one event; a repeat writes nothing", async () => {
    const events: { to: string; event: string; payload: { id: string } }[] = [];
    const ports = { db: s.db, publish: (to, ev) => events.push({ to, ...ev }) };
    const before = {
      thread: await count(s.db, "thread"),
      message: await count(s.db, "message"),
      source: await count(s.db, "source"),
      person: await count(s.db, "person")
    };
    const first = await receiveMessage(ports, delivery());
    assert.equal(first.written, true);
    const mid = {
      thread: await count(s.db, "thread"),
      message: await count(s.db, "message"),
      source: await count(s.db, "source"),
      person: await count(s.db, "person")
    };
    assert.deepEqual(mid, {
      thread: before.thread + 1,
      message: before.message + 1,
      source: before.source + 1,
      person: before.person + 1
    });
    assert.deepEqual(events, [
      {
        to: LENA,
        event: "message.received",
        payload: { threadId: first.threadId, messageId: first.messageId, personId: "person-zz-caller" }
      }
    ]);
    const again = await Promise.all([receiveMessage(ports, delivery()), receiveMessage(ports, delivery())]);
    assert.deepEqual(
      again.map(a => a.written),
      [false, false]
    );
    assert.deepEqual(
      {
        thread: await count(s.db, "thread"),
        message: await count(s.db, "message"),
        source: await count(s.db, "source"),
        person: await count(s.db, "person")
      },
      mid
    );
    assert.equal(events.length, 1, "a repeated delivery publishes nothing");
    const src = await s.db.query("select kind, thread_id from source where thread_id = $1", [first.threadId]);
    assert.deepEqual(src.rows, [{ kind: "proactive email", threadId: first.threadId }]);
    // a second message on the same thread: one more message, no new thread or source
    const second = await receiveMessage(
      ports,
      delivery({ providerMessageId: "mail-zz-002", at: "2026-12-03T08:05:00Z", newPerson: null })
    );
    assert.equal(second.threadId, first.threadId);
    assert.equal(await count(s.db, "thread"), mid.thread);
    assert.equal(await count(s.db, "source"), mid.source);
    assert.equal(await count(s.db, "message"), mid.message + 1);
    assert.equal(events.length, 2);
  });

  it("'I take it' by two people at once gives one taker and tells the other who took it", async () => {
    const results = await Promise.all(
      [LENA, RUBEN].map(p =>
        call(srv.base, "POST", "/api/actions/take-application", { person: p, body: { applicationId: "app-evt-01" } })
      )
    );
    const ok = results.filter(r => r.status === 200);
    const lost = results.filter(r => r.status === 409);
    assert.equal(ok.length, 1, JSON.stringify(results.map(r => r.body)));
    assert.equal(lost.length, 1);
    const winner = ok[0].body.changes[0].after.by;
    const winnerName = winner === LENA ? "Lena Marivaux" : "Ruben Oostkamp";
    assert.equal(lost[0].body.ok, false);
    assert.equal(lost[0].body.error.code, "conflict");
    assert.match(
      lost[0].body.error.message,
      new RegExp(`^A colleague took it a moment ago\\. Taken by ${winnerName}\\.`)
    );
    const row = await s.db.query("select taken from application where id = 'app-evt-01'");
    assert.equal(row.rows[0].taken.by, winner);
    // the colleague's read shows who took it; the taker's read shows it is theirs
    const loser = winner === LENA ? RUBEN : LENA;
    const theirs = await call(srv.base, "GET", "/api/screens/inbox?application=app-evt-01", { person: loser });
    assert.equal(theirs.body.data.openApplication.taken.name, winnerName);
    assert.equal(theirs.body.data.openApplication.takenByMe, false);
    const mine = await call(srv.base, "GET", "/api/screens/inbox?application=app-evt-01", { person: winner });
    assert.equal(mine.body.data.openApplication.takenByMe, true);
    // a take-over by the colleague is refused: it needs the taker's approval (choice 6)
    const over = await takeApplication(
      { db: s.db, publish: () => {} },
      { memberId: loser, applicationId: "app-evt-01", now: NOW }
    ).catch(e => e);
    assert.equal(over.code, "conflict");
    assert.match(over.message, /needs their approval/);
  });

  it("the three screen reads: one SQL statement each, every payload in its contract shape", async () => {
    const t = await s.db.query("select id from thread where person_id = 'person-zz-caller'");
    const threadId = t.rows[0].id;
    await s.db.query(
      "insert into note (id, subject, author_id, text, mentions, at, sample) values ('note-zz-1', $1, $2, 'Asked for a call on Friday.', '[]', $3, true)",
      [JSON.stringify({ kind: "thread", id: threadId }), LENA, NOW]
    );
    const reads: [string, import("zod").ZodType][] = [
      ["/api/screens/inbox", inboxReadSchema],
      [`/api/screens/inbox?thread=${threadId}`, inboxReadSchema],
      [`/api/screens/inbox-mail?thread=${threadId}`, inboxMailReadSchema],
      ["/api/screens/candidate-conversation?person=person-zz-caller", candidateConversationReadSchema]
    ];
    for (const [url, schema] of reads) {
      const r = await call(srv.base, "GET", url, { person: LENA });
      assert.equal(r.status, 200, `${url}: ${JSON.stringify(r.body)}`);
      // one statement says who calls (identity), ONE statement reads the screen
      assert.equal(r.sql, 2, `${url}: statements`);
      const parsed = schema.safeParse(r.body);
      assert.ok(parsed.success, `${url}: ${JSON.stringify(parsed.error?.issues?.slice(0, 3))}`);
    }
    const feed = (await call(srv.base, "GET", `/api/screens/inbox?thread=${threadId}`, { person: LENA })).body.data;
    const item = feed.items.find(i => i.kind === "thread" && i.threadId === threadId);
    assert.equal(item.source, "proactive email");
    assert.equal(item.noMatchYet, true);
    assert.equal(item.waiting, true);
    assert.equal(item.person.name, "Odette Varnier");
    assert.equal(feed.sourceCounts.find(c => c.source === "proactive email").count, 1);
    assert.equal(feed.sourceCounts.find(c => c.source === "website form").count, 1);
    assert.equal(feed.sourceCounts.length, 7);
    assert.equal(feed.openThread.messages.length, 2);
    assert.equal(feed.openThread.notes[0].author.name, "Lena Marivaux");
    const mail = (await call(srv.base, "GET", `/api/screens/inbox-mail?thread=${threadId}`, { person: LENA })).body
      .data;
    assert.equal(mail.thread.messages[0].text, "Hello, I saw your post. Can we call?");
  });

  it("a member reads only their own accounts' threads (choice 10); applications reach every member", async () => {
    const t = await s.db.query("select id from thread where person_id = 'person-zz-caller'");
    const r = await call(srv.base, "GET", "/api/screens/inbox", { person: RUBEN });
    assert.equal(
      r.body.data.items.some(i => i.kind === "thread" && i.threadId === t.rows[0].id),
      false
    );
    assert.equal(r.body.data.items.filter(i => i.kind === "application").length, 2);
    const mail = await call(srv.base, "GET", `/api/screens/inbox-mail?thread=${t.rows[0].id}`, { person: RUBEN });
    assert.equal(mail.status, 404);
    const close = await call(srv.base, "POST", "/api/actions/close-thread", {
      person: RUBEN,
      body: { threadId: t.rows[0].id, refused: true }
    });
    assert.equal(close.status, 403);
    assert.equal(close.body.error.code, "forbidden");
  });

  it("after 3 messages with no answer the thread warns; a 'no' blocks for 6 months; the read and the rule agree", async () => {
    await addPerson(s.db, "person-zz-silent", "Paulin", "Desroches");
    await addThread(s.db, { id: "thr-zz-silent", connectionId: LENA_MAIL, personId: "person-zz-silent", owner: LENA });
    await addMessage(s.db, {
      id: "m-zz-s0",
      threadId: "thr-zz-silent",
      connectionId: LENA_MAIL,
      direction: "in",
      at: "2026-10-01T09:00:00Z"
    });
    for (const [i, at] of ["2026-10-02T09:00:00Z", "2026-10-09T09:00:00Z"].entries()) {
      await addMessage(s.db, {
        id: `m-zz-s${i + 1}`,
        threadId: "thr-zz-silent",
        connectionId: LENA_MAIL,
        direction: "out",
        at
      });
    }
    const read = async (limits: import("../limits.ts").Limits = DEFAULT_LIMITS) =>
      (
        await readInbox(
          { db: s.db },
          { memberId: LENA, now: NOW, limits, threadId: "thr-zz-silent", applicationId: null }
        )
      ).openThread?.contact;
    assert.deepEqual(
      await read(),
      { unanswered: 2, silenceWarning: false, blockedUntil: null },
      "2 unanswered: no warning yet"
    );
    await addMessage(s.db, {
      id: "m-zz-s3",
      threadId: "thr-zz-silent",
      connectionId: LENA_MAIL,
      direction: "out",
      at: "2026-10-16T09:00:00Z",
      mode: "live"
    });
    assert.deepEqual(
      await read(),
      { unanswered: 3, silenceWarning: true, blockedUntil: null },
      "3 unanswered: the warning"
    );
    // a partner's other number changes the read (the numbers are parameters of the one statement)
    assert.equal((await read({ silenceCount: 4, noBlockMonths: 6 }))?.silenceWarning, false);

    // the "no": an incoming message, then close-thread refused
    await addPerson(s.db, "person-zz-no", "Ysaline", "Montreuil");
    await addThread(s.db, { id: "thr-zz-no", connectionId: LENA_MAIL, personId: "person-zz-no", owner: LENA });
    await addMessage(s.db, {
      id: "m-zz-n1",
      threadId: "thr-zz-no",
      connectionId: LENA_MAIL,
      direction: "out",
      at: "2026-09-20T09:00:00Z"
    });
    await addMessage(s.db, {
      id: "m-zz-n2",
      threadId: "thr-zz-no",
      connectionId: LENA_MAIL,
      direction: "in",
      at: "2026-10-01T09:00:00Z",
      text: "No thank you."
    });
    const close = await call(srv.base, "POST", "/api/actions/close-thread", {
      person: LENA,
      body: { threadId: "thr-zz-no", refused: true }
    });
    assert.equal(close.status, 200, JSON.stringify(close.body));
    assert.deepEqual(close.body.changes, [
      { record: "thread", id: "thr-zz-no", field: "status", before: "open", after: "refused" }
    ]);
    const conv = (
      await call(srv.base, "GET", "/api/screens/candidate-conversation?person=person-zz-no", { person: LENA })
    ).body.data;
    assert.equal(conv.contact.blockedUntil, "2027-04-01T09:00:00Z", "the no + 6 months");
    const block = await contactBlock(s.db, { personId: "person-zz-no", now: NOW, limits: DEFAULT_LIMITS });
    assert.deepEqual(block, { blocked: true, blockedUntil: "2027-04-01T09:00:00Z", silenceWarning: false });
    // 6 months after the no, the block is over
    assert.equal(
      (await contactBlock(s.db, { personId: "person-zz-no", now: "2027-04-01T09:00:01Z", limits: DEFAULT_LIMITS }))
        .blocked,
      false
    );
    assert.equal(
      (await contactBlock(s.db, { personId: "person-zz-no", now: NOW, limits: { silenceCount: 3, noBlockMonths: 1 } }))
        .blocked,
      false,
      "a partner's 1 month"
    );
    const short = await readConversation(
      { db: s.db },
      { memberId: LENA, now: NOW, limits: { silenceCount: 3, noBlockMonths: 1 }, personId: "person-zz-no" }
    );
    assert.equal(short.contact.blockedUntil, null, "the read follows a partner's 1 month too");
    // the pure rule says the same as the read
    assert.deepEqual(
      contactState(
        {
          status: "refused",
          messages: [
            { direction: "out", at: "2026-09-20T09:00:00Z" },
            { direction: "in", at: "2026-10-01T09:00:00Z" }
          ]
        },
        DEFAULT_LIMITS,
        NOW
      ),
      { unanswered: 0, silenceWarning: false, blockedUntil: "2027-04-01T09:00:00Z" }
    );
  });

  it("refuses: no person 401, bad input 400 with its field, unknown thread 404", async () => {
    assert.equal((await call(srv.base, "GET", "/api/screens/inbox")).status, 401);
    const bad = await call(srv.base, "POST", "/api/actions/take-application", {
      person: LENA,
      body: { applicationId: "" }
    });
    assert.equal(bad.status, 400);
    assert.equal(bad.body.error.field, "applicationId");
    assert.equal((await call(srv.base, "GET", "/api/screens/inbox?thread=thr-none", { person: LENA })).status, 404);
    assert.equal(
      (await call(srv.base, "POST", "/api/actions/take-thread", { person: LENA, body: { threadId: "thr-none" } }))
        .status,
      404
    );
  });
});
