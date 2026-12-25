/* The messaging connector "unipile" (index.mjs) against the recorded-reply stub of lib/tests/double.ts on 127.0.0.1
   (port 0): the recorded replies are written by hand, invented, in the provider's shape; nothing comes from a live call.
   Every fetch to another host is refused. The key is an invented test value.
   Run: node --test connectors/messaging/unipile/unipile.test.ts */

import { test, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { runContract } from "../../../server/connectors/contract-tests/run.ts";
import { ConnectorError } from "../../../server/connectors/errors.ts";
import create from "./index.ts";
import { startDouble } from "./lib/tests/double.ts";

const KEY = "invented-unipile-test-key-4c2e";
const VARS = ["APP_UNIPILE_DSN", "APP_UNIPILE_API_KEY", "APP_LIVE_SENDS", "APP_UNIPILE_KEY_FILE", "APP_UNIPILE_KEY"];
const saved: Record<string, string | undefined> = {};
const realFetch = globalThis.fetch;
let double: Awaited<ReturnType<typeof startDouble>>;
let dsn: string;

before(async () => {
  for (const k of VARS) saved[k] = process.env[k];
  double = await startDouble({ port: 0, apiKey: KEY });
  dsn = `http://127.0.0.1:${double.port}`;
});
after(async () => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  await double.close();
});
beforeEach(() => {
  double.requests.length = 0;
  double.acceptSends(false);
  double.pageAccountsBy(50);
  double.atInvitationLimit(false);
  double.signOutAll(false);
  globalThis.fetch = async (url, init) => {
    if (/^https?:\/\/127\.0\.0\.1[:/]/.test(String(url))) return realFetch(url, init);
    throw new Error("an outside call in a test: refused");
  };
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

const env = (more = {}) => ({
  APP_UNIPILE_DSN: dsn,
  APP_UNIPILE_API_KEY: KEY,
  APP_UNIPILE_KEY_FILE: "/nonexistent/unipile.key",
  ...more
});
const EXAMPLE = { channel: "email", to: "ines.vandaal@example.test", text: "Invented message for a test." };

test("the contract tests pass and ask nothing, even with an address and a key in the environment", async () => {
  Object.assign(process.env, env());
  delete process.env.APP_LIVE_SENDS;
  try {
    const results = await runContract("messaging", "unipile");
    assert.deepEqual(
      results.filter(r => !r.ok).map(r => `${r.test}: ${r.detail}`),
      []
    );
    for (const t of ["loads", "send", "listThreads", "channels", "connect-test", "connect-window", "window-calls"]) {
      assert.ok(
        results.some(r => r.test === t && r.ok),
        `${t} ran and passed`
      );
    }
    assert.equal(
      double.requests.length,
      0,
      "the contract run loads the connector with an empty environment: no request leaves"
    );
    assert.equal(double.sendHits(), 0, "no send reached the stub");
  } finally {
    for (const k of VARS) delete process.env[k];
  }
});

test("with the switch absent a send answers a dry run and the stub sees 0 requests", async () => {
  const c = create({ env: env() });
  const out = await c.send(EXAMPLE);
  assert.equal(out.state, "dry-run");
  assert.ok(out.id);
  assert.equal(double.requests.length, 0);
});

test("the switch is on only for exactly 'on': On, ON, 1, true, ' on' all answer a dry run with 0 requests", async () => {
  for (const v of ["On", "ON", "1", "true", " on", "on ", "yes", ""]) {
    const out = await create({ env: env({ APP_LIVE_SENDS: v }) }).send(EXAMPLE);
    assert.equal(out.state, "dry-run", `APP_LIVE_SENDS=${JSON.stringify(v)}`);
  }
  assert.equal(double.requests.length, 0);
});

test("with the switch exactly 'on' an e-mail leaves from the mail account: one send request, answered sent", async () => {
  double.acceptSends(true);
  const out = await create({ env: env({ APP_LIVE_SENDS: "on" }) }).send(EXAMPLE);
  assert.equal(out.state, "sent");
  assert.equal(out.id, "pv-invented-sent-1");
  assert.equal(double.sendHits(), 1);
  const sent = double.requests.find(r => r.line === "POST /api/v1/emails");
  assert.ok(sent?.keyOk, "the key went in the header");
  assert.match(String(sent?.body), /acc-ol-creds/);
  assert.match(String(sent?.body), /ines\.vandaal@example\.test/);
});

test("an e-mail goes as plain text, its lines kept, with the subject given; without one, its first line", async () => {
  double.acceptSends(true);
  const c = create({ env: env({ APP_LIVE_SENDS: "on" }) });
  await c.send({ ...EXAMPLE, text: "Hello Ines,\n\nA role.", subject: "A planner role" });
  await c.send({ ...EXAMPLE, text: "Hello Ines,\n\nA role." });
  const [given, without] = double.requests.filter(r => r.line === "POST /api/v1/emails").map(r => String(r.body));
  assert.match(given, /name="subject"\s+A planner role\r\n/);
  assert.match(given, /name="custom_headers"\s+\[\{"name":"Content-Type","value":"text\/plain; charset=utf-8"\}\]/);
  assert.match(without, /name="subject"\s+Hello Ines,\r\n/);
});

test("LinkedIn's limit on invitations is a wait (rate-limited), not a refusal", async () => {
  double.acceptSends(true);
  double.atInvitationLimit(true);
  await assert.rejects(
    create({ env: env({ APP_LIVE_SENDS: "on" }) }).send({
      channel: "invitation",
      to: LI("inv-bram-tolvaneer"),
      text: "Invented note.",
      account: "acc-li-ok"
    }),
    { code: "rate-limited" }
  );
});

test("connect.test: accounts that are all signed out are no account; one still signed in is named", async () => {
  double.signOutAll(true);
  assert.deepEqual(await create({ env: env() }).connect.test({}), { state: "connected", account: null });
  double.signOutAll(false);
  assert.ok((await create({ env: env() }).connect.test({})).account);
});

test("with the switch exactly 'on' a network message starts a chat with the person's id, from the account named", async () => {
  double.acceptSends(true);
  const out = await create({ env: env({ APP_LIVE_SENDS: "on" }) }).send({
    channel: "linkedin",
    to: "ACoAAinventedNeliah",
    text: "Invented hello.",
    account: "acc-li-ok"
  });
  assert.deepEqual(out, { id: "msg-invented-started-1", state: "sent" });
  const sent = double.requests.find(r => r.line === "POST /api/v1/chats");
  assert.match(String(sent?.body), /ACoAAinventedNeliah/);
  assert.match(String(sent?.body), /acc-li-ok/);
});

test("an account past the first page of the account list sends too", async () => {
  double.acceptSends(true);
  double.pageAccountsBy(1);
  const out = await create({ env: env({ APP_LIVE_SENDS: "on" }) }).send({
    channel: "linkedin",
    to: "ACoAAinventedNeliah",
    text: "Invented hello.",
    account: "acc-li-ok"
  });
  assert.equal(out.state, "sent");
  assert.ok(double.requests.filter(r => r.line === "GET /api/v1/accounts").length > 1, "more than one page was read");
});

test("two LinkedIn accounts signed in and none named: the send is refused, never guessed, and nothing is sent", async () => {
  double.acceptSends(true);
  await assert.rejects(
    () =>
      create({ env: env({ APP_LIVE_SENDS: "on" }) }).send({
        channel: "linkedin",
        to: "ACoAAinventedNeliah",
        text: "Invented hello."
      }),
    e => e instanceof ConnectorError && e.code === "refused" && /2 LinkedIn accounts/.test(e.message)
  );
  assert.deepEqual(
    double.requests.map(r => r.line),
    ["GET /api/v1/accounts"],
    "the account list only"
  );
  assert.equal(double.sendHits(), 0);
});

const LI = handle => `https://www.linkedin.com/in/${handle}/`;

test("a profile link: the profile is looked up with the account, then the chat starts with the provider id it names", async () => {
  double.acceptSends(true);
  const out = await create({ env: env({ APP_LIVE_SENDS: "on" }) }).send({
    channel: "linkedin",
    to: LI("inv-neliah-brustor"),
    text: "Invented hello.",
    account: "acc-li-ok"
  });
  assert.deepEqual(out, { id: "msg-invented-started-1", state: "sent" });
  const lookup = double.requests.find(r => r.line === "GET /api/v1/users/inv-neliah-brustor");
  assert.deepEqual(lookup?.query, { account_id: "acc-li-ok" });
  const chat = double.requests.find(r => r.line === "POST /api/v1/chats");
  assert.match(String(chat?.body), /ACoAAinventedNeliah/);
  assert.doesNotMatch(String(chat?.body), /linkedin\.com/);
});

test("an invitation: the provider's invite call with the person's provider id, the account and the note", async () => {
  double.acceptSends(true);
  const out = await create({ env: env({ APP_LIVE_SENDS: "on" }) }).send({
    channel: "invitation",
    to: LI("inv-bram-tolvaneer"),
    text: "Invented note.",
    account: "acc-li-ok"
  });
  assert.deepEqual(out, { id: "inv-invented-sent-1", state: "sent" });
  const invite = double.requests.find(r => r.line === "POST /api/v1/users/invite");
  assert.deepEqual(invite?.body, {
    provider_id: "ACoAAinventedBram",
    account_id: "acc-li-ok",
    message: "Invented note."
  });
  assert.equal(double.sendHits(), 1);
});

test("a message to a profile that is not a connection yet throws not-yet: no chat starts", async () => {
  double.acceptSends(true);
  await assert.rejects(
    () =>
      create({ env: env({ APP_LIVE_SENDS: "on" }) }).send({
        channel: "linkedin",
        to: LI("inv-bram-tolvaneer"),
        text: "Invented hello.",
        account: "acc-li-ok"
      }),
    e => e instanceof ConnectorError && e.code === "not-yet"
  );
  assert.ok(double.requests.some(r => r.line === "GET /api/v1/users/inv-bram-tolvaneer"));
  assert.equal(double.sendHits(), 0);
});

test("a send with a wrong shape or an unknown channel throws invalid, with no request", async () => {
  const c = create({ env: env({ APP_LIVE_SENDS: "on" }) });
  for (const bad of JSON.parse(`[
    { "channel": "email", "to": "", "text": "x" },
    { "channel": "fax", "to": "a", "text": "x" },
    { "channel": "email", "to": "not-an-address", "text": "x" },
    null
  ]`)) {
    await assert.rejects(
      () => c.send(bad),
      e => e instanceof ConnectorError && e.code === "invalid",
      JSON.stringify(bad)
    );
  }
  assert.equal(double.requests.length, 0);
});

test("a live send: the stub's 500 throws unavailable, a refused key throws refused; the key is in no message", async () => {
  const c = create({ env: env({ APP_LIVE_SENDS: "on" }) });
  await assert.rejects(
    () => c.send(EXAMPLE),
    e => e instanceof ConnectorError && e.code === "unavailable" && !e.message.includes(KEY)
  );
  await assert.rejects(
    () => create({ env: env({ APP_LIVE_SENDS: "on", APP_UNIPILE_API_KEY: "invented-wrong-key-0000" }) }).send(EXAMPLE),
    e => e instanceof ConnectorError && e.code === "refused" && !e.message.includes("invented-wrong-key-0000")
  );
});

test("listThreads: chats and mail threads, newest first, in the contract's shape; since keeps the newer ones", async () => {
  const c = create({ env: env() });
  const { threads } = await c.listThreads({});
  assert.deepEqual(
    threads.map(t => [t.id, t.with, t.channel, t.last.from]),
    [
      ["chat-001", "Neliah Brustor", "linkedin", "them"],
      ["mail:th-50", "Ines Vandaal", "email", "them"],
      ["chat-002", "Bram Tolvaneer", "linkedin", "me"]
    ]
  );
  assert.equal(threads[0].last.text, "Thanks, I am open to a call next week.");
  assert.equal(threads[0].last.at, "2026-12-02T14:05:11.000Z");
  const later = await c.listThreads({ since: "2026-12-02T12:00:00.000Z" });
  assert.deepEqual(
    later.threads.map(t => t.id),
    ["chat-001"]
  );
  assert.equal(double.sendHits(), 0);
});

test("with no address set: listThreads answers no threads, connect.test fails with a reason, a send is a dry run; nothing is asked", async () => {
  const c = create({ env: { APP_UNIPILE_KEY_FILE: "/nonexistent/unipile.key" } });
  assert.deepEqual(await c.listThreads({}), { threads: [] });
  const t = await c.connect.test({});
  assert.equal(t.state, "failed");
  assert.match(t.reason, /APP_UNIPILE_DSN/);
  assert.equal((await c.send(EXAMPLE)).state, "dry-run");
  await assert.rejects(
    () => c.connect.link(),
    e => e instanceof ConnectorError && e.code === "not-connected"
  );
  assert.equal(double.requests.length, 0);
});

test("connect.test: connected with the right key, failed with a reason (and no key in it) with a wrong typed key", async () => {
  const c = create({ env: env() });
  const good = await c.connect.test({});
  assert.equal(good.state, "connected");
  assert.ok(good.account, "it names the accounts signed in");
  const bad = await c.connect.test({ key: "invented-typed-wrong-9999" });
  assert.equal(bad.state, "failed");
  assert.match(bad.reason ?? "", /^the access token was refused/);
  assert.equal(double.sendHits(), 0);
});

test("connect.link: one hosted sign-in link for the messaging account, through a POST; the link is answered, not logged", async () => {
  const logged: string[] = [];
  const real = console.error;
  console.error = (...a) => logged.push(a.join(" "));
  try {
    const out = await create({ env: env() }).connect.link();
    assert.match(out.url, /^https:\/\//);
    assert.match(out.expiresAt, /^\d{4}-\d{2}-\d{2}T/);
    const req = double.requests.find(r => r.line === "POST /api/v1/hosted/accounts/link");
    assert.ok(req, "the link was asked with a POST");
    assert.ok(typeof req.body === "object" && req.body && "type" in req.body && "providers" in req.body);
    assert.equal(req.body.type, "create");
    assert.deepEqual(req.body.providers, ["LINKEDIN", "OUTLOOK"]);
  } finally {
    console.error = real;
  }
  assert.ok(!logged.join("\n").includes("LINKCANARY"), "the link is in no log line");
});

test("channels: e-mail, the network's messages and its invitations", async () => {
  assert.deepEqual(
    (await create({ env: env() }).channels()).map(c => c.id),
    ["email", "linkedin", "invitation"]
  );
});

test("repliedSince: a mail from that address, or a message from that person in a chat, since the time; reads only", async () => {
  const c = create({ env: env() });
  assert.deepEqual(
    await c.repliedSince({ channel: "email", to: "Ines.Vandaal@example.test", since: "2026-12-01T00:00:00.000Z" }),
    { replied: true }
  );
  assert.deepEqual(
    await c.repliedSince({ channel: "email", to: "ines.vandaal@example.test", since: "2026-12-03T00:00:00.000Z" }),
    { replied: false }
  );
  assert.deepEqual(
    await c.repliedSince({
      channel: "linkedin",
      to: LI("inv-neliah-brustor"),
      since: "2026-12-01T00:00:00.000Z",
      account: "acc-li-ok"
    }),
    { replied: true }
  );
  assert.deepEqual(
    await c.repliedSince({
      channel: "linkedin",
      to: LI("inv-bram-tolvaneer"),
      since: "2026-12-01T00:00:00.000Z",
      account: "acc-li-ok"
    }),
    { replied: false }
  );
  assert.ok(double.requests.some(r => r.line === "GET /api/v1/chats/chat-001/messages"));
  assert.equal(double.sendHits(), 0);
});

test("repliedSince reads a chat's messages page after page, newest first, and stops at the first one older than the time", async () => {
  const c = create({ env: env() }),
    since = t => c.repliedSince({ channel: "linkedin", to: LI("inv-bram-tolvaneer"), since: t, account: "acc-li-ok" });
  assert.deepEqual(await since("2026-11-29T00:00:00.000Z"), { replied: true }, "Bram's reply is on the second page");
  double.requests.length = 0;
  assert.deepEqual(await since("2026-12-01T00:00:00.000Z"), { replied: false });
  assert.equal(
    double.requests.filter(r => r.line === "GET /api/v1/chats/chat-002/messages").length,
    2,
    "the second page holds an older message: no third"
  );
});

test("connectedWith: the profile lookup tells whether the person is a connection of the account; reads only", async () => {
  const c = create({ env: env() });
  assert.deepEqual(await c.connectedWith({ to: LI("inv-neliah-brustor"), account: "acc-li-ok" }), {
    connected: true,
    invited: false
  });
  assert.deepEqual(
    await c.connectedWith({ to: LI("inv-bram-tolvaneer"), account: "acc-li-ok" }),
    { connected: false, invited: false },
    "a relationship stated and no invitation field: none waits"
  );
  assert.deepEqual(
    await c.connectedWith({ to: LI("inv-liora-penhallow"), account: "acc-li-ok" }),
    { connected: false, invited: true },
    "an invitation of the account waits"
  );
  assert.deepEqual(
    await c.connectedWith({ to: LI("inv-wendel-tarrow"), account: "acc-li-ok" }),
    { connected: false },
    "a profile that leaves out its relationship: not known, no invited"
  );
  await assert.rejects(
    () => c.connectedWith({ to: LI("inv-bram-tolvaneer") }),
    e => e instanceof ConnectorError && e.code === "refused",
    "two accounts, none named"
  );
  assert.equal(double.sendHits(), 0);
});

test("repliedSince with two LinkedIn accounts and none named is refused, never guessed", async () => {
  await assert.rejects(
    () =>
      create({ env: env() }).repliedSince({
        channel: "linkedin",
        to: LI("inv-neliah-brustor"),
        since: "2026-12-01T00:00:00.000Z"
      }),
    e => e instanceof ConnectorError && e.code === "refused"
  );
});
