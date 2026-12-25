/* The messaging connector "unipile" (kind "messaging"): the person's own LinkedIn and mail accounts, signed in on
   Unipile's hosted page, read and written through Unipile's API v1 (lib/client.ts, the only file that holds the key).
   Its contract: server/connectors/contracts/messaging.ts (guide docs/connectors/messaging.md).

   create({ env, key }) answers the connector:
     send({ channel, to, text, subject?, account? })
                                  -> { id, state: "dry-run" }  unless real sending is on (server/connectors/live-sends.ts);
                                    then { id, state: "sent" }, from the account named (account: its id), else from the
                                    one account signed in for the channel: with two or more, the send is refused, never
                                    guessed. Channel "email" sends a mail (POST /api/v1/emails). Channel "linkedin"
                                    starts a chat (POST /api/v1/chats) and "invitation" sends an invitation, `text` its
                                    note (POST /api/v1/users/invite), to the person `to` names: a link to their profile,
                                    looked up first (GET /api/v1/users/<public id>) for their provider id and whether
                                    they are a connection, else their provider id itself. A message to a profile that
                                    is not a connection throws not-yet: it can go once they accept. A dry run makes no
                                    request at all.
     listThreads({ since? })      -> { threads }: the chats of each LinkedIn account and the mail threads of each mail
                                    account, newest first; with no address or no key set, no threads (and no request).
     channels()                   -> e-mail, LinkedIn messages and invitations
     live()                       -> { live }: true only while real sending is on (no request)
     connectedWith({ to, account? })  -> { connected, invited? }: whether the profile `to` links to is a connection of the
                                    account, and whether the account's invitation to them waits (the profile lookup's
                                    network_distance FIRST_DEGREE or is_relationship; invitation { type SENT, status PENDING });
                                    invited only when the profile states its relationship (no invitation field: none);
                                    a provider id cannot be looked up this way: connected false. Reads only.
     repliedSince({ channel, to, since, account? })
                                  -> { replied }: whether `to` wrote back since `since`, read from the account the send
                                    would go from: an e-mail from that address (GET /api/v1/emails), or a message from
                                    that person in a chat (GET /api/v1/chats, then GET /api/v1/chats/<id>/messages, newest
                                    first, until a message older than `since`); at most REPLY_PAGES pages of each list,
                                    else it throws unavailable. Reads only.
     connect.test({ key? })       -> { state: "connected", account? } when the key opens the account list; account names the
                                    accounts signed in, absent when none is yet; else { state: "failed", reason }
     connect.link({ key? })       -> { url, expiresAt }: one hosted sign-in link (POST /api/v1/hosted/accounts/link),
                                    for the Connect window (connect-window.js); the link is never logged.
   Settings, read at call time: the address and the key typed together on Connections (packed), else APP_UNIPILE_DSN
   with APP_UNIPILE_API_KEY or the key file (lib/client.ts unipileSettingKey).
   Errors: ConnectorError with the words of server/connectors/errors.ts; no message carries the key or the link. */

import { LINKEDIN_LOGO } from "../../_lib/logos.ts";
import { randomUUID } from "node:crypto";
import { ConnectorError } from "../../../server/connectors/errors.ts";
import { liveSends } from "../../../server/connectors/live-sends.ts";
import { providerKey } from "../../../server/app/adapters/providers/store.ts";
import { unpack } from "../../_lib/packed-key.ts";
import { callUnipile, unipileSettingDsn, unipileSettingKey } from "./lib/client.ts";
import { Account, Chat, Mail, Message, Profile, itemsOf } from "./lib/answers.ts";
import { baseUrl, isAddress } from "./lib/config.ts";
import { DSN_VAR, KEY_VAR, LINK_MINUTES, PAGE_SIZE } from "./lib/constants.ts";
import { UnipileAdapterError } from "./lib/errors.ts";
import { mapAccountState } from "./lib/state-map.ts";
import { toIsoTime } from "./lib/time.ts";

/* the mark of its logo, from unipile.com */
const LOGO = {
  box: "0 -7 78.6 78.6",
  paths: [
    [
      "#45bab9",
      "M34.2729 35.0963L20.9518 51.861C19.1738 54.09 15.7729 54.062 14.0372 51.804L1.09714 35.0399C-0.116363 33.4594 -0.116363 31.258 1.09714 29.6776L14.0372 12.9133C15.7729 10.6555 19.1738 10.6273 20.9518 12.8569L34.2729 29.6211C35.5429 31.2298 35.5429 33.5017 34.2729 35.0963Z"
    ],
    [
      "#43b072",
      "M56.371 29.6353L43.0501 12.871C41.2721 10.6414 37.8713 10.6696 36.1356 12.9275L31.5917 18.8119L40.1997 29.6353C41.4697 31.2299 41.4697 33.5018 40.1997 35.0964L31.5917 45.92L36.1356 51.804C37.8713 54.062 41.2721 54.09 43.0501 51.861L56.371 35.0964C57.641 33.5018 57.641 31.2299 56.371 29.6353Z"
    ],
    [
      "#dddf4c",
      "M77.637 29.6353L64.316 12.871C62.538 10.6414 59.137 10.6696 57.401 12.9275L53.45 18.0499L62.665 29.6353C63.935 31.2299 63.935 33.5018 62.665 35.0964L53.45 46.682L57.401 51.804C59.137 54.062 62.538 54.09 64.316 51.861L77.637 35.0964C78.921 33.5018 78.921 31.2299 77.637 29.6353Z"
    ]
  ]
};

/* The channels as [id, label] pairs: plain words, not the connector's label (the service-names rule of
   scripts/check-policies.ts reads each `label:` written in this file as the name of a service). */
export const CHANNELS = Object.freeze(
  [
    ["email", "E-mail"],
    ["linkedin", "LinkedIn"],
    ["invitation", "Invitations"]
  ].map(([id, label]) => Object.freeze({ id, label, ...(id === "linkedin" && { logo: LINKEDIN_LOGO }) }))
);
const MAIL_TYPES = new Set(["OUTLOOK", "GOOGLE_OAUTH", "GOOGLE", "MAIL", "IMAP"]);
export type Channel = "email" | "linkedin" | "invitation";
const TYPES: Record<Channel, Set<string>> = {
  email: MAIL_TYPES,
  linkedin: new Set(["LINKEDIN"]),
  invitation: new Set(["LINKEDIN"])
};
const isChannel = (channel: unknown): channel is Channel =>
  typeof channel === "string" && Object.hasOwn(TYPES, channel);
/** An address and a key read now. */
export type Settings = { dsn: string; key: string; reason?: undefined };
/** An account the service lists, with its id. */
export type SignedIn = import("./lib/answers.ts").AccountRead & { id: string };
export type MessagingConnector = import("../../../server/connectors/contracts/messaging.ts").MessagingConnector;
export type Thread = import("../../../server/connectors/contracts/messaging.ts").Thread;
/* the most pages of mails or chats a reply check reads before it gives up (unavailable): the caller then holds its step */
const REPLY_PAGES = 10;
/** Pages of the account list read at most (PAGE_SIZE accounts each). */
const ACCOUNT_PAGES = 20;
const filled = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
const after = (at: unknown, since: string) => Date.parse(toIsoTime(at)) >= Date.parse(since);
const PROFILE_RE = /^https?:\/\/([\w-]+\.)?linkedin\.com\/in\/([^/?#\s]+)/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const BAD_DSN = "the address is a host and its port, such as api1.unipile.com:13111";
const NO_DSN = `the messaging service has no address: type it on Connections, or set ${DSN_VAR} on the server`;
const NO_KEY = `the messaging service has no key: type it on Connections, or set ${KEY_VAR} on the server`;

const REFUSED = "the access token was refused: check it, and the address it goes with";

/** An error of the adapter -> the connector's error words. */
function connectorError(e: unknown) {
  if (e instanceof ConnectorError) return e;
  if (!(e instanceof UnipileAdapterError))
    return new ConnectorError("unavailable", "the messaging service could not be read");
  const s = e.vendorStatus;
  /* LinkedIn's own limit on invitations comes as a 422 of this type: nothing went, the same send works later */
  if (s === 429 || e.vendorType === "errors/cannot_resend_yet") return new ConnectorError("rate-limited", e.message);
  if (s === 401 || s === 403) return new ConnectorError("refused", e.message);
  if (s === 404) return new ConnectorError("not-found", e.message);
  if (e.code === "invalid") return new ConnectorError("invalid", e.message);
  if (e.code === "refused" || e.code === "forbidden") return new ConnectorError("refused", e.message);
  return new ConnectorError("unavailable", e.message);
}

export default function create({
  env = process.env,
  db = null,
  key: typedKey = null
}: import("../../../server/connectors/contracts/_shapes.ts").Given = {}) {
  /** { dsn, key } read now, or { reason }. What was typed on Connections wins over the server's settings. */
  async function settings(tried?: string): Promise<Settings | { dsn?: undefined; key?: undefined; reason: string }> {
    const typed = (tried || typedKey || "").trim();
    const parts = unpack(typed, 2);
    const dsn = parts ? parts[0].trim() : unipileSettingDsn(env);
    if (!dsn) return { reason: NO_DSN };
    if (parts && !isAddress(dsn)) return { reason: BAD_DSN };
    if (parts) return parts[1].trim() ? { dsn, key: parts[1].trim() } : { reason: NO_KEY };
    if (typed) return { dsn, key: typed };
    const kept: Awaited<ReturnType<typeof providerKey>> =
      env === process.env
        ? await providerKey("unipile", () => unipileSettingKey(env))
        : { key: await unipileSettingKey(env), from: "setting" };
    if (kept?.error) return { reason: `the kept key cannot be used: ${kept.error}` };
    return kept?.key ? { dsn, key: kept.key } : { reason: NO_KEY };
  }
  /** One call of lib/client.ts with these settings only (never process.env again); `what` names the call in its messages. */
  const call = (
    s: Settings,
    path: string,
    {
      what,
      ...opts
    }: {
      what: string;
      method?: string;
      query?: Record<string, string | number | undefined>;
      json?: unknown;
      form?: Record<string, unknown>;
    }
  ) => callUnipile(path, { ...opts, label: what }, { [DSN_VAR]: s.dsn, [KEY_VAR]: s.key });

  async function connected(tried?: string) {
    const s = await settings(tried);
    if (s.reason !== undefined) throw new ConnectorError("not-connected", s.reason);
    return s;
  }

  async function accounts(s: Settings): Promise<SignedIn[]> {
    const all: SignedIn[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < ACCOUNT_PAGES; page++) {
      const answer = await call(s, "/api/v1/accounts", {
        query: { limit: PAGE_SIZE, cursor },
        what: "the account list"
      });
      const items = itemsOf(answer, Account);
      if (!items) throw new UnipileAdapterError("internal", "Unipile answered the account list without a list");
      all.push(...items.flatMap(({ id, ...a }) => (id === undefined ? [] : [{ id, ...a }])));
      if (!answer.cursor) return all;
      cursor = String(answer.cursor);
    }
    throw new UnipileAdapterError("unavailable", `more than ${ACCOUNT_PAGES} pages of accounts`);
  }

  /** The account that sends on this channel: the one named, else the only one (those whose sources are all OK first). Never a guess. */
  async function senderFor(s: Settings, channel: Channel, named?: string) {
    const fit = (await accounts(s)).filter(a => TYPES[channel].has(String(a.type ?? "").toUpperCase()));
    const what = channel === "email" ? "mail" : "LinkedIn";
    if (named !== undefined) {
      const a = fit.find(x => x.id === named);
      if (!a) throw new ConnectorError("invalid", `the account named is not a ${what} account signed in here`);
      return a;
    }
    const ok = fit.filter(a => a.sources && a.sources.length > 0 && a.sources.every(x => x.status === "OK"));
    const pick = ok.length ? ok : fit;
    if (pick.length > 1)
      throw new ConnectorError(
        "refused",
        `${pick.length} ${what} accounts are signed in: name the account to send from`
      );
    if (!pick.length) throw new ConnectorError("not-connected", `no ${what} account is signed in: open Connections`);
    return pick[0];
  }

  /**
   * Whether a chat holds a message from the other person since `since`: its messages newest first, page after page, until one
   * older than `since` or the last page; more than REPLY_PAGES pages throws unavailable (the caller holds its step).
   */
  async function repliedIn(s: Settings, chatId: string, since: string) {
    let cursor: string | undefined;
    for (let page = 0; page < REPLY_PAGES; page++) {
      const msgs = await call(s, `/api/v1/chats/${encodeURIComponent(chatId)}/messages`, {
        query: { limit: PAGE_SIZE, cursor },
        what: "the messages of one chat"
      });
      if (!Array.isArray(msgs.items))
        throw new UnipileAdapterError("internal", "Unipile answered the messages without a list");
      for (const x of msgs.items) {
        if (!x) continue;
        const m = Message.parse(x);
        if (!after(m.timestamp, since)) return false;
        if (!m.is_sender) return true;
      }
      if (!msgs.cursor) return false;
      cursor = String(msgs.cursor);
    }
    throw new UnipileAdapterError(
      "unavailable",
      `more than ${REPLY_PAGES} pages of one chat to read for a reply check`
    );
  }

  /** The person `to` names: a profile link is looked up with the account; anything else is the provider's id already. */
  async function personFor(
    s: Settings,
    account: SignedIn,
    to: string
  ): Promise<{ id: string; connected: boolean | null; invited?: boolean | null }> {
    const m = PROFILE_RE.exec(to);
    if (!m) return { id: to, connected: null };
    const p = Profile.parse(
      await call(s, `/api/v1/users/${encodeURIComponent(decodeURIComponent(m[2]))}`, {
        query: { account_id: account.id },
        what: "a LinkedIn profile"
      })
    );
    if (!p.provider_id) throw new UnipileAdapterError("internal", "Unipile answered the profile without an id");
    /* a profile that leaves out its relationship (network_distance, is_relationship): not known (null); one that states it and
       leaves out invitation has none waiting, as the provider's documented profile answer does */
    const relation = p.network_distance !== undefined || p.is_relationship !== undefined;
    return {
      id: p.provider_id,
      connected: relation ? p.network_distance === "FIRST_DEGREE" || p.is_relationship === true : null,
      invited: relation ? p.invitation?.type === "SENT" && p.invitation?.status === "PENDING" : null
    };
  }

  async function chatThreads(s: Settings, account: SignedIn): Promise<Thread[]> {
    const answer = await call(s, "/api/v1/chats", {
      query: { account_id: account.id, limit: PAGE_SIZE },
      what: "the chats"
    });
    const items = itemsOf(answer, Chat);
    if (!items) throw new UnipileAdapterError("internal", "Unipile answered the chats without a list");
    const out: Thread[] = [];
    for (const chat of items) {
      if (chat.id === undefined || chat.account_id !== account.id) continue;
      const msgs = await call(s, `/api/v1/chats/${encodeURIComponent(chat.id)}/messages`, {
        query: { limit: 1 },
        what: "the last message of a chat"
      });
      const last = itemsOf(msgs, Message)?.[0];
      out.push({
        id: chat.id,
        with: [chat.name, chat.attendee_provider_id].find(filled) ?? "someone",
        channel: "linkedin",
        last: {
          at: toIsoTime(last?.timestamp ?? chat.timestamp),
          from: last?.is_sender ? "me" : "them",
          text: last?.text ?? ""
        }
      });
    }
    return out;
  }

  async function mailThreads(s: Settings, account: SignedIn): Promise<Thread[]> {
    const answer = await call(s, "/api/v1/emails", {
      query: { account_id: account.id, limit: PAGE_SIZE },
      what: "the mails"
    });
    const items = itemsOf(answer, Mail);
    if (!items) throw new UnipileAdapterError("internal", "Unipile answered the mails without a list");
    const newest: Map<unknown, { m: (typeof items)[number]; at: string }> = new Map();
    for (const m of items) {
      if (m.account_id !== account.id) continue;
      const key = m.thread_id || m.id;
      const at = toIsoTime(m.date);
      const held = newest.get(key);
      if (!held || held.at < at) newest.set(key, { m, at });
    }
    return [...newest].map(([key, { m, at }]) => {
      const sent = m.role === "sent";
      const other = sent ? m.to_attendees?.[0] : m.from_attendee;
      return {
        id: `mail:${key}`,
        with: [other?.display_name, other?.identifier].find(filled) ?? "someone",
        channel: "email",
        last: { at, from: sent ? "me" : "them", text: m.body_plain ?? "" }
      };
    });
  }

  const connector = {
    label: "Unipile",
    logo: LOGO,

    connect: {
      needsKey: async () => (await settings()).reason !== undefined,
      async test({ key } = {}) {
        const s = await settings(key);
        if (s.reason !== undefined) return { state: "failed", reason: s.reason };
        try {
          const list = await accounts(s);
          const names = list
            .filter(a => mapAccountState(a, "LinkedIn").state !== "stopped")
            .map(a => a.name || a.id)
            .join(", ");
          return { state: "connected", account: names ? names.slice(0, 120) : null };
        } catch (e) {
          const { code, message } = connectorError(e);
          return { state: "failed", reason: code === "refused" ? REFUSED : message };
        }
      },
      async link({ key }: { key?: string } = {}) {
        const s = await connected(key);
        const expiresAt = new Date(Date.now() + LINK_MINUTES * 60000).toISOString();
        try {
          const answer = await call(s, "/api/v1/hosted/accounts/link", {
            method: "POST",
            json: {
              type: "create",
              providers: ["LINKEDIN", "OUTLOOK"],
              api_url: baseUrl(s.dsn),
              expiresOn: expiresAt,
              name: "messaging"
            },
            what: "the sign-in link"
          });
          if (typeof answer.url !== "string" || !/^https:\/\//.test(answer.url))
            throw new UnipileAdapterError("internal", "Unipile answered the sign-in link without a link");
          return { url: answer.url, expiresAt };
        } catch (e) {
          throw connectorError(e);
        }
      }
    },

    async send(input) {
      const { channel, to, text, subject, account } = input ?? {};
      if (!isChannel(channel))
        throw new ConnectorError("invalid", `the channel must be one of ${CHANNELS.map(c => c.id).join(", ")}`);
      if (typeof to !== "string" || !to.trim()) throw new ConnectorError("invalid", "a send needs a person to send to");
      if (typeof text !== "string" || !text.trim()) throw new ConnectorError("invalid", "a send needs a text");
      if (channel === "email" && !EMAIL_RE.test(to))
        throw new ConnectorError("invalid", "an e-mail needs a valid address");
      if (account !== undefined && (typeof account !== "string" || !account.trim()))
        throw new ConnectorError("invalid", "an account is named by its id");
      if (!(await liveSends({ env, db })).on) return { id: `dry-run-${randomUUID()}`, state: "dry-run" };

      const s = await connected();
      try {
        const from = await senderFor(s, channel, account);
        if (channel === "email") {
          const answer = await call(s, "/api/v1/emails", {
            method: "POST",
            form: {
              account_id: from.id,
              to: JSON.stringify([{ display_name: to, identifier: to }]),
              subject: subject?.trim() || text.trim().split("\n")[0].slice(0, 80),
              body: text,
              /* else the body is read as HTML, and its lines run together */
              custom_headers: JSON.stringify([{ name: "Content-Type", value: "text/plain; charset=utf-8" }])
            },
            what: "an email"
          });
          const id = answer.provider_id ?? answer.tracking_id;
          if (typeof id !== "string" || !id)
            throw new UnipileAdapterError("internal", "Unipile answered the e-mail without an id");
          return { id, state: "sent" };
        }
        const who = await personFor(s, from, to);
        if (channel === "invitation") {
          const answer = await call(s, "/api/v1/users/invite", {
            method: "POST",
            json: { provider_id: who.id, account_id: from.id, message: text },
            what: "a LinkedIn invitation"
          });
          if (typeof answer.invitation_id !== "string" || !answer.invitation_id)
            throw new UnipileAdapterError("internal", "Unipile answered the invitation without an id");
          return { id: answer.invitation_id, state: "sent" };
        }
        if (who.connected === false)
          throw new ConnectorError("not-yet", "not connected on LinkedIn yet: a message can go once they accept");
        const answer = await call(s, "/api/v1/chats", {
          method: "POST",
          form: { account_id: from.id, text, attendees_ids: [who.id] },
          what: "a LinkedIn message"
        });
        const id = answer.message_id ?? answer.chat_id;
        if (typeof id !== "string" || !id)
          throw new UnipileAdapterError("internal", "Unipile answered the message without an id");
        return { id, state: "sent" };
      } catch (e) {
        throw connectorError(e);
      }
    },

    async listThreads({ since } = {}) {
      if (since !== undefined && (typeof since !== "string" || !ISO_RE.test(since)))
        throw new ConnectorError("invalid", "since must be a time as YYYY-MM-DDThh:mm");
      const s = await settings();
      if (s.reason !== undefined) return { threads: [] };
      try {
        const threads: Thread[] = [];
        for (const a of await accounts(s)) {
          const type = String(a.type ?? "").toUpperCase();
          if (TYPES.linkedin.has(type)) threads.push(...(await chatThreads(s, a)));
          else if (MAIL_TYPES.has(type)) threads.push(...(await mailThreads(s, a)));
        }
        const from = since ? Date.parse(since) : null;
        return {
          threads: threads
            .filter(t => from === null || Date.parse(t.last.at) >= from)
            .sort((x, y) => Date.parse(y.last.at) - Date.parse(x.last.at))
        };
      } catch (e) {
        throw connectorError(e);
      }
    },

    async channels() {
      return CHANNELS.map(c => ({ ...c }));
    },

    async live() {
      return { live: (await liveSends({ env, db })).on };
    },

    async connectedWith(input) {
      const { to, account } = input ?? {};
      if (typeof to !== "string" || !to.trim())
        throw new ConnectorError("invalid", "a connection check needs a person");
      const s = await connected();
      try {
        const who = await personFor(s, await senderFor(s, "linkedin", account), to);
        return {
          connected: who.connected === true,
          ...(who.connected !== null && typeof who.invited === "boolean" ? { invited: who.invited } : {})
        }; /* invited only when known */
      } catch (e) {
        throw connectorError(e);
      }
    },

    async repliedSince(input) {
      const { channel, to, since, account } = input ?? {};
      if (!isChannel(channel))
        throw new ConnectorError("invalid", `the channel must be one of ${CHANNELS.map(c => c.id).join(", ")}`);
      if (typeof to !== "string" || !to.trim()) throw new ConnectorError("invalid", "a reply check needs a person");
      if (typeof since !== "string" || !ISO_RE.test(since))
        throw new ConnectorError("invalid", "since must be a time as YYYY-MM-DDThh:mm");
      const s = await connected();
      try {
        const from = await senderFor(s, channel, account);
        const who = channel === "email" ? null : await personFor(s, from, to);
        let cursor: string | undefined;
        for (let page = 0; page < REPLY_PAGES; page++) {
          const list =
            channel === "email"
              ? await call(s, "/api/v1/emails", {
                  query: { account_id: from.id, from: to, after: since, limit: PAGE_SIZE, cursor },
                  what: "the mails of one person"
                })
              : await call(s, "/api/v1/chats", {
                  query: { account_id: from.id, after: since, limit: PAGE_SIZE, cursor },
                  what: "the chats since a time"
                });
          if (!Array.isArray(list.items)) throw new UnipileAdapterError("internal", "Unipile answered without a list");
          if (who === null) {
            const wrote = (itemsOf(list, Mail) ?? []).some(
              x =>
                String(x.from_attendee?.identifier ?? "")
                  .trim()
                  .toLowerCase() === to.trim().toLowerCase() && after(x.date, since)
            );
            if (wrote) return { replied: true };
          } else
            for (const x of itemsOf(list, Chat) ?? []) {
              if (x.attendee_provider_id !== who.id || x.id === undefined) continue;
              if (await repliedIn(s, x.id, since)) return { replied: true };
            }
          if (!list.cursor) return { replied: false };
          cursor = String(list.cursor);
        }
        throw new UnipileAdapterError("unavailable", `more than ${REPLY_PAGES} pages to read for one reply check`);
      } catch (e) {
        throw connectorError(e);
      }
    }
  } satisfies MessagingConnector & { connect: { link: () => Promise<{ url: string; expiresAt: string }> } };
  return connector;
}
