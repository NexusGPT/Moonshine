/* The Folio CRM connector (kind crm, docs/connectors/crm.md). Folio is an invented CRM with a JSON API over HTTP:
     GET /v2/contacts?cursor=&q=          people, a page at a time: { data: [contact], paging: { next_cursor } }
     GET /v2/contacts/<handle>            one person: { data: contact }
     GET /v2/contacts/<handle>/timeline   the person's history: { data: [{ ts (seconds), type, body }] }
     GET /v2/organisations?cursor=        companies, a page at a time; /v2/organisations/<handle> one of them
     GET /v2/deals?status=active&cursor=  needs, a page at a time; /v2/deals/<handle> one of them
     GET /v2/ping                         answers 200 when the key is accepted
   Days come as DD/MM/YYYY; the connector answers them as YYYY-MM-DD.

   Live calls need both the address of Folio (MOONSHINE_FOLIO_URL) and a key (MOONSHINE_KEY_CRM_FOLIO, or a key the
   Connect window's Test accepted). With no address and no key it answers from recorded/replies.json and calls nothing.
   The default export is the registry's create({ settings, env }); createFolio({ base, key, fetch, replies }) is the
   same connector with its address, key, fetch and recorded replies given (tests). */

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { z } from "zod";
import { ConnectorError, messageOf } from "../../../server/connectors/errors.ts";
import contract from "../../../server/connectors/contracts/crm.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const F = contract.functions;
const TIMEOUT_MS = 10000;
const NEED_STATE: { [status: string]: string } = { active: "open", signed: "won", dropped: "lost", archived: "closed" };

/** What Folio answers, by object; each field not named here is not read. Days are DD/MM/YYYY, times are seconds. */
export type Contact = {
  handle: string;
  firstName?: string;
  lastName?: string;
  tagline?: string | null;
  mail?: string | null;
  city?: string | null;
  tags?: string[];
  jobs?: { role: string; employer?: string | null; start?: string; end?: string }[];
};
export type Org = { handle: string; name: string; website?: string | null; isHouseAccount?: boolean };
export type Deal = {
  handle: string;
  subject: string;
  orgRef?: string | null;
  status: string;
  created?: string;
  manager?: string | null;
  brief?: string | null;
};
export type Stamp = { ts: number; type: string; body?: string | null };
/** A page or one object: the data, and where the next page is. */
export type Reply<D> = { data: D; paging?: { next_cursor?: string | null } };
/** What a get() may be asked: a query value is left out when null. */
export type Query = { [name: string]: string | null | undefined };

/** The input checked against the contract's input shape, or ConnectorError "invalid". */
function input<S extends z.ZodType>(fn: string, schema: S, value: unknown): z.output<S> {
  const r = schema.safeParse(value ?? {});
  if (!r.success)
    throw new ConnectorError(
      "invalid",
      `${fn}(): ${r.error.issues[0]?.path.join(".") || "input"} ${r.error.issues[0]?.message ?? ""}`.trim()
    );
  return r.data;
}

/** DD/MM/YYYY -> YYYY-MM-DD; anything else -> null. */
export function isoDay(day: string | null | undefined) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(day ?? "");
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

/** Seconds since 1970 -> YYYY-MM-DDThh:mmZ. */
const isoTime = (ts: number) => `${new Date(ts * 1000).toISOString().slice(0, 16)}Z`;

const loadReplies = () => JSON.parse(readFileSync(path.join(HERE, "recorded/replies.json"), "utf8")).replies;

/** The key of a recorded reply: method, path and the query without q (the connector filters names itself). */
function replyKey(route: string, query: Query) {
  const q = Object.entries(query)
    .filter((p: [string, string | null | undefined]): p is [string, string] => p[0] !== "q" && p[1] != null)
    .sort(([a], [b]) => a.localeCompare(b));
  return `GET ${route}${q.length ? "?" + new URLSearchParams(q).toString() : ""}`;
}

/** A Folio reply's status -> the error code of the contract, or null for a 2xx. */
function errorOf(status: number) {
  if (status >= 200 && status < 300) return null;
  if (status === 401 || status === 403) return "refused";
  if (status === 404) return "not-found";
  if (status === 429) return "rate-limited";
  if (status === 400 || status === 422) return "invalid";
  return "unavailable";
}

export function createFolio({
  base = null,
  key = null,
  fetch = globalThis.fetch,
  replies = null
}: {
  base?: string | null;
  key?: string | null;
  fetch?: typeof globalThis.fetch;
  replies?: { [key: string]: { status: number; body?: unknown } } | null;
} = {}) {
  let typedKey: string | null = null;
  const liveKey = () => typedKey || key;
  const live = () => Boolean(base && liveKey());
  let recorded = replies;

  /** One GET to Folio (or its recorded reply): the body of a 2xx, else ConnectorError. */
  async function get<D>(route: string, query: Query = {}, useKey: string | null = liveKey()): Promise<Reply<D>> {
    if (!(base && useKey)) {
      const found = recorded ?? loadReplies();
      recorded = found;
      const r = found[replyKey(route, query)];
      if (!r) throw new ConnectorError("not-found", `no recorded reply for ${route}`);
      const code = errorOf(r.status);
      if (code) throw new ConnectorError(code);
      return r.body;
    }
    const url = new URL(route, base);
    for (const [k, v] of Object.entries(query)) if (v != null) url.searchParams.set(k, v);
    let res;
    try {
      res = await fetch(url, {
        headers: { authorization: `Bearer ${useKey}`, accept: "application/json" },
        signal: AbortSignal.timeout(TIMEOUT_MS)
      });
    } catch {
      throw new ConnectorError("unavailable");
    }
    const code = errorOf(res.status);
    if (code) throw new ConnectorError(code);
    try {
      return await res.json();
    } catch {
      throw new ConnectorError("unavailable", "Folio answered a body that is not JSON");
    }
  }

  const person = (c: Contact, timeline: Stamp[] = []) => ({
    id: c.handle,
    name: [c.firstName, c.lastName].filter(Boolean).join(" "),
    headline: c.tagline ?? null,
    email: c.mail ?? null,
    location: c.city ?? null,
    skills: c.tags ?? [],
    positions: (c.jobs ?? []).map(j => ({
      title: j.role,
      company: j.employer ?? null,
      from: isoDay(j.start),
      to: isoDay(j.end)
    })),
    history: timeline
      .map(t => ({ at: isoTime(t.ts), kind: t.type, text: t.body ?? "" }))
      .sort((a, b) => b.at.localeCompare(a.at))
  });
  const client = (o: Org) => ({
    id: o.handle,
    name: o.name,
    site: o.website ?? null,
    own: o.isHouseAccount === true
  });

  const orgNames: Map<string, string> = new Map();
  async function orgName(ref: string) {
    if (!orgNames.has(ref)) {
      const o: Reply<Org> = await get(`/v2/organisations/${encodeURIComponent(ref)}`);
      orgNames.set(ref, o.data.name);
    }
    return orgNames.get(ref);
  }
  const need = async (d: Deal) => ({
    id: d.handle,
    title: d.subject,
    client: d.orgRef ? { id: d.orgRef, name: await orgName(d.orgRef) } : null,
    state: NEED_STATE[d.status] ?? "closed",
    openedOn: isoDay(d.created),
    owner: d.manager ?? null,
    description: d.brief ?? null
  });

  return {
    label: "Folio",
    example: true,
    connect: {
      needsKey: async () => !live(),
      /* With a key: a live call to /v2/ping; an accepted key is kept in memory for the calls that follow.
         With no key: the recorded replies (or the key of the environment, when the address is set). */
      async test({ key: given }: { key?: string } = {}) {
        if (given && !base) return { state: "failed", reason: "the address of Folio is not set (MOONSHINE_FOLIO_URL)" };
        try {
          await get("/v2/ping", {}, given || liveKey());
          if (given) typedKey = given;
          return { state: "connected" };
        } catch (e) {
          return { state: "failed", reason: messageOf(e) };
        }
      }
    },

    async listNeeds(args: unknown) {
      const { state = "open", after } = input("listNeeds", F.listNeeds.input, args);
      const r: Reply<Deal[]> = await get("/v2/deals", { status: state === "open" ? "active" : null, cursor: after });
      return { items: await Promise.all(r.data.map(need)), next: r.paging?.next_cursor ?? null };
    },

    async getNeed(args: unknown) {
      const { id } = input("getNeed", F.getNeed.input, args);
      const d: Reply<Deal> = await get(`/v2/deals/${encodeURIComponent(id)}`);
      return need(d.data);
    },

    async listPeople(args: unknown) {
      const { query, after } = input("listPeople", F.listPeople.input, args);
      const r: Reply<Contact[]> = await get("/v2/contacts", { q: query, cursor: after });
      const words = (query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
      const items = r.data.map(c => person(c)).filter(p => words.every(w => p.name.toLowerCase().includes(w)));
      return { items, next: r.paging?.next_cursor ?? null };
    },

    async getPerson(args: unknown) {
      const { id } = input("getPerson", F.getPerson.input, args);
      const route = `/v2/contacts/${encodeURIComponent(id)}`;
      const c: Reply<Contact> = await get(route);
      const t: Reply<Stamp[]> = await get(`${route}/timeline`);
      return person(c.data, t.data);
    },

    async listClients(args: unknown) {
      const { after } = input("listClients", F.listClients.input, args);
      const r: Reply<Org[]> = await get("/v2/organisations", { cursor: after });
      return { items: r.data.map(client), next: r.paging?.next_cursor ?? null };
    },

    /* The mode in use: "live" (address and key set) or "recorded". */
    mode: () => (live() ? "live" : "recorded")
  };
}

export default function create({ env = process.env }: { env?: { [name: string]: string | undefined } } = {}) {
  return createFolio({ base: env.MOONSHINE_FOLIO_URL || null, key: env.MOONSHINE_KEY_CRM_FOLIO || null });
}
