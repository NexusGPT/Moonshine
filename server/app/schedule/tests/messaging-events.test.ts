/* The messaging events job (messaging-events.ts) on an in-memory stand-in of its tables and an invented connector: no
   database, no outside service. Invented data only.
   Run: node --test server/app/schedule/tests/messaging-events.test.ts */

import { test } from "node:test";
import assert from "node:assert/strict";
import { runMessagingEvents, CURSOR_KEY, READ_TRIES, UNREAD } from "../messaging-events.ts";
import { fakeDatabase } from "../../db/fake-database.ts";
import type { Rows } from "../../db/database.ts";
import prism from "../../../../connectors/messaging/prism/index.ts";

const NOW = new Date("2026-12-19T12:00:00Z");
const ADDRESS = "https://www.linkedin.com/in/ines-vandaal-invented";

export type Event = import("../../../connectors/contracts/messaging.ts").Event;
/** app_state, connection, connection_event, person, message and thread, in memory: only the statements the job's use cases make. */
type Person = {
  id: string;
  profileUrl: string;
  firstName?: unknown;
  lastName?: unknown;
  headline?: unknown;
  sample?: unknown;
};
function tables() {
  const people: Person[] = [
    { id: "person-ines", profileUrl: "https://www.linkedin.com/in/Ines-Vandaal-Invented/" },
    { id: "person-twin-a", profileUrl: "linkedin.com/in/same-handle-invented" },
    { id: "person-twin-b", profileUrl: "https://linkedin.com/in/same-handle-invented" }
  ];
  const events: { connection: unknown; kind: unknown; reason: unknown }[] = [];
  const t = {
    state: new Map(),
    events,
    messages: new Map(),
    threads: new Map(),
    published: [],
    connections: [
      { id: "conn-lena", memberId: "member-lena", product: "LinkedIn", messagingAccountId: "acc_1", state: "connected" }
    ],
    people
  };
  const handle = u => /linkedin\.com\/in\/([^/?#]+)/.exec(String(u).toLowerCase())?.[1];
  async function answer(sql: string, p: unknown[]): Promise<{ rows?: object[]; rowCount?: number }> {
    const s = sql.trimStart();
    if (s.startsWith("create table if not exists app_state")) return { rows: [] };
    if (s.startsWith("select value, updated_at"))
      return { rows: t.state.has(p[0]) ? [{ value: t.state.get(p[0]), at: "x" }] : [] };
    if (s.startsWith("insert into app_state") || s.startsWith("update app_state")) {
      t.state.set(p[0], JSON.parse(String(p[1])));
      return { rowCount: 1 };
    }
    if (s.startsWith("select id, member_id from connection"))
      return {
        rows: t.connections.filter(c => c.messagingAccountId === p[0]).map(({ id, memberId }) => ({ id, memberId }))
      };
    if (s.startsWith("select id from person"))
      return { rows: t.people.filter(x => handle(x.profileUrl) === p[0]).map(({ id }) => ({ id })) };
    if (s.startsWith("select 1 from person where id"))
      return { rows: t.people.filter(x => x.id === p[0]).map(() => ({ one: 1 })) };
    if (s.startsWith("insert into person")) {
      if (!t.people.some(x => x.id === p[0]))
        t.people.push({
          id: String(p[0]),
          firstName: p[1],
          lastName: p[2],
          headline: p[3],
          profileUrl: String(p[5]),
          sample: p[11]
        });
      return { rowCount: 1 };
    }
    if (s.startsWith("select member_id from connection"))
      return { rows: t.connections.filter(c => c.id === p[0]).map(({ memberId }) => ({ memberId })) };
    if (s.startsWith("insert into message")) {
      if (t.messages.has(p[0])) return { rows: [] };
      t.messages.set(p[0], {
        thread: p[2],
        text: p[3],
        at: p[4],
        ...(s.includes("'out'") ? { out: true, service: p[5] } : {})
      });
      return { rows: [{ id: p[0] }] };
    }
    if (s.startsWith("select m.id from message m"))
      return { rows: [...t.messages].filter(([, m]) => m.out && m.service === p[1]).map(([id]) => ({ id })) };
    if (s.startsWith("insert into thread")) {
      const prev = t.threads.get(p[0]);
      t.threads.set(p[0], {
        person: p[2],
        owner: p[5],
        status: !prev || ["waiting", "closed"].includes(prev.status) ? "open" : prev.status
      });
      return { rowCount: 1 };
    }
    if (s.startsWith("insert into source")) return { rowCount: 1 };
    if (s.startsWith("with prev as")) {
      const th = t.threads.get(p[0]);
      const before = th.status;
      th.status = p[2];
      return { rows: [{ status: before, done: 1 }] };
    }
    if (s.startsWith("select * from connection where provider_account_id"))
      return { rows: t.connections.filter(c => c.messagingAccountId === p[0]).map(c => ({ ...c })) };
    if (s.startsWith("update connection set state")) {
      const row = t.connections.find(c => c.id === p[0]);
      assert.ok(row);
      Object.assign(row, { state: p[1] });
      return { rowCount: 1 };
    }
    if (s.startsWith("insert into connection_event")) {
      t.events.push({ connection: p[1], kind: p[2], reason: p[3] });
      return { rowCount: 1 };
    }
    throw new Error(`a statement the stand-in does not know: ${s.slice(0, 60)}`);
  }
  /* answers as plain JSON, as a real client gives them */
  const query = async <R>(text: string, params: unknown[] = []): Promise<Rows<R>> =>
    JSON.parse(JSON.stringify(await answer(text, params)));
  return { ...t, configured: true, query, transaction: fn => fn({ query }), close: async () => {}, t };
}

const said = (id, text, extra = {}): Extract<Event, { type: "reply" }> => ({
  id,
  at: "2026-12-18T10:00:00.000Z",
  type: "reply",
  accountId: "acc_1",
  threadId: "thr_1",
  messageId: `tmg_${id}`,
  from: { name: "Ines Vandaal", profileUrl: ADDRESS },
  text,
  optOut: false,
  ...extra
});
/** A connector whose events() answers the pages given, by the `after` asked. */
const connector = (pages: { [after: string]: { events: Event[]; after: string | null; more: boolean } }) => {
  const asked: (string | null)[] = [];
  const later: {
    removePerson?: (input: { campaignId: string; personId: string }) => Promise<{ id: string; status: string }>;
  } = {};
  return {
    ...later,
    asked,
    events: async input => {
      asked.push(input.after ?? null);
      return pages[input.after ?? ""] ?? { events: [], after: input.after ?? null, more: false };
    }
  };
};

test("a messaging connector with no events: nothing to do, no statement", async () => {
  const out = await runMessagingEvents({
    db: fakeDatabase(() => {
      throw new Error("asked");
    }),
    messaging: { send: async () => ({ id: "m-1", state: "dry-run" }) },
    now: NOW
  });
  assert.deepEqual(out, { ok: true, note: "the messaging connector has no events to read" });
});

test("replies land in the Inbox of the account's member, matched by the LinkedIn handle; anyone else is left out, never guessed", async () => {
  const db = tables(),
    published: string[][] = [];
  const c = connector({
    "": {
      events: [
        said("evt_1", "Invented: yes, tell me more."),
        said("evt_2", "Invented: from someone unknown.", {
          from: { name: "Someone", profileUrl: "https://www.linkedin.com/in/nobody-invented" }
        }),
        said("evt_3", "Invented: from one of two people with one handle.", {
          from: { name: "Twin", profileUrl: "same-handle-invented" }
        }),
        said("evt_4", "Invented: to an account of no member.", { accountId: "acc_other" })
      ],
      after: "evt_4",
      more: false
    }
  });
  const out = await runMessagingEvents({
    db,
    messaging: c,
    publish: (to, ev) => published.push([to, ev.event]),
    now: NOW
  });
  assert.equal(
    out.note,
    "1 replies in the Inbox (0 asked not to be contacted), 0 accounts changed, 0 people of campaigns moved; left as they are: 3 replies of no one known, 0 other events"
  );
  assert.deepEqual(
    [...db.messages.values()].map(m => m.text),
    ["Invented: yes, tell me more."]
  );
  assert.deepEqual([...db.threads.values()], [{ person: "person-ines", owner: "member-lena", status: "open" }]);
  assert.deepEqual(published, [["member-lena", "message.received"]]);
  const left = (id, why) => ({
    id,
    at: "2026-12-18T10:00:00.000Z",
    threadId: "thr_1",
    accountId: id === "evt_4" ? "acc_other" : "acc_1",
    why
  });
  assert.deepEqual(
    db.state.get(CURSOR_KEY),
    {
      after: "evt_4",
      at: NOW.toISOString(),
      left: [
        left("evt_2", "no one known has its LinkedIn handle"),
        left("evt_3", "two people have its LinkedIn handle"),
        left("evt_4", "no connection of this app has its account")
      ]
    },
    "each reply left out is kept with why, never passed over silently"
  );
});

test("a reply from someone only the sequences know (a person added on the People screen, or a run record that joined a campaign) lands in the Inbox as that person; two of them at one handle are left, never guessed", async () => {
  const db = tables(),
    at = h => `https://www.linkedin.com/in/${h}`;
  db.state.set("data", {
    v: 1,
    d: {
      people: [
        {
          id: "roster-7",
          firstName: "Forged",
          lastName: "Byapage",
          headline: "A forged headline",
          sample: true,
          linkedin: at("hanne-doclin-invented")
        }
      ]
    }
  });
  db.state.set("ui.people", {
    v: 1,
    d: {
      added: [
        { id: "app-1", name: "Odile Handvast", linkedin: at("odile-handvast-invented") },
        { id: "app-2", name: "Twin One", linkedin: at("twin-docs-invented") }
      ]
    }
  });
  db.state.set("x.sequences", {
    v: 1,
    d: {
      list: [],
      enrolled: {},
      runs: {
        s1: {
          "@campaign": { campaign: "cmp_1" },
          "roster-9": { steps: {}, to: at("joined-only-invented") },
          "roster-10": { steps: {}, to: at("twin-docs-invented") }
        }
      }
    }
  });
  const from = (h, name = "Invented Sender") => ({ from: { name, profileUrl: at(h) } });
  const c = connector({
    "": {
      events: [
        said("evt_1", "Invented: yes.", from("hanne-doclin-invented", "Hanne Doclin")),
        said("evt_2", "Invented: hello.", { from: { name: null, profileUrl: at("odile-handvast-invented") } }),
        said("evt_3", "Invented: from a run record.", from("joined-only-invented", "Jorn Joined")),
        said("evt_4", "Invented: one of two.", from("twin-docs-invented"))
      ],
      after: "evt_4",
      more: false
    }
  });
  const out = await runMessagingEvents({ db, messaging: c, publish: () => {}, now: NOW });
  assert.match(out.note, /^3 replies in the Inbox .* left as they are: 1 replies of no one known/);
  assert.deepEqual(
    [...db.threads.values()].map(x => x.person),
    ["roster-7", "app-1", "roster-9"]
  );
  assert.deepEqual(
    db.people
      .filter(x => ["roster-7", "app-1", "roster-9"].includes(x.id))
      .map(x => [x.id, x.firstName, x.lastName, x.headline, x.sample, x.profileUrl]),
    [
      ["roster-7", "Hanne", "Doclin", null, false, at("hanne-doclin-invented")],
      ["app-1", "", "", null, false, at("odile-handvast-invented")],
      ["roster-9", "Jorn", "Joined", null, false, at("joined-only-invented")]
    ],
    "each written as a person, so the next reply finds them as before: the service's name for the sender, never a field a page wrote, never sample"
  );
  assert.deepEqual(
    db.state.get(CURSOR_KEY).left.map(x => [x.id, x.why]),
    [["evt_4", "two people have its LinkedIn handle"]]
  );
  const again = tables();
  again.state.set("data", {
    v: 1,
    d: { people: [{ id: "person-ines", name: "Someone Else", linkedin: at("someone-else-invented") }] }
  });
  await runMessagingEvents({
    db: again,
    messaging: connector({
      "": { events: [said("evt_5", "Invented.", from("someone-else-invented"))], after: "evt_5", more: false }
    }),
    publish: () => {},
    now: NOW
  });
  assert.equal(again.messages.size, 0, "an id a person row of another handle holds is never written over");
  assert.deepEqual(
    again.state.get(CURSOR_KEY).left.map(x => x.why),
    ["a person of another LinkedIn handle has the id of the person at it"]
  );
});

test("the cursor: each page goes on from the last, it is kept, and the next tick reads on from it; an event read twice writes nothing twice", async () => {
  const db = tables();
  const c = connector({
    "": { events: [said("evt_1", "Invented: first.")], after: "evt_1", more: true },
    evt_1: {
      events: [said("evt_2", "Invented: please do not write to me again.", { optOut: true })],
      after: "evt_2",
      more: false
    }
  });
  const first = await runMessagingEvents({ db, messaging: c, publish: () => {}, now: NOW });
  assert.deepEqual(c.asked, [null, "evt_1"]);
  assert.match(first.note, /^2 replies in the Inbox \(1 asked not to be contacted\)/);
  assert.equal([...db.threads.values()][0].status, "refused", "the person's no is the thread's");
  await runMessagingEvents({ db, messaging: c, publish: () => {}, now: NOW });
  assert.deepEqual(c.asked, [null, "evt_1", "evt_2"], "the next tick starts after the last event read");
  db.state.delete(CURSOR_KEY);
  const again = await runMessagingEvents({ db, messaging: c, publish: () => {}, now: NOW });
  assert.match(again.note, /^0 replies in the Inbox/);
  assert.equal(db.messages.size, 2);
});

test("an account's state: the connection takes it once, with one event; anything else is counted and left", async () => {
  const db = tables();
  const stopped: Extract<Event, { type: "account" }> = {
    id: "evt_5",
    at: "2026-12-18T11:00:00.000Z",
    type: "account",
    accountId: "acc_1",
    state: "stopped",
    reason: "the account was signed out: its member signs in again"
  };
  const c = connector({
    "": {
      events: [
        stopped,
        { ...stopped, id: "evt_6" },
        { id: "evt_7", at: "2026-12-18T11:01:00.000Z", type: "other", name: "campaign.person_updated" }
      ],
      after: "evt_7",
      more: false
    }
  });
  const out = await runMessagingEvents({ db, messaging: c, publish: () => {}, now: NOW });
  assert.match(
    out.note,
    /1 accounts changed, 0 people of campaigns moved; left as they are: 0 replies of no one known, 1 other events$/
  );
  assert.equal(db.connections[0].state, "stopped");
  assert.deepEqual(db.events, [{ connection: "conn-lena", kind: "stopped", reason: stopped.reason }]);
});

test("a person of a sequence's campaign who moved: the steps that went are done on their run record, a reply stops them; read twice, the same", async () => {
  const db = tables();
  const seqs = {
    v: 1,
    d: {
      list: [
        {
          id: "s1",
          name: "Planners",
          state: "active",
          sent: 0,
          steps: [
            { ch: "inv", d: 0, b: "" },
            { ch: "msg", d: 3, b: "Hello." },
            { ch: "msg", d: 7, b: "Again." }
          ]
        }
      ],
      enrolled: { s1: ["roster-1", "roster-2"] },
      runs: {
        s1: {
          "@campaign": { campaign: "cmp_1", status: "active" },
          "roster-1": { steps: {}, enrolment: "enr_1", held: "real sending is off" },
          "roster-2": { steps: {}, enrolment: "enr_2" }
        }
      }
    }
  };
  db.state.set("x.sequences", seqs);
  const move = (
    id,
    personId,
    done,
    state,
    reason: string | null = null,
    campaignId = "cmp_1"
  ): Extract<Event, { type: "campaign-person" }> => ({
    id,
    at: "2026-12-18T09:30:00.000Z",
    type: "campaign-person",
    campaignId,
    personId,
    done,
    state,
    reason
  });
  const c = connector({
    "": {
      events: [
        move("evt_1", "enr_1", 2, "going"),
        move("evt_2", "enr_2", 1, "replied"),
        move("evt_3", "enr_9", 1, "going"),
        move("evt_4", "enr_1", 1, "going", null, "cmp_other")
      ],
      after: "evt_4",
      more: false
    }
  });
  const out = await runMessagingEvents({ db, messaging: c, publish: () => {}, now: NOW });
  assert.match(out.note, /2 people of campaigns moved; left as they are: 0 replies of no one known, 2 other events$/);
  const runs = db.state.get("x.sequences").d.runs.s1;
  assert.deepEqual(runs["roster-1"].steps, {
    0: { ch: "inv", at: "10:30", on: "2026-12-18T09:30:00.000Z", by: "campaign", dry: false },
    1: { ch: "msg", at: "10:30", on: "2026-12-18T09:30:00.000Z", by: "campaign", dry: false }
  });
  assert.equal(runs["roster-1"].held, undefined, "nothing waits any more");
  assert.deepEqual([runs["roster-2"].stopped, Object.keys(runs["roster-2"].steps)], ["replied", ["0"]]);
  assert.equal(db.state.get("x.sequences").d.list[0].sent, 3);
  db.state.delete(CURSOR_KEY);
  await runMessagingEvents({ db, messaging: c, publish: () => {}, now: NOW });
  assert.deepEqual(db.state.get("x.sequences").d.runs.s1, runs, "read twice, the same records");
  const ended = tables();
  ended.state.set("x.sequences", seqs);
  await runMessagingEvents({
    db: ended,
    messaging: connector({
      "": {
        events: [move("evt_5", "enr_2", 0, "ended", "the invitation was not accepted")],
        after: "evt_5",
        more: false
      }
    }),
    publish: () => {},
    now: NOW
  });
  assert.equal(ended.state.get("x.sequences").d.runs.s1["roster-2"].stopped, "the invitation was not accepted");
});

test("a reply not read yet is never passed over: the cursor stays before it, and after READ_TRIES tries it lands in the Inbox to be read", async () => {
  const db = tables();
  const unread: Extract<Event, { type: "reply-unread" }> = {
    id: "evt_1",
    at: "2026-12-18T10:00:00.000Z",
    type: "reply-unread",
    accountId: "acc_1",
    threadId: "thr_1",
    messageId: "tmg_unread",
    from: { name: "Ines Vandaal", profileUrl: ADDRESS }
  };
  const c = connector({
    "": { events: [unread, said("evt_2", "Invented: a later reply.")], after: "evt_2", more: false }
  });
  for (let k = 1; k < READ_TRIES; k++) {
    const out = await runMessagingEvents({ db, messaging: c, publish: () => {}, now: NOW });
    assert.match(out.note, /a reply not read yet/);
    assert.equal(db.messages.size, 0, "nothing after it is read either: the cursor stays before it");
    assert.equal(db.state.get(CURSOR_KEY).after, null);
  }
  await runMessagingEvents({ db, messaging: c, publish: () => {}, now: NOW });
  assert.deepEqual(
    [...db.messages.values()].map(m => m.text),
    [UNREAD, "Invented: a later reply."]
  );
  assert.equal(db.state.get(CURSOR_KEY).after, "evt_2");
});

test("an opt-out beyond the first page of its thread is found and recorded as the person's no", async () => {
  const db = tables(),
    real = globalThis.fetch;
  const msgs = cursor => ({
    data: cursor
      ? [
          {
            id: null,
            message_id: "tmg_no",
            direction: "inbound",
            text: "Invented: never write to me again.",
            sent_at: "2026-12-18T09:00:00.000Z",
            intent: "do_not_contact",
            attachments: []
          }
        ]
      : [
          {
            id: null,
            message_id: "tmg_late",
            direction: "inbound",
            text: "Invented: later.",
            sent_at: "2026-12-18T10:00:00.000Z",
            intent: null,
            attachments: []
          }
        ],
    next_cursor: cursor ? null : "p2"
  });
  globalThis.fetch = async url => {
    const u = new URL(url),
      path = u.pathname.replace("/api/v1", "");
    const body =
      path === "/events"
        ? {
            data: [
              {
                id: "evt_1",
                type: "message.received",
                created_at: "2026-12-18T10:01:00.000Z",
                data: { account_id: "acc_1", thread_id: "thr_1", message_id: "tmg_no" }
              }
            ],
            has_more: false
          }
        : path === "/threads/thr_1"
          ? {
              id: "thr_1",
              account_id: "acc_1",
              participant: { name: "Ines Vandaal", profile_url: null, member_id: null, person: ADDRESS },
              last_message: {
                message_id: "tmg_late",
                at: "2026-12-18T10:00:00.000Z",
                from: "them",
                text: "Invented: later.",
                intent: null,
                attachments: []
              },
              updated_at: "2026-12-18T10:00:00.000Z"
            }
          : path === "/threads/thr_1/messages"
            ? msgs(u.searchParams.get("cursor"))
            : null;
    return new Response(JSON.stringify(body ?? { error: { code: "not_found", message: "no route" } }), {
      status: body ? 200 : 404,
      headers: { "content-type": "application/json" }
    });
  };
  try {
    const key = ["invented", "prism", "events", "k3y", "0042"].join("-");
    const c = prism({
      settings: {},
      env: {
        APP_PRISM_API_KEY: key,
        APP_PRISM_BASE: "http://127.0.0.1:9/api/v1",
        APP_PRISM_KEY_FILE: "/nonexistent/invented"
      }
    });
    const out = await runMessagingEvents({ db, messaging: c, publish: () => {}, now: NOW });
    assert.match(out.note, /^1 replies in the Inbox \(1 asked not to be contacted\)/);
    assert.equal([...db.threads.values()][0].status, "refused");
  } finally {
    globalThis.fetch = real;
  }
});

test("an opt-out from someone of a found list, not in the person table, stops their run as said no in every sequence and takes them out of its campaign", async () => {
  const db = tables();
  const there = "https://www.linkedin.com/in/found-only-invented";
  db.state.set("x.sequences", {
    v: 1,
    d: {
      list: [{ id: "s1", name: "Planners", state: "active", steps: [{ ch: "msg", d: 0, b: "Hello." }] }],
      enrolled: { s1: ["found-1", "found-2"] },
      runs: {
        s1: {
          "@campaign": { campaign: "cmp_1", status: "active" },
          "found-1": { steps: {}, enrolment: "enr_5", to: there },
          "found-2": { steps: {}, enrolment: null, to: there }
        }
      }
    }
  });
  const removed: unknown[] = [],
    c = connector({
      "": {
        events: [
          said("evt_1", "Invented: do not write again.", {
            optOut: true,
            from: { name: "Found Person", profileUrl: there }
          })
        ],
        after: "evt_1",
        more: false
      }
    });
  c.removePerson = async input => {
    removed.push(input);
    return { id: input.personId, status: "stopped" };
  };
  const out = await runMessagingEvents({ db, messaging: c, publish: () => {}, now: NOW });
  assert.match(out.note, /1 replies of no one known/, "not in the person table: no Inbox thread");
  const runs = db.state.get("x.sequences").d.runs.s1;
  assert.deepEqual(removed, [{ campaignId: "cmp_1", personId: "enr_5" }]);
  assert.equal(runs["found-1"].stopped, "said no");
  assert.equal(
    runs["found-2"].stopped,
    "said no",
    "no id known: the sequences job takes them out, reading the campaign's list"
  );
});

test("a run record's address and the documents must agree on who an id is: an id that joined as one person and is another now leaves the reply out, with why", async () => {
  const db = tables(),
    at = h => `https://www.linkedin.com/in/${h}`;
  db.state.set("ui.people", {
    v: 1,
    d: {
      added: [
        { id: "app-1", name: "Bram Nowadays", linkedin: at("bram-nowadays-invented") },
        { id: "app-2", name: "Cora Same", linkedin: at("cora-same-invented") }
      ]
    }
  });
  db.state.set("x.sequences", {
    v: 1,
    d: {
      list: [],
      enrolled: {},
      runs: {
        s1: {
          "app-1": { steps: {}, to: at("alba-joined-invented") },
          "app-2": { steps: {}, to: at("cora-same-invented") }
        }
      }
    }
  });
  const c = connector({
    "": {
      events: [
        said("evt_1", "Invented: from the one who joined.", {
          from: { name: "Alba Joined", profileUrl: at("alba-joined-invented") }
        }),
        said("evt_2", "Invented: from one id the documents and a record agree on.", {
          from: { name: "Cora Same", profileUrl: at("cora-same-invented") }
        })
      ],
      after: "evt_2",
      more: false
    }
  });
  const out = await runMessagingEvents({ db, messaging: c, publish: () => {}, now: NOW });
  assert.match(out.note, /^1 replies in the Inbox .* 1 replies of no one known/);
  assert.deepEqual(
    [...db.threads.values()].map(x => x.person),
    ["app-2"],
    "the same id from the documents and a record is one person"
  );
  assert.ok(!db.people.some(x => x.id === "app-1"), "no person row under the id of someone else");
  assert.deepEqual(
    db.state.get(CURSOR_KEY).left.map(x => [x.id, x.why]),
    [["evt_1", "the person who joined a campaign at its LinkedIn handle has another handle in the documents now"]]
  );
});

test("a reply keeps the service's thread with its conversation, so the Inbox can answer into that thread from the same account", async () => {
  const db = tables();
  const c = connector({
    "": { events: [said("evt_1", "Invented: happy to talk.", { threadId: "thr_svc_7" })], after: "evt_1", more: false }
  });
  await runMessagingEvents({ db, messaging: c, publish: () => {}, now: NOW });
  const [id] = [...db.threads.keys()];
  assert.deepEqual(db.state.get(`@server/messaging-thread.${id}`), { threadId: "thr_svc_7", accountId: "acc_1" });
});

test("what a reply means is kept with its conversation; the next reply's own reading replaces it, none included", async () => {
  const db = tables();
  const read = async (id: string, more: object) => {
    const c = connector({
      "": { events: [said(id, `Invented ${id}.`, { threadId: "thr_svc_7", ...more })], after: id, more: false }
    });
    db.state.delete(CURSOR_KEY);
    await runMessagingEvents({ db, messaging: c, publish: () => {}, now: NOW });
    const [thread] = [...db.threads.keys()];
    return db.state.get(`@server/messaging-thread.${thread}`)?.meaning ?? null;
  };
  assert.equal(await read("evt_1", { meaning: "later" }), "later");
  assert.equal(await read("evt_2", {}), null);
});

test("the campaign's own messages before a reply join its conversation, once each, as sent by the member", async () => {
  const db = tables(),
    sent = [{ id: "msg_1", at: "2026-12-17T10:00:00.000Z", text: "Invented step." }];
  const c = connector({
    "": { events: [said("evt_1", "Invented: yes.", { sent })], after: "evt_1", more: true },
    evt_1: { events: [said("evt_2", "Invented: when?", { sent })], after: "evt_2", more: false }
  });
  await runMessagingEvents({ db, messaging: c, now: NOW });
  const ours = [...db.messages.values()].filter(m => m.out);
  assert.deepEqual(
    ours.map(({ text, at, service }) => [text, at, service]),
    [["Invented step.", "2026-12-17T10:00:00.000Z", "msg_1"]]
  );
  assert.equal(new Set([...db.messages.values()].map(m => m.thread)).size, 1, "one conversation");
});

test("a message of the Inbox that failed later is kept as failed; a campaign's step no conversation holds is another event", async () => {
  const db = tables(),
    failed = (id: string, messageId: string): Event => ({
      id,
      at: "2026-12-18T11:00:00.000Z",
      type: "send",
      accountId: "acc_1",
      messageId,
      state: "failed",
      reason: "they are not a connection"
    });
  const sent = [{ id: "msg_1", at: "2026-12-17T10:00:00.000Z", text: "Invented answer." }];
  const events = [said("evt_1", "Invented: yes.", { sent }), failed("evt_2", "msg_1"), failed("evt_3", "msg_step")];
  const out = await runMessagingEvents({
    db,
    messaging: connector({ "": { events, after: "evt_3", more: false } }),
    now: NOW
  });
  assert.match(out.note, /, 1 other events/);
  assert.deepEqual(
    [...db.state].filter(([k]) => k.startsWith("@server/message-state.")).map(([, v]) => v),
    [{ state: "failed", reason: "they are not a connection" }]
  );
});
