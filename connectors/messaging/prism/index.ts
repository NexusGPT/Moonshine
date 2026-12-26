/* The messaging connector "prism" (kind "messaging"): the team's LinkedIn accounts, each signed in by its own member on the
   service's own sign-in page, and the messages, invitations and replies sent and read through its API. LinkedIn only.
   Contract: server/connectors/contracts/messaging.ts (guide docs/connectors/messaging.md).

   create({ settings, env, db, key }) answers the connector:
     send({ channel, to, text, account }) -> { id, state: "dry-run" } and no request unless real sending is on
                                     (server/connectors/live-sends.ts), as the other messaging connectors read it. Live: channel "network" (or
                                     "linkedin", in any case) is a message (POST /messages) to `to`, a connection of the account;
                                     "invitation" is an invitation with no note (POST /invitations): its text is not sent. Any
                                     other channel is refused. `to` is a LinkedIn profile address: a bare word or an id of this
                                     app is refused, so no look-alike handle reaches someone else. `account` is the sending member's
                                     own account (their connection's provider account), read first (GET /accounts/{id}): not
                                     named is invalid, gone or not active is not-connected, and nothing is sent. The team's
                                     other accounts are never used in its place. Queued, sending, sent and held (the service
                                     sends it once its cause clears) answer "sent"; failed, cancelled and expired are refused.
     listThreads({ since? })       -> the threads, newest first (GET /threads, one page of PAGE); with no key none, and no request.
     channels()                    -> the network by its name, an invitation
     signInLink({ member, accountId? })  -> { id, url, expiresAt }: POST /accounts/connect-links, named with the member;
                                     accountId signs that account in again. No address of this app is called back.
     readSignInLink({ id })        -> { state, accountId }: GET /accounts/connect-links/{id}
     live()                        -> { live }: true only while real sending (server/connectors/live-sends.ts) is on (no request).
     reply({ account, threadId, text, key }) -> { id, state }: one message into a thread of the member's own account
                                     (POST /messages with thread_id), key as its Idempotency-Key; gated and checked as send() is.
     optOut({ person })            -> { id, list }: the person on the team's own do-not-contact list at the service (POST /opt-outs):
                                     the list of this key's team only (list: the fingerprint of the key this send used, as listOf()
                                     names it); an entry already there answers as it is. It sends nothing, so it
                                     goes with real sending off. Nothing here takes anyone off the list.
     listOf()                      -> { id }: the list optOut() writes to now: the first 12 hex characters of the key's sha256, never
                                     the key; no request. Another key (test to live, another team) is another list.
     connectedWith() and repliedSince() are not offered: the service runs a campaign's acceptance waits and its reply
                                     stop itself, and the core asks neither when it sends a sequence as a campaign.
     events({ after? })            -> { events, after, more }: one page of GET /events after the event id `after`, oldest first
                                     (a cursor the service no longer keeps: from the oldest event it keeps).
                                     A reply is read from its thread (GET /threads/{id}) and the thread's messages, which also give
                                     what the service sent into it before (sent); an account event
                                     reads the account's status now (GET /accounts/{id}), with the sign-in link it came
                                     through as linkId (its connect_link_id); a person of a campaign moved reads
                                     them (GET /campaigns/{id}/people/{id}): the steps done (the step they are on, and it too
                                     once its send went) and where they stand; a message that waits, failed or expired reads
                                     it (GET /messages/{id}) for where it stands now and why; any other event is { type: "other" }.
     ensureClient, ensureRole, startCampaign, addPeople, setCampaignStatus, removePerson: one request each (POST /clients,
                                     POST /roles, POST /campaigns, POST /campaigns/{id}/people, PATCH /campaigns/{id}, DELETE
                                     /campaigns/{id}/people/{id}). A role or a campaign goes with the caller's key as its
                                     Idempotency-Key, so the same key and values answer the same one (the service answers a
                                     client by name); a campaign keeps the caller's metadata. addPeople asked again reads back
                                     the people it took before, with their ids (GET /campaigns/{id}/people). findCampaigns
                                     finds the campaigns that keep given metadata (GET /campaigns), so one made by an ask whose
                                     answer was lost can be found and stopped. readCampaign reads a campaign's status now
                                     (GET /campaigns/{id}); listPeople lists every person of a campaign, every page, where
                                     each stands (GET /campaigns/{id}/people), or throws unavailable rather than answer part.
     setCampaignSchedule({ campaignId, schedule }) -> the days and hours a campaign sends in from now on (PATCH /campaigns/{id}).
     setDailyLimits({ accountId, invitations, messages }) -> the account's daily limits in force (GET, then PATCH /accounts/{id}
                                     only where they differ).
                                     A campaign's accountId is read first, as a send's account: gone or not active starts nothing.
                                     Starting, filling and resuming a campaign send, so they obey the live switch as send() does:
                                     off, they ask nothing and answer a dry run. A pause, a stop and a removal always go. Only a
                                     LinkedIn profile address joins a campaign; another is skipped here, never asked.
     connect.test({ key? })        -> { state: "connected" } when the key opens the account list (GET /accounts): the key alone
                                     is judged, so it is kept before any member has signed in.
     connect.needsKey()            -> true only while none of the keys below is there (no request), so the card does not wait
                                     for a key the server's setting already gives.

   The key: one typed on this connector's card (the registry's `key`), else the one typed on the people search "prism", else
   the server's setting the people search reads (connectors/_lib/prism-client/config.ts settingKey): one key serves both.
   Every request goes through the call both connectors share (connectors/_lib/prism-client/call.ts: the key in the
   Authorization header only, no redirect, a brief outage sent once more with the same Idempotency-Key), its sentences
   naming the messaging service. Loaded without settings (the kind's contract
   tests) it has no key and calls nothing. Errors: ConnectorError with the words of server/connectors/errors.ts. */

import { LINKEDIN_LOGO } from "../../_lib/logos.ts";
import { createHash, randomUUID } from "node:crypto";
import { ConnectorError, codeOf } from "../../../server/connectors/errors.ts";
import { liveSends } from "../../../server/connectors/live-sends.ts";
import { BASE, BASE_VAR, KEY_VAR, LOGO, REASONS, settingKey } from "../../_lib/prism-client/config.ts";
import { asText } from "../../_lib/outside.ts";
import { prismCall } from "../../_lib/prism-client/call.ts";
import {
  Account,
  Added,
  AddedRow,
  Campaign,
  CampaignPerson,
  Link,
  Made,
  Message,
  Page,
  ServiceEvent,
  SkippedRow,
  Started,
  Thread,
  wordsOf
} from "./lib/answers.ts";
import { WHY } from "./lib/why.ts";

export type MessagingConnector = import("../../../server/connectors/contracts/messaging.ts").MessagingConnector;
export type Event = import("../../../server/connectors/contracts/messaging.ts").Event;
export type EventDataRead = import("./lib/answers.ts").EventDataRead;

/** Items asked a page (the service's most), and the pages read of one list to find one item. */
export const PAGE = 100;
export const READ_PAGES = 20;
/* the most a LinkedIn account sends a day at the service (its account answer's daily_limit and message_daily_limit) */
const MOST = { invitations: 29, messages: 100 };
/* [id, label] pairs, the dry-run connector's ids: scripts/check-policies.ts (service-names) reads each `label: "..."` of an
   index.mjs as a service's name. The page calls the network by its label, and draws a phrase as its neutral words */
export const CHANNELS = Object.freeze(
  [
    ["network", "LinkedIn"],
    ["invitation", "an invitation"]
  ].map(([id, label]) => Object.freeze({ id, label, ...(id === "network" && { logo: LINKEDIN_LOGO }) }))
);
const ROUTE_OF: Record<string, string | undefined> = {
  network: "/messages",
  linkedin: "/messages",
  invitation: "/invitations"
};
const ACCEPTED: Set<unknown> = new Set(["queued", "sending", "sent", "held"]);
const PROFILE = /^(https?:\/\/)?([a-z0-9-]+\.)?linkedin\.com\/in\/[^/?#\s]+\/?([?#]\S*)?$/i;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
/** The events of a message this app sent, once it was taken. */
const SEND_EVENTS = new Set(["message.sent", "message.held", "message.failed", "message.expired"]);
const ACCOUNT_EVENTS = new Set(["account.connected", "account.status_changed", "account.disconnected"]);
/** The service's account status -> the core's connection state, and why. */
const STATE_OF: Record<string, [Extract<Event, { type: "account" }>["state"], string | null] | undefined> = {
  active: ["connected", null],
  needs_reconnect: ["stopped", "the account was signed out: its member signs in again"],
  paused: ["out of date", "the account is paused at the messaging service"],
  disconnected: ["not connected", "the account was removed at the messaging service"]
};
/** The service's reading of a reply -> the contract's word; a question, a thank-you or a word it adds later says nothing here. */
const MEANING_OF = new Map<string | null | undefined, NonNullable<Extract<Event, { type: "reply" }>["meaning"]>>([
  ["interested", "interested"],
  ["open_later", "later"],
  ["blocked_by_constraint", "constraint"],
  ["referral", "referral"],
  ["already_in_process", "elsewhere"],
  ["wrong_person", "wrong-person"],
  ["declined", "declined"],
  ["do_not_contact", "opt-out"],
  ["auto_reply", "automatic"]
]);
const NO_KEY = `no key: type the key on Connections, or set ${KEY_VAR} on the server`;
/**
 * The service's reason a person was not added to a campaign -> the contract's word (docs/connectors/messaging.md addPeople);
 * a reason it adds later goes as it is
 */
const SKIP_OF: Record<string, string | undefined> = {
  recipient_opted_out: "said-no",
  opted_out: "said-no",
  in_another_campaign: "in-another-campaign",
  missing_variables: "missing-values",
  text_refused: "text-refused",
  invalid_person: "not-a-profile",
  already_in_campaign: "already-in"
};
/**
 * A person's status in a campaign -> where they stand for the core: still going, replied, or ended, said no (asked not to be
 * written to) or for another reason, which the service names itself for the last two (standOf)
 */
const PERSON_OF: Record<string, [Extract<Event, { type: "campaign-person" }>["state"], string | null] | undefined> = {
  active: ["going", null],
  finished: ["going", null],
  replied: ["replied", null],
  opted_out: ["ended", "said no"],
  not_accepted: ["ended", "the invitation was not accepted"],
  stopped: ["ended", "taken out of the campaign"],
  failed: ["ended", "the campaign could not reach them"]
};

const standOf = ({ status, reason }: import("./lib/answers.ts").CampaignPersonRead) => {
  const [state, words] = PERSON_OF[status ?? ""] ?? ["going", null],
    named = status === "stopped" || status === "failed" ? reason : null;
  return { state, reason: named ? (WHY.get(named) ?? `${words} (${named} at the messaging service)`) : words };
};

const filled = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
/** The do-not-contact list a key writes to: the first 12 hex characters of its sha256, never the key. */
const listId = (k: string) => createHash("sha256").update(k).digest("hex").slice(0, 12);
/** A send that did not go: real sending is off. */
const dryRun = (): { id: string; state: "dry-run" } => ({ id: `dry-run-${randomUUID()}`, state: "dry-run" });
const enc = encodeURIComponent;
/** The address a reply is matched by: the one this app's first send named, else LinkedIn's own; a bare handle as an address. */
const addressOf = (p: import("./lib/answers.ts").ThreadParticipant | undefined) => {
  const v = [p?.person, p?.profile_url].find(filled) ?? null;
  return v && !/linkedin\.com\//i.test(v) ? `https://www.linkedin.com/in/${v.trim()}` : v;
};

export default function create({
  settings = null,
  env = process.env,
  db = null,
  key = null
}: import("../../../server/connectors/contracts/_shapes.ts").Given = {}) {
  const base = String(env[BASE_VAR] || "").trim() || BASE;
  /* the live switch, read at each call: send(), and a campaign started, filled or resumed (each sends) */
  const live = async () => (await liveSends({ env, db })).on;
  async function keyNow() {
    if (settings == null) return null;
    if (key) return key;
    if (db) {
      const { typedKeyOf } = await import("../../../server/app/usecases/connections/connector-keys.ts");
      const k = await typedKeyOf(db, "people-search", "prism", { env });
      if (k) return k;
    }
    return settingKey(env) || null;
  }
  /* one request; its sentences name the messaging service, and its busy is rate-limited (the messaging contract has no busy) */
  async function call(
    method: string,
    route: string,
    body?: unknown,
    { idem, key: k }: { idem?: string; key?: string } = {}
  ) {
    const use = k || (await keyNow());
    if (!use) throw new ConnectorError("not-connected", NO_KEY);
    try {
      return await prismCall({ base, key: use, method, route, body, idem, who: "the messaging service" });
    } catch (e) {
      if (!(e instanceof ConnectorError) || e.code !== "busy") throw e;
      throw Object.assign(new ConnectorError("rate-limited", e.message), { ...e, code: "rate-limited" });
    }
  }

  /* the sending member's own account, as the caller names it (a send's account, a campaign's accountId): it must be at the
     service and active. Never another account of the team in its place, not even the only one. */
  /** One page of a list, from its start or from the cursor the page before named. */
  const pageOf = async (route: string, cursor: string | null) =>
    Page.parse(
      await call("GET", `${route}?${new URLSearchParams({ limit: String(PAGE), ...(cursor ? { cursor } : {}) })}`)
    );
  /** Every item of a list, page after page; a list longer than READ_PAGES pages throws unavailable, never answers part of it. */
  async function every(route: string) {
    const out: unknown[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < READ_PAGES && (page === 0 || cursor); page++) {
      const r = await pageOf(route, cursor);
      out.push(...(r.data ?? []));
      cursor = filled(r.next_cursor) ? r.next_cursor : null;
    }
    if (cursor) throw new ConnectorError("unavailable", "the list could not be read to its end");
    return out;
  }

  async function ownAccount(id: string | undefined) {
    if (!filled(id))
      throw new ConnectorError("invalid", "nothing was sent: name the member's own account to send from");
    let a;
    try {
      a = Account.parse(await call("GET", `/accounts/${enc(id)}`));
    } catch (e) {
      if (codeOf(e) === "not-found")
        throw new ConnectorError(
          "not-connected",
          "nothing was sent: the member's LinkedIn account is not at the messaging service: they sign in on Connections"
        );
      throw e;
    }
    if (a.id !== id || a.status !== "active")
      throw new ConnectorError(
        "not-connected",
        `nothing was sent: the member's LinkedIn account is not active (${a.status ?? "unknown"}): they sign in again on Connections`
      );
    return id;
  }

  async function accountState(id: string, type: unknown) {
    let status: unknown = "disconnected";
    if (type !== "account.disconnected")
      try {
        status = Account.parse(await call("GET", `/accounts/${enc(id)}`)).status;
      } catch (e) {
        if (codeOf(e) !== "not-found") throw e;
      }
    return STATE_OF[String(status)] ?? ["out of date", "the messaging service names a state this app does not know"];
  }

  /* a received message, read from its thread: the thread's last message when it is the one, else from its messages, newest
     first, page after page (the event carries ids only) up to READ_PAGES pages; the messages read that the service sent
     itself (they have a send's id) go with it, and a reply known already never waits on that read; a thread gone is null (read as other); a
     message not found in them is reply-unread, so the core reads it again later and never takes it for another event */
  async function replyOf(
    head: { id: string; at: string },
    d: EventDataRead & { thread_id: string; message_id: string }
  ): Promise<Event | null> {
    const t = Thread.parse(await call("GET", `/threads/${enc(d.thread_id)}`));
    const last = t.last_message,
      who = {
        accountId: t.account_id ?? d.account_id ?? "",
        threadId: d.thread_id,
        messageId: d.message_id,
        from: { name: filled(t.participant?.name) ? t.participant.name : null, profileUrl: addressOf(t.participant) }
      };
    let m: typeof last | null =
      last?.message_id === d.message_id
        ? { ...last, direction: last.from === "them" ? "inbound" : "outbound", sent_at: last.at }
        : null;
    let cursor: string | null = null;
    const sent: { id: string; at: string; text: string }[] = [];
    for (let page = 0; page < READ_PAGES && (page === 0 || (!m && cursor)); page++) {
      const r = await pageOf(`/threads/${enc(d.thread_id)}/messages`, cursor).catch(err => {
        if (m) return Page.parse({});
        throw err;
      });
      const rows = (r.data ?? []).map(x => Message.parse(x));
      m ??= rows.find(x => x.message_id === d.message_id) ?? null;
      for (const x of rows)
        if (x.direction === "outbound" && filled(x.id) && filled(x.sent_at))
          sent.push({ id: x.id, at: x.sent_at, text: wordsOf(x) });
      cursor = filled(r.next_cursor) ? r.next_cursor : null;
    }
    if (!m) return { ...head, type: "reply-unread", ...who };
    if (m.direction !== "inbound") return null;
    const meaning = MEANING_OF.get(m.intent);
    return {
      ...head,
      at: filled(m.sent_at) ? m.sent_at : head.at,
      type: "reply",
      ...who,
      text: wordsOf(m),
      optOut: m.intent === "do_not_contact",
      ...(meaning ? { meaning } : {}),
      ...(sent.length ? { sent } : {})
    };
  }

  /* where a message this app sent stands now; one gone at the service is null (read as other) */
  async function sendOf(id: string): Promise<Pick<Extract<Event, { type: "send" }>, "state" | "reason"> | null> {
    const got = await call("GET", `/messages/${enc(id)}`).catch(err => {
      if (codeOf(err) === "not-found") return null;
      throw err;
    });
    if (!got) return null;
    const { status, error } = Made.parse(got),
      reason = error?.code ? (WHY.get(error.code) ?? `the messaging service answered ${error.code}`) : null;
    if (error?.code === "send_outcome_unknown") return { state: "unknown", reason };
    if (status === "held") return { state: "waiting", reason };
    if (status === "expired") return { state: "failed", reason: "it waited too long" };
    return status === "failed" || status === "cancelled"
      ? { state: "failed", reason }
      : { state: "sent", reason: null };
  }

  async function eventOf(head: { id: string; at: string }, type: unknown, d: EventDataRead): Promise<Event> {
    if (type === "message.received" && filled(d.thread_id) && filled(d.message_id)) {
      const reply = await replyOf(head, { ...d, thread_id: d.thread_id, message_id: d.message_id }).catch(err => {
        if (codeOf(err) === "not-found") return null;
        throw err;
      });
      if (reply) return reply;
    }
    if (typeof type === "string" && ACCOUNT_EVENTS.has(type) && filled(d.id)) {
      const [state, reason] = await accountState(d.id, type);
      /* signed in through a sign-in link: the link's id, so the core finds the member's row even after a restart */
      return {
        ...head,
        type: "account",
        accountId: d.id,
        state,
        reason,
        ...(filled(d.connect_link_id) ? { linkId: d.connect_link_id } : {})
      };
    }
    if (typeof type === "string" && SEND_EVENTS.has(type) && filled(d.id) && filled(d.account_id)) {
      const now = type === "message.sent" ? { state: "sent" as const, reason: null } : await sendOf(d.id);
      if (now) return { ...head, type: "send", accountId: d.account_id, messageId: d.id, ...now };
    }
    if (type === "campaign.person_updated" && filled(d.id) && filled(d.campaign_id)) {
      const got = await call("GET", `/campaigns/${enc(d.campaign_id)}/people/${enc(d.id)}`).catch(err => {
        if (codeOf(err) === "not-found") return null;
        throw err;
      });
      const one = CampaignPerson.parse(got);
      if (one.step !== undefined && Number.isInteger(one.step)) {
        const sent = one.current_send?.status === "sent",
          sentAt = one.current_send?.sent_at;
        return {
          ...head,
          at: (sent && filled(sentAt) && sentAt) || head.at,
          type: "campaign-person",
          campaignId: d.campaign_id,
          personId: d.id,
          done: one.step + (sent ? 1 : 0),
          ...standOf(one),
          accepted: filled(one.accepted_at)
        };
      }
    }
    return { ...head, type: "other", name: String(type) };
  }

  const done = (r: import("./lib/answers.ts").MadeRead) => {
    if (!filled(r.id)) throw new ConnectorError("unavailable", "the messaging service answered without an id");
    return { id: r.id, status: String(r.status) };
  };

  const connector = {
    label: "Prism",
    logo: LOGO,
    preferred: [
      ...REASONS,
      "It runs your sequences: it waits for an invitation to be accepted, follows up, and stops when the person answers."
    ],
    alsoConnects: ["people-search"],
    connect: {
      needsKey: async () => !(await keyNow()),
      async test({ key: typed } = {}) {
        const k = (filled(typed) && typed.trim()) || (await keyNow());
        if (!k) return { state: "failed", reason: NO_KEY };
        try {
          await call("GET", "/accounts?limit=1", undefined, { key: k });
          return { state: "connected" };
        } catch (e) {
          return { state: "failed", reason: e instanceof ConnectorError ? e.message : "the test could not be made" };
        }
      }
    },

    async send(input) {
      const { channel, to, text, account }: Partial<typeof input> = input && typeof input === "object" ? input : {};
      if (!filled(to)) throw new ConnectorError("invalid", "Not sent: the address is empty");
      if (!filled(text)) throw new ConnectorError("invalid", "Not sent: the text is empty");
      if (!(await live())) return dryRun();
      const route = ROUTE_OF[String(channel).toLowerCase()];
      if (!route)
        throw new ConnectorError(
          "invalid",
          `Not sent: the channel must be one of ${CHANNELS.map(c => c.id).join(", ")}`
        );
      if (!PROFILE.test(to.trim()))
        throw new ConnectorError(
          "invalid",
          "Not sent: a LinkedIn send goes to a LinkedIn profile address (linkedin.com/in/...)"
        );
      const account_id = await ownAccount(account);
      const body = route === "/messages" ? { account_id, person: to.trim(), text } : { account_id, person: to.trim() };
      const r = Made.parse(await call("POST", route, body, { idem: randomUUID() }));
      if (!filled(r.id))
        throw new ConnectorError("unavailable", "the messaging service answered the send without an id");
      if (!ACCEPTED.has(r.status))
        throw new ConnectorError(
          "refused",
          `Not sent: the messaging service answered ${r.status}${filled(r.error?.code) ? ` (${r.error.code})` : ""}`
        );
      return { id: r.id, state: "sent" };
    },

    /* one message into a thread of the member's own account (POST /messages { account_id, thread_id, text }), the caller's key as
       its Idempotency-Key: asked again with it, the service answers the same send. Gated and checked as send() is: the account is
       read first, never another in its place, and the service refuses a thread that is not on that account. */
    async reply({ account, threadId, text, key }) {
      if (!filled(threadId)) throw new ConnectorError("invalid", "Not sent: name the conversation to answer");
      if (!filled(text)) throw new ConnectorError("invalid", "Not sent: the text is empty");
      if (!filled(key))
        throw new ConnectorError(
          "invalid",
          "a reply is asked with the caller's own key, so asking again answers the same message"
        );
      if (!(await live())) return dryRun();
      const account_id = await ownAccount(account);
      const r = Made.parse(await call("POST", "/messages", { account_id, thread_id: threadId, text }, { idem: key }));
      if (!filled(r.id))
        throw new ConnectorError("unavailable", "the messaging service answered the send without an id");
      if (!ACCEPTED.has(r.status))
        throw new ConnectorError(
          "refused",
          `Not sent: the messaging service answered ${r.status}${filled(r.error?.code) ? ` (${r.error.code})` : ""}`
        );
      return { id: r.id, state: "sent" };
    },

    /* the person on the team's own do-not-contact list (POST /opt-outs, kept per customer team): an entry already there answers as it
       is, so asking again is safe; it sends nothing, so it is not behind the live switch. Only a LinkedIn profile address is asked. */
    async optOut({ person }) {
      if (!filled(person) || !PROFILE.test(person.trim()))
        throw new ConnectorError(
          "invalid",
          "a do-not-contact entry names a LinkedIn profile address (linkedin.com/in/...)"
        );
      /* the key is read once for this send, so the list it names is the one the entry went to, even if the key changes meanwhile */
      const k = await keyNow();
      if (!k) throw new ConnectorError("not-connected", NO_KEY);
      const r = Made.parse(await call("POST", "/opt-outs", { person: person.trim() }, { key: k }));
      if (!filled(r.id))
        throw new ConnectorError(
          "unavailable",
          "the messaging service answered the do-not-contact entry without an id"
        );
      return { id: r.id, list: listId(k) };
    },

    /* the list optOut() writes to: the key's team's, named by a fingerprint of the key (never the key); no request */
    async listOf() {
      const k = await keyNow();
      if (!k) throw new ConnectorError("not-connected", NO_KEY);
      return { id: listId(k) };
    },

    async listThreads({ since } = {}) {
      if (since !== undefined && !(typeof since === "string" && ISO.test(since) && !Number.isNaN(Date.parse(since))))
        throw new ConnectorError("invalid", "since must be a time as YYYY-MM-DDThh:mm");
      if (!(await keyNow())) return { threads: [] };
      const q = new URLSearchParams({
        limit: String(PAGE),
        ...(since ? { since: new Date(since).toISOString() } : {})
      });
      const threads: import("../../../server/connectors/contracts/messaging.ts").Thread[] = (
        Page.parse(await call("GET", `/threads?${q}`)).data ?? []
      )
        .map(t => Thread.parse(t))
        .flatMap(({ id, ...t }) => (filled(id) ? [{ id, ...t }] : []))
        .map(t => ({
          id: t.id,
          with: [t.participant?.name, t.participant?.person, t.participant?.profile_url].find(filled) ?? "someone",
          channel: "network",
          last: {
            at: asText(t.last_message?.at) ?? t.updated_at ?? "",
            from: t.last_message?.from === "them" ? "them" : "me",
            text: t.last_message ? wordsOf(t.last_message) : ""
          }
        }));
      return { threads };
    },

    async channels() {
      return CHANNELS.map(c => ({ ...c }));
    },

    async live() {
      return { live: await live() };
    },

    async signInLink({ member, accountId }) {
      if (!filled(member)) throw new ConnectorError("invalid", "a sign-in link names its member");
      const r = Link.parse(
        await call("POST", "/accounts/connect-links", {
          name: member.trim().slice(0, 100),
          ...(filled(accountId) ? { account_id: accountId } : {})
        })
      );
      if (!filled(r.id) || !r.url || !/^https:\/\//.test(r.url))
        throw new ConnectorError("unavailable", "the messaging service answered the sign-in link without a link");
      return { id: r.id, url: r.url, expiresAt: r.expires_at ?? "" };
    },

    async readSignInLink({ id }) {
      if (!filled(id)) throw new ConnectorError("invalid", "a sign-in link is read by its id");
      const r = Link.parse(await call("GET", `/accounts/connect-links/${enc(id)}`));
      /* a state the service adds later reads as pending: the link still expires */
      return {
        state: r.status === "used" || r.status === "expired" ? r.status : "pending",
        accountId: filled(r.account_id) ? r.account_id : null
      };
    },

    async events({ after } = {}) {
      if (after !== undefined && !filled(after))
        throw new ConnectorError("invalid", "after is the id of the last event read");
      const read = async (since?: string) =>
        Page.parse(
          await call("GET", `/events?${new URLSearchParams({ limit: String(PAGE), ...(since ? { since } : {}) })}`)
        );
      /* the service keeps 30 days and refuses an event it no longer keeps as a cursor: read again from the oldest kept */
      const r = await read(after).catch(e => {
        if (after && codeOf(e) === "refused") return read();
        throw e;
      });
      const page = (r.data ?? [])
        .map(e => ServiceEvent.parse(e))
        .flatMap(e => (filled(e.id) && filled(e.created_at) ? [{ ...e, id: e.id, at: e.created_at }] : []));
      const events: Event[] = [];
      for (const { id, at, type, data } of page) events.push(await eventOf({ id, at }, type, data ?? {}));
      return { events, after: page.at(-1)?.id ?? after ?? null, more: r.has_more === true && page.length > 0 };
    },

    async ensureClient({ name }) {
      return { id: done(Made.parse(await call("POST", "/clients", { name }))).id };
    },
    async ensureRole({ clientId, title, description, mustHaves, important, niceToHave, key }) {
      if (!filled(key))
        throw new ConnectorError(
          "invalid",
          "a role is asked with the caller's own key, so asking again answers the same role"
        );
      const body = {
        client_id: clientId,
        title,
        description,
        must_haves: mustHaves,
        ...(important?.length ? { important } : {}),
        ...(niceToHave?.length ? { nice_to_have: niceToHave } : {})
      };
      return { id: done(Made.parse(await call("POST", "/roles", body, { idem: key }))).id };
    },
    async startCampaign({ roleId, accountId, name, steps, schedule, key, metadata }) {
      if (!(await live())) return dryRun();
      if (!filled(key))
        throw new ConnectorError(
          "invalid",
          "a campaign is asked with the caller's own key, so asking again answers the same campaign"
        );
      /* a step's {variable} is the service's {{variable}}, filled from each person's variables (addPeople) */
      const body = {
        role_id: roleId,
        account_id: await ownAccount(accountId),
        name,
        steps: (steps ?? []).map(s =>
          s.type === "message"
            ? { type: "message", text: String(s.text).replace(/\{(\w+)\}/g, "{{$1}}"), delay_hours: s.delayHours }
            : { type: s.type }
        ),
        ...(schedule ? { schedule: { ...schedule, in_recipient_time: false } } : {}),
        ...(metadata ? { metadata } : {})
      };
      return done(Started.parse(await call("POST", "/campaigns", body, { idem: key })).campaign);
    },
    /* the campaigns whose metadata holds every pair given (GET /campaigns, page after page up to READ_PAGES) */
    async findCampaigns({ metadata }) {
      const want = Object.entries(metadata && typeof metadata === "object" ? metadata : {});
      const campaigns: { id: string; status: string; metadata: Record<string, string> }[] = [];
      for (const x of await every("/campaigns")) {
        const c = Campaign.parse(x);
        const m = Object.fromEntries(
          Object.entries(c.metadata ?? {}).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : []))
        );
        if (filled(c.id) && want.every(([k, v]) => m[k] === v))
          campaigns.push({ id: c.id, status: String(c.status), metadata: m });
      }
      return { campaigns };
    },
    async readCampaign({ campaignId }) {
      return done(Made.parse(await call("GET", `/campaigns/${enc(campaignId)}`)));
    },
    /* every person of the campaign, every page: where each stands, as a campaign-person event says it */
    async listPeople({ campaignId }) {
      const people = (await every(`/campaigns/${enc(campaignId)}/people`))
        .map(x => CampaignPerson.parse(x))
        .flatMap(({ id, person, ...x }) => (filled(id) && filled(person) ? [{ id, person, ...x }] : []))
        .map(x => {
          const sent = x.current_send?.status === "sent";
          return {
            id: x.id,
            person: x.person,
            active: x.status === "active",
            done: (x.step !== undefined && Number.isInteger(x.step) ? x.step : 0) + (sent ? 1 : 0),
            ...standOf(x),
            accepted: filled(x.accepted_at),
            joinedAt: filled(x.created_at) ? x.created_at : null
          };
        });
      return { people };
    },
    async addPeople({ campaignId, people }) {
      const all = Array.isArray(people) ? people : [];
      const ok = all.filter(p => filled(p?.person) && PROFILE.test(p.person.trim()));
      const notProfile = all
        .filter(p => !ok.includes(p))
        .map(p => ({ person: String(p?.person ?? ""), reason: "not a LinkedIn profile address" }));
      if (!ok.length)
        throw new ConnectorError(
          "invalid",
          "nobody was added: each person needs a LinkedIn profile address (linkedin.com/in/...)"
        );
      if (!(await live())) return dryRun();
      const r = Added.parse(
        await call("POST", `/campaigns/${enc(campaignId)}/people`, {
          people: ok.map(p => ({ person: p.person.trim(), ...(p.variables ? { variables: p.variables } : {}) }))
        })
      );
      const added = (r.added ?? []).map(x => AddedRow.parse(x)).map(a => ({ id: a.id ?? "", person: a.person ?? "" }));
      const skipped = (r.skipped ?? [])
        .map(one => SkippedRow.parse(one))
        .map(x => ({
          person: x.person ?? "",
          reason: SKIP_OF[x.reason ?? ""] ?? x.reason ?? ""
        }));
      /* asked again after an answer that was lost: the people it took then are read back, with their ids */
      if (skipped.some(x => x.reason === "already-in")) {
        for (const one of await every(`/campaigns/${enc(campaignId)}/people`)) {
          const x = CampaignPerson.parse(one),
            person = asText(x.person);
          const k = skipped.findIndex(y => y.reason === "already-in" && y.person === person);
          if (k >= 0 && filled(x.id) && person !== undefined) {
            added.push({ id: x.id, person });
            skipped.splice(k, 1);
          }
        }
      }
      return { added, skipped: [...skipped, ...notProfile] };
    },
    async setCampaignStatus({ campaignId, status }) {
      /* a resume sends; a pause or a stop only sends less, so it always goes */
      if (status === "active" && !(await live())) return dryRun();
      return done(Made.parse(await call("PATCH", `/campaigns/${enc(campaignId)}`, { status })));
    },
    async setCampaignSchedule({ campaignId, schedule }) {
      const body = { schedule: { ...schedule, in_recipient_time: false } };
      return done(Made.parse(await call("PATCH", `/campaigns/${enc(campaignId)}`, body)));
    },
    /* the most the account sends a day, changed only where it differs from what the service says; the service's own most
       is the most asked; its answer is the one in force. It sends nothing, so it goes with real sending off. */
    async restsUntil({ accountId }) {
      const until = Account.parse(await call("GET", `/accounts/${enc(accountId)}`)).resting_until,
        at = filled(until) ? Date.parse(until) : Number.NaN;
      return { until: at > Date.now() ? new Date(at).toISOString() : null };
    },
    async setDailyLimits({ accountId, invitations, messages }) {
      if (!filled(accountId)) throw new ConnectorError("invalid", "the daily limits are of one account");
      const a = Account.parse(await call("GET", `/accounts/${enc(accountId)}`));
      const want = {
        daily_limit: Math.max(1, Math.min(MOST.invitations, Math.floor(invitations))),
        message_daily_limit: Math.max(1, Math.min(MOST.messages, Math.floor(messages)))
      };
      const change = {
        ...(Number.isFinite(want.daily_limit) && a.daily_limit !== want.daily_limit
          ? { daily_limit: want.daily_limit }
          : {}),
        ...(Number.isFinite(want.message_daily_limit) && a.message_daily_limit !== want.message_daily_limit
          ? { message_daily_limit: want.message_daily_limit }
          : {})
      };
      const now = Object.keys(change).length
        ? Account.parse(await call("PATCH", `/accounts/${enc(accountId)}`, change))
        : a;
      return {
        invitations: Number(now.daily_limit ?? want.daily_limit),
        messages: Number(now.message_daily_limit ?? want.message_daily_limit)
      };
    },
    async removePerson({ campaignId, personId }) {
      return done(Made.parse(await call("DELETE", `/campaigns/${enc(campaignId)}/people/${enc(personId)}`)));
    }
  } satisfies MessagingConnector;
  return connector;
}
