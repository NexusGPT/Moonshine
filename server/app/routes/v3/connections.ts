/*

   GET    /api/v3/connections                  every person of the app: the list, never a key
          -> { providers: [Provider], defaults: { people }, store: { ready, reason, peopleSetting? }
   DELETE /api/v3/connections/:id/key          admin; the typed key is removed, the server falls back to its setting -> { ok, provider }
   PUT    /api/v3/connections/default          admin; { kind: "people search", provider: "renidly" | "pdl" }: only a provider with a key
          -> { ok, defaults: { people } }
   POST   /api/v3/connections/:id/test         admin; ONE test call with the key the server uses now -> { ok, works, reason?, note? }
   Who is an admin (V4): the administrator of the installation, as the sign-in connector's own session says (identity/caller.ts:
   administrator true, the first account of an installation), and every user id the setting APP_ADMIN_USERS names (comma separated).
   With nobody named there, only the administrator writes; every other caller's write answers 403.
   Every write is one line of the log: who, which provider, which act; never the key. */

import type { Ctx } from "../../router.ts";
import type { Caller } from "../../identity/caller.ts";
import { resolveCaller } from "../../identity/caller.ts";
import { faultOf } from "../../db/database.ts";
import { ensureState } from "../../crm-copy/schema.ts";
import { crmsHere } from "../../crm-copy/sources.ts";
import { sampleHere } from "../../usecases/setup/clear-sample.ts";
import { crmMode, wiredCrmExecute } from "../../../../src/contracts/crm-connector.ts";
import {
  masterSecret,
  open as openBox,
  usableKey,
  providerKey,
  peopleDefault,
  listDefault,
  storedDefault,
  readRow,
  entryOf,
  keepKey,
  dropKey,
  keepDefault,
  KEYED,
  PEOPLE
} from "../../adapters/providers/store.ts";
import { checkKey } from "../../adapters/providers/check.ts";
import { renidlySettingKey } from "../../../../connectors/people-search/renidly/lib/client.ts";
import { pdlSettingKey } from "./people-search.ts";
import { unipileSettingKey, unipileSettingDsn } from "../../../../connectors/messaging/unipile/lib/client.ts";
import { loadSettings, productName } from "../../../settings/load.ts";
import { currentConnectors, installed, tryConnector } from "../../../connectors/registry.ts";
import { KINDS } from "../../../connectors/kinds.ts";
import { readCards, windowCall, ConnectionRefusal } from "../../usecases/connections/connector-keys.ts";
import { choicesOf, choose } from "../../usecases/connections/connector-choice.ts";
import { connectService } from "../../usecases/connections/connect-service.ts";
import { connectOthers, followKey, keysBefore } from "../../usecases/connections/connect-both.ts";
import { pauseAll } from "../../usecases/connections/pause-all.ts";
import { readTeamAccounts } from "../../usecases/connections/team-accounts.ts";
import { z } from "zod";
import { bodyOf, objectOf } from "../_body.ts";

/* GET /api/v3/connections/team-accounts   every signed-in person of the app: the states of each member's own accounts for the
          Team screen and the Team tab of Connections -> { people: { <person id>: { network, email } }, members: { <member id>: { network, email, week, today } } }
          (usecases/connections/team-accounts.ts): two states per
          member and the counts of their real sends, never a key, an e-mail or a log line of another person. */

/* The cards of the connectors of the settings (usecases/connections/connector-keys.ts), next to the providers above:
   GET  /api/v3/connections                       -> also { cards: [Card] }, Card = { kind, kindWords, name, label,
          state: "connected" | "waits for its key" | "failed", reason?, source: "typed" | "environment" | null, last4, can }
          and, for an administrator, { leaves: { crms: [{ name, label }], sample } }: the CRMs whose people or clients are in the lists, and
          whether a need, a person or a client of the sample is still there. A window
          says who leaves once its own CRM is copied, so the one in use is among them; name is null for the built-in copy
   POST /api/v3/connections/:kind/:name/:fn       test without a key: every signed-in person (card can ["test"]); a typed key
          or any other function: admin (card can ["test", "put-key"]); a call of a Connect window (public/app/_kit/connect-kit.js ctx.call),
          forwarded to connect[fn] of the connector the settings chose for that kind; any other connector or kind answers
          404, a function that is not a connect function 403. A window may name itself in the header x-connect-window "<kind>/<name>": a call for another answers 403.
          test { key? } -> { state, reason?, source, last4, group? }: a key the connector accepts is kept sealed, shown by its last 4.
          groups -> { state, groups: [{ id, label, people }], group } and group { id: text | null } -> { state, group }: which people
          of the CRM the copy reads, null for everybody; answered by the core for a CRM that offers groups.
          A service of this installation that is not in use takes calls from an admin: when its test passes, it takes the place
          of the one in use; when it fails, nothing changes; another function (a sign-in link) puts nothing in use
          (usecases/connections/connect-service.ts). */
/* The service of each part (usecases/connections/connector-choice.ts), admin only:
   GET  /api/v3/connections/choices  -> { kinds: { <kind>: { current, file, options: [{ name, label, loads, idle, sample, needsKey, keyed }] } } }
   PUT  /api/v3/connections/choice   { kind, name } -> { ok, kind, name, label, sending? }: in use at once; the settings file's own
          connector forgets the pick; one that does not load is refused and changes nothing. */
export const choiceBodySchema = z.preprocess(
  objectOf,
  z.strictObject({ kind: z.string().max(40), name: z.string().max(40) }, { error: "send { kind, name }" })
);
/** What these two routes read of a request. */
const WINDOW_HEADER = "x-connect-window";
async function connectorsOf() {
  return currentConnectors(loadSettings());
}

export const ADMINS_VAR = "APP_ADMIN_USERS";
const LOG = "[app:provider-keys]";
/** Longest key accepted (a provider's key is far shorter; a pasted page is refused). */
export const KEY_MAX = 512;
export const KEY_MIN = 12;

/** The body of a connector's connect function (test, sign in, ...): the connector reads it; this route reads only
    whether a key was typed (then the call is the admin's). */
export const connectBodySchema = z.preprocess(objectOf, z.looseObject({ key: z.unknown().optional() }));
export type ConnectBody = z.infer<typeof connectBodySchema>;

const ONE_WORD = `a key is one word of at most ${KEY_MAX} characters`;
/** The body of a kept key: the key alone, one word of KEY_MIN to KEY_MAX characters once trimmed. */
export const keyBodySchema = z.preprocess(
  objectOf,
  z
    .strictObject(
      { key: z.unknown().optional() },
      { error: "send the key alone: the address of a provider is a setting of the server, never part of a request" }
    )
    .pipe(
      z.object({
        key: z
          .unknown()
          .optional()
          .transform(k => (typeof k === "string" ? k.trim() : ""))
          .pipe(
            z
              .string()
              .min(1, { error: "type the key" })
              .max(KEY_MAX, { error: ONE_WORD })
              .regex(/^\S*$/, { error: ONE_WORD })
              .min(KEY_MIN, {
                error: `a key is at least ${KEY_MIN} characters: copy the whole key from the provider's page`
              })
          )
      })
    )
);
export type KeyBody = z.infer<typeof keyBodySchema>;

/** The body of the people search's default: the provider, one whose key is kept. */
export const defaultBodySchema = z.preprocess(
  objectOf,
  z.object({
    kind: z.literal("people search", { error: "only the people search has a default to choose" }).optional(),
    provider: z
      .unknown()
      .optional()
      .transform(p => (typeof p === "string" ? p.trim() : ""))
      .pipe(z.enum(PEOPLE, { error: "the default of the people search is renidly or pdl" }))
  })
);
export type DefaultBody = z.infer<typeof defaultBodySchema>;
const PAID_TEST = "at most 1 credit by the code's notes (nothing when the test search finds nobody)";

/** One provider of the list. */
export type Provider = { id: string; name: string; kind: string; cost: string; testCost: string; soon?: boolean };
export const CATALOG: readonly Provider[] = Object.freeze([
  {
    id: "renidly",
    name: "renidly",
    kind: "people search",
    cost: "1 credit for a call of up to 50 people",
    testCost: PAID_TEST
  },
  {
    id: "pdl",
    name: "People Data Labs",
    kind: "people search",
    cost: "1 credit for each person found",
    testCost: PAID_TEST
  },
  {
    id: "unipile",
    name: "Unipile",
    kind: "messages",
    cost: "no cost for a call: Unipile bills each connected account",
    testCost: "nothing: the test reads one line of the account list"
  },
  {
    id: "crm",
    name: "CRM",
    kind: "crm",
    cost: `nothing in ${productName()}: the firm's own CRM`,
    testCost: "no key to test: linked through the firm"
  },
  { id: "hubspot", name: "HubSpot", kind: "crm", cost: "not available yet", testCost: "not available yet", soon: true },
  {
    id: "salesforce",
    name: "Salesforce",
    kind: "crm",
    cost: "not available yet",
    testCost: "not available yet",
    soon: true
  },
  {
    id: "linkup",
    name: "Linkup",
    kind: "messages",
    cost: "not available yet",
    testCost: "not available yet",
    soon: true
  }
]);
const SETTING_KEY: { [id: string]: (env?: NodeJS.ProcessEnv) => Promise<string> } = {
  renidly: renidlySettingKey,
  pdl: pdlSettingKey,
  unipile: unipileSettingKey
};

export function admins(env = process.env) {
  return String(env[ADMINS_VAR] ?? "")
    .split(",")
    .map(s => s.trim())
    .filter(Boolean);
}
export async function reader(ctx: Ctx) {
  const c = await resolveCaller(ctx);
  if (c.via !== "session" && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to see the providers");
  if (c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
  return c;
}
export function adminOf(c: Caller): { admin: true; reason: null } | { admin: false; reason: string } {
  // The administrator of the installation (the first account of the sign-in connector) may type a key; the setting below
  // names further people by id.
  if (c.via === "session" && c.userId && c.administrator === true) return { admin: true, reason: null };
  const list = admins();
  if (!list.length)
    return {
      admin: false,
      reason: `only the administrator of this installation can change a provider's key or default (the setting ${ADMINS_VAR} names nobody else)`
    };
  if (c.via !== "session" || !c.userId || !list.includes(String(c.userId)))
    return { admin: false, reason: "only an admin of the firm can change a provider's key or default" };
  return { admin: true, reason: null };
}
export async function writer(ctx: Ctx) {
  const c = await reader(ctx),
    a = adminOf(c);
  if (!a.admin) ctx.fail("forbidden", a.reason);
  return String(c.userId);
}
function storeReady(ctx: Ctx): { ready: true; reason: null } | { ready: false; reason: string } {
  const m = masterSecret();
  if (m.error) return { ready: false, reason: m.error };
  if (!ctx.db || typeof ctx.db.query !== "function" || ctx.db.configured === false)
    return { ready: false, reason: "the keys cannot be kept on this server: it has no database" };
  return { ready: true, reason: null };
}
const keyedId = (ctx: Ctx) => {
  const id = String(ctx.params.id || "");
  if (!CATALOG.some(p => p.id === id)) ctx.fail("not-found", `no provider ${id}`, "id");
  if (!KEYED.includes(id))
    ctx.fail(
      "refused",
      CATALOG.find(p => p.id === id)?.soon
        ? `${id} is not available yet (soon)`
        : `${id} has no key to type: it is linked through the firm`,
      "id"
    );
  return id;
};
const logWrite = (ctx: Ctx, who: string, provider: string, act: string) =>
  console.log(`${LOG} req=${ctx.requestId} user=${who} provider=${provider} act=${act}`);

/** One provider as the list answers it. */
async function describe(
  ctx: Ctx,
  p: Provider,
  row: Awaited<ReturnType<typeof readRow>>,
  people: string | null | undefined,
  a: { admin: boolean }
) {
  const base = {
    id: p.id,
    name: p.name,
    kind: p.kind,
    cost: p.cost,
    testCost: p.testCost,
    last4: null,
    typedBy: null,
    typedAt: null
  };
  if (p.soon) return { ...base, state: "soon", from: "none", default: false, can: [] };
  if (p.id === "crm") {
    const mode = crmMode(),
      wired = !!wiredCrmExecute();
    const link =
      mode === "real"
        ? wired
          ? "the firm's CRM, through the firm's Nexus organisation"
          : "the firm's CRM is chosen but not linked on this server"
        : "sample data (the setting CRM_MODE is not real)";
    return {
      ...base,
      state: mode === "real" && wired ? "connected" : "no key",
      from: mode === "real" ? "a setting of the server" : "none",
      default: true,
      link,
      can: []
    };
  }
  const e = entryOf(row, p.id);
  let from = "none";
  if (e.typed) from = "typed here";
  else {
    try {
      from = String((await SETTING_KEY[p.id]()) || "").trim() ? "a setting of the server" : "none";
    } catch {
      from = "none";
    }
  }
  if (e.typed) {
    const m = masterSecret(),
      box = row[p.id]?.box;
    if (m.secret && box && openBox(m.secret, p.id, box) === null) {
      const isDefault = p.kind === "people search" && people === p.id;
      let tail = `Searches with ${p.name} answer this fault until it is fixed`;
      if (p.kind === "people search") {
        const usable: { [id: string]: boolean } = {};
        for (const x of PEOPLE) usable[x] = await usableKey(m.secret, row, x);
        const user = CATALOG.find(x => x.id === people);
        if (!PEOPLE.some(x => usable[x]))
          tail =
            "Now no people-search provider has a usable key on this server, so a search answers that fault until a key is typed again";
        else if (!isDefault && user && usable[user.id])
          tail = `The people search does not use it here: searches use ${user.name} until the key is typed again`;
      }
      return {
        ...base,
        state: "cannot be read",
        from,
        last4: e.last4,
        typedBy: e.by,
        typedAt: e.at,
        default: isDefault,
        reason: `the key typed here cannot be read on this server: its setting APP_KEYS_SECRET is not the one the key was kept with (or the stored key was changed). ${tail}`,
        warning:
          "typing a key here replaces the key typed on another server: a server with the other secret will then no longer read it",
        can: a.admin ? ["put-key", "delete-key"] : []
      };
    }
  }
  const state = from === "none" ? "no key" : "connected";
  const isDefault = p.kind === "people search" ? people === p.id : state === "connected";
  const can = !a.admin
    ? []
    : [
        "put-key",
        ...(e.typed ? ["delete-key"] : []),
        ...(state === "connected" ? ["test"] : []),
        ...(p.kind === "people search" && state === "connected" && !isDefault ? ["set-default"] : [])
      ];
  return {
    ...base,
    state,
    from,
    last4: e.typed ? e.last4 : null,
    typedBy: e.typed ? e.by : null,
    typedAt: e.typed ? e.at : null,
    default: isDefault,
    ...(p.id === "unipile"
      ? { address: unipileSettingDsn() ? "a setting of the server" : "the default address of the server" }
      : {}),
    can
  };
}
async function rowOf(ctx: Ctx, st: ReturnType<typeof storeReady>) {
  if (!st.ready) return {};
  try {
    await ensureState(ctx.db);
    return await readRow(ctx.db, { fresh: true });
  } catch (err) {
    console.error(`${LOG} req=${ctx.requestId} the stored keys could not be read (${faultOf(err).code ?? "fault"})`);
    ctx.fail("unavailable", "the stored keys could not be read: the database did not answer");
  }
}
const dbUsable = (ctx: Ctx) => !!ctx.db && typeof ctx.db.query === "function" && ctx.db.configured !== false;
/** The cards of the connectors of the settings; a connector that did not load is one line of words, never a crash of the list. */
/* whose account it is, which of its people are copied, and what the service said, are for who runs it */
const ASK_ADMIN = "an administrator can see why";
const forMember = <T extends { account?: string | null; reason?: string; group?: unknown }>(x: T): T => ({
  ...x,
  ...(x.group ? { group: undefined } : {}),
  ...(x.account ? { account: null } : {}),
  ...(x.reason ? { reason: ASK_ADMIN } : {})
});
async function cardsOf(ctx: Ctx, a: { admin: boolean }) {
  let connectors;
  try {
    connectors = await connectorsOf();
  } catch (err) {
    console.error(
      `${LOG} req=${ctx.requestId} the connectors of the settings did not load (${faultOf(err).name ?? "fault"})`
    );
    return [];
  }
  try {
    if (dbUsable(ctx)) await ensureState(ctx.db);
    const cards = await readCards({
      db: dbUsable(ctx) ? ctx.db : null,
      connectors,
      can: a.admin ? ["test", "put-key"] : ["test"]
    });
    return a.admin
      ? cards
      : cards.map(c => forMember<typeof c & { account?: string | null; reason?: string; group?: unknown }>(c));
  } catch (err) {
    console.error(`${LOG} req=${ctx.requestId} the stored keys could not be read (${faultOf(err).code ?? "fault"})`);
    ctx.fail("unavailable", "the stored keys could not be read: the database did not answer");
  }
}
/** Who the lists hold now, for the window that connects another CRM. */
async function leavesOf(ctx: Ctx) {
  try {
    const names = dbUsable(ctx) ? await crmsHere(ctx.db) : [];
    const sample = dbUsable(ctx) && (await sampleHere(ctx.db));
    const settings = loadSettings();
    return {
      crms: await Promise.all(
        names.map(async name => ({
          name,
          label: name === null ? "your former CRM" : ((await tryConnector("crm", name, { settings })).label ?? name)
        }))
      ),
      sample
    };
  } catch (err) {
    console.error(`${LOG} req=${ctx.requestId} the lines of the CRMs were not read (${faultOf(err).code ?? "fault"})`);
    return { crms: [], sample: false };
  }
}
async function one(ctx: Ctx, id: string, a: { admin: boolean }) {
  const st = storeReady(ctx),
    row = await rowOf(ctx, st);
  const provider = CATALOG.find(p => p.id === id);
  if (!provider) throw new Error(`no provider ${id}`); /* the routes check the id first (keyedId) */
  return describe(ctx, provider, row, (await listDefault(ctx.db)).people, a);
}

export const routes = [
  {
    method: "GET",
    path: "/api/v3/connections/team-accounts",
    handler: async (ctx: Ctx) => {
      await reader(ctx);
      if (!dbUsable(ctx)) return { people: {} };
      return readTeamAccounts(ctx.db);
    }
  },
  {
    method: "GET",
    path: "/api/v3/connections",
    handler: async (ctx: Ctx) => {
      const c = await reader(ctx),
        a = adminOf(c),
        st = storeReady(ctx);
      const row = await rowOf(ctx, st),
        def = await listDefault(ctx.db),
        people = def.people;
      const providers = [];
      for (const p of CATALOG) providers.push(await describe(ctx, p, row, people, a));
      return {
        providers,
        cards: await cardsOf(ctx, a),
        ...(a.admin ? { leaves: await leavesOf(ctx) } : {}),
        defaults: { people: people ?? null },
        store: { ...st, ...(def.note ? { peopleSetting: def.note } : {}) },
        me: a
      };
    }
  },
  {
    method: "GET",
    path: "/api/v3/connections/choices",
    handler: async (ctx: Ctx) => {
      await writer(ctx);
      await connectorsOf();
      return { kinds: await choicesOf(loadSettings(), dbUsable(ctx) ? ctx.db : null) };
    }
  },
  {
    method: "PUT",
    path: "/api/v3/connections/choice",
    handler: async (ctx: Ctx) => {
      const who = await writer(ctx);
      const { kind, name } = await bodyOf(ctx, choiceBodySchema);
      if (!dbUsable(ctx)) ctx.fail("unavailable", "a pick cannot be kept on this server: it has no database");
      await ensureState(ctx.db);
      await connectorsOf();
      try {
        const r = await choose({ db: ctx.db, settings: loadSettings(), kind, name, by: who });
        logWrite(ctx, who, `${kind}/${name}`, "pick");
        return { ok: true, ...r, ...(kind === "messaging" ? { sending: await pauseAll(ctx.db) } : {}) };
      } catch (e) {
        if (e instanceof ConnectionRefusal) ctx.fail(e.code, e.message, e.field);
        throw e;
      }
    }
  },
  {
    method: "POST",
    path: "/api/v3/connections/:kind/:name/:fn",
    handler: async (ctx: Ctx) => {
      const c = await reader(ctx);
      const kind = String(ctx.params.kind || ""),
        name = String(ctx.params.name || ""),
        fn = String(ctx.params.fn || "");
      const body = await bodyOf(ctx, connectBodySchema);
      /* a test with the key the server uses now: every signed-in person; a typed key or another connect function: the admin */
      const typed = typeof body.key === "string" && body.key.trim() !== "";
      const who = fn === "test" && !typed ? String(c.userId ?? c.via) : await writer(ctx);
      if (!dbUsable(ctx)) ctx.fail("unavailable", "the keys cannot be kept on this server: it has no database");
      const connectors = await connectorsOf();
      const inUse = KINDS.includes(kind) && connectors[kind]?.name === name;
      /* a service may spend only once it is in use */
      const beside = !inUse && installed(kind, name);
      if (beside) await writer(ctx);
      if (!inUse && !beside) ctx.fail("not-found", `${kind}/${name} is not a connector the settings chose`, "name");
      const header = ctx.req.headers[WINDOW_HEADER],
        from = typeof header === "string" ? header : null;
      try {
        await ensureState(ctx.db);
        /* the entry of a kept key names who typed it by the e-mail of the session when there is one; the log line keeps the id */
        const by = c.email || who;
        const key = typed ? String(body.key).trim() : undefined;
        const same = key && !beside ? await keysBefore({ db: ctx.db, connectors, kind, name }) : [];
        const r = beside
          ? await connectService({ db: ctx.db, settings: loadSettings(), connectors, kind, name, fn, body, by, from })
          : await windowCall({
              db: ctx.db,
              connectors,
              kind,
              name,
              fn,
              body,
              by,
              from,
              admin: adminOf(c).admin
            });
        if (fn === "test" && r.state === "connected") {
          const x = { db: ctx.db, settings: loadSettings(), connectors, kind, name, by };
          if (beside)
            for (const other of await connectOthers({ ...x, key }))
              logWrite(ctx, who, `${other}/${name}`, "connected too");
          else if (key) await followKey({ ...x, same, key });
        }
        /* what costs money leaves a line of who turned it on, and off */
        const turned = typeof body.on === "boolean" ? `${fn} ${body.on ? "on" : "off"}: ${r.state}` : fn;
        logWrite(ctx, who, `${kind}/${name}`, fn === "test" ? `test ${r.state}` : turned);
        return fn === "test" && !adminOf(c).admin ? forMember(r) : r;
      } catch (e) {
        if (e instanceof ConnectionRefusal) {
          logWrite(ctx, who, `${kind}/${name}`, `${fn} refused`);
          ctx.fail(e.code, e.message, e.field);
        }
        throw e;
      }
    }
  },
  {
    method: "PUT",
    path: "/api/v3/connections/:id/key",
    handler: async (ctx: Ctx) => {
      const who = await writer(ctx),
        id = keyedId(ctx);
      const st = storeReady(ctx);
      if (!st.ready) ctx.fail("unavailable", st.reason);
      const { key } = await bodyOf(ctx, keyBodySchema);
      const r = await checkKey(id, key, { requestId: ctx.requestId });
      if (!r.ok) {
        logWrite(ctx, who, id, "put-key refused");
        ctx.fail("refused", r.reason, "key");
      }
      await ensureState(ctx.db);
      const kept = await keepKey(ctx.db, id, key, who);
      if (kept.error) ctx.fail("unavailable", kept.error);
      logWrite(ctx, who, id, "put-key");
      return { ok: true, provider: await one(ctx, id, { admin: true }), ...(r.note ? { note: r.note } : {}) };
    }
  },
  {
    method: "DELETE",
    path: "/api/v3/connections/:id/key",
    handler: async (ctx: Ctx) => {
      const who = await writer(ctx),
        id = keyedId(ctx);
      const st = storeReady(ctx);
      if (!st.ready) ctx.fail("unavailable", st.reason);
      await ensureState(ctx.db);
      if (!entryOf(await rowOf(ctx, st), id).typed)
        ctx.fail("not-found", `no key of ${id} was typed here: the server uses its setting`);
      await dropKey(ctx.db, id, who);
      const d = await storedDefault(ctx.db);
      if (d && d.provider === id && !(await providerKey(id, SETTING_KEY[id], ctx.db)).key) {
        const other = PEOPLE.find(p => p !== id);
        const ok = other ? (await providerKey(other, SETTING_KEY[other], ctx.db)).key : "";
        await keepDefault(ctx.db, ok ? other : "renidly", who);
      }
      logWrite(ctx, who, id, "delete-key");
      return { ok: true, provider: await one(ctx, id, { admin: true }) };
    }
  },
  {
    method: "PUT",
    path: "/api/v3/connections/default",
    handler: async (ctx: Ctx) => {
      const who = await writer(ctx);
      const st = storeReady(ctx);
      if (!st.ready) ctx.fail("unavailable", st.reason);
      const { provider: p } = await bodyOf(ctx, defaultBodySchema);
      const k = await providerKey(p, SETTING_KEY[p], ctx.db);
      if (k.error) ctx.fail("unavailable", k.error);
      if (!k.key)
        ctx.fail("refused", `${CATALOG.find(x => x.id === p)?.name} has no key: type its key first`, "provider");
      await ensureState(ctx.db);
      await keepDefault(ctx.db, p, who);
      logWrite(ctx, who, p, "set-default");
      return { ok: true, defaults: { people: await peopleDefault(ctx.db) } };
    }
  },
  {
    method: "POST",
    path: "/api/v3/connections/:id/test",
    handler: async (ctx: Ctx) => {
      const who = await writer(ctx),
        id = keyedId(ctx);
      const k = await providerKey(id, SETTING_KEY[id], ctx.db);
      if (k.error) ctx.fail("unavailable", k.error);
      if (!k.key) ctx.fail("refused", `${CATALOG.find(x => x.id === id)?.name} has no key to test`, "id");
      const r = await checkKey(id, k.key, { requestId: ctx.requestId, stored: k.from === "typed" ? true : "setting" });
      logWrite(ctx, who, id, `test ${r.ok ? "works" : "fails"}`);
      return {
        ok: true,
        works: r.ok,
        from: k.from === "typed" ? "typed here" : "a setting of the server",
        ...(r.ok ? {} : { reason: r.reason }),
        ...(r.note ? { note: r.note } : {})
      };
    }
  }
];
