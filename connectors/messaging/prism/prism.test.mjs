/* The messaging connector "prism" on a stand-in fetch: every request is recorded and answered here, nothing leaves this
   machine. Invented data only: the people, handles and ids below are made up.
   Run: node --test connectors/messaging/prism/prism.test.mjs */

import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { runContract } from "../../../server/connectors/contract-tests/run.mjs";
import contract from "../../../server/connectors/contracts/messaging.mjs";
import create, { LIVE_VAR } from "./index.mjs";
import { cardOf, STATE_WORDS } from "../../../server/app/usecases/connections/connector-keys.mjs";

/* an invented key, made here so no key-shaped text sits in a file */
const KEY = ["invented", "prism", "msg", "k3y", "0042"].join("-");
const NO_FILE = new URL("./no-such-prism-key-file", import.meta.url).pathname;
/** @param {Record<string, string>} [extra] @returns {Record<string, string>} */
const env = (extra = {}) => ({
  APP_PRISM_API_KEY: KEY,
  APP_PRISM_BASE: "http://127.0.0.1:9/api/v1",
  APP_PRISM_KEY_FILE: NO_FILE,
  ...extra
});
const live = (extra = {}) => create({ settings: {}, env: env({ [LIVE_VAR]: "on", ...extra }) });
const TO = "https://www.linkedin.com/in/ines-vandaal-invented";
const ACC = (/** @type {string} */ id, status = "active") => ({
  id,
  channel: "linkedin",
  name: "Invented Member",
  profile_url: null,
  status
});

/** A request as the stand-in saw it: the body and the answers are JSON of any shape.
    @typedef {{ method: string, path: string, query: Record<string, string>, body: ReturnType<typeof JSON.parse>, auth: string, idem: string }} Asked */
/** @typedef {(c: Asked) => [status: number, body: unknown]} Reply */
/** An input no typed caller can write, as text from outside could bring it. @param {unknown} v */
const fromOutside = v => JSON.parse(JSON.stringify(v));

/** @type {Asked[]} */
let calls = [];
/** @type {Reply} */
let reply = () => [404, { error: { code: "not_found", message: "no route" } }];
globalThis.fetch = async (/** @type {string | URL | Request} */ url, /** @type {RequestInit | undefined} */ init) => {
  const u = new URL(String(url)),
    headers = new Headers(init?.headers);
  const c = {
    method: init?.method ?? "GET",
    path: u.pathname.replace("/api/v1", ""),
    query: Object.fromEntries(u.searchParams),
    body: init?.body ? JSON.parse(String(init?.body)) : undefined,
    auth: headers.get("authorization") ?? "",
    idem: headers.get("idempotency-key") ?? ""
  };
  calls.push(c);
  const [status, body] = reply(c);
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
};
/** Answers by "<METHOD> <path>"; anything else is a 404. */
const routes = (/** @type {Record<string, Reply>} */ table) => {
  reply = c => table[`${c.method} ${c.path}`]?.(c) ?? [404, { error: { code: "not_found", message: "no route" } }];
};
beforeEach(() => {
  calls = [];
});

test("the kind's contract tests pass, and with no settings nothing is asked", async () => {
  const results = await runContract("messaging", "prism");
  assert.deepEqual(
    results.filter(r => !r.ok).map(r => `${r.test}: ${r.detail}`),
    []
  );
  assert.equal(calls.length, 0);
});

test('a dry run makes no request: the live switch is on only for exactly "on"', async () => {
  for (const v of [undefined, "", "1", "true", "ON", "yes"]) {
    const e = env();
    if (v !== undefined) e[LIVE_VAR] = v;
    const out = await create({ settings: {}, env: e }).send({ channel: "network", to: TO, text: "Invented hello." });
    assert.equal(out.state, "dry-run", `${LIVE_VAR}=${JSON.stringify(v)}`);
    assert.match(out.id, /^dry-run-/);
  }
  assert.equal(calls.length, 0);
});

test("live: a message and an invitation each go to their own route from the member's own account, with a new Idempotency-Key", async () => {
  routes({
    "GET /accounts/acc_1": () => [200, ACC("acc_1")],
    "POST /messages": () => [202, { id: "msg_1", status: "queued" }],
    "POST /invitations": () => [202, { id: "inv_1", status: "held" }]
  });
  const c = live();
  assert.deepEqual(await c.send({ channel: "network", to: TO, text: "Invented hello.", account: "acc_1" }), {
    id: "msg_1",
    state: "sent"
  });
  assert.deepEqual(await c.send({ channel: "LinkedIn", to: TO, text: "Invented hello.", account: "acc_1" }), {
    id: "msg_1",
    state: "sent"
  });
  assert.deepEqual(
    await c.send({ channel: "invitation", to: TO, text: "Not sent: an invitation has no note.", account: "acc_1" }),
    { id: "inv_1", state: "sent" }
  );
  const posts = calls.filter(x => x.method === "POST");
  assert.deepEqual(
    posts.map(x => [x.path, x.body]),
    [
      ["/messages", { account_id: "acc_1", person: TO, text: "Invented hello." }],
      ["/messages", { account_id: "acc_1", person: TO, text: "Invented hello." }],
      ["/invitations", { account_id: "acc_1", person: TO }]
    ]
  );
  assert.equal(new Set(posts.map(x => x.idem)).size, 3);
  assert.ok(calls.every(x => x.auth === `Bearer ${KEY}`));
});

test("live: a send never falls back to another member's account, even the only active one; only the member's own active account sends", async () => {
  routes({
    "GET /accounts": () => [200, { data: [ACC("acc_other")], next_cursor: null }],
    "GET /accounts/acc_other": () => [200, ACC("acc_other")],
    "GET /accounts/acc_mine": () => [200, ACC("acc_mine")],
    "GET /accounts/acc_out": () => [200, ACC("acc_out", "needs_reconnect")],
    "POST /messages": () => [202, { id: "msg_1", status: "queued" }]
  });
  const c = live();
  await assert.rejects(c.send({ channel: "network", to: TO, text: "Invented hello." }), {
    code: "invalid",
    message: /own account/
  });
  await assert.rejects(
    c.send(fromOutside({ channel: "network", to: TO, text: "Invented hello.", from: "acc_mine" })),
    { code: "invalid" },
    "the account is named `account`, as for every messaging connector"
  );
  assert.equal(calls.length, 0, "no account named: nothing is asked, nothing is sent");
  await assert.rejects(c.send({ channel: "network", to: TO, text: "Invented hello.", account: "acc_out" }), {
    code: "not-connected",
    message: /needs_reconnect/
  });
  await assert.rejects(c.send({ channel: "network", to: TO, text: "Invented hello.", account: "acc_gone" }), {
    code: "not-connected"
  });
  assert.equal(calls.filter(x => x.method === "POST").length, 0, "an account gone or not active sends nothing");
  calls = [];
  assert.deepEqual(await c.send({ channel: "network", to: TO, text: "Invented hello.", account: "acc_mine" }), {
    id: "msg_1",
    state: "sent"
  });
  const posts = calls.filter(x => x.method === "POST");
  assert.deepEqual(
    posts.map(x => x.body.account_id),
    ["acc_mine"]
  );
  assert.equal(
    calls.some(x => x.path === "/accounts"),
    false,
    "the team's account list is never read to pick a sender"
  );
});

test("live: an address that is not a LinkedIn profile, or another channel, is refused with no request", async () => {
  for (const to of ["ines-vandaal-invented", "person-42", "ines.vandaal@example.com", "https://example.com/in/ines"]) {
    await assert.rejects(live().send({ channel: "network", to, text: "Invented hello." }), { code: "invalid" });
  }
  await assert.rejects(live().send({ channel: "email", to: TO, text: "Invented hello." }), { code: "invalid" });
  assert.equal(calls.length, 0);
});

test("one Prism client for both connectors, in connectors/_lib: neither imports the other's folder, and the client names the service it is told", async () => {
  const { readFileSync } = await import("node:fs");
  for (const f of ["./index.mjs", "../../people-search/prism/index.mjs"]) {
    const imports = [...readFileSync(new URL(f, import.meta.url), "utf8").matchAll(/\bfrom\s+"([^"]+)"/g)].map(
      m => m[1]
    );
    assert.ok(imports.includes("../../_lib/prism-client/call.mjs"), `${f} calls through the shared client`);
    assert.deepEqual(
      imports.filter(x => /\/(people-search|messaging)\//.test(x)),
      [],
      `${f} imports nothing of another connector's folder`
    );
  }
  const { prismCall } = await import("../../_lib/prism-client/call.mjs");
  const refuse = async () =>
    new Response(JSON.stringify({ error: { code: "unauthorized", message: "bad key" } }), { status: 401 });
  await assert.rejects(
    prismCall({
      base: "http://127.0.0.1:9",
      key: KEY,
      route: "/accounts",
      fetch: refuse,
      who: "the messaging service"
    }),
    { code: "refused", message: "the messaging service refused the key: it is wrong or revoked" }
  );
  await assert.rejects(prismCall({ base: "http://127.0.0.1:9", key: KEY, route: "/balance", fetch: refuse }), {
    message: "the people search refused the key: it is wrong or revoked"
  });
});

test("addPeople: the service's reasons for not adding someone become the contract's words; a reason it adds later goes as it is", async () => {
  const reasons = [
    "recipient_opted_out",
    "in_another_campaign",
    "missing_variables",
    "text_refused",
    "invalid_person",
    "brand_new_reason"
  ];
  const people = reasons.map(r => `https://www.linkedin.com/in/inv-${r.replaceAll("_", "-")}`);
  routes({
    "POST /campaigns/cmp_1/people": () => [
      201,
      { added: [], skipped: people.map((person, i) => ({ person, reason: reasons[i] })) }
    ]
  });
  const out = await live().addPeople({ campaignId: "cmp_1", people: people.map(person => ({ person })) });
  assert.ok("skipped" in out);
  assert.deepEqual(
    out.skipped.map(x => x.reason),
    ["said-no", "in-another-campaign", "missing-values", "text-refused", "not-a-profile", "brand_new_reason"]
  );
});

test("errors: the service's refusals become the contract's words, naming the messaging service", async () => {
  const hello = { channel: "network", to: TO, text: "Invented hello.", account: "acc_1" };
  routes({
    "GET /accounts/acc_1": () => [401, { error: { code: "unauthorized", message: "bad key", request_id: "req_1" } }]
  });
  await assert.rejects(live().send(hello), {
    code: "refused",
    message: /^(?!.*people search).*messaging service/,
    requestId: "req_1"
  });
  routes({ "GET /accounts/acc_1": () => [429, { error: { code: "rate_limited", message: "slow down" } }] });
  await assert.rejects(live().send(hello), { code: "rate-limited" });
  routes({
    "GET /accounts/acc_1": () => [200, ACC("acc_1")],
    "POST /messages": () => [202, { id: "msg_9", status: "failed", error: { code: "recipient_opted_out" } }]
  });
  await assert.rejects(live().send(hello), { code: "refused", message: /recipient_opted_out/ });
  const off = create({ settings: {}, env: { APP_PRISM_KEY_FILE: NO_FILE, [LIVE_VAR]: "on" } });
  await assert.rejects(off.send(hello), { code: "not-connected" });
  assert.deepEqual(await off.listThreads({}), { threads: [] });
});

test("a key typed on this connector's card wins over the server's setting", async () => {
  routes({ "GET /accounts": () => [200, { data: [] }] });
  const typed = KEY.replace("0042", "0077");
  assert.deepEqual(await create({ settings: {}, env: env(), key: typed }).connect.test({}), { state: "connected" });
  assert.equal(calls[0].auth, `Bearer ${typed}`);
});

test("listThreads: one page of threads, newest first, in the contract's shape", async () => {
  routes({
    "GET /threads": () => [
      200,
      {
        data: [
          {
            id: "thr_1",
            account_id: "acc_1",
            participant: { name: "Ines Vandaal", profile_url: null, member_id: null, person: TO },
            last_message: {
              message_id: "tmg_1",
              at: "2026-12-18T10:00:00.000Z",
              from: "them",
              text: "Invented reply.",
              intent: "interested",
              attachments: []
            },
            updated_at: "2026-12-18T10:00:00.000Z"
          },
          {
            id: "thr_2",
            account_id: "acc_1",
            participant: { name: null, profile_url: null, member_id: null, person: null },
            last_message: null,
            updated_at: "2026-12-17T10:00:00.000Z"
          }
        ],
        next_cursor: null
      }
    ]
  });
  const out = await live().listThreads({ since: "2026-12-01T00:00:00Z" });
  assert.ok(contract.functions.listThreads.output.safeParse(out).success);
  assert.deepEqual(
    out.threads.map(t => [t.id, t.with, t.last.from]),
    [
      ["thr_1", "Ines Vandaal", "them"],
      ["thr_2", "someone", "me"]
    ]
  );
  assert.deepEqual(calls[0].query, { limit: "100", since: "2026-12-01T00:00:00.000Z" });
});

test("signInLink and readSignInLink: the member's name, the account to sign in again, and the link's state", async () => {
  routes({
    "POST /accounts/connect-links": c => [
      201,
      { id: "cnl_1", url: "https://example.com/connect/cnl_1", expires_at: "2026-12-19T12:30:00.000Z", got: c.body }
    ],
    "GET /accounts/connect-links/cnl_1": () => [
      200,
      { id: "cnl_1", status: "used", account_id: "acc_7", expires_at: "2026-12-19T12:30:00.000Z" }
    ]
  });
  const c = live();
  assert.deepEqual(await c.signInLink({ member: "member-lena" }), {
    id: "cnl_1",
    url: "https://example.com/connect/cnl_1",
    expiresAt: "2026-12-19T12:30:00.000Z"
  });
  await c.signInLink({ member: "member-lena", accountId: "acc_7" });
  assert.deepEqual(
    calls.map(x => x.body),
    [{ name: "member-lena" }, { name: "member-lena", account_id: "acc_7" }]
  );
  assert.deepEqual(await c.readSignInLink({ id: "cnl_1" }), { state: "used", accountId: "acc_7" });
});

test("events: an account signed in through a sign-in link names that link (its connect_link_id), so the core finds the member's row after a restart", async () => {
  routes({
    "GET /events": () => [
      200,
      {
        data: [
          {
            id: "evt_5",
            type: "account.connected",
            created_at: "2026-12-18T10:05:00.000Z",
            data: { id: "acc_9", connect_link_id: "cnl_4", name: "member-lena" }
          },
          { id: "evt_6", type: "account.connected", created_at: "2026-12-18T10:06:00.000Z", data: { id: "acc_8" } }
        ],
        has_more: false
      }
    ],
    "GET /accounts/acc_9": () => [200, ACC("acc_9")],
    "GET /accounts/acc_8": () => [200, ACC("acc_8")]
  });
  const out = await live().events({});
  assert.ok(contract.functions.events.output.safeParse(out).success, JSON.stringify(out));
  assert.deepEqual(
    out.events.map(e => (e.type === "account" ? [e.type, e.accountId, e.state, e.linkId ?? null] : e)),
    [
      ["account", "acc_9", "connected", "cnl_4"],
      ["account", "acc_8", "connected", null]
    ]
  );
});

test("events: a reply with its sender's address, an account's state now, anything else as other; the cursor goes on", async () => {
  /** @param {object} last @returns {ReturnType<Reply>} */
  const thread = last => [
    200,
    {
      id: "thr_1",
      account_id: "acc_1",
      participant: {
        name: "Ines Vandaal",
        profile_url: "https://www.linkedin.com/in/ACoAAinvented",
        member_id: "ACoAAinvented",
        person: "ines-vandaal-invented"
      },
      last_message: last,
      updated_at: "2026-12-18T10:00:00.000Z"
    }
  ];
  /** @type {object} */
  let last = {
    message_id: "tmg_2",
    at: "2026-12-18T10:00:00.000Z",
    from: "them",
    text: "Please do not write again.",
    intent: "do_not_contact",
    attachments: []
  };
  routes({
    "GET /events": () => [
      200,
      {
        data: [
          {
            id: "evt_1",
            type: "message.received",
            created_at: "2026-12-18T10:00:01.000Z",
            data: { account_id: "acc_1", thread_id: "thr_1", message_id: "tmg_2" }
          },
          {
            id: "evt_2",
            type: "account.status_changed",
            created_at: "2026-12-18T10:01:00.000Z",
            data: { id: "acc_1" }
          },
          {
            id: "evt_3",
            type: "campaign.person_updated",
            created_at: "2026-12-18T10:02:00.000Z",
            data: { id: "enr_1" }
          }
        ],
        has_more: true
      }
    ],
    "GET /threads/thr_1": () => thread(last),
    "GET /threads/thr_1/messages": () => [
      200,
      {
        data: [
          {
            id: null,
            message_id: "tmg_2",
            direction: "inbound",
            text: "An older invented reply.",
            sent_at: "2026-12-18T09:00:00.000Z",
            intent: null,
            attachments: []
          }
        ]
      }
    ],
    "GET /accounts/acc_1": () => [200, ACC("acc_1", "needs_reconnect")]
  });
  const c = live();
  const out = await c.events({ after: "evt_0" });
  assert.ok(contract.functions.events.output.safeParse(out).success, JSON.stringify(out));
  assert.equal(calls[0].query.since, "evt_0");
  assert.deepEqual([out.after, out.more], ["evt_3", true]);
  const [said, account, other] = out.events;
  assert.ok(said.type === "reply" && account.type === "account" && other.type === "other");
  assert.deepEqual(
    [said.type, said.from.profileUrl, said.text, said.optOut],
    ["reply", "https://www.linkedin.com/in/ines-vandaal-invented", "Please do not write again.", true]
  );
  assert.deepEqual([account.type, account.accountId, account.state], ["account", "acc_1", "stopped"]);
  assert.deepEqual([other.type, other.name], ["other", "campaign.person_updated"]);
  assert.equal(
    calls.some(x => x.path === "/threads/thr_1/messages"),
    false,
    "the thread's last message was the one"
  );
  last = {
    message_id: "tmg_3",
    at: "2026-12-18T11:00:00.000Z",
    from: "me",
    text: "Invented answer.",
    intent: null,
    attachments: []
  };
  const again = await c.events({ after: "evt_0" });
  const [older] = again.events;
  assert.ok(older.type === "reply");
  assert.deepEqual(
    [older.text, older.at, older.optOut],
    ["An older invented reply.", "2026-12-18T09:00:00.000Z", false]
  );
  reply = x =>
    x.path === "/events"
      ? [
          200,
          {
            data: [
              {
                id: "evt_9",
                type: "message.received",
                created_at: "2026-12-18T12:00:00.000Z",
                data: { thread_id: "thr_gone", message_id: "tmg_9" }
              }
            ],
            has_more: false
          }
        ]
      : [404, { error: { code: "not_found", message: "gone" } }];
  assert.deepEqual(
    (await c.events({})).events,
    [{ id: "evt_9", at: "2026-12-18T12:00:00.000Z", type: "other", name: "message.received" }],
    "a thread gone does not stop the events"
  );
  calls = [];
  reply = x =>
    x.query.since
      ? [400, { error: { code: "invalid_request", message: "since names no event of this account" } }]
      : [200, { data: [], has_more: false }];
  assert.deepEqual(await c.events({ after: "evt_old" }), { events: [], after: "evt_old", more: false });
  assert.deepEqual(
    calls.map(x => x.query.since ?? null),
    ["evt_old", null],
    "a cursor the service no longer keeps reads again from the oldest kept"
  );
});

test("campaigns: one request each; a role or a campaign carries the caller's own key as its Idempotency-Key, and a campaign the caller's metadata", async () => {
  const campaign = { id: "cmp_1", status: "active" };
  routes({
    "GET /accounts/acc_1": () => [200, ACC("acc_1")],
    "GET /accounts/acc_out": () => [200, ACC("acc_out", "paused")],
    "POST /clients": () => [200, { id: "cli_1", name: "Invented Client" }],
    "POST /roles": () => [201, { id: "rol_1", status: "open" }],
    "POST /campaigns": () => [201, { campaign, added: [], skipped: [] }],
    "POST /campaigns/cmp_1/people": () => [
      201,
      { campaign, added: [{ id: "enr_1", person: TO, status: "active" }], skipped: [] }
    ],
    "PATCH /campaigns/cmp_1": c => [200, { ...campaign, status: c.body.status }],
    "DELETE /campaigns/cmp_1/people/enr_1": () => [200, { id: "enr_1", status: "stopped" }]
  });
  const c = live();
  const role = {
    clientId: "cli_1",
    title: "Invented planner",
    description: "An invented role.",
    mustHaves: ["Invented must-have"],
    key: "invented-role-key-n1"
  };
  /** @type {import("../../../server/connectors/contracts/messaging.mjs").MessagingInput<"startCampaign">["steps"]} */
  const steps = [{ type: "invitation" }, { type: "message", text: "Invented hello.", delayHours: 24 }];
  assert.deepEqual(await c.ensureClient({ name: "Invented Client" }), { id: "cli_1" });
  assert.deepEqual(await c.ensureRole(role), { id: "rol_1" });
  await c.ensureRole(role);
  assert.deepEqual(
    await c.startCampaign({
      roleId: "rol_1",
      accountId: "acc_1",
      name: "Invented campaign",
      steps,
      key: "invented-campaign-key-s1",
      metadata: { sequence: "s1" }
    }),
    { id: "cmp_1", status: "active" }
  );
  assert.deepEqual(
    await c.addPeople({
      campaignId: "cmp_1",
      people: [{ person: TO, variables: { first: "Ines" } }, { person: "nobody-invented" }]
    }),
    {
      added: [{ id: "enr_1", person: TO }],
      skipped: [{ person: "nobody-invented", reason: "not a LinkedIn profile address" }]
    }
  );
  assert.deepEqual(await c.setCampaignStatus({ campaignId: "cmp_1", status: "paused" }), {
    id: "cmp_1",
    status: "paused"
  });
  assert.deepEqual(await c.removePerson({ campaignId: "cmp_1", personId: "enr_1" }), {
    id: "enr_1",
    status: "stopped"
  });
  assert.deepEqual(
    calls.map(x => [x.method, x.path, x.body]),
    [
      ["POST", "/clients", { name: "Invented Client" }],
      [
        "POST",
        "/roles",
        {
          client_id: "cli_1",
          title: "Invented planner",
          description: "An invented role.",
          must_haves: ["Invented must-have"]
        }
      ],
      [
        "POST",
        "/roles",
        {
          client_id: "cli_1",
          title: "Invented planner",
          description: "An invented role.",
          must_haves: ["Invented must-have"]
        }
      ],
      ["GET", "/accounts/acc_1", undefined],
      [
        "POST",
        "/campaigns",
        {
          role_id: "rol_1",
          account_id: "acc_1",
          name: "Invented campaign",
          steps: [{ type: "invitation" }, { type: "message", text: "Invented hello.", delay_hours: 24 }],
          metadata: { sequence: "s1" }
        }
      ],
      ["POST", "/campaigns/cmp_1/people", { people: [{ person: TO, variables: { first: "Ines" } }] }],
      ["PATCH", "/campaigns/cmp_1", { status: "paused" }],
      ["DELETE", "/campaigns/cmp_1/people/enr_1", undefined]
    ]
  );
  assert.deepEqual(
    [calls[1].idem, calls[2].idem, calls[4].idem],
    ["invented-role-key-n1", "invented-role-key-n1", "invented-campaign-key-s1"],
    "the caller's own keys, never one made from the body alone"
  );
  assert.deepEqual(calls[4].body.metadata, { sequence: "s1" });
  calls = [];
  await assert.rejects(
    c.startCampaign({
      roleId: "rol_1",
      accountId: "acc_out",
      name: "Invented campaign",
      steps,
      key: "invented-campaign-key-s1"
    }),
    { code: "not-connected" }
  );
  await assert.rejects(
    c.startCampaign(
      fromOutside({ roleId: "rol_1", name: "Invented campaign", steps, key: "invented-campaign-key-s1" })
    ),
    { code: "invalid" }
  );
  await assert.rejects(
    c.startCampaign(fromOutside({ roleId: "rol_1", accountId: "acc_1", name: "Invented campaign", steps })),
    { code: "invalid" },
    "no key of the caller: refused"
  );
  await assert.rejects(c.ensureRole(fromOutside({ ...role, key: undefined })), { code: "invalid" });
  assert.equal(
    calls.filter(x => x.method === "POST").length,
    0,
    "a campaign starts only from the member's own active account"
  );
});

test("campaigns obey the live switch: off, a start, a fill and a resume ask nothing and answer a dry run; a pause still goes", async () => {
  routes({
    "GET /accounts/acc_1": () => [200, ACC("acc_1")],
    "PATCH /campaigns/cmp_1": c => [200, { id: "cmp_1", status: c.body.status }]
  });
  /** @type {import("../../../server/connectors/contracts/messaging.mjs").MessagingInput<"startCampaign">["steps"]} */
  const steps = [{ type: "message", text: "Invented hello.", delayHours: 0 }];
  for (const v of [undefined, "", "1", "true"]) {
    const e = env();
    if (v !== undefined) e[LIVE_VAR] = v;
    const off = create({ settings: {}, env: e });
    for (const out of [
      await off.startCampaign(fromOutside({ roleId: "rol_1", accountId: "acc_1", name: "Invented campaign", steps })),
      await off.addPeople({ campaignId: "cmp_1", people: [{ person: TO }] }),
      await off.setCampaignStatus({ campaignId: "cmp_1", status: "active" })
    ]) {
      assert.ok("state" in out);
      assert.equal(out.state, "dry-run");
      assert.match(out.id, /^dry-run-/);
      assert.ok(contract.functions.startCampaign.output.safeParse(out).success);
    }
  }
  assert.equal(calls.length, 0, "with the switch off nothing starts, fills or resumes a campaign");
  const off = create({ settings: {}, env: env() });
  assert.deepEqual(await off.setCampaignStatus({ campaignId: "cmp_1", status: "paused" }), {
    id: "cmp_1",
    status: "paused"
  });
  assert.deepEqual(await off.setCampaignStatus({ campaignId: "cmp_1", status: "stopped" }), {
    id: "cmp_1",
    status: "stopped"
  });
  assert.deepEqual(
    calls.map(x => [x.method, x.path, x.body.status]),
    [
      ["PATCH", "/campaigns/cmp_1", "paused"],
      ["PATCH", "/campaigns/cmp_1", "stopped"]
    ]
  );
  calls = [];
  assert.deepEqual(await live().setCampaignStatus({ campaignId: "cmp_1", status: "active" }), {
    id: "cmp_1",
    status: "active"
  });
  assert.equal(calls.length, 1, "with the switch on a resume goes");
});

test("addPeople: only LinkedIn profile addresses reach the service; with none the call is refused and nothing is asked", async () => {
  routes({
    "POST /campaigns/cmp_1/people": c => [
      201,
      {
        added: c.body.people.map((/** @type {{ person: string }} */ p, /** @type {number} */ i) => ({
          id: `enr_${i}`,
          person: p.person
        })),
        skipped: []
      }
    ]
  });
  const out = await live().addPeople({
    campaignId: "cmp_1",
    people: fromOutside([{ person: "person-42" }, { person: TO }, { person: "ines.vandaal@example.com" }, {}])
  });
  assert.deepEqual(
    calls.map(x => x.body),
    [{ people: [{ person: TO }] }]
  );
  assert.deepEqual(out, {
    added: [{ id: "enr_0", person: TO }],
    skipped: [
      { person: "person-42", reason: "not a LinkedIn profile address" },
      { person: "ines.vandaal@example.com", reason: "not a LinkedIn profile address" },
      { person: "", reason: "not a LinkedIn profile address" }
    ]
  });
  calls = [];
  await assert.rejects(live().addPeople({ campaignId: "cmp_1", people: [{ person: "ines-vandaal-invented" }] }), {
    code: "invalid"
  });
  await assert.rejects(
    create({ settings: {}, env: env() }).addPeople({ campaignId: "cmp_1", people: [{ person: "person-42" }] }),
    { code: "invalid" }
  );
  assert.equal(calls.length, 0);
});

test("live() says whether real sending is on, and asks nothing; connectedWith and repliedSince are not offered (the service runs those itself)", async () => {
  assert.deepEqual(await create({ settings: {}, env: env() }).live(), { live: false });
  assert.deepEqual(await live().live(), { live: true });
  assert.equal(calls.length, 0);
  assert.equal("connectedWith" in live(), false);
  assert.equal("repliedSince" in live(), false);
});

test("a campaign's steps keep their {variables} for each person, and its hours go as the sequence's own", async () => {
  routes({
    "GET /accounts/acc_1": () => [200, ACC("acc_1")],
    "POST /campaigns": () => [201, { campaign: { id: "cmp_2", status: "active" }, added: [], skipped: [] }]
  });
  await live().startCampaign({
    roleId: "rol_1",
    accountId: "acc_1",
    name: "Invented",
    key: "invented-campaign-key-s1",
    steps: [{ type: "invitation" }, { type: "message", text: "Hello {first}, about {title}.", delayHours: 72 }],
    schedule: { timezone: "Europe/Brussels", days: ["mon", "tue", "wed", "thu", "fri"], start: "09:00", end: "17:00" }
  });
  const body = calls.find(x => x.path === "/campaigns")?.body;
  assert.deepEqual(body.steps, [
    { type: "invitation" },
    { type: "message", text: "Hello {{first}}, about {{title}}.", delay_hours: 72 }
  ]);
  assert.deepEqual(body.schedule, {
    timezone: "Europe/Brussels",
    days: ["mon", "tue", "wed", "thu", "fri"],
    start: "09:00",
    end: "17:00",
    in_recipient_time: false
  });
});

test("events: a person of a campaign moved reads where they stand: the steps done, replied, or ended with why", async () => {
  /** @type {Record<string, object>} */
  const person = {
    enr_1: { step: 1, status: "active", current_send: { status: "sent", sent_at: "2026-12-18T10:05:00.000Z" } },
    enr_2: { step: 2, status: "replied", current_send: null },
    enr_3: { step: 0, status: "not_accepted", current_send: { status: "expired", sent_at: null } },
    enr_4: { step: 0, status: "active", current_send: { status: "queued", sent_at: null } }
  };
  reply = x => {
    if (x.path === "/events")
      return [
        200,
        {
          data: Object.keys(person)
            .concat("enr_gone")
            .map((id, i) => ({
              id: `evt_${i}`,
              type: "campaign.person_updated",
              created_at: "2026-12-18T10:00:00.000Z",
              data: { id, campaign_id: "cmp_1", account_id: "acc_1" }
            })),
          has_more: false
        }
      ];
    const m = /^\/campaigns\/cmp_1\/people\/(enr_\d)$/.exec(x.path);
    return m && person[m[1]]
      ? [200, { id: m[1], campaign_id: "cmp_1", ...person[m[1]] }]
      : [404, { error: { code: "not_found", message: "gone" } }];
  };
  const out = await live().events({});
  assert.ok(contract.functions.events.output.safeParse(out).success, JSON.stringify(out));
  assert.deepEqual(
    out.events.map(e =>
      e.type === "campaign-person"
        ? [e.personId, e.done, e.state, e.reason, e.at]
        : [e.type, "name" in e ? e.name : undefined]
    ),
    [
      ["enr_1", 2, "going", null, "2026-12-18T10:05:00.000Z"],
      ["enr_2", 2, "replied", null, "2026-12-18T10:00:00.000Z"],
      ["enr_3", 0, "ended", "the invitation was not accepted", "2026-12-18T10:00:00.000Z"],
      ["enr_4", 0, "going", null, "2026-12-18T10:00:00.000Z"],
      ["other", "campaign.person_updated"]
    ]
  );
});

test("a reply beyond the thread's first page is found page after page; one not found is reply-unread, never another event", async () => {
  const page = (/** @type {string | null} */ n, /** @type {string[]} */ ids) => ({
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

test("addPeople asked again reads back the people it took before, with their ids", async () => {
  const other = "https://www.linkedin.com/in/other-invented";
  routes({
    "POST /campaigns/cmp_1/people": () => [
      201,
      { added: [{ id: "enr_new", person: other }], skipped: [{ person: TO, reason: "already_in_campaign" }] }
    ],
    "GET /campaigns/cmp_1/people": x => [
      200,
      x.query.cursor
        ? { data: [{ id: "enr_old", person: TO }], next_cursor: null }
        : { data: [{ id: "enr_x", person: "https://www.linkedin.com/in/x-invented" }], next_cursor: "p2" }
    ]
  });
  assert.deepEqual(await live().addPeople({ campaignId: "cmp_1", people: [{ person: TO }, { person: other }] }), {
    added: [
      { id: "enr_new", person: other },
      { id: "enr_old", person: TO }
    ],
    skipped: []
  });
});

test("setDailyLimits changes only what differs from what the service says, within its own most, and answers what is in force", async () => {
  let acc = { ...ACC("acc_1"), daily_limit: 29, message_daily_limit: 100 };
  routes({
    "GET /accounts/acc_1": () => [200, acc],
    "PATCH /accounts/acc_1": x => {
      acc = { ...acc, ...x.body };
      return [200, acc];
    }
  });
  const off = create({ settings: {}, env: env() });
  assert.deepEqual(await off.setDailyLimits({ accountId: "acc_1", invitations: 20, messages: 40 }), {
    invitations: 20,
    messages: 40
  });
  assert.deepEqual(
    calls.filter(x => x.method === "PATCH").map(x => x.body),
    [{ daily_limit: 20, message_daily_limit: 40 }],
    "one change, with the switch off too"
  );
  calls = [];
  assert.deepEqual(await off.setDailyLimits({ accountId: "acc_1", invitations: 20, messages: 40 }), {
    invitations: 20,
    messages: 40
  });
  assert.equal(calls.filter(x => x.method === "PATCH").length, 0, "the same: no change");
  await off.setDailyLimits({ accountId: "acc_1", invitations: 60, messages: 40 });
  assert.deepEqual(
    calls.filter(x => x.method === "PATCH").map(x => x.body),
    [{ daily_limit: 29 }],
    "never more than the service's own most"
  );
});

test("findCampaigns finds, page after page, the campaigns that keep every pair of the metadata given (none given: every one), with their metadata", async () => {
  routes({
    "GET /campaigns": x => [
      200,
      x.query.cursor
        ? { data: [{ id: "cmp_3", status: "active", metadata: { sequence: "s1", key: "k-old" } }], next_cursor: null }
        : {
            data: [
              { id: "cmp_1", status: "stopped", metadata: { sequence: "s1", key: "k-new" } },
              { id: "cmp_2", status: "active", metadata: { sequence: "s2" } }
            ],
            next_cursor: "p2"
          }
    ]
  });
  assert.deepEqual(
    (await live().findCampaigns({ metadata: { sequence: "s1" } })).campaigns.map(c => [c.id, c.status]),
    [
      ["cmp_1", "stopped"],
      ["cmp_3", "active"]
    ]
  );
  assert.deepEqual(await live().findCampaigns({ metadata: { sequence: "s1", key: "k-old" } }), {
    campaigns: [{ id: "cmp_3", status: "active", metadata: { sequence: "s1", key: "k-old" } }]
  });
  assert.equal((await live().findCampaigns({ metadata: {} })).campaigns.length, 3);
});

test("readCampaign reads a campaign's status now; listPeople lists every person, every page, where each stands, and never answers part of a list", async () => {
  routes({
    "GET /campaigns/cmp_1": () => [200, { id: "cmp_1", status: "paused" }],
    "GET /campaigns/cmp_1/people": x => [
      200,
      x.query.cursor === "p2"
        ? {
            data: [
              {
                id: "enr_7",
                person: TO,
                status: "replied",
                step: 1,
                current_send: { status: "sent" },
                created_at: "2026-12-08T10:00:00.000Z"
              }
            ],
            next_cursor: null
          }
        : {
            data: [
              {
                id: "enr_1",
                person: "https://www.linkedin.com/in/someone-else-invented",
                status: "active",
                step: 0,
                current_send: { status: "queued" },
                created_at: "2026-12-08T09:00:00.000Z"
              }
            ],
            next_cursor: "p2"
          }
    ]
  });
  assert.deepEqual(await live().readCampaign({ campaignId: "cmp_1" }), { id: "cmp_1", status: "paused" });
  const out = await live().listPeople({ campaignId: "cmp_1" });
  assert.ok(contract.functions.listPeople.output.safeParse(out).success, JSON.stringify(out));
  assert.deepEqual(
    out.people.map(x => [x.id, x.active, x.done, x.state]),
    [
      ["enr_1", true, 0, "going"],
      ["enr_7", false, 2, "replied"]
    ]
  );
  routes({
    "GET /campaigns/cmp_1/people": x => [
      200,
      { data: [], next_cursor: `p${(Number(String(x.query.cursor ?? "p1").slice(1)) || 1) + 1}` }
    ]
  });
  await assert.rejects(
    live().listPeople({ campaignId: "cmp_1" }),
    { code: "unavailable" },
    "a list longer than it reads is never answered in part"
  );
});

test("the Connections card does not wait for a key the server's setting gives the connector; with none, it waits", async () => {
  const cardWith = (/** @type {Record<string, string>} */ e) =>
    cardOf(
      {
        kind: "messaging",
        name: "prism",
        label: "Prism",
        dir: new URL(".", import.meta.url).pathname,
        connector: create({ settings: {}, env: e })
      },
      {},
      { env: {} }
    );
  assert.equal(
    (await cardWith(env())).state,
    STATE_WORDS.connected,
    "APP_PRISM_API_KEY set: the key the connector uses"
  );
  const none = env();
  delete none.APP_PRISM_API_KEY;
  assert.equal((await cardWith(none)).state, STATE_WORDS.waits);
  assert.equal(calls.length, 0, "reading the card asks nothing of the service");
});
