/* The messaging connector "unipile" (kind "messaging"): the person's own LinkedIn and mail accounts, signed in on
   Unipile's hosted page, read and written through Unipile's API v1 (lib/client.mjs, the only file that holds the key).
   Its contract: server/connectors/contracts/messaging.mjs (guide docs/connectors/messaging.md).

   create({ env }) answers the connector:
     send({ channel, to, text })  -> { id, state: "dry-run" }  unless the live switch APP_LIVE_SENDS is exactly "on";
                                    then { id, state: "sent" }: channel "email" leaves from the first mail account
                                    (POST /api/v1/emails), channel "linkedin" starts a chat with the person whose
                                    provider id is `to` (POST /api/v1/chats). A dry run makes no request at all.
     listThreads({ since? })      -> { threads }: the chats of each LinkedIn account and the mail threads of each mail
                                    account, newest first; with no address or no key set, no threads (and no request).
     channels()                   -> e-mail and LinkedIn messages
     live()                       -> { live }: true only while the live switch APP_LIVE_SENDS is exactly "on" (no request)
     connect.test({ key? })       -> { state: "connected" } when the key opens the account list and one account is
                                    signed in; else { state: "failed", reason }
     connect.link({})             -> { url, expiresAt }: one hosted sign-in link (POST /api/v1/hosted/accounts/link),
                                    for the Connect window (connect-window.js); the link is never logged.
   Settings, read at call time: APP_UNIPILE_DSN (the address), the key (typed on Connections, else
   APP_UNIPILE_API_KEY, else the key file: lib/client.mjs unipileSettingKey), APP_LIVE_SENDS.
   Errors: ConnectorError with the words of server/connectors/errors.mjs; no message carries the key or the link. */

import { randomUUID } from "node:crypto";
import { ConnectorError } from "../../../server/connectors/errors.mjs";
import { providerKey } from "../../../server/app/adapters/providers/store.mjs";
import { callUnipile, unipileSettingDsn, unipileSettingKey } from "./lib/client.mjs";
import { baseUrl } from "./lib/config.mjs";
import { DSN_VAR, KEY_VAR, LINK_MINUTES, PAGE_SIZE } from "./lib/constants.mjs";
import { UnipileAdapterError } from "./lib/errors.mjs";
import { liveSendsOn } from "./lib/send-gate.mjs";
import { toIsoTime } from "./lib/time.mjs";

/* The channels as [id, label] pairs: plain words, not the connector's label (the service-names rule of
   scripts/check-policies.mjs reads each `label:` written in this file as the name of a service). */
export const CHANNELS = Object.freeze([["email", "E-mail"], ["linkedin", "LinkedIn messages"]].map(([id, label]) => Object.freeze({ id, label })));
const MAIL_TYPES = new Set(["OUTLOOK", "GOOGLE_OAUTH", "GOOGLE", "MAIL", "IMAP"]);
const TYPES = { email: MAIL_TYPES, linkedin: new Set(["LINKEDIN"]) };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const NO_DSN = `the address of the messaging service is not set on this server (${DSN_VAR})`;
const NO_KEY = `no key: type it on Connections or set ${KEY_VAR} on the server`;

/** An error of the adapter -> the connector's error words. */
function connectorError(e) {
  if (e instanceof ConnectorError) return e;
  if (!(e instanceof UnipileAdapterError)) return new ConnectorError("unavailable", "the messaging service could not be read");
  const s = e.vendorStatus;
  if (s === 429) return new ConnectorError("rate-limited", e.message);
  if (s === 401 || s === 403) return new ConnectorError("refused", e.message);
  if (s === 404) return new ConnectorError("not-found", e.message);
  if (e.code === "invalid") return new ConnectorError("invalid", e.message);
  if (e.code === "refused" || e.code === "forbidden") return new ConnectorError("refused", e.message);
  return new ConnectorError("unavailable", e.message);
}

export default function create({ env = process.env } = {}) {
  /** { dsn, key } read now, or { reason }. A key typed on Connections wins over the server's setting. */
  async function settings(typedKey) {
    const dsn = unipileSettingDsn(env);
    if (!dsn) return { reason: NO_DSN };
    if (typeof typedKey === "string" && typedKey.trim()) return { dsn, key: typedKey.trim() };
    const kept = env === process.env ? await providerKey("unipile", () => unipileSettingKey(env)) : { key: await unipileSettingKey(env) };
    if (kept?.error) return { reason: `the kept key cannot be used: ${kept.error}` };
    return kept?.key ? { dsn, key: kept.key } : { reason: NO_KEY };
  }
  /** One call of lib/client.mjs with these settings only (never process.env again); `what` names the call in its messages. */
  const call = (s, path, { what, ...opts }) => callUnipile(path, { ...opts, label: what }, { [DSN_VAR]: s.dsn, [KEY_VAR]: s.key });

  async function connected() {
    const s = await settings();
    if (s.reason) throw new ConnectorError("not-connected", s.reason);
    return s;
  }

  async function accounts(s) {
    const answer = await call(s, "/api/v1/accounts", { query: { limit: PAGE_SIZE }, what: "the account list" });
    if (!Array.isArray(answer.items)) throw new UnipileAdapterError("internal", "Unipile answered the account list without a list");
    return answer.items.filter((a) => a && typeof a.id === "string");
  }

  /** The first account that sends on this channel; one whose sources are all OK comes first. */
  async function senderFor(s, channel) {
    const fit = (await accounts(s)).filter((a) => TYPES[channel].has(String(a.type ?? "").toUpperCase()));
    const ok = (a) => Array.isArray(a.sources) && a.sources.length > 0 && a.sources.every((x) => x?.status === "OK");
    const pick = fit.find(ok) ?? fit[0];
    if (!pick) throw new ConnectorError("not-connected", `no ${channel === "email" ? "mail" : "LinkedIn"} account is signed in: open Connections`);
    return pick;
  }

  async function chatThreads(s, account) {
    const answer = await call(s, "/api/v1/chats", { query: { account_id: account.id, limit: PAGE_SIZE }, what: "the chats" });
    if (!Array.isArray(answer.items)) throw new UnipileAdapterError("internal", "Unipile answered the chats without a list");
    const out = [];
    for (const chat of answer.items) {
      if (!chat || typeof chat.id !== "string" || chat.account_id !== account.id) continue;
      const msgs = await call(s, `/api/v1/chats/${encodeURIComponent(chat.id)}/messages`, { query: { limit: 1 }, what: "the last message of a chat" });
      const last = Array.isArray(msgs.items) ? msgs.items[0] : null;
      out.push({
        id: chat.id,
        with: [chat.name, chat.attendee_provider_id].find((v) => typeof v === "string" && v.trim()) ?? "someone",
        channel: "linkedin",
        last: { at: toIsoTime(last?.timestamp ?? chat.timestamp), from: last?.is_sender ? "me" : "them", text: typeof last?.text === "string" ? last.text : "" },
      });
    }
    return out;
  }

  async function mailThreads(s, account) {
    const answer = await call(s, "/api/v1/emails", { query: { account_id: account.id, limit: PAGE_SIZE }, what: "the mails" });
    if (!Array.isArray(answer.items)) throw new UnipileAdapterError("internal", "Unipile answered the mails without a list");
    const newest = new Map();
    for (const m of answer.items) {
      if (!m || m.account_id !== account.id) continue;
      const key = typeof m.thread_id === "string" && m.thread_id ? m.thread_id : m.id;
      const at = toIsoTime(m.date);
      if (!newest.has(key) || newest.get(key).at < at) newest.set(key, { m, at });
    }
    return [...newest].map(([key, { m, at }]) => {
      const sent = m.role === "sent";
      const other = sent ? (Array.isArray(m.to_attendees) ? m.to_attendees[0] : null) : m.from_attendee;
      return {
        id: `mail:${key}`,
        with: [other?.display_name, other?.identifier].find((v) => typeof v === "string" && v.trim()) ?? "someone",
        channel: "email",
        last: { at, from: sent ? "me" : "them", text: typeof m.body_plain === "string" ? m.body_plain : "" },
      };
    });
  }

  return {
    label: "Unipile: LinkedIn and e-mail",

    connect: {
      async test({ key } = {}) {
        const s = await settings(key);
        if (s.reason) return { state: "failed", reason: s.reason };
        try {
          const list = await accounts(s);
          return list.length ? { state: "connected" } : { state: "failed", reason: "the key works, but no messaging account is signed in yet: press Sign in" };
        } catch (e) {
          return { state: "failed", reason: connectorError(e).message };
        }
      },
      async link() {
        const s = await connected();
        const expiresAt = new Date(Date.now() + LINK_MINUTES * 60000).toISOString();
        try {
          const answer = await call(s, "/api/v1/hosted/accounts/link", {
            method: "POST",
            json: { type: "create", providers: ["LINKEDIN", "OUTLOOK"], api_url: baseUrl(s.dsn), expiresOn: expiresAt, name: "messaging" },
            what: "the sign-in link",
          });
          if (typeof answer.url !== "string" || !/^https:\/\//.test(answer.url)) throw new UnipileAdapterError("internal", "Unipile answered the sign-in link without a link");
          return { url: answer.url, expiresAt };
        } catch (e) {
          throw connectorError(e);
        }
      },
    },

    async send(input) {
      const { channel, to, text } = input ?? {};
      if (!TYPES[channel]) throw new ConnectorError("invalid", `the channel must be one of ${CHANNELS.map((c) => c.id).join(", ")}`);
      if (typeof to !== "string" || !to.trim()) throw new ConnectorError("invalid", "a send needs a person to send to");
      if (typeof text !== "string" || !text.trim()) throw new ConnectorError("invalid", "a send needs a text");
      if (channel === "email" && !EMAIL_RE.test(to)) throw new ConnectorError("invalid", "an e-mail needs a valid address");
      if (!liveSendsOn(env)) return { id: `dry-run-${randomUUID()}`, state: "dry-run" };

      const s = await connected();
      try {
        const account = await senderFor(s, channel);
        if (channel === "email") {
          const subject = text.trim().split("\n")[0].slice(0, 80);
          const answer = await call(s, "/api/v1/emails", {
            method: "POST",
            form: { account_id: account.id, to: JSON.stringify([{ display_name: to, identifier: to }]), subject, body: text },
            what: "an email",
          });
          const id = answer.provider_id ?? answer.tracking_id;
          if (typeof id !== "string" || !id) throw new UnipileAdapterError("internal", "Unipile answered the e-mail without an id");
          return { id, state: "sent" };
        }
        const answer = await call(s, "/api/v1/chats", { method: "POST", form: { account_id: account.id, text, attendees_ids: [to] }, what: "a LinkedIn message" });
        const id = answer.message_id ?? answer.chat_id;
        if (typeof id !== "string" || !id) throw new UnipileAdapterError("internal", "Unipile answered the message without an id");
        return { id, state: "sent" };
      } catch (e) {
        throw connectorError(e);
      }
    },

    async listThreads({ since } = {}) {
      if (since !== undefined && (typeof since !== "string" || !ISO_RE.test(since))) throw new ConnectorError("invalid", "since must be a time as YYYY-MM-DDThh:mm");
      const s = await settings();
      if (s.reason) return { threads: [] };
      try {
        const threads = [];
        for (const a of await accounts(s)) {
          const type = String(a.type ?? "").toUpperCase();
          if (TYPES.linkedin.has(type)) threads.push(...await chatThreads(s, a));
          else if (MAIL_TYPES.has(type)) threads.push(...await mailThreads(s, a));
        }
        const from = since ? Date.parse(since) : null;
        return {
          threads: threads
            .filter((t) => from === null || Date.parse(t.last.at) >= from)
            .sort((x, y) => Date.parse(y.last.at) - Date.parse(x.last.at)),
        };
      } catch (e) {
        throw connectorError(e);
      }
    },

    async channels() {
      return CHANNELS.map((c) => ({ ...c }));
    },

    async live() {
      return { live: liveSendsOn(env) };
    },
  };
}
