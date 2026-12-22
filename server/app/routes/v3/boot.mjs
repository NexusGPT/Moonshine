/*
   Before, a page start made three synchronous requests one after the other (store.js: v3/state; data.js: v3/crm; screen-welcome.js:
   screens/signin). Now store.js asks this route once and the two others take their part from its answer (window.APPBOOT).

   GET /api/v3/boot[?skip=<prefix>,...][&scope=<name>]
     -> 200 { status, docs, at, me, error?, crm: { status, body }, signin: { status, body } }
   - The state part sits at the top level, in the shape of GET /api/v3/state ({ docs, at, me }), plus `status`: the HTTP status the
     state route would answer. ?skip and ?scope work as on the state route (same rules, same 400 on a wrong value). Who may read it: the
     state route's rule (a signed-in person or the app's token, in the group). Any other caller: `status` 401 or 403, `error`, no docs.
     Unlike the state route it creates no table: with no table app_state it answers no document (the first save creates the table).
   - crm: what GET /api/v3/crm answers, run through that route's own handler (so its own rule): { status, body }.
   - signin: what GET /api/screens/signin answers, through its own handler (it answers every caller): { status, body }.
   - person: the caller's own name and team name (personPart below): { status, body: { name, team } }; the state part's rule.
   The three parts run in parallel. A refused part never refuses the others: the route answers 200 unless ?skip or ?scope is wrong.
   - app (only with ?with=app, so the answer without it is unchanged): the settings part, appPart() below:
     { words: { roles, stages }, brand: { name, logo, colour, accent, chart? }, connectors: { <kind>: { name, label } },
       crm: { views }, messaging: { channels, live, campaigns, replies }, search: { defaultPlace, contact },
       sending: { start, end, zone, place } } (brand.chart only when the settings name one; with none the pages draw #0078d7; connectors, crm,
       messaging, search and sending only for a caller with a session; defaultPlace "" when the settings name none). GET /api/v3/boot/app answers the same
     part alone. */

/** @import { Ctx, Route } from "../../router.mjs" */
/** @import { Rows } from "../../db/database.mjs" */
/** @import { StateRow, Own } from "./state.mjs" */
import { faultOf } from "../../db/database.mjs";
import { resolveCaller } from "../../identity/caller.mjs";
import { readPersonByIdentity } from "../../identity/person-query.mjs";
import { ApiError, ERROR_STATUS } from "../../router.mjs";
import { routes as crmRoutes } from "./crm.mjs";
import { routes as signinRoutes } from "../settings/signin.mjs";
import { LIST_SCOPED, LIST_NORMAL, SERVER_SCOPES, readOwn, listDocs, ownerOf } from "./state.mjs";
import { loadSettings } from "../../../settings/load.mjs";
import { currentConnectors } from "../../../connectors/registry.mjs";
import { KINDS } from "../../../connectors/kinds.mjs";
import { zonePlace } from "../../schedule/when.mjs";

const SCOPE = /^[a-z0-9-]{1,20}$/;
const PREFIX = /^[a-z0-9._-]{1,80}$/;
const NO_TABLE = "42P01";
const handlerOf = (/** @type {Route[]} */ list, /** @type {string} */ method, /** @type {string} */ p) => {
  const route = list.find(r => r.method === method && r.path === p);
  if (!route) throw new Error("no route");
  return route.handler;
};
const modeHandler = handlerOf(crmRoutes, "GET", "/api/v3/crm");
const signinHandler = handlerOf(signinRoutes, "GET", "/api/screens/signin");

/* The query of the state part, checked as the state route checks it. */
function stateQuery(/** @type {Ctx} */ ctx) {
  const s = ctx.query ? ctx.query.get("scope") : null,
    k = ctx.query ? ctx.query.get("skip") : null;
  if (s != null && s !== "" && !SCOPE.test(s))
    ctx.fail("invalid", "a scope is 1 to 20 characters: a to z, 0 to 9, dash", "scope");
  if (s != null && SERVER_SCOPES.includes(s))
    ctx.fail(
      "invalid",
      "the scope server holds the server's own documents: use another scope name",
      "scope"
    ); /* as the state route */
  const skip = k == null || k === "" ? [] : k.split(",");
  if (skip.length > 10 || !skip.every(x => PREFIX.test(x)))
    ctx.fail(
      "invalid",
      "skip is up to 10 key prefixes, comma separated: a to z, 0 to 9, dot, dash, underscore",
      "skip"
    );
  return { pre: s ? "@" + s + "/" : "", skip };
}

/* The state route's answer, with no "create table". */
async function readState(/** @type {Ctx} */ ctx, /** @type {{ pre: string, skip: string[] }} */ { pre, skip }) {
  const c = await resolveCaller(ctx);
  if (c.via !== "session" && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to read or save the state");
  if (c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
  const me = { userId: c.userId ?? null, email: c.email ?? null };
  /** @type {StateRow[]} */
  let rows = [];
  /** @type {Own} */
  let own = {};
  try {
    /** @type {Rows<StateRow>} */
    const read = pre ? await ctx.db.query(LIST_SCOPED, [pre]) : await ctx.db.query(LIST_NORMAL);
    rows = read.rows;
    own = await readOwn(ctx.db, pre, ownerOf(c)); /* the caller's own documents, as the state route answers them */
  } catch (e) {
    if (faultOf(e).pgCode !== NO_TABLE) throw e; /* no table yet: no document */
  }
  const { docs, at } = listDocs(rows, pre, skip, own);
  return { docs, at, me };
}

/* The person part: the caller's own name (typed at sign-up), team name and role in that team ("member" or "partner", the team lead), read by the caller's own identity; nulls when
   there is no member row or no team (and with no session: the state part's refusal) */
async function personPart(/** @type {Ctx} */ ctx) {
  const c = await resolveCaller(ctx);
  if (c.via !== "session" && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to read the person");
  if (!c.userId || !ctx.db) return { name: null, team: null, role: null };
  try {
    const p = await readPersonByIdentity(ctx.db, String(c.userId));
    return { name: p.member ? p.member.name : null, team: p.team ? p.team.name : null, role: p.role };
  } catch (e) {
    if (faultOf(e).pgCode === NO_TABLE) return { name: null, team: null, role: null };
    throw e;
  }
}

/* One part: { status, body } as its own route would answer it (the router's error shape on a refusal). */
/** @template T @param {Ctx} ctx @param {() => T} run
    @returns {Promise<{ status: 200, body: Awaited<T> } | { status: number, body: { error: { code: string, message: string | undefined, field: string | null | undefined } } }>} */
async function part(ctx, run) {
  try {
    return { status: 200, body: await run() };
  } catch (e) {
    const fault = faultOf(e);
    const code =
      e instanceof ApiError
        ? e.code
        : fault.name === "DatabaseError" && (fault.code === "unavailable" || fault.code === "not-configured")
          ? "unavailable"
          : "internal";
    const known = e instanceof ApiError || code === "unavailable";
    if (!known) console.error(`[app:v3-boot] req=${ctx.requestId} internal: ${fault.stack ?? e}`);
    return {
      status: ERROR_STATUS[code],
      body: {
        error: {
          code,
          message: known ? fault.message : `internal error (request ${ctx.requestId})`,
          field: e instanceof ApiError ? e.field : null
        }
      }
    };
  }
}

/* The settings part ("app"): the words and the brand of the settings file, with no connector call. With a session only (withSession),
   also the name and label each loaded connector declares, the CRM connector's views() and the messaging connector's channels()
   (an optional function a connector lacks: []; one that fails: [] and its error word): describing calls, made at most once per
   connector every DESCRIBE_KEEP_MS and kept in this module's memory (DESCRIBED), never on every request. Read through
   server/settings/load.mjs and server/connectors/registry.mjs, as the server's start loaded them. */
export const DESCRIBE_KEEP_MS = 60_000;
const DESCRIBED = new Map(); /* "<kind>/<name>.<fn>" -> { at, value: Promise<{ list, error? }> } */
/** The optional describing functions a connector may have: the CRM's views, the messaging connector's channels and live. */
/** @typedef {{ views?: (input: {}) => Promise<unknown>, channels?: (input: {}) => Promise<unknown>, live?: (input: {}) => Promise<unknown> }} Describing */
async function described(
  /** @type {{ kind: string, name: string, connector: Describing }} */ c,
  /** @type {keyof Describing} */ fn
) {
  const key = `${c.kind}/${c.name}.${fn}`,
    held = DESCRIBED.get(key);
  if (held && Date.now() - held.at < DESCRIBE_KEEP_MS) return held.value;
  const value = (async () => {
    if (typeof c.connector[fn] !== "function") return { list: [] };
    try {
      return { list: await c.connector[fn]({}) };
    } catch (e) {
      return { list: [], error: faultOf(e).code ?? "unavailable" };
    }
  })();
  DESCRIBED.set(key, { at: Date.now(), value });
  return value;
}
/** Tests: forget the kept descriptions. */
export const forgetDescribed = () => DESCRIBED.clear();

export async function appPart({ withSession = false } = {}) {
  const settings = loadSettings();
  const connectors = await currentConnectors(settings);
  const p = settings.product;
  /* No session: the settings' words and brand only. Which connectors (CRM, messaging, AI service...) this installation uses comes with a
     session only, with the views and the channels (F3 of the outside reading). */
  const bare = {
    words: { roles: { ...settings.roles }, stages: [...settings.stages] },
    brand: {
      name: p.name,
      logo: p.logo ? "/" + p.logo.replace(/^public\//, "") : null,
      colour: p.colour,
      accent: p.accent ?? null,
      ...(p.chart ? { chart: p.chart } : {})
    }
  };
  if (!withSession) return bare;
  const [views, channels, live] = await Promise.all([
    described(connectors.crm, "views"),
    described(connectors.messaging, "channels"),
    described(connectors.messaging, "live")
  ]);
  return {
    ...bare,
    connectors: Object.fromEntries(
      KINDS.map(k => {
        const { name, label, connector } = connectors[k];
        return [k, { name, label, ...(connector.sample === true ? { sample: true } : {}) }];
      })
    ) /* sample: a stand-in (invented data, nothing sent, no AI); the page says so in its top bar */,
    crm: { views: views.list, ...(views.error ? { error: views.error } : {}) },
    messaging: {
      channels: channels.list,
      live: live.list?.live === true,
      campaigns: typeof connectors.messaging.connector.startCampaign === "function",
      replies: typeof connectors.messaging.connector.reply === "function",
      ...(channels.error ? { error: channels.error } : {})
    } /* live: the connector sends for real now; one without live() never does; campaigns: it runs a sequence as its own campaign; replies: it answers a conversation of the Inbox */,
    search: {
      defaultPlace: settings.search?.defaultPlace ?? "",
      contact: typeof connectors["people-search"].connector.contact === "function"
    } /* contact: it gives a found person's e-mail and phone, on a click */,
    sending: {
      start: settings.sending_hours.start,
      end: settings.sending_hours.end,
      zone: settings.sending_hours.time_zone,
      place: zonePlace(settings.sending_hours.time_zone)
    } /* the hours the sequences job sends in; place: the zone in words, as "Brussels" */
  };
}

/** Whether the caller holds a session (or is the app's own token): only then the views and the channels. */
async function hasSession(/** @type {Ctx} */ ctx) {
  const c = await resolveCaller(ctx);
  return (c.via === "session" && Boolean(c.userId)) || c.via === "app-token";
}

export const routes = [
  {
    method: "GET",
    path: "/api/v3/boot",
    handler: async (/** @type {Ctx} */ ctx) => {
      const q = stateQuery(ctx);
      const withApp = ctx.query && ctx.query.get("with") === "app";
      const [state, crm, signin, app, person] = await Promise.all([
        part(ctx, () => readState(ctx, q)),
        part(ctx, () => modeHandler(ctx)),
        part(ctx, () => signinHandler(ctx)),
        withApp ? part(ctx, async () => appPart({ withSession: await hasSession(ctx) })) : null,
        part(ctx, () => personPart(ctx))
      ]);
      return {
        status: state.status,
        ...state.body,
        crm,
        signin,
        person,
        ...(app ? { app: "error" in app.body ? { error: app.body.error } : app.body } : {})
      };
    }
  },
  {
    /* The settings part alone (ui/words.js asks it when the start read did not carry it). It answers every caller (the allow list of
       identity/gate.mjs): with no session only the product's words and brand, with no connector
       call; the connectors' names and labels, the views and the channels only with a session. Never a document or a key. */
    method: "GET",
    path: "/api/v3/boot/app",
    handler: async (/** @type {Ctx} */ ctx) => appPart({ withSession: await hasSession(ctx) })
  }
];
