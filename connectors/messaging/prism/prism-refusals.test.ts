/* The messaging connector "prism": what it makes of the service's refusals and of a campaign person's answer, on a stand-in
   fetch. Nothing leaves this machine. Invented data only.
   Run: node --test connectors/messaging/prism/prism-refusals.test.ts */

import { test } from "node:test";
import assert from "node:assert/strict";
import contract from "../../../server/connectors/contracts/messaging.ts";
import { codeOf } from "../../../server/connectors/errors.ts";
import { LIVE_VAR } from "../../../server/connectors/live-sends.ts";
import create from "./index.ts";

type Asked = { method: string; path: string; body: unknown };
type Answers = { [call: string]: [status: number, body: unknown] };

let calls: Asked[] = [],
  answers: Answers = {};
globalThis.fetch = async (url: string | URL | Request, init?: RequestInit) => {
  const method = init?.method ?? "GET",
    path = new URL(String(url)).pathname.replace("/api/v1", "");
  calls.push({ method, path, body: init?.body ? JSON.parse(String(init.body)) : undefined });
  const [status, body] = answers[`${method} ${path}`] ?? [404, { error: { code: "not_found", message: "no route" } }];
  return new Response(JSON.stringify(body), { status });
};
/** The connector with real sending on, over these answers. */
const over = (table: Answers) => {
  calls = [];
  answers = table;
  return create({
    settings: {},
    env: {
      APP_PRISM_API_KEY: ["invented", "prism", "answers", "k3y"].join("-"),
      APP_PRISM_BASE: "http://127.0.0.1:9/api/v1",
      APP_PRISM_KEY_FILE: new URL("./no-such-prism-key-file", import.meta.url).pathname,
      [LIVE_VAR]: "on"
    }
  });
};

test("a sign-in link for an account deleted at the service says it is not there, so the caller asks for a new one", async () => {
  const c = over({
    "POST /accounts/connect-links": [409, { error: { code: "account_disconnected", message: "deleted" } }]
  });
  await assert.rejects(c.signInLink({ member: "member-lena", accountId: "acc_1" }), { code: "not-found" });
});

test("a reply brings the messages the service sent into its thread before it, never what was written on the network itself", async () => {
  const c = over({
    "GET /events": [
      200,
      {
        data: [
          {
            id: "evt_1",
            type: "message.received",
            created_at: "2026-12-18T10:00:01.000Z",
            data: { account_id: "acc_1", thread_id: "thr_1", message_id: "tmg_3" }
          }
        ],
        has_more: false
      }
    ],
    "GET /threads/thr_1": [
      200,
      {
        id: "thr_1",
        account_id: "acc_1",
        participant: { name: "Ines Vandaal", profile_url: "https://www.linkedin.com/in/ines-vandaal-invented" },
        last_message: { message_id: "tmg_3", at: "2026-12-18T10:00:00.000Z", from: "them", text: "Tell me more." }
      }
    ],
    "GET /threads/thr_1/messages": [
      200,
      {
        data: [
          {
            id: null,
            message_id: "tmg_3",
            direction: "inbound",
            text: "Tell me more.",
            sent_at: "2026-12-18T10:00:00.000Z"
          },
          {
            id: "msg_2",
            message_id: "tmg_2",
            direction: "outbound",
            text: "Invented step.",
            sent_at: "2026-12-17T10:00:00.000Z"
          },
          {
            id: null,
            message_id: "tmg_1",
            direction: "outbound",
            text: "A private note.",
            sent_at: "2020-01-01T10:00:00.000Z"
          }
        ]
      }
    ]
  });
  const out = await c.events({});
  assert.ok(contract.functions.events.output.safeParse(out).success, JSON.stringify(out));
  const [e] = out.events;
  assert.ok(e.type === "reply");
  assert.equal(e.text, "Tell me more.");
  assert.deepEqual(e.sent, [{ id: "msg_2", at: "2026-12-17T10:00:00.000Z", text: "Invented step." }]);
});

test("a message that waits, fails or expires after it was taken says so with its reason; one that went needs no read", async () => {
  const ev = (n: number, type: string, id: string) => ({
    id: `evt_${n}`,
    type,
    created_at: "2026-12-18T10:00:00.000Z",
    data: { id, account_id: "acc_1" }
  });
  const c = over({
    "GET /events": [
      200,
      {
        data: [
          ev(1, "message.held", "msg_1"),
          ev(2, "message.failed", "msg_2"),
          ev(3, "message.expired", "msg_3"),
          ev(4, "message.failed", "msg_4"),
          ev(5, "message.held", "msg_5"),
          ev(6, "message.sent", "msg_6"),
          ev(7, "message.failed", "msg_gone")
        ]
      }
    ],
    "GET /messages/msg_1": [200, { id: "msg_1", status: "held", error: { code: "account_needs_reconnect" } }],
    "GET /messages/msg_2": [200, { id: "msg_2", status: "failed", error: { code: "recipient_not_connected" } }],
    "GET /messages/msg_3": [200, { id: "msg_3", status: "expired", error: null }],
    "GET /messages/msg_4": [200, { id: "msg_4", status: "failed", error: { code: "send_outcome_unknown" } }],
    "GET /messages/msg_5": [200, { id: "msg_5", status: "sent", error: null }]
  });
  const out = await c.events({});
  assert.ok(contract.functions.events.output.safeParse(out).success, JSON.stringify(out));
  assert.deepEqual(
    out.events.map(e => (e.type === "send" ? [e.messageId, e.state, e.reason] : e.type)),
    [
      ["msg_1", "waiting", "your LinkedIn account is signed out: sign in again on Connections"],
      ["msg_2", "failed", "they are not a connection of your LinkedIn account"],
      ["msg_3", "failed", "it waited too long"],
      ["msg_4", "unknown", "look at the conversation on LinkedIn before you write again"],
      ["msg_5", "sent", null],
      ["msg_6", "sent", null],
      "other"
    ]
  );
  assert.ok(!calls.some(x => x.path === "/messages/msg_6"));
});

/** What an event and the list say of one campaign person the service answers with. */
const standing = async (person: object) => {
  const one = { id: "enr_1", person: "https://www.linkedin.com/in/ines-vandaal-invented", step: 0, ...person };
  const c = over({
    "GET /events": [
      200,
      {
        data: [
          {
            id: "evt_1",
            type: "campaign.person_updated",
            created_at: "2026-12-18T10:00:00.000Z",
            data: { id: "enr_1", campaign_id: "cmp_1" }
          }
        ]
      }
    ],
    "GET /campaigns/cmp_1/people/enr_1": [200, one],
    "GET /campaigns/cmp_1/people": [200, { data: [one] }]
  });
  const out = await c.events({}),
    list = await c.listPeople({ campaignId: "cmp_1" });
  assert.ok(contract.functions.events.output.safeParse(out).success, JSON.stringify(out));
  assert.ok(contract.functions.listPeople.output.safeParse(list).success, JSON.stringify(list));
  const [e] = out.events;
  assert.ok(e.type === "campaign-person");
  return [e, list.people[0]];
};

test("an accepted invitation is said of the person, in the event and in the list", async () => {
  const yes = await standing({ status: "active", accepted_at: "2026-12-18T09:00:00.000Z" }),
    no = await standing({ status: "active", accepted_at: null });
  assert.deepEqual(
    [...yes, ...no].map(x => x.accepted),
    [true, true, false, false]
  );
});

test("why a person ended is the service's own reason, and a no is never a reply", async () => {
  const said = async (status: string, reason: string | null) => {
    const [e, m] = await standing({ status, reason });
    assert.deepEqual([e.state, e.reason], [m.state, m.reason], "the event and the list say the same");
    return [e.state, e.reason];
  };
  assert.deepEqual(await said("opted_out", null), ["ended", "said no"]);
  assert.deepEqual(await said("replied", null), ["replied", null]);
  assert.deepEqual(await said("stopped", "role_closed"), ["ended", "the role was closed at the messaging service"]);
  assert.deepEqual(await said("stopped", "messaged_directly"), ["ended", "someone of the team wrote to them directly"]);
  assert.deepEqual(await said("failed", "recipient_unreachable"), [
    "ended",
    "LinkedIn does not let your account write to them"
  ]);
  assert.deepEqual(await said("failed", "a_later_code"), [
    "ended",
    "the campaign could not reach them (a_later_code at the messaging service)"
  ]);
  assert.deepEqual(await said("stopped", null), ["ended", "taken out of the campaign"]);
});

test("the sending hours of a campaign are changed with one request, in the hours of its own time zone", async () => {
  const c = over({ "PATCH /campaigns/cmp_1": [200, { id: "cmp_1", status: "paused" }] });
  const schedule = { timezone: "Europe/Amsterdam", days: ["mon" as const], start: "09:00", end: "17:00" };
  assert.deepEqual(await c.setCampaignSchedule({ campaignId: "cmp_1", schedule }), { id: "cmp_1", status: "paused" });
  assert.deepEqual(calls, [
    { method: "PATCH", path: "/campaigns/cmp_1", body: { schedule: { ...schedule, in_recipient_time: false } } }
  ]);
});

test("a refusal says what happened and what to do, never that a search was refused", async () => {
  const account = { "GET /accounts/acc_1": [200, { id: "acc_1", status: "active" }] } satisfies Answers;
  const ask = { account: "acc_1", threadId: "thr_1", text: "Invented answer.", key: "reply-invented-key-0001" };
  const refused = async (status: number, error: object) => {
    const c = over({ ...account, "POST /messages": [status, { error }] });
    return c.reply(ask).then(
      () => assert.fail("it went"),
      e => [codeOf(e), e instanceof Error ? e.message : ""]
    );
  };
  assert.deepEqual(await refused(400, { code: "invalid_request", message: "A blank was never filled in: {first}." }), [
    "refused",
    "the messaging service refused this: A blank was never filled in: {first}."
  ]);
  assert.deepEqual(await refused(400, { code: "invalid_request", message: "Unknown field.", param: "text" }), [
    "refused",
    "the messaging service refused this request: its field text is missing or wrong"
  ]);
  assert.deepEqual(await refused(409, { code: "recipient_opted_out", message: "listed" }), [
    "refused",
    "they asked not to be contacted"
  ]);
  assert.deepEqual(await refused(429, { code: "send_backlog_full", message: "full" }), [
    "rate-limited",
    "too many messages already wait on this LinkedIn account: try again once some have gone"
  ]);
  assert.deepEqual(await refused(404, { code: "not_found", message: "gone" }), [
    "not-found",
    "the messaging service does not have this any more"
  ]);
  const failed = over({
    ...account,
    "POST /messages": [202, { id: "msg_1", status: "failed", error: { code: "recipient_not_connected" } }]
  });
  await assert.rejects(failed.reply(ask), {
    message: "Not sent: they are not a connection of your LinkedIn account"
  });
});
