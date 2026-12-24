/* The HubSpot CRM connector (kind crm, docs/connectors/crm.md). It reads HubSpot's CRM API at https://api.hubapi.com
   with a key of the account (Authorization: Bearer <key>); it only reads. HubSpot dates its versions, and the date stands
   after the family of an address: /crm/objects/<version>, /crm/owners/<version>, /crm/pipelines/<version>. Below, <v> is
   VERSION, the one place it is written.
     contacts  -> people    GET /crm/objects/<v>/contacts?limit=&after=&properties=      a page: { results, paging.next.after }
                            POST /crm/objects/<v>/contacts/search { query, limit, after, properties }   (listPeople with a query)
                            GET /crm/objects/<v>/contacts/<id>?properties=&associations=notes
     notes     -> history   POST /crm/objects/<v>/notes/batch/read { properties, inputs: [{ id }] }
     companies -> clients   GET /crm/objects/<v>/companies?limit=&after=&properties=;  /crm/objects/<v>/companies/<id>
     deals     -> needs     GET /crm/objects/<v>/deals?limit=&after=&properties=&associations=companies;  /crm/objects/<v>/deals/<id>
     owners    -> a need's owner   GET /crm/owners/<v>/<ownerId>
     pipelines -> a need's state   GET /crm/pipelines/<v>/deals, then GET /crm/pipelines/<v>/deals/<pipelineId>/stages
                                   (once per connector): a stage's metadata.probability 1.0 is won, 0.0 lost, else open
   Every object and property name of HubSpot is in the table NAMES below; connector_settings.crm.hubspot overrides each
   one by its setting name (for example person_job_title: my_title_property).

   Live calls need a key: MOONSHINE_KEY_CRM_HUBSPOT (the registry puts a key typed on Connections there), or a key the
   Connect window's Test accepted. With no key it answers from recorded/replies.json and calls nothing.
   The default export is the registry's create({ own, env }); createHubspot({ key, own, fetch, replies }) is the same
   connector with its key, settings, fetch and recorded replies given (tests). */

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { z } from "zod";
import { ConnectorError, codeOf, messageOf } from "../../../server/connectors/errors.ts";
import contract from "../../../server/connectors/contracts/crm.ts";

/* the shape of its logo, from Simple Icons (CC0) */
const LOGO =
  "M18.164 7.93V5.084a2.198 2.198 0 001.267-1.978v-.067A2.2 2.2 0 0017.238.845h-.067a2.2 2.2 0 00-2.193 2.193v.067a2.196 2.196 0 001.252 1.973l.013.006v2.852a6.22 6.22 0 00-2.969 1.31l.012-.01-7.828-6.095A2.497 2.497 0 104.3 4.656l-.012.006 7.697 5.991a6.176 6.176 0 00-1.038 3.446c0 1.343.425 2.588 1.147 3.607l-.013-.02-2.342 2.343a1.968 1.968 0 00-.58-.095h-.002a2.033 2.033 0 102.033 2.033 1.978 1.978 0 00-.1-.595l.005.014 2.317-2.317a6.247 6.247 0 104.782-11.134l-.036-.005zm-.964 9.378a3.206 3.206 0 113.215-3.207v.002a3.206 3.206 0 01-3.207 3.207z";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const F = contract.functions;
const BASE = "https://api.hubapi.com";
const VERSION = "2026-09";
const OBJECTS = `/crm/objects/${VERSION}`;
const OWNERS = `/crm/owners/${VERSION}`;
const DEAL_PIPELINES = `/crm/pipelines/${VERSION}/deals`;
const TIMEOUT_MS = 10000;

/** What HubSpot answers: an object, a page of objects, an owner, a pipeline or a stage; each field is there only for some. */
export type Hs = {
  id?: string | number;
  properties?: { [name: string]: string | null | undefined };
  associations?: { [object: string]: { results?: Hs[] } };
  createdAt?: string;
  results?: Hs[];
  paging?: { next?: { after?: string } };
  metadata?: { probability?: string | number };
  firstName?: string;
  lastName?: string;
  category?: string;
  errorType?: string;
};
/** The settings of the connector, by setting name. */
export type Own = { [name: string]: string | number | undefined };
/** The object and property names in use, by setting name. */
export type Names = { [name: string]: string | number };
/** A note of a person's history. */
export type Hist = { at: string | null; kind: string; text: string };
/** Where a recorded reply is found: a page's after, a search's query, a batch read's ids. */
export type Mark = { after?: string; query?: string; ids?: string[] };

/* The names of HubSpot's objects and properties, by setting name. A setting of the same name overrides one. */
export const NAMES = {
  object_person: "contacts",
  object_client: "companies",
  object_need: "deals",
  object_note: "notes",
  person_first_name: "firstname",
  person_last_name: "lastname",
  person_email: "email",
  person_job_title: "jobtitle",
  person_company: "company",
  person_city: "city",
  person_country: "country",
  person_skills: "" /* a multiple checkboxes property of skills (values joined by ;), none when empty */,
  client_name: "name",
  client_site: "domain",
  need_title: "dealname",
  need_pipeline: "pipeline",
  need_stage: "dealstage",
  need_opened: "createdate",
  need_owner: "hubspot_owner_id",
  need_description: "description",
  note_body: "hs_note_body",
  note_time: "hs_timestamp"
};

/* The other settings: which deals are needs and what their stages mean. */
export const DEFAULTS = {
  pipeline: "" /* the pipeline id whose deals are needs; every pipeline when empty */,
  won_stages: "" /* stage ids, comma separated, that mean won whatever their probability */,
  lost_stages: "" /* stage ids, comma separated, that mean lost whatever their probability */,
  own_company_ids: "" /* company ids, comma separated, that are the agency's own */,
  page_size: 100
};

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

/** The names and settings in use: the table, each name overridden by a setting of the same name. */
export function namesOf(own: Own = {}) {
  const pick = (k: string, d: number | string) => (typeof own[k] === "string" ? own[k].trim() : (own[k] ?? d));
  const n = Object.fromEntries(Object.entries(NAMES).map(([k, d]) => [k, pick(k, d)]));
  const s = Object.fromEntries(Object.entries(DEFAULTS).map(([k, d]) => [k, pick(k, d)]));
  const list = (v: unknown) =>
    String(v ?? "")
      .split(",")
      .map(x => x.trim())
      .filter(Boolean);
  const size = Number(s.page_size);
  return Object.assign(n, {
    pipeline: s.pipeline || null,
    won: list(s.won_stages),
    lost: list(s.lost_stages),
    own: new Set(list(s.own_company_ids)),
    pageSize: Number.isInteger(size) && size >= 1 && size <= 100 ? size : DEFAULTS.page_size
  });
}

/** A HubSpot time (ISO 8601, or milliseconds since 1970) -> YYYY-MM-DDThh:mm (UTC), or null. */
export function isoTime(v: string | number | null | undefined) {
  if (v == null || v === "") return null;
  const d = /^\d+$/.test(String(v)) ? new Date(Number(v)) : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 16);
}
const isoDay = (v: string | number | null | undefined) => isoTime(v)?.slice(0, 10) ?? null;

/* The stage ids of HubSpot's default deal pipeline that mean won and lost: used only when the pipelines read fails. */
export const FALLBACK_WON = "closedwon";
export const FALLBACK_LOST = "closedlost";
const BATCH_MAX = 100; /* an object batch read takes at most 100 inputs (using-object-apis.md, Limits) */

/** The text of a note's body: HubSpot keeps it as HTML. */
export const plainText = (html: unknown) =>
  String(html ?? "")
    .replace(/<br\s*\/?>|<\/p>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

const loadReplies = (): { [key: string]: { status: number; body?: Hs } } =>
  JSON.parse(readFileSync(path.join(HERE, "recorded/replies.json"), "utf8")).replies;

/** The key of a recorded reply: method and path, then the after of a page, the query of a search, the ids of a batch read. */
export function replyKey(method: string, route: string, { after, query, ids }: Mark = {}) {
  const all: [string, string | null | undefined][] = [
    ["after", after],
    ["query", query],
    ["ids", ids?.length ? [...ids].sort().join(",") : null]
  ];
  const q = all.filter((p: [string, string | null | undefined]): p is [string, string] => p[1] != null && p[1] !== "");
  return `${method} ${route}${q.length ? "?" + new URLSearchParams(q).toString() : ""}`;
}

/** A HubSpot reply's status -> the error code of the contract, or null for a 2xx. */
export function errorOf(status: number) {
  if (status >= 200 && status < 300) return null;
  if (status === 401 || status === 403) return "refused";
  if (status === 404) return "not-found";
  if (status === 429) return "rate-limited";
  if (status === 400 || status === 409 || status === 422) return "invalid";
  return "unavailable";
}

export function createHubspot({
  key = null,
  own = {},
  fetch = globalThis.fetch,
  replies = null
}: {
  key?: string | null;
  own?: Own;
  fetch?: (url: string | URL, init: RequestInit) => Promise<Pick<Response, "status" | "json">>;
  replies?: { [key: string]: { status: number; body?: Hs } } | null;
} = {}) {
  const N = namesOf(own);
  let typedKey: string | null = null;
  const liveKey = () => typedKey || key;
  let recorded: { [key: string]: { status: number; body?: Hs } } | null = replies;

  /** One call to HubSpot (or its recorded reply): the body of a 2xx, else ConnectorError. The key goes in the header only. */
  async function call(
    method: string,
    route: string,
    {
      query = {},
      body = null,
      mark = {}
    }: { query?: { [name: string]: string | number | undefined }; body?: object | null; mark?: Mark } = {},
    useKey: string | null = liveKey()
  ): Promise<Hs> {
    if (!useKey) {
      recorded ??= loadReplies();
      const r = recorded[replyKey(method, route, mark)];
      if (!r) throw new ConnectorError("not-found", `no recorded reply for ${method} ${route}`);
      const code = errorOf(r.status);
      const category = r.body?.category ?? r.body?.errorType;
      if (code) throw new ConnectorError(code, `HubSpot answered ${r.status}${category ? " " + category : ""}`);
      return r.body ?? {};
    }
    const url = new URL(route, BASE);
    for (const [k, v] of Object.entries(query)) if (v != null && v !== "") url.searchParams.set(k, String(v));
    const headers: { [name: string]: string } = { authorization: `Bearer ${useKey}`, accept: "application/json" };
    if (body) headers["content-type"] = "application/json";
    let res;
    try {
      res = await fetch(url, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(TIMEOUT_MS)
      });
    } catch {
      throw new ConnectorError("unavailable", "HubSpot did not answer");
    }
    const code = errorOf(res.status);
    if (code) {
      let category = "";
      try {
        const b = await res.json();
        category = String(b?.category ?? b?.errorType ?? "");
      } catch {
        /* a body that is not JSON: the status says it */
      }
      throw new ConnectorError(
        code,
        `HubSpot answered ${res.status}${/^[A-Z_]{1,40}$/.test(category) ? " " + category : ""}`
      );
    }
    try {
      return await res.json();
    } catch {
      throw new ConnectorError("unavailable", "HubSpot answered a body that is not JSON");
    }
  }

  const props = (...names: unknown[]) => names.filter(Boolean).join(",");
  const PERSON_PROPS = props(
    N.person_first_name,
    N.person_last_name,
    N.person_email,
    N.person_job_title,
    N.person_company,
    N.person_city,
    N.person_country,
    N.person_skills
  );
  const CLIENT_PROPS = props(N.client_name, N.client_site);
  const NEED_PROPS = props(
    N.need_title,
    N.need_pipeline,
    N.need_stage,
    N.need_opened,
    N.need_owner,
    N.need_description
  );
  const route = (object: string | number, id?: string | number | null) =>
    `${OBJECTS}/${encodeURIComponent(object)}${id != null ? "/" + encodeURIComponent(id) : ""}`;
  const next = (r: Hs) => r.paging?.next?.after ?? null;
  const text = (v: unknown) => (v == null || String(v).trim() === "" ? null : String(v).trim());

  const person = (c: Hs, notes: Hs[] = []) => {
    const p = c.properties ?? {};
    const title = text(p[N.person_job_title]),
      company = text(p[N.person_company]);
    return {
      id: String(c.id),
      name:
        [p[N.person_first_name], p[N.person_last_name]].map(text).filter(Boolean).join(" ") ||
        text(p[N.person_email]) ||
        `contact ${c.id}`,
      headline: title,
      email: text(p[N.person_email]),
      location: [p[N.person_city], p[N.person_country]].map(text).filter(Boolean).join(", ") || null,
      skills: N.person_skills
        ? String(p[N.person_skills] ?? "")
            .split(";")
            .map(s => s.trim())
            .filter(Boolean)
        : [],
      positions: title || company ? [{ title: title ?? "", company, from: null, to: null }] : [],
      history: notes
        .map(n => ({
          at: isoTime(n.properties?.[N.note_time]) ?? isoTime(n.createdAt),
          kind: "note",
          text: plainText(n.properties?.[N.note_body])
        }))
        .filter((h: Hist): h is Hist & { at: string } => h.at != null && h.at !== "")
        .sort((a, b) => b.at.localeCompare(a.at))
    };
  };
  const client = (o: Hs) => ({
    id: String(o.id),
    name: text(o.properties?.[N.client_name]) ?? `company ${o.id}`,
    site: text(o.properties?.[N.client_site]),
    own: N.own.has(String(o.id))
  });

  const companyNames: Map<string, string> = new Map();
  async function companyName(id: string) {
    if (!companyNames.has(id)) {
      const o = await call("GET", route(N.object_client, id), { query: { properties: CLIENT_PROPS } });
      companyNames.set(id, client(o).name);
    }
    return companyNames.get(id);
  }
  /* A name must not cost a need: an owner that could not be read is null. A refused or unknown owner is not asked again;
     one HubSpot was too busy for is, at the next reading, or the name would be missing for as long as the connector runs. */
  const ownerNames: Map<string, string | null> = new Map();
  const ownersToAskAgain: Set<string> = new Set();
  function forgetUnansweredOwners() {
    for (const id of ownersToAskAgain) ownerNames.delete(id);
    ownersToAskAgain.clear();
  }
  async function ownerName(id: string) {
    if (!ownerNames.has(id)) {
      let name = null;
      try {
        const o = await call("GET", `${OWNERS}/${encodeURIComponent(id)}`);
        name = [o.firstName, o.lastName].map(text).filter(Boolean).join(" ") || null;
      } catch (e) {
        const code = codeOf(e);
        if (code === undefined) throw e;
        if (code === "rate-limited" || code === "unavailable") ownersToAskAgain.add(id);
      }
      ownerNames.set(id, name);
    }
    return ownerNames.get(id) ?? null;
  }
  /* The probability of each deal stage, by stage id: read once per connector, or null when the read failed. */
  let stagesRead: Promise<Map<string, number> | null> | null = null;
  function stageProbabilities() {
    stagesRead ??= (async () => {
      try {
        const pipelines = (await call("GET", DEAL_PIPELINES)).results ?? [];
        const map: Map<string, number> = new Map();
        for (const p of pipelines) {
          const stages =
            (await call("GET", `${DEAL_PIPELINES}/${encodeURIComponent(String(p.id))}/stages`)).results ?? [];
          for (const s of stages) {
            const v = Number(s.metadata?.probability);
            if (s.id != null && s.metadata?.probability != null && Number.isFinite(v)) map.set(String(s.id), v);
          }
        }
        return map;
      } catch (e) {
        if (!(e instanceof Error) || e.name !== "ConnectorError") throw e;
        return null;
      }
    })();
    return stagesRead;
  }
  /* won or lost by the settings first, then by the stage's probability (1.0 won, 0.0 lost); with no pipelines read,
     by the default stage ids closedwon and closedlost. */
  const stateOf = (stage: string | null | undefined, probabilities: Map<string, number> | null) => {
    if (stage != null && N.won.includes(stage)) return "won";
    if (stage != null && N.lost.includes(stage)) return "lost";
    if (!probabilities) return stage === FALLBACK_WON ? "won" : stage === FALLBACK_LOST ? "lost" : "open";
    const v = probabilities.get(String(stage));
    return v === 1 ? "won" : v === 0 ? "lost" : "open";
  };
  const inPipeline = (d: Hs) => !N.pipeline || d.properties?.[N.need_pipeline] === N.pipeline;
  const need = async (d: Hs, probabilities: Map<string, number> | null) => {
    const p = d.properties ?? {};
    const companyId = d.associations?.[N.object_client]?.results?.[0]?.id ?? null;
    const owner = text(p[N.need_owner]);
    return {
      id: String(d.id),
      title: text(p[N.need_title]) ?? `deal ${d.id}`,
      client: companyId ? { id: String(companyId), name: await companyName(String(companyId)) } : null,
      state: stateOf(p[N.need_stage], probabilities),
      openedOn: isoDay(p[N.need_opened]),
      owner: owner ? await ownerName(owner) : null,
      description: text(p[N.need_description])
    };
  };

  async function notesOf(c: Hs) {
    /* Only the first page of the contact's note associations: the object read pages them (paging.next.after) and the
       documentation gives no route to read the further pages of an object read's associations (README). */
    const ids = (c.associations?.[N.object_note]?.results ?? []).map(n => String(n.id));
    const notes = [];
    for (let i = 0; i < ids.length; i += BATCH_MAX) {
      const group = ids.slice(i, i + BATCH_MAX);
      const r = await call("POST", `${route(N.object_note)}/batch/read`, {
        body: { properties: [N.note_body, N.note_time], inputs: group.map(id => ({ id })) },
        mark: { ids: group }
      });
      notes.push(...(r.results ?? []));
    }
    return notes;
  }

  return {
    label: "HubSpot",
    logo: { box: "0 0 24 24", paths: [["#ff7a59", LOGO]] },
    connect: {
      needsKey: async () => !liveKey(),
      /* With a key: one live read of a contact; an accepted key is kept in memory for the calls that follow.
         With no key: the recorded replies (or the key of the environment). */
      async test({ key: given }: { key?: string } = {}) {
        try {
          await call("GET", route(N.object_person), { query: { limit: 1 } }, given || liveKey());
          if (given) typedKey = given;
          return { state: "connected" };
        } catch (e) {
          return {
            state: "failed",
            reason:
              codeOf(e) === "refused"
                ? "HubSpot refused the key: check the private app's token and its read scopes"
                : messageOf(e)
          };
        }
      }
    },

    async listNeeds(args: unknown) {
      const { state = "open", after } = input("listNeeds", F.listNeeds.input, args);
      forgetUnansweredOwners();
      const r = await call("GET", route(N.object_need), {
        query: { limit: N.pageSize, after, properties: NEED_PROPS, associations: N.object_client },
        mark: { after }
      });
      const probabilities = await stageProbabilities();
      const deals = (r.results ?? [])
        .filter(inPipeline)
        .filter(d => state === "all" || stateOf(d.properties?.[N.need_stage], probabilities) === "open");
      const items: Awaited<ReturnType<typeof need>>[] = [];
      for (const d of deals) items.push(await need(d, probabilities));
      return { items, next: next(r) };
    },

    async getNeed(args: unknown) {
      const { id } = input("getNeed", F.getNeed.input, args);
      forgetUnansweredOwners();
      const d = await call("GET", route(N.object_need, id), {
        query: { properties: NEED_PROPS, associations: N.object_client }
      });
      if (!inPipeline(d)) throw new ConnectorError("not-found", "the deal is not in the pipeline of needs");
      return need(d, await stageProbabilities());
    },

    async listPeople(args: unknown) {
      const { query, after } = input("listPeople", F.listPeople.input, args);
      const q = query?.trim();
      const r = q
        ? await call("POST", `${route(N.object_person)}/search`, {
            body: { query: q, limit: N.pageSize, after, properties: PERSON_PROPS.split(",") },
            mark: { after, query: q }
          })
        : await call("GET", route(N.object_person), {
            query: { limit: N.pageSize, after, properties: PERSON_PROPS },
            mark: { after }
          });
      return { items: (r.results ?? []).map(c => person(c)), next: next(r) };
    },

    async getPerson(args: unknown) {
      const { id } = input("getPerson", F.getPerson.input, args);
      const c = await call("GET", route(N.object_person, id), {
        query: { properties: PERSON_PROPS, associations: N.object_note }
      });
      return person(c, await notesOf(c));
    },

    async listClients(args: unknown) {
      const { after } = input("listClients", F.listClients.input, args);
      const r = await call("GET", route(N.object_client), {
        query: { limit: N.pageSize, after, properties: CLIENT_PROPS },
        mark: { after }
      });
      return { items: (r.results ?? []).map(client), next: next(r) };
    },

    /* The mode in use: "live" (a key is set) or "recorded". */
    mode: () => (liveKey() ? "live" : "recorded")
  };
}

export default function create({
  own = {},
  env = process.env
}: {
  own?: Own;
  env?: { [name: string]: string | undefined };
} = {}) {
  return createHubspot({ key: env.MOONSHINE_KEY_CRM_HUBSPOT || null, own });
}
