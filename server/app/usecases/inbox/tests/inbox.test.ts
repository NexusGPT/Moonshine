/* Contract tests of the Inbox part, on a scratch database seeded with state J13, through the real router.
   Run: DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" node --test 'server/app/usecases/inbox/tests/*.test.ts' */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { scratch, serve, call, addThread, addMessage, addPerson, NOW } from "./_harness.ts";
import { receiveMessage, closeThread, readInbox, DEFAULT_LIMITS } from "../index.ts";
import { inboxReadSchema } from "../../../../../src/contracts/screens/api-inbox.ts";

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

  it("an application a colleague took shows who took it; the taker's own read shows it is theirs", async () => {
    await s.db.query("update application set taken = $1 where id = 'app-evt-01'", [
      JSON.stringify({ by: RUBEN, at: NOW })
    ]);
    const theirs = await call(srv.base, "GET", "/api/screens/inbox?application=app-evt-01", { person: LENA });
    assert.equal(theirs.status, 200, JSON.stringify(theirs.body));
    assert.equal(theirs.body.data.openApplication.taken.name, "Ruben Oostkamp");
    assert.equal(theirs.body.data.openApplication.takenByMe, false);
    const mine = await call(srv.base, "GET", "/api/screens/inbox?application=app-evt-01", { person: RUBEN });
    assert.equal(mine.body.data.openApplication.takenByMe, true);
  });

  it("the inbox read, with and without an open thread: one SQL statement each, the payload in its contract shape", async () => {
    const t = await s.db.query("select id from thread where person_id = 'person-zz-caller'");
    const threadId = t.rows[0].id;
    await s.db.query(
      "insert into note (id, subject, author_id, text, mentions, at, sample) values ('note-zz-1', $1, $2, 'Asked for a call on Friday.', '[]', $3, true)",
      [JSON.stringify({ kind: "thread", id: threadId }), LENA, NOW]
    );
    for (const url of ["/api/screens/inbox", `/api/screens/inbox?thread=${threadId}`]) {
      const r = await call(srv.base, "GET", url, { person: LENA });
      assert.equal(r.status, 200, `${url}: ${JSON.stringify(r.body)}`);
      // one statement says who calls (identity), ONE statement reads the screen
      assert.equal(r.sql, 2, `${url}: statements`);
      const parsed = inboxReadSchema.safeParse(r.body);
      assert.ok(parsed.success, `${url}: ${JSON.stringify(parsed.error?.issues?.slice(0, 3))}`);
    }
    const feed = (await call(srv.base, "GET", `/api/screens/inbox?thread=${threadId}`, { person: LENA })).body.data;
    const item = feed.items.find(i => i.kind === "thread" && i.threadId === threadId);
    assert.equal(item.source, "proactive email");
    assert.equal(item.noMatchYet, true);
    assert.equal(item.waiting, true);
    assert.equal(item.meaning, null, "nobody said what this message means");
    await s.db.query("insert into app_state (key, value) values ($1, $2)", [
      `@server/messaging-thread.${threadId}`,
      JSON.stringify({ threadId: "thr_svc", accountId: "acc_1", meaning: "interested" })
    ]);
    const read = (await call(srv.base, "GET", "/api/screens/inbox", { person: LENA })).body.data.items;
    assert.equal(read.find(i => i.threadId === threadId).meaning, "interested");
    assert.equal(item.person.name, "Odette Varnier");
    assert.equal(feed.sourceCounts.find(c => c.source === "proactive email").count, 1);
    assert.equal(feed.sourceCounts.find(c => c.source === "website form").count, 1);
    assert.equal(feed.sourceCounts.length, 7);
    assert.equal(feed.openThread.messages.length, 2);
    assert.equal(feed.openThread.notes[0].author.name, "Lena Marivaux");
    assert.ok(feed.openThread.messages.some(m => m.text === "Hello, I saw your post. Can we call?"));
  });

  it("a member reads only their own accounts' threads (choice 10); applications reach every member", async () => {
    const t = await s.db.query("select id from thread where person_id = 'person-zz-caller'");
    const r = await call(srv.base, "GET", "/api/screens/inbox", { person: RUBEN });
    assert.equal(
      r.body.data.items.some(i => i.kind === "thread" && i.threadId === t.rows[0].id),
      false
    );
    assert.equal(r.body.data.items.filter(i => i.kind === "application").length, 2);
    const open = await call(srv.base, "GET", `/api/screens/inbox?thread=${t.rows[0].id}`, { person: RUBEN });
    assert.equal(open.status, 404);
    const close = await closeThread(
      { db: s.db, publish: () => {} },
      { memberId: RUBEN, threadId: t.rows[0].id, refused: true }
    ).catch(e => e);
    assert.equal(close.code, "forbidden");
  });

  it("after 3 messages with no answer the thread warns; a 'no' blocks for 6 months", async () => {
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

    // the "no": an incoming message, then the thread closed as refused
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
    const close = await closeThread(
      { db: s.db, publish: () => {} },
      { memberId: LENA, threadId: "thr-zz-no", refused: true }
    );
    assert.deepEqual(close.changes, [
      { record: "thread", id: "thr-zz-no", field: "status", before: "open", after: "refused" }
    ]);
    const blockedUntil = async (limits: import("../limits.ts").Limits, now = NOW) =>
      (await readInbox({ db: s.db }, { memberId: LENA, now, limits, threadId: "thr-zz-no", applicationId: null }))
        .openThread?.contact.blockedUntil;
    assert.equal(await blockedUntil(DEFAULT_LIMITS), "2027-04-01T09:00:00Z", "the no + 6 months");
    assert.equal(await blockedUntil(DEFAULT_LIMITS, "2027-04-01T09:00:01Z"), null, "6 months after the no it is over");
    assert.equal(await blockedUntil({ silenceCount: 3, noBlockMonths: 1 }), null, "a partner's 1 month");
  });

  it("refuses: no person 401, bad input 400 with its field, unknown thread 404", async () => {
    assert.equal((await call(srv.base, "GET", "/api/screens/inbox")).status, 401);
    const bad = await call(srv.base, "POST", "/api/actions/reply-message", {
      person: LENA,
      body: { threadId: "", text: "Hello", key: "zz-key-0001" }
    });
    assert.equal(bad.status, 400);
    assert.equal(bad.body.error.field, "threadId");
    assert.equal((await call(srv.base, "GET", "/api/screens/inbox?thread=thr-none", { person: LENA })).status, 404);
  });
});
