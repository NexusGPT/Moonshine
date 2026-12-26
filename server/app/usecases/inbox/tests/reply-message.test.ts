/* Answering a conversation from the Inbox (reply-message.ts) on an in-memory stand-in of its rows and an invented messaging
   connector: no database, no outside service. Invented data only.
   Run: node --test server/app/usecases/inbox/tests/reply-message.test.ts */

import type { Rows } from "../../../db/database.ts";
export type Thrown = { name?: string; code?: string; message: string };
import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { readStep } from "../../../../ai/step.ts";
import { replyMessage, keepServiceThread, SERVICE_THREAD } from "../reply-message.ts";

const NOW = new Date("2026-12-21T10:00:00Z");
const ASK = {
  memberId: "member-lena",
  threadId: "thr-1",
  text: "Invented answer.",
  key: "reply-invented-key-0001",
  now: NOW
};

/** thread, connection, app_state and message rows: only the statements the use case makes. block: what the statement's checks
    answer for the person (rule, saidNo, crmDoNotContact); the SQL itself is run on a database by reply-message-db.test.ts. */
function rows({
  thread = {},
  connection = {},
  kept = { threadId: "thr_svc_1", accountId: "acc_lena" },
  block = {}
}: {
  thread?: { sample?: boolean };
  connection?: { memberId?: string };
  kept?: { threadId: string; accountId: string } | null;
  block?: { crmDoNotContact?: boolean; rule?: { reason: string; scope: string }; saidNo?: string };
} = {}) {
  const t = {
    threads: new Map([["thr-1", { id: "thr-1", status: "open", sample: false, connectionId: "conn-lena", ...thread }]]),
    connections: new Map([["conn-lena", { memberId: "member-lena", providerAccountId: "acc_lena", ...connection }]]),
    state: new Map(kept ? [[`${SERVICE_THREAD}thr-1`, kept]] : []),
    messages: new Map()
  };
  function query<R>(sql: string, p?: unknown[]): Promise<Rows<R>>;
  async function query(sql: string, p: unknown[] = []): Promise<{ rows?: unknown[]; rowCount?: number }> {
    const s = sql.replace(/\s+/g, " ").trim();
    if (s.startsWith("select to_regclass")) return { rows: [{ crm: true }] };
    if (s.startsWith("select t.id, t.status, t.sample, t.connection_id")) {
      const th = t.threads.get(String(p[0]));
      if (!th) return { rows: [] };
      const c = t.connections.get(th.connectionId);
      assert.ok(c, "the thread's connection");
      return {
        rows: [
          {
            id: th.id,
            status: th.status,
            sample: th.sample,
            connectionId: th.connectionId,
            memberId: c.memberId,
            accountId: c.providerAccountId,
            kept: t.state.get(String(p[1])) ?? null,
            rule: null,
            saidNo: null,
            crmDoNotContact: false,
            ...block
          }
        ]
      };
    }
    if (s.startsWith("insert into message")) {
      if (t.messages.has(p[0])) return { rows: [] };
      t.messages.set(p[0], { connection: p[1], thread: p[2], text: p[3], at: p[4], mode: "live", ref: p[5] });
      return { rows: [{ id: p[0] }] };
    }
    if (s.startsWith("insert into app_state")) {
      t.state.set(String(p[0]), JSON.parse(String(p[1])));
      return { rowCount: 1 };
    }
    throw new Error(`a statement the stand-in does not know: ${s.slice(0, 60)}`);
  }
  return { ...t, query };
}
/** A messaging connector whose reply() answers `answer` (or throws it) and records what it was asked. */
const messaging = (answer: { id: string; state: "sent" | "dry-run" } | Error = { id: "msg_svc_1", state: "sent" }) => {
  const asked: object[] = [];
  return {
    asked,
    reply: async (input: object) => {
      asked.push(input);
      if (answer instanceof Error) throw answer;
      return answer;
    }
  };
};
const connectorError = code => Object.assign(new Error(`invented ${code}`), { name: "ConnectorError", code });

test("the member's own conversation: the message goes from their own account into the service's thread, and lands in the conversation", async () => {
  const db = rows(),
    m = messaging(),
    published: string[][] = [];
  const out = await replyMessage({ db, publish: (to, e) => published.push([to, e.event]), messaging: m }, ASK);
  assert.deepEqual(m.asked, [{ account: "acc_lena", threadId: "thr_svc_1", text: "Invented answer.", key: ASK.key }]);
  assert.equal(out.sendMode, "live");
  const [[id, msg]] = [...db.messages];
  assert.deepEqual(msg, {
    connection: "conn-lena",
    thread: "thr-1",
    text: "Invented answer.",
    at: NOW.toISOString(),
    mode: "live",
    ref: "msg_svc_1"
  });
  assert.deepEqual(out.changes, [{ record: "message", id, field: "sendMode", before: null, after: "live" }]);
  assert.deepEqual(published, [["member-lena", "message.sent"]]);
  await replyMessage({ db, publish: () => {}, messaging: m }, ASK);
  assert.equal(db.messages.size, 1, "asked again with the same key: the service answers the same send, written once");
});

test("never from another member's account: a conversation the caller holds on a colleague's account is refused, nothing is asked", async () => {
  const db = rows({ connection: { memberId: "member-colleague" } }),
    m = messaging();
  await assert.rejects(
    replyMessage({ db, publish: () => {}, messaging: m }, ASK),
    (e: Thrown) => e.name === "InboxError" && e.code === "forbidden" && /colleague/.test(e.message)
  );
  assert.equal(m.asked.length, 0);
  assert.equal(db.messages.size, 0);
});

test("real sending off: the connector's dry run writes nothing and says so", async () => {
  const db = rows(),
    m = messaging({ id: "dry-run-1", state: "dry-run" });
  const out = await replyMessage({ db, publish: () => {}, messaging: m }, ASK);
  assert.deepEqual(out, { changes: [], sendMode: "dry run" });
  assert.equal(db.messages.size, 0);
});

test("refused before any request: no such conversation, a sample, no thread of the service kept, a connector that cannot answer", async () => {
  const cases: [ReturnType<typeof rows>, typeof ASK, string][] = [
    [rows(), { ...ASK, threadId: "thr-none" }, "not-found"],
    [rows({ thread: { sample: true } }), ASK, "refused"],
    [rows({ kept: null }), ASK, "refused"],
    [rows({ kept: { threadId: "thr_svc_1", accountId: "acc_other" } }), ASK, "refused"]
  ];
  for (const [db, ask, code] of cases) {
    const m = messaging();
    await assert.rejects(
      replyMessage({ db, publish: () => {}, messaging: m }, ask),
      (e: Thrown) => e.code === code,
      JSON.stringify(ask)
    );
    assert.equal(m.asked.length, 0);
  }
  await assert.rejects(
    replyMessage(
      { db: rows(), publish: () => {}, messaging: Object.assign(JSON.parse("{}"), { send: async () => ({}) }) },
      ASK
    ),
    (e: Thrown) => e.code === "refused"
  );
});

test("the sample letter of the step write-message is refused in words, and the messaging service is not asked", async () => {
  const { text } = z.object({ text: z.string() }).parse(readStep("write-message").cases[0].expected);
  const db = rows(),
    m = messaging();
  await assert.rejects(
    replyMessage({ db, publish: () => {}, messaging: m }, { ...ASK, text }),
    (e: Thrown) =>
      e.name === "InboxError" &&
      e.code === "refused" &&
      e.message === "Not sent: this is a sample text. Write your own message."
  );
  assert.equal(m.asked.length, 0);
  assert.equal(db.messages.size, 0);
});

test("a connector's error is said in plain words, a refusal with the connector's reason, and nothing is written", async () => {
  const cases: [string, string, RegExp][] = [
    ["not-connected", "refused", /sign in again/i],
    ["refused", "refused", /^Not sent: invented refused\.$/],
    ["invalid", "refused", /^Not sent: invented invalid\.$/],
    ["unavailable", "unavailable", /did not answer/],
    ["rate-limited", "unavailable", /too many messages/],
    ["not-found", "not-found", /no longer/]
  ];
  for (const [code, want, words] of cases) {
    const db = rows();
    await assert.rejects(
      replyMessage({ db, publish: () => {}, messaging: messaging(connectorError(code)) }, ASK),
      (e: Thrown) => e.name === "InboxError" && e.code === want && words.test(e.message),
      code
    );
    assert.equal(db.messages.size, 0);
  }
});

test("keepServiceThread: the service's thread of a conversation is kept by the conversation's id, with its account", async () => {
  const db = rows({ kept: null });
  await keepServiceThread(db, "thr-1", { threadId: "thr_svc_9", accountId: "acc_lena" });
  assert.deepEqual(db.state.get(`${SERVICE_THREAD}thr-1`), { threadId: "thr_svc_9", accountId: "acc_lena" });
});

test("the checks of a send-message: a person the CRM marks Do not contact, under a rule of contact, or who said no is refused in those words, nothing asked", async () => {
  const cases: [NonNullable<Parameters<typeof rows>[0]>["block"], RegExp][] = [
    [{ crmDoNotContact: true }, /the CRM marks this person Do not contact/],
    [
      { rule: { reason: "Invented: works for a client", scope: "firm" } },
      /^Not sent: Do not contact: Invented: works for a client\.$/
    ],
    [{ saidNo: "2026-11-02T09:00:00Z" }, /^Not sent: Said no on 2026-11-02: no message for 6 months\.$/]
  ];
  for (const [block, words] of cases) {
    const db = rows({ block }),
      m = messaging();
    await assert.rejects(
      replyMessage({ db, publish: () => {}, messaging: m }, ASK),
      (e: Thrown) => e.name === "InboxError" && e.code === "refused" && words.test(e.message),
      JSON.stringify(block)
    );
    assert.equal(m.asked.length, 0, "0 connector calls");
    assert.equal(db.messages.size, 0);
  }
});
