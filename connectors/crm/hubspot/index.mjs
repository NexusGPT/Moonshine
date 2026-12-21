/* The HubSpot CRM connector (kind crm, docs/connectors/crm.md). It reads HubSpot's CRM API v3 at https://api.hubapi.com
   with a private app access token (Authorization: Bearer <token>); it only reads.
     contacts  -> people    GET /crm/v3/objects/contacts?limit=&after=&properties=      a page: { results, paging.next.after }
                            POST /crm/v3/objects/contacts/search { query, limit, after, properties }   (listPeople with a query)
                            GET /crm/v3/objects/contacts/<id>?properties=&associations=notes
     notes     -> history   POST /crm/v3/objects/notes/batch/read { properties, inputs: [{ id }] }
     companies -> clients   GET /crm/v3/objects/companies?limit=&after=&properties=;  /crm/v3/objects/companies/<id>
     deals     -> needs     GET /crm/v3/objects/deals?limit=&after=&properties=&associations=companies;  /crm/v3/objects/deals/<id>
     owners    -> a need's owner   GET /crm/v3/owners/<ownerId>
     pipelines -> a need's state   GET /crm/v3/pipelines/deals, then GET /crm/v3/pipelines/deals/<pipelineId>/stages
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
import { ConnectorError } from "../../../server/connectors/errors.mjs";
import contract from "../../../server/connectors/contracts/crm.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const F = contract.functions;
const BASE = "https://api.hubapi.com";
const TIMEOUT_MS = 10000;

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
function input(fn, value) {
  const r = F[fn].input.safeParse(value ?? {});
  if (!r.success)
    throw new ConnectorError(
      "invalid",
      `${fn}(): ${r.error.issues[0]?.path.join(".") || "input"} ${r.error.issues[0]?.message ?? ""}`.trim()
    );
  return r.data;
}

/** The names and settings in use: the table, each name overridden by a setting of the same name. */
export function namesOf(own = {}) {
  const pick = (k, d) => (typeof own[k] === "string" ? own[k].trim() : (own[k] ?? d));
  const n = Object.fromEntries(Object.entries(NAMES).map(([k, d]) => [k, pick(k, d)]));
  const s = Object.fromEntries(Object.entries(DEFAULTS).map(([k, d]) => [k, pick(k, d)]));
  const list = v =>
    String(v ?? "")
      .split(",")
      .map(x => x.trim())
      .filter(Boolean);
  const size = Number(s.page_size);
  return {
    ...n,
    pipeline: s.pipeline || null,
    won: list(s.won_stages),
    lost: list(s.lost_stages),
    own: new Set(list(s.own_company_ids)),
    pageSize: Number.isInteger(size) && size >= 1 && size <= 100 ? size : DEFAULTS.page_size
  };
}

/** A HubSpot time (ISO 8601, or milliseconds since 1970) -> YYYY-MM-DDThh:mm (UTC), or null. */
export function isoTime(v) {
  if (v == null || v === "") return null;
  const d = /^\d+$/.test(String(v)) ? new Date(Number(v)) : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 16);
}
const isoDay = v => isoTime(v)?.slice(0, 10) ?? null;

/* The stage ids of HubSpot's default deal pipeline that mean won and lost: used only when the pipelines read fails. */
export const FALLBACK_WON = "closedwon";
export const FALLBACK_LOST = "closedlost";
const BATCH_MAX = 100; /* an object batch read takes at most 100 inputs (using-object-apis.md, Limits) */

/** The text of a note's body: HubSpot keeps it as HTML. */
export const plainText = html =>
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

const loadReplies = () => JSON.parse(readFileSync(path.join(HERE, "recorded/replies.json"), "utf8")).replies;

/** The key of a recorded reply: method and path, then the after of a page, the query of a search, the ids of a batch read. */
export function replyKey(method, route, { after, query, ids } = {}) {
  const q = [
    ["after", after],
    ["query", query],
    ["ids", ids?.length ? [...ids].sort().join(",") : null]
  ].filter(([, v]) => v != null && v !== "");
  return `${method} ${route}${q.length ? "?" + new URLSearchParams(q).toString() : ""}`;
}

/** A HubSpot reply's status -> the error code of the contract, or null for a 2xx. */
export function errorOf(status) {
  if (status >= 200 && status < 300) return null;
  if (status === 401 || status === 403) return "refused";
  if (status === 404) return "not-found";
  if (status === 429) return "rate-limited";
  if (status === 400 || status === 409 || status === 422) return "invalid";
  return "unavailable";
}

export function createHubspot({ key = null, own = {}, fetch = globalThis.fetch, replies = null } = {}) {
  const N = namesOf(own);
  let typedKey = null;
  const liveKey = () => typedKey || key;
  let recorded = replies;

  /** One call to HubSpot (or its recorded reply): the body of a 2xx, else ConnectorError. The key goes in the header only. */
  async function call(method, route, { query = {}, body = null, mark = {} } = {}, useKey = liveKey()) {
    if (!useKey) {
      recorded ??= loadReplies();
      const r = recorded[replyKey(method, route, mark)];
      if (!r) throw new ConnectorError("not-found", `no recorded reply for ${method} ${route}`);
      const code = errorOf(r.status);
      const category = r.body?.category ?? r.body?.errorType;
      if (code) throw new ConnectorError(code, `HubSpot answered ${r.status}${category ? " " + category : ""}`);
      return r.body;
    }
    const url = new URL(route, BASE);
    for (const [k, v] of Object.entries(query)) if (v != null && v !== "") url.searchParams.set(k, v);
    const headers = { authorization: `Bearer ${useKey}`, accept: "application/json" };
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

  const props = (...names) => names.filter(Boolean).join(",");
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
  const route = (object, id) =>
    `/crm/v3/objects/${encodeURIComponent(object)}${id != null ? "/" + encodeURIComponent(id) : ""}`;
  const next = r => r.paging?.next?.after ?? null;
  const text = v => (v == null || String(v).trim() === "" ? null : String(v).trim());

  const person = (c, notes = []) => {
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
        .filter(h => h.at)
        .sort((a, b) => b.at.localeCompare(a.at))
    };
  };
  const client = o => ({
    id: String(o.id),
    name: text(o.properties?.[N.client_name]) ?? `company ${o.id}`,
    site: text(o.properties?.[N.client_site]),
    own: N.own.has(String(o.id))
  });

  const companyNames = new Map();
  async function companyName(id) {
    if (!companyNames.has(id)) {
      const o = await call("GET", route(N.object_client, id), { query: { properties: CLIENT_PROPS } });
      companyNames.set(id, client(o).name);
    }
    return companyNames.get(id);
  }
  const ownerNames = new Map();
  async function ownerName(id) {
    if (!ownerNames.has(id)) {
      let name = null;
      try {
        const o = await call("GET", `/crm/v3/owners/${encodeURIComponent(id)}`);
        name = [o.firstName, o.lastName].map(text).filter(Boolean).join(" ") || null;
      } catch (e) {
        if (e.code !== "not-found") throw e;
      }
      ownerNames.set(id, name);
    }
    return ownerNames.get(id);
  }
  /* The probability of each deal stage, by stage id: read once per connector, or null when the read failed. */
  let stagesRead = null;
  function stageProbabilities() {
    stagesRead ??= (async () => {
      try {
        const pipelines = (await call("GET", "/crm/v3/pipelines/deals")).results ?? [];
        const map = new Map();
        for (const p of pipelines) {
          const stages =
            (await call("GET", `/crm/v3/pipelines/deals/${encodeURIComponent(p.id)}/stages`)).results ?? [];
          for (const s of stages) {
            const v = Number(s.metadata?.probability);
            if (s.id != null && s.metadata?.probability != null && Number.isFinite(v)) map.set(String(s.id), v);
          }
        }
        return map;
      } catch (e) {
        if (e?.name !== "ConnectorError") throw e;
        return null;
      }
    })();
    return stagesRead;
  }
  /* won or lost by the settings first, then by the stage's probability (1.0 won, 0.0 lost); with no pipelines read,
     by the default stage ids closedwon and closedlost. */
  const stateOf = (stage, probabilities) => {
    if (N.won.includes(stage)) return "won";
    if (N.lost.includes(stage)) return "lost";
    if (!probabilities) return stage === FALLBACK_WON ? "won" : stage === FALLBACK_LOST ? "lost" : "open";
    const v = probabilities.get(String(stage));
    return v === 1 ? "won" : v === 0 ? "lost" : "open";
  };
  const inPipeline = d => !N.pipeline || d.properties?.[N.need_pipeline] === N.pipeline;
  const need = async (d, probabilities) => {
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

  async function notesOf(c) {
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
    label: "HubSpot CRM",
    connect: {
      needsKey: false,
      /* With a key: one live read of a contact; an accepted key is kept in memory for the calls that follow.
         With no key: the recorded replies (or the key of the environment). */
      async test({ key: given } = {}) {
        try {
          await call("GET", route(N.object_person), { query: { limit: 1 } }, given || liveKey());
          if (given) typedKey = given;
          return { state: "connected" };
        } catch (e) {
          return {
            state: "failed",
            reason:
              e.code === "refused"
                ? "HubSpot refused the key: check the private app's token and its read scopes"
                : e.message
          };
        }
      }
    },

    async listNeeds(args) {
      const { state = "open", after } = input("listNeeds", args);
      const r = await call("GET", route(N.object_need), {
        query: { limit: N.pageSize, after, properties: NEED_PROPS, associations: N.object_client },
        mark: { after }
      });
      const probabilities = await stageProbabilities();
      const deals = (r.results ?? [])
        .filter(inPipeline)
        .filter(d => state === "all" || stateOf(d.properties?.[N.need_stage], probabilities) === "open");
      const items = [];
      for (const d of deals) items.push(await need(d, probabilities));
      return { items, next: next(r) };
    },

    async getNeed(args) {
      const { id } = input("getNeed", args);
      const d = await call("GET", route(N.object_need, id), {
        query: { properties: NEED_PROPS, associations: N.object_client }
      });
      if (!inPipeline(d)) throw new ConnectorError("not-found", "the deal is not in the pipeline of needs");
      return need(d, await stageProbabilities());
    },

    async listPeople(args) {
      const { query, after } = input("listPeople", args);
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

    async getPerson(args) {
      const { id } = input("getPerson", args);
      const c = await call("GET", route(N.object_person, id), {
        query: { properties: PERSON_PROPS, associations: N.object_note }
      });
      return person(c, await notesOf(c));
    },

    async listClients(args) {
      const { after } = input("listClients", args);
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

export default function create({ own = {}, env = process.env } = {}) {
  return createHubspot({ key: env.MOONSHINE_KEY_CRM_HUBSPOT || null, own });
}
