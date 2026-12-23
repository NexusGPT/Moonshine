/* Contract tests of the Unipile adapter against a local double on 127.0.0.1 (port 0) serving recorded,
   invented answers (tests/recorded/). No request leaves this machine and no send route is called.
   Run: node --test server/app/adapters/unipile/tests/adapter.test.ts */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";

import { messageSchema } from "../../../../../src/contracts/index.ts";
import {
  requestSignInLink,
  readAccountStates,
  mapAccountState,
  listThreads,
  threadDraftSchema,
  listMessages,
  listEmails,
  recruiterSearch,
  sendMessage,
  sendInvitation,
  sendInMail,
  sendEmail,
  outboundSendCount,
  configReport,
  UnipileAdapterError,
  NO_RECRUITER_SEAT
} from "../index.ts";
import { startDouble } from "./double.ts";

const KEY = "unipile_test_KEYCANARY_5d1e";
/** The double's address: it listens on port 0 and this reads the port it got. */
let DSN: string;
const LINK_CANARY = "LINKCANARY_q7Zk2pWmA9";
const env = () => ({ APP_UNIPILE_DSN: DSN, APP_UNIPILE_API_KEY: KEY });
/** The live-send switch on, against the local double only. */
const switchedOn = () => ({ ...env(), APP_LIVE_SENDS: "on" });
const SWITCHED_OFF = "Not sent: live sends are switched off. Every send is a dry run";
const CONFIRM = { confirmed: true, by: "member-lena", at: "2026-12-03T15:42:00Z" };

const row = (id, memberId, provider, product, unipileAccountId) => ({
  id,
  memberId,
  provider,
  product,
  unipileAccountId,
  state: "connected",
  lastSyncAt: null,
  lastTestAt: null,
  recruiterContract: null,
  inmailCreditsLeft: null,
  sample: false
});
const LENA = [
  row("conn-lena-li", "member-lena", "linkedin", "LinkedIn", "acc-li-ok"),
  row("conn-lena-ol", "member-lena", "microsoft", "Outlook", "acc-ol-creds")
];
const TOM = [
  row("conn-tom-li", "member-tom", "linkedin", "LinkedIn", "acc-li-seat"),
  row("conn-tom-rec", "member-tom", "linkedin", "LinkedIn Recruiter", "acc-li-seat")
];
const MIRA = [
  row("conn-mira-li", "member-mira", "linkedin", "LinkedIn", "acc-li-error"),
  row("conn-mira-rec", "member-mira", "linkedin", "LinkedIn Recruiter", "acc-li-ok"),
  row("conn-mira-ol", "member-mira", "microsoft", "Outlook", "acc-gone"),
  row("conn-mira-new", "member-mira", "linkedin", "LinkedIn", null)
];

let double: Awaited<ReturnType<typeof startDouble>>;
const logged: string[] = [];
const thrown: string[] = [];
const real = { error: console.error, log: console.log, warn: console.warn, info: console.info };

/** Runs fn, expects an UnipileAdapterError, keeps its message for the leak check. */
async function rejects(fn, code, message?) {
  try {
    await fn();
  } catch (err) {
    thrown.push(String(err?.message));
    assert.ok(err instanceof UnipileAdapterError, `expected UnipileAdapterError, got ${err}`);
    assert.equal(err.code, code, err.message);
    if (message instanceof RegExp) assert.match(err.message, message);
    else if (message) assert.equal(err.message, message);
    return err;
  }
  assert.fail("expected a refusal, got an answer");
}
const requestsSince = n => double.requests.slice(n);

before(async () => {
  double = await startDouble({ port: 0, apiKey: KEY });
  DSN = `http://127.0.0.1:${double.port}`;
  for (const k of Object.keys(real)) console[k] = (...a) => logged.push(a.join(" "));
});
after(async () => {
  Object.assign(console, real);
  await double.close();
});

test("config: read at call time, reported as booleans, a missing one throws unavailable with no request", async () => {
  assert.deepEqual(configReport({}), { APP_UNIPILE_DSN: false, APP_UNIPILE_API_KEY: false, APP_LIVE_SENDS: false });
  assert.deepEqual(configReport(env()), { APP_UNIPILE_DSN: true, APP_UNIPILE_API_KEY: true, APP_LIVE_SENDS: false });
  assert.equal(configReport(switchedOn()).APP_LIVE_SENDS, true);
  const n = double.requests.length;
  await rejects(
    () => requestSignInLink({ memberId: "member-lena", accounts: LENA, product: "LinkedIn" }, { APP_UNIPILE_DSN: DSN }),
    "unavailable",
    /APP_UNIPILE_API_KEY/
  );
  await rejects(
    () => readAccountStates({ memberId: "member-lena", accounts: LENA }, { APP_UNIPILE_API_KEY: KEY }),
    "unavailable",
    /APP_UNIPILE_DSN/
  );
  assert.equal(requestsSince(n).length, 0);
});

test("hosted sign-in link: one member, one product, the documented body; reconnect names the member's own account", async () => {
  const n = double.requests.length;
  const now = new Date("2026-12-03T15:00:00.000Z");
  const link = await requestSignInLink({ memberId: "member-lena", accounts: LENA, product: "LinkedIn", now }, env());
  assert.equal(link.url, `https://account.unipile.com/${LINK_CANARY}`);
  assert.equal(link.kind, "create");
  assert.equal(link.expiresAt, "2026-12-03T15:30:00.000Z");
  const [req] = requestsSince(n);
  assert.equal(req.line, "POST /api/v1/hosted/accounts/link");
  assert.equal(req.keyOk, true);
  assert.deepEqual(req.body, {
    type: "create",
    providers: ["LINKEDIN"],
    api_url: DSN,
    expiresOn: "2026-12-03T15:30:00.000Z",
    name: "member-lena"
  });

  const again = await requestSignInLink(
    { memberId: "member-lena", accounts: LENA, product: "Outlook", reconnectConnectionId: "conn-lena-ol", now },
    env()
  );
  assert.equal(again.kind, "reconnect");
  const last = double.requests[double.requests.length - 1].body;
  assert.ok(typeof last === "object" && last && "providers" in last && "reconnect_account" in last);
  assert.deepEqual(last.providers, ["OUTLOOK"]);
  assert.equal(last.reconnect_account, "acc-ol-creds");

  const m = double.requests.length;
  await rejects(
    () =>
      requestSignInLink(
        { memberId: "member-lena", accounts: LENA, product: "LinkedIn", reconnectConnectionId: "conn-tom-li" },
        env()
      ),
    "forbidden"
  );
  await rejects(
    () =>
      requestSignInLink({ memberId: "member-lena", accounts: LENA, product: JSON.parse('"Sales Navigator"') }, env()),
    "invalid"
  );
  assert.equal(requestsSince(m).length, 0);
});

test("account states: each vendor state maps to the contract's connection state", async () => {
  const states = await readAccountStates({ memberId: "member-mira", accounts: MIRA }, env());
  const by = Object.fromEntries(states.map(s => [s.connectionId, s.state]));
  assert.deepEqual(by, {
    "conn-mira-li": "out of date",
    "conn-mira-rec": "not connected",
    "conn-mira-ol": "not connected",
    "conn-mira-new": "not connected"
  });
  const lena = Object.fromEntries(
    (await readAccountStates({ memberId: "member-lena", accounts: LENA }, env())).map(s => [s.connectionId, s.state])
  );
  assert.deepEqual(lena, { "conn-lena-li": "connected", "conn-lena-ol": "stopped" });
  const tom = Object.fromEntries(
    (await readAccountStates({ memberId: "member-tom", accounts: TOM }, env())).map(s => [s.connectionId, s.state])
  );
  assert.deepEqual(tom, { "conn-tom-li": "connected", "conn-tom-rec": "connected" });
  const table = ["OK", "CREDENTIALS", "PERMISSIONS", "ERROR", "STOPPED", "CONNECTING"].map(s => {
    const account = { sources: [{ id: "x", status: s }] };
    return mapAccountState(account, "LinkedIn").state;
  });
  assert.deepEqual(table, ["connected", "stopped", "stopped", "out of date", "out of date", "out of date"]);
});

test("thread read: the chats come back as thread drafts with the contract's field names", async () => {
  const { threads, cursor } = await listThreads(
    { memberId: "member-lena", accounts: LENA, connectionId: "conn-lena-li" },
    env()
  );
  assert.equal(threads.length, 2);
  for (const t of threads) threadDraftSchema.parse(t);
  assert.deepEqual(
    threads.map(t => t.channel),
    ["LinkedIn", "InMail"]
  );
  assert.equal(threads[0].connectionId, "conn-lena-li");
  assert.equal(threads[0].attendeeProviderId, "ACoAAinventedNeliah");
  assert.equal(cursor, "cursor-chats-2");
  const req = double.requests.at(-1);
  assert.ok(req != null);
  assert.equal(req.query.account_id, "acc-li-ok");
  assert.equal(req.query.limit, "50");
});

test("message read: chat messages and mails come back as `message` records", async () => {
  const { messages } = await listMessages(
    {
      memberId: "member-lena",
      accounts: LENA,
      connectionId: "conn-lena-li",
      unipileChatId: "chat-001",
      threadId: "thread-1"
    },
    env()
  );
  for (const m of messages) messageSchema.parse(m);
  assert.deepEqual(
    messages.map(m => [m.direction, m.sendMode, m.providerMessageId, m.text]),
    [
      ["in", null, "msg-101", "Thanks, I am open to a call next week."],
      ["out", "live", "msg-100", ""]
    ]
  );
  const mails = await listEmails(
    { memberId: "member-lena", accounts: LENA, threadId: "thread-2", unipileThreadId: "th-50" },
    env()
  );
  for (const m of mails.messages) messageSchema.parse(m);
  assert.deepEqual(
    mails.messages.map(m => [m.direction, m.at]),
    [
      ["in", "2026-12-02T10:15:00.000Z"],
      ["out", "2026-12-01T16:00:00.000Z"]
    ]
  );
  assert.equal(double.requests[double.requests.length - 1].query.thread_id, "th-50");
});

const SENDS = {
  message: (gate, accounts = LENA, memberId = "member-lena", e = env()) =>
    sendMessage(
      { memberId, accounts, connectionId: "conn-lena-li", unipileChatId: "chat-001", text: "Hello Neliah", ...gate },
      e
    ),
  invitation: (gate, accounts = LENA, memberId = "member-lena", e = env()) =>
    sendInvitation({ memberId, accounts, providerId: "ACoAAinventedNeliah", text: "Hello Neliah", ...gate }, e),
  inmail: (gate, accounts = TOM, memberId = "member-tom", e = env()) =>
    sendInMail(
      {
        memberId,
        accounts,
        attendeeProviderId: "ACoAAinventedYsolde",
        subject: "A role",
        text: "Hello Ysolde",
        ...gate
      },
      e
    ),
  email: (gate, accounts = LENA, memberId = "member-lena", e = env()) =>
    sendEmail(
      {
        memberId,
        accounts,
        to: { email: "ines.vandaal@example.test", name: "Ines Vandaal" },
        subject: "A role",
        text: "Hello Ines",
        ...gate
      },
      e
    )
};

test("live with the switch unset: refused even with a valid confirm, no request, counter 0 (each send)", async () => {
  const n = double.requests.length;
  for (const [name, send] of Object.entries(SENDS)) {
    const accounts = name === "inmail" ? TOM : LENA;
    const memberId = name === "inmail" ? "member-tom" : "member-lena";
    await rejects(() => send({ mode: "live", confirm: CONFIRM }, accounts, memberId, env()), "refused", SWITCHED_OFF);
    // The switch is read FIRST: with no confirm either, the refusal names the switch.
    await rejects(() => send({ mode: "live", confirm: null }, accounts, memberId, env()), "refused", SWITCHED_OFF);
    assert.equal(requestsSince(n).length, 0, `${name} made a request`);
  }
  assert.equal(outboundSendCount(), 0);
});

test("the switch is on only for the exact value on: ON, true, 1, ' on ' and '' are off", async () => {
  const n = double.requests.length;
  for (const value of ["ON", "true", "1", " on ", ""]) {
    const e = { ...env(), APP_LIVE_SENDS: value };
    assert.equal(configReport(e).APP_LIVE_SENDS, false, `configReport for ${JSON.stringify(value)}`);
    for (const [name, send] of Object.entries(SENDS)) {
      const accounts = name === "inmail" ? TOM : LENA;
      const memberId = name === "inmail" ? "member-tom" : "member-lena";
      await rejects(() => send({ mode: "live", confirm: CONFIRM }, accounts, memberId, e), "refused", SWITCHED_OFF);
    }
  }
  assert.equal(requestsSince(n).length, 0);
  assert.equal(outboundSendCount(), 0);
});

test("with the switch on, every send still refuses without a person's confirm; a refusal makes no request", async () => {
  const n = double.requests.length;
  for (const [name, send] of Object.entries(SENDS)) {
    const accounts = name === "inmail" ? TOM : LENA;
    const memberId = name === "inmail" ? "member-tom" : "member-lena";
    const live = confirm => send({ mode: "live", confirm }, accounts, memberId, switchedOn());
    await rejects(() => send({}), "invalid", /send mode/);
    await rejects(() => live(null), "refused", /confirm of the person/);
    await rejects(() => live({ confirmed: true, at: CONFIRM.at }), "refused", /confirm of the person/);
    await rejects(
      () => live({ confirmed: false, by: "member-lena", at: CONFIRM.at }),
      "refused",
      /confirm of the person/
    );
    await rejects(() => live({ ...CONFIRM, at: "today" }), "refused", /confirm of the person/);
    assert.equal(requestsSince(n).length, 0, `${name} made a request`);
  }
  assert.equal(outboundSendCount(), 0);
});

test("a dry run returns what would be sent (target, channel, text, account) and makes no request", async () => {
  const n = double.requests.length;
  const got: {
    [name: string]: { kind?: string; target: string; channel: string; connectionId: string; subject?: string | null };
  } = {};
  for (const [name, send] of Object.entries(SENDS)) got[name] = await send({ mode: "dry run", confirm: CONFIRM });
  assert.deepEqual(got.message, {
    sent: false,
    mode: "dry run",
    subject: null,
    channel: "LinkedIn",
    connectionId: "conn-lena-li",
    target: "chat-001",
    text: "Hello Neliah"
  });
  assert.equal(got.invitation.kind, "invitation");
  assert.equal(got.invitation.target, "ACoAAinventedNeliah");
  assert.deepEqual(
    [got.inmail.channel, got.inmail.connectionId, got.inmail.subject],
    ["InMail", "conn-tom-rec", "A role"]
  );
  assert.deepEqual(
    [got.email.channel, got.email.target, got.email.connectionId],
    ["email", "ines.vandaal@example.test", "conn-lena-ol"]
  );
  assert.equal(requestsSince(n).length, 0);
  assert.equal(outboundSendCount(), 0);
});

test("a switched-on, confirmed live send passes the gate and still sends nothing here: no key, no request", async () => {
  const n = double.requests.length;
  for (const send of [sendMessage, sendInvitation, sendInMail, sendEmail]) {
    await rejects(
      () =>
        send(
          {
            memberId: send === sendInMail ? "member-tom" : "member-lena",
            accounts: send === sendInMail ? TOM : LENA,
            connectionId: "conn-lena-li",
            unipileChatId: "chat-001",
            providerId: "p",
            attendeeProviderId: "p",
            to: { email: "ines.vandaal@example.test" },
            subject: "s",
            text: "t",
            mode: "live",
            confirm: CONFIRM
          },
          { APP_UNIPILE_DSN: DSN, APP_LIVE_SENDS: "on" }
        ),
      "unavailable",
      /APP_UNIPILE_API_KEY/
    );
  }
  assert.equal(requestsSince(n).length, 0);
  assert.equal(outboundSendCount(), 0);
});

test("own accounts only: another member's row is refused before any request; no seat gets the exact words", async () => {
  const n = double.requests.length;
  const mixed = [...LENA, TOM[1]];
  await rejects(() => SENDS.message({ mode: "dry run", confirm: CONFIRM }, mixed), "forbidden", /another member/);
  await rejects(() => readAccountStates({ memberId: "member-lena", accounts: mixed }, env()), "forbidden");
  await rejects(
    () => listThreads({ memberId: "member-lena", accounts: LENA, connectionId: "conn-tom-li" }, env()),
    "forbidden"
  );
  // A colleague's Recruiter seat in the list is never used (signed choice 10).
  await rejects(
    () => SENDS.inmail({ mode: "dry run", confirm: CONFIRM }, mixed, "member-lena"),
    "forbidden",
    /another member/
  );
  await rejects(
    () => recruiterSearch({ memberId: "member-lena", accounts: mixed, keywords: "contract manager" }, env()),
    "forbidden",
    /another member/
  );
  for (const mode of ["dry run", "live"]) {
    await rejects(() => SENDS.inmail({ mode, confirm: CONFIRM }, LENA, "member-lena"), "refused", NO_RECRUITER_SEAT);
  }
  await rejects(
    () => recruiterSearch({ memberId: "member-lena", accounts: LENA, keywords: "contract manager" }, env()),
    "refused",
    NO_RECRUITER_SEAT
  );
  assert.equal(NO_RECRUITER_SEAT, "No Recruiter seat on your account");
  assert.equal(requestsSince(n).length, 0);

  const found = await recruiterSearch({ memberId: "member-tom", accounts: TOM, keywords: "contract manager" }, env());
  assert.equal(found.connectionId, "conn-tom-rec");
  assert.deepEqual(
    found.hits.map(h => h.providerId),
    ["ACoAAinventedYsolde", "ACoAAinventedCorwin"]
  );
  const req = double.requests.at(-1);
  assert.ok(req != null);
  assert.equal(req.query.account_id, "acc-li-seat");
  assert.deepEqual(req.body, { api: "recruiter", category: "people", keywords: "contract manager" });
});

test("a vendor error carries the real reason, with the key, the DSN and the sign-in link scrubbed", async () => {
  const err = await rejects(
    () =>
      readAccountStates(
        { memberId: "member-lena", accounts: [row("conn-x", "member-lena", "linkedin", "LinkedIn", "acc-echo")] },
        env()
      ),
    "unavailable",
    /errors\/unexpected_error/
  );
  assert.equal(err.vendorStatus, 500);
  assert.match(err.message, /\[hidden\]/);
  assert.ok(
    logged.some(l => l.includes("Unipile answered 500")),
    "the real body is logged"
  );
});

test("end of run: 0 outbound send calls, and no key, DSN or session value in any log line or error", () => {
  assert.equal(outboundSendCount(), 0);
  assert.equal(double.sendHits(), 0);
  assert.ok(logged.length > 0 && thrown.length > 0, "the leak check read something");
  for (const text of [...logged, ...thrown]) {
    assert.ok(!text.includes(KEY), `key in: ${text}`);
    assert.ok(!text.includes(LINK_CANARY), `sign-in link in: ${text}`);
    assert.ok(!text.includes(DSN.replace("http://", "")), `DSN in: ${text}`);
  }
});
