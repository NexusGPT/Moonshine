/* The messaging connector "prism", its Inbox functions, on a stand-in fetch: reply() answers a conversation from the member's own
   account; optOut() puts a person on the team's own do-not-contact list; events() finds a reply in its thread. Every request is recorded and answered here; nothing leaves
   this machine. Invented data only.
   Run: node --test connectors/messaging/prism/prism-inbox.test.ts */

import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import contract from "../../../server/connectors/contracts/messaging.ts";
import { LIVE_VAR } from "../../../server/connectors/live-sends.ts";
import create from "./index.ts";

/* an invented key, made here so no key-shaped text sits in a file */
const KEY = ["invented", "prism", "inbox", "k3y", "0042"].join("-");
const NO_FILE = new URL("./no-such-prism-key-file", import.meta.url).pathname;
const env = (extra: Record<string, string> = {}): Record<string, string> => ({
  APP_PRISM_API_KEY: KEY,
  APP_PRISM_BASE: "http://127.0.0.1:9/api/v1",
  APP_PRISM_KEY_FILE: NO_FILE,
  ...extra
});
const live = () => create({ settings: {}, env: env({ [LIVE_VAR]: "on" }) });
const ACC = (id: string, status = "active") => ({
  id,
  channel: "linkedin",
  name: "Invented Member",
  profile_url: null,
  status
});
const ASK = { account: "acc_mine", threadId: "thr_1", text: "Invented answer.", key: "reply-invented-key-0001" };

/** A request as the stand-in saw it: the body and the answers are JSON of any shape. */
export type Asked = {
  method: string;
  path: string;
  query: Record<string, string>;
  body: ReturnType<typeof JSON.parse>;
  idem: string | null;
};
export type Reply = (c: Asked) => [status: number, body: unknown];
/** An input no typed caller can write, as text from outside could bring it. */
const fromOutside = (v: unknown) => JSON.parse(JSON.stringify(v));

let calls: Asked[] = [];
let reply: Reply = () => [404, { error: { code: "not_found", message: "no route" } }];
globalThis.fetch = async (url: string | URL | Request, init: RequestInit | undefined) => {
  const u = new URL(String(url));
  const c = {
    method: init?.method ?? "GET",
    path: u.pathname.replace("/api/v1", ""),
    query: Object.fromEntries(u.searchParams),
    body: init?.body ? JSON.parse(String(init?.body)) : undefined,
    idem: new Headers(init?.headers).get("idempotency-key")
  };
  calls.push(c);
  const [status, body] = reply(c);
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
};
const routes = (table: Record<string, Reply>) => {
  reply = c => table[`${c.method} ${c.path}`]?.(c) ?? [404, { error: { code: "not_found", message: "no route" } }];
};
beforeEach(() => {
  calls = [];
});

test("reply: with real sending off it is a dry run and asks nothing", async () => {
  for (const v of [undefined, "", "1", "ON"]) {
    const e = env();
    if (v !== undefined) e[LIVE_VAR] = v;
    const out = await create({ settings: {}, env: e }).reply(ASK);
    assert.equal(out.state, "dry-run");
    assert.ok(contract.functions.reply.output.safeParse(out).success);
  }
  assert.equal(calls.length, 0);
});

test("reply: live, one message into the thread from the member's own account, with the caller's key as its Idempotency-Key", async () => {
  routes({
    "GET /accounts/acc_mine": () => [200, ACC("acc_mine")],
    "POST /messages": () => [202, { id: "msg_1", status: "queued", thread_id: "thr_1" }]
  });
  const out = await live().reply(ASK);
  assert.deepEqual(out, { id: "msg_1", state: "sent" });
  assert.ok(contract.functions.reply.output.safeParse(out).success);
  const post = calls.find(c => c.method === "POST");
  assert.ok(post);
  assert.deepEqual(post.body, { account_id: "acc_mine", thread_id: "thr_1", text: "Invented answer." });
  assert.equal(post.idem, ASK.key, "asked again with the same key, the service answers the same send");
});

test("reply: never from another account; an account gone or not active sends nothing", async () => {
  routes({
    "GET /accounts/acc_out": () => [200, ACC("acc_out", "needs_reconnect")],
    "POST /messages": () => [202, { id: "msg_1", status: "queued" }]
  });
  await assert.rejects(live().reply(fromOutside({ ...ASK, account: undefined })), { code: "invalid" });
  await assert.rejects(live().reply({ ...ASK, account: "acc_out" }), { code: "not-connected" });
  await assert.rejects(live().reply({ ...ASK, account: "acc_gone" }), { code: "not-connected" });
  assert.equal(calls.filter(c => c.method === "POST").length, 0);
});

test("reply: a thread not on the account, a refused send and a missing key are the contract's words", async () => {
  routes({
    "GET /accounts/acc_mine": () => [200, ACC("acc_mine")],
    "POST /messages": () => [
      404,
      { error: { code: "not_found", message: "No thread with this id on this LinkedIn account." } }
    ]
  });
  await assert.rejects(live().reply(ASK), { code: "not-found" });
  routes({
    "GET /accounts/acc_mine": () => [200, ACC("acc_mine")],
    "POST /messages": () => [202, { id: "msg_2", status: "failed", error: { code: "recipient_opted_out" } }]
  });
  await assert.rejects(live().reply(ASK), { code: "refused", message: /asked not to be contacted/ });
  await assert.rejects(live().reply({ ...ASK, key: "" }), { code: "invalid" });
  await assert.rejects(live().reply({ ...ASK, text: " " }), { code: "invalid" });
  const keyless = create({ settings: {}, env: { APP_PRISM_KEY_FILE: NO_FILE, [LIVE_VAR]: "on" } });
  await assert.rejects(keyless.reply(ASK), { code: "not-connected" });
});

const TO = "https://www.linkedin.com/in/ines-vandaal-invented";

test("optOut: the person on the team's own do-not-contact list by their profile address; it sends nothing, so it goes with real sending off", async () => {
  routes({
    "POST /opt-outs": c => [
      201,
      { id: "opt_1", person: c.body.person, source: "manual", created_at: "2026-12-21T10:00:00.000Z" }
    ]
  });
  const off = create({ settings: {}, env: env() });
  const out = await off.optOut({ person: TO });
  const { createHash } = await import("node:crypto");
  assert.deepEqual(
    out,
    { id: "opt_1", list: createHash("sha256").update(KEY).digest("hex").slice(0, 12) },
    "the list of the key this very send used"
  );
  assert.ok(contract.functions.optOut.output.safeParse(out).success);
  assert.deepEqual(
    calls.map(c => [c.method, c.path, c.body]),
    [["POST", "/opt-outs", { person: TO }]]
  );
  routes({
    "POST /opt-outs": () => [200, { id: "opt_1", person: TO, source: "manual", created_at: "2026-12-21T10:00:00.000Z" }]
  });
  assert.equal((await off.optOut({ person: TO })).id, "opt_1", "already there: the same entry");
});

test("optOut: an address that is not a LinkedIn profile is refused with no request; the service's errors are the contract's words", async () => {
  for (const person of ["ines-vandaal-invented", "ines.vandaal@example.com", "https://example.com/in/ines", " "]) {
    await assert.rejects(live().optOut({ person }), { code: "invalid" });
  }
  assert.equal(calls.length, 0);
  routes({ "POST /opt-outs": () => [429, { error: { code: "rate_limited", message: "slow down" } }] });
  await assert.rejects(live().optOut({ person: TO }), { code: "rate-limited" });
  routes({ "POST /opt-outs": () => [503, { error: { code: "internal_error", message: "down" } }] });
  await assert.rejects(live().optOut({ person: TO }), { code: "unavailable" });
  const keyless = create({ settings: {}, env: { APP_PRISM_KEY_FILE: NO_FILE } });
  await assert.rejects(keyless.optOut({ person: TO }), { code: "not-connected" });
});

test("listOf: the list optOut() writes to now, as a short fingerprint of the key (never the key), with no request", async () => {
  const { createHash } = await import("node:crypto");
  const a = await live().listOf();
  assert.deepEqual(a, { id: createHash("sha256").update(KEY).digest("hex").slice(0, 12) });
  assert.ok(contract.functions.listOf.output.safeParse(a).success);
  assert.ok(!a.id.includes(KEY) && !KEY.includes(a.id));
  const other = await create({ settings: {}, env: env({ APP_PRISM_API_KEY: KEY.replace("0042", "0043") }) }).listOf();
  assert.notEqual(other.id, a.id, "another key, another list");
  await assert.rejects(create({ settings: {}, env: { APP_PRISM_KEY_FILE: NO_FILE } }).listOf(), {
    code: "not-connected"
  });
  assert.equal(calls.length, 0);
});

test("a reply beyond the thread's first page is found page after page; one not found is reply-unread, never another event", async () => {
  const page = (n: string | null, ids: string[]) => ({
    data: ids.map(id => ({
      id: null,
      message_id: id,
      direction: "inbound",
      text: `Invented ${id}.`,
      sent_at: "2026-12-18T09:00:00.000Z",
      intent: id === "tmg_old" ? "do_not_contact" : null,
      attachments: []
    })),
    next_cursor: n
  });
  reply = x => {
    if (x.path === "/events")
      return [
        200,
        {
          data: ["tmg_old", "tmg_none"].map((m, i) => ({
            id: `evt_${i}`,
            type: "message.received",
            created_at: "2026-12-18T10:00:00.000Z",
            data: { account_id: "acc_1", thread_id: "thr_1", message_id: m }
          })),
          has_more: false
        }
      ];
    if (x.path === "/threads/thr_1")
      return [
        200,
        {
          id: "thr_1",
          account_id: "acc_1",
          participant: { name: "Ines Vandaal", profile_url: null, member_id: null, person: TO },
          last_message: {
            message_id: "tmg_new",
            at: "2026-12-18T10:00:00.000Z",
            from: "them",
            text: "New.",
            intent: null,
            attachments: []
          },
          updated_at: "2026-12-18T10:00:00.000Z"
        }
      ];
    if (x.path === "/threads/thr_1/messages")
      return [200, x.query.cursor ? page(null, ["tmg_old"]) : page("c2", ["tmg_new"])];
    return [404, { error: { code: "not_found", message: "no route" } }];
  };
  const out = await live().events({});
  assert.ok(contract.functions.events.output.safeParse(out).success, JSON.stringify(out));
  assert.deepEqual(
    out.events.map(e =>
      e.type === "reply"
        ? [e.type, e.messageId, e.optOut]
        : [e.type, "messageId" in e ? e.messageId : undefined, undefined]
    ),
    [
      ["reply", "tmg_old", true],
      ["reply-unread", "tmg_none", undefined]
    ]
  );
  assert.ok(
    calls.some(x => x.query.cursor === "c2"),
    "the second page was read"
  );
});

test("a reply says the files sent with it: a CV with no words is never an empty message", async () => {
  const sent = (id: string, text: string | null, files: string[]) => ({
    id: null,
    message_id: id,
    direction: "inbound",
    text,
    sent_at: "2026-12-18T09:00:00.000Z",
    intent: null,
    attachments: files.map(name => ({ name, mime_type: "application/pdf", size_bytes: 1200 }))
  });
  const said = [sent("tmg_1", null, ["CV.pdf"]), sent("tmg_2", "Both here.", ["CV.pdf", "Letter.pdf"])];
  reply = x => {
    if (x.path === "/events")
      return [
        200,
        {
          data: said.map((m, i) => ({
            id: `evt_${i}`,
            type: "message.received",
            created_at: "2026-12-18T10:00:00.000Z",
            data: { account_id: "acc_1", thread_id: "thr_1", message_id: m.message_id }
          })),
          has_more: false
        }
      ];
    const [first] = said;
    const thread = {
      id: "thr_1",
      account_id: "acc_1",
      participant: { name: "Ines Vandaal", profile_url: null, member_id: null, person: TO },
      last_message: { ...first, at: first.sent_at, from: "them" },
      updated_at: "2026-12-18T10:00:00.000Z"
    };
    if (x.path === "/threads") return [200, { data: [thread], next_cursor: null }];
    if (x.path === "/threads/thr_1") return [200, thread];
    return [200, { data: said, next_cursor: null }];
  };
  const { events } = await live().events({});
  assert.deepEqual(
    events.map(e => (e.type === "reply" ? e.text : e.type)),
    ["Sent a file: CV.pdf", "Both here.\n\nSent 2 files: CV.pdf, Letter.pdf"]
  );
  const { threads } = await live().listThreads({});
  assert.equal(threads[0].last.text, "Sent a file: CV.pdf");
});

test("a role carries what is important and nice to have beside its must-haves", async () => {
  routes({ "POST /roles": () => [201, { id: "rol_1", status: "open" }] });
  await live().ensureRole({
    clientId: "cli_1",
    title: "Invented planner",
    description: "An invented role.",
    mustHaves: ["Invented planner"],
    important: ["Rail: has worked on rail"],
    niceToHave: ["Dutch"],
    key: "invented-role-key-n2"
  });
  assert.deepEqual([calls[0].body.important, calls[0].body.nice_to_have], [["Rail: has worked on rail"], ["Dutch"]]);
});

test("restsUntil: when an account LinkedIn slowed down sends again; a time that is past, or none, is no rest", async () => {
  const later = new Date(Date.now() + 3_600_000).toISOString();
  for (const [resting_until, until] of [
    [later, later],
    ["2026-01-01T00:00:00.000Z", null],
    [null, null]
  ]) {
    routes({ "GET /accounts/acc_1": () => [200, { ...ACC("acc_1"), resting_until }] });
    const out = await live().restsUntil({ accountId: "acc_1" });
    assert.ok(contract.functions.restsUntil.output.safeParse(out).success);
    assert.deepEqual(out, { until });
  }
});
