/* The local sign-in connector (kind "sign-in", name "local"): the accounts of this installation, kept in the app's
   own database by the open-source library Better Auth (pinned in package.json). The library makes the accounts,
   hashes and checks the passwords, opens, reads and ends the sessions and writes the cookies; this file only fits it
   to the sign-in contract (server/connectors/contracts/sign-in.mjs, guide docs/connectors/sign-in.md).

   create({ settings, env }) answers the connector. Its functions (the first three are the contract's):
     start({ returnTo })                 -> { kind: "form" }
     signIn({ email, password })         -> { ok: true, person, session } | { ok: false, reason }
     personOf({ session })               -> person | null
     signUp({ email, password, name?, code? }) -> { ok: true, person, session, role, administrator } | { ok: false, reason }
                                            (code: the invitation code, or the setup code of the first account)
     endAccount({ accountId })           -> a removed person: the library ends every session of the account, then deletes
                                            the account (its password); { ok: true, ended: <sessions> }
     accountOf({ session })              -> { id, email, name, role, administrator } | null
     signOut({ session })                -> { ok: true }
     sessionOf(nodeHeaders)              -> { id, email, name, role, administrator } | null   (the headers of a Node request)
     handler(req, res)                   -> the library's own routes under /api/auth/* (sign-up/email, sign-in/email,
                                            get-session, sign-out, ...), cookies included; mount it before any body parsing.
                                            The socket's address is handed to the library's rate limit (PEER_HEADER, any
                                            value a client sent is replaced); a JSON answer loses every "token" field (H5:
                                            the session token travels in the cookie only)
     sessionCookie()                     -> the name of the session cookie ("moonshine.session_token"; with https,
                                            "__Secure-moonshine.session_token")
     close()                             -> ends the database pool
   person = { id, email, name }; session = the value of the session cookie, signed by the library.
   The database: DATABASE_URL (the app's database, with its steps applied: node server/app/migrations/run.mjs up).
   The secret: BETTER_AUTH_SECRET, else one this server makes and keeps (lib/secret.mjs). The base address:
   BETTER_AUTH_URL when set, else the library reads it from each request. */

import pg from "pg";
import { isIP } from "node:net";
import { betterAuth } from "better-auth";
import { toNodeHandler, fromNodeHeaders } from "better-auth/node";
import { parseSetCookieHeader, setRequestCookie } from "better-auth/cookies";
import { ConnectorError } from "../../../server/connectors/errors.mjs";
import { authOptions, addressOf, foreignWords, INVITE_REASON, INVITE_CODE, PEER_HEADER } from "./lib/auth.mjs";
import { sessionSecret } from "./lib/secret.mjs";

/** @import { Given, Env, Json, Settings } from "../../../server/connectors/contracts/_shapes.mjs" */
/** What state() answers: why the sign-in cannot start, or the library and its pools.
    @typedef {{ reason: string } | { auth: ReturnType<typeof betterAuth>, pool: { query: (sql: string, values?: unknown[]) => Promise<{ rows: Array<{ [column: string]: unknown }> }> },
      endBoth: () => Promise<unknown>, cookie: string, node: ReturnType<typeof toNodeHandler>, telemetry: boolean }} State */

/** The value of a field of a caught value, or undefined. @param {unknown} e @param {string} k @returns {unknown} */
const prop = (e, k) => (typeof e === "object" && e !== null ? Reflect.get(e, k) : undefined);

export const WRONG = "the e-mail or the password is wrong";
const NO_DATABASE =
  "the sign-in has no database: set DATABASE_URL, then run the app's database steps (node server/app/migrations/run.mjs up)";
const NO_TABLES =
  "the accounts tables are missing: run the app's database steps (node server/app/migrations/run.mjs up)";
/* Round 5 (hardening): an e-mail with an account gets the one refusal of every sign-up (before: "an account with this e-mail exists: sign in instead"). */
const TAKEN = INVITE_REASON;
const LOG = "[sign-in/local]";
export const BUSY = "the sign-in is busy: no database connection came in time, try again";
/* The longest wait for a connection of the pool (round 2): many sign-ups at once queue behind 5 connections; 15 s, not 5. */
export const CONNECT_WAIT_MS = 15_000;

/** A reason in words for a failure of the database or the library; never a connection string, a secret or a password. */
function reasonOf(/** @type {unknown} */ e) {
  const code = prop(e, "code") ?? prop(prop(e, "cause"), "code");
  if (code === "42P01") return NO_TABLES;
  if (code === "ECONNREFUSED" || code === "ENOTFOUND" || code === "3D000" || code === "28P01" || code === "28000")
    return `the database did not answer (${code}): check DATABASE_URL`;
  /* pg-pool's own words when no connection came within connectionTimeoutMillis (many sign-ups at once on a busy machine) */
  if (/timeout exceeded when trying to connect/i.test(String(prop(e, "message") ?? ""))) return BUSY;
  return `the sign-in failed (${code ?? prop(e, "name") ?? "error"})`;
}

const personFrom = (/** @type {{ id: unknown, email: unknown, name?: unknown }} */ u) => ({
  id: String(u.id),
  email: String(u.email),
  name: String(u.name || "").trim() || String(u.email).split("@")[0]
});
const accountFrom = (
  /** @type {{ id: unknown, email: unknown, name?: unknown, role?: unknown, administrator?: unknown }} */ u
) => ({ ...personFrom(u), role: u.role, administrator: u.administrator === true });

/* The address of the person behind a request (round 3). By default the socket's address, and nothing a client sends changes
   it. MOONSHINE_TRUSTED_PROXIES (off by default): a comma-separated list of the IP addresses of this installation's own
   reverse proxies. Only a request whose socket address is one of them has its X-Forwarded-For read, from the right: the
   last hop that is not a trusted proxy is the person. A forwarded header from any other caller is ignored. See README.md. */
export const TRUSTED_PROXIES_VAR = "MOONSHINE_TRUSTED_PROXIES";
const bareIp = (/** @type {unknown} */ v) =>
  String(v ?? "")
    .trim()
    .replace(/^::ffff:/i, "")
    .toLowerCase();
export function trustedProxies(/** @type {Env} */ env = {}) {
  const list = String(env[TRUSTED_PROXIES_VAR] ?? "")
    .split(",")
    .map(bareIp)
    .filter(Boolean);
  const bad = list.filter(ip => !isIP(ip));
  if (bad.length)
    console.error(
      `${LOG} ${TRUSTED_PROXIES_VAR}: not an IP address, left out: ${bad.length} entr${bad.length === 1 ? "y" : "ies"}`
    );
  return new Set(list.filter(ip => isIP(ip)));
}
/** @param {import("node:http").IncomingMessage} req @param {Set<string>} [trusted] */
export function clientAddress(req, trusted = new Set()) {
  const peer = bareIp(req.socket?.remoteAddress) || "unknown";
  if (!trusted.size || !trusted.has(peer)) return peer;
  const raw = req.headers?.["x-forwarded-for"];
  const hops = (Array.isArray(raw) ? raw.join(",") : String(raw ?? "")).split(",").map(bareIp).filter(Boolean);
  for (let i = hops.length - 1; i >= 0; i--) {
    if (!isIP(hops[i]))
      return peer; /* a hop that is not an address: the chain cannot be read, the proxy itself counts */
    if (!trusted.has(hops[i])) return hops[i];
  }
  return peer;
}

/** Every "token" field of a JSON answer removed, at any depth (H5). */
/** @param {Json} v @returns {Json} */
export function withoutTokens(v) {
  if (Array.isArray(v)) return v.map(withoutTokens);
  if (v && typeof v === "object")
    return Object.fromEntries(
      Object.entries(v)
        .filter(([k]) => k !== "token")
        .map(([k, x]) => [k, withoutTokens(x)])
    );
  return v;
}

/** @typedef {import("node:http").OutgoingHttpHeaders | import("node:http").OutgoingHttpHeader[]} Heads */
/** @typedef {[(string | Heads)?, Heads?]} Rest */
/** @typedef {(error?: Error | null) => void} Done */
/** @param {unknown} x @returns {x is Done} */
const isDone = x => typeof x === "function";
/** The bytes of a written chunk: a text in the encoding given (when it is one), else the bytes as they are.
    @param {string | Uint8Array} chunk @param {BufferEncoding | Done} [enc] */
const bytes = (chunk, enc) =>
  typeof chunk === "string" ? Buffer.from(chunk, typeof enc === "string" ? enc : undefined) : Buffer.from(chunk);

/** The library's Node answer (better-call: setHeader..., writeHead(status), write..., end), its JSON body passed
    through withoutTokens before it leaves: the head waits until the body is whole. */
/** @param {import("node:http").ServerResponse} res */
function strippingTokens(res) {
  /** @type {Buffer[]} */
  const chunks = [];
  const head = res.writeHead.bind(res),
    write = res.write.bind(res),
    end = res.end.bind(res);
  /** @type {number | null} */
  let status = null;
  const json = () => /application\/json/i.test(String(res.getHeader("content-type") ?? ""));
  const flushHead = () => {
    if (status !== null) {
      const st = status;
      status = null;
      head(st);
    }
  };
  res.writeHead = (/** @type {number} */ st, /** @type {Rest} */ ...rest) => {
    if (rest.length || !json()) return typeof rest[0] === "string" ? head(st, rest[0], rest[1]) : head(st, rest[0]);
    status = st;
    return res;
  };
  /** @param {string | Uint8Array} chunk @param {BufferEncoding | Done} [enc] @param {Done} [cb] */
  res.write = (chunk, enc, cb) => {
    if (status === null) return typeof enc === "string" ? write(chunk, enc, cb) : write(chunk, isDone(enc) ? enc : cb);
    if (chunk) chunks.push(bytes(chunk, enc));
    (typeof enc === "function" ? enc : cb)?.();
    return true;
  };
  /** @param {string | Uint8Array | Done} [chunk] @param {BufferEncoding | Done} [enc] @param {Done} [cb] */
  res.end = (chunk, enc, cb) => {
    if (status === null) {
      if (isDone(chunk)) return end(chunk);
      return typeof enc === "string" ? end(chunk, enc, cb) : end(chunk, isDone(enc) ? enc : cb);
    }
    if (chunk && typeof chunk !== "function") chunks.push(bytes(chunk, enc));
    let out = Buffer.concat(chunks);
    try {
      out = Buffer.from(JSON.stringify(withoutTokens(JSON.parse(out.toString("utf8")))));
    } catch {
      /* not JSON after all: as it was */
    }
    res.setHeader("content-length", String(out.length));
    flushHead();
    return end(out, [chunk, enc, cb].find(isDone));
  };
  return res;
}

/** @param {Omit<Given, "settings"> & { settings?: Settings | null, limits?: boolean, now?: () => number }} [given] */
export default function create({
  settings = null,
  env = process.env,
  mayJoin = null,
  limits = true,
  now = Date.now
} = {}) {
  /** @type {Promise<State> | null} */
  let ready = null;
  const where = addressOf(env);
  const trusted = trustedProxies(env);

  /** { auth, pool, cookie } or { reason }; built once, on first use. A failure is tried again at the next call. */
  const state = () => {
    if (!ready)
      ready = build().then(
        s => {
          if ("reason" in s) ready = null;
          return s;
        },
        e => {
          ready = null;
          return { reason: reasonOf(e) };
        }
      );
    return ready;
  };

  /** @returns {Promise<State>} */
  async function build() {
    const url = typeof env.DATABASE_URL === "string" ? env.DATABASE_URL.trim() : "";
    if (where.reason) return { reason: where.reason };
    if (!url) return { reason: NO_DATABASE };
    const pool = new pg.Pool({
      connectionString: url,
      max: 5,
      application_name: "sign-in-local",
      connectionTimeoutMillis: CONNECT_WAIT_MS,
      allowExitOnIdle: true
    });
    pool.on("error", (/** @type {unknown} */ e) =>
      console.error(`${LOG} idle database connection lost: ${prop(e, "code") ?? prop(e, "name")}`)
    );
    // The questions "is there an account yet" of the sign-up hooks run on their own pool: a sign-up waiting inside its
    // transaction holds a connection of `pool`, so asking `pool` again could wait for itself when many sign up at once.
    const checkPool = new pg.Pool({
      connectionString: url,
      max: 2,
      application_name: "sign-in-local-check",
      connectionTimeoutMillis: CONNECT_WAIT_MS,
      allowExitOnIdle: true
    });
    checkPool.on("error", (/** @type {unknown} */ e) =>
      console.error(`${LOG} idle database connection lost: ${prop(e, "code") ?? prop(e, "name")}`)
    );
    const endBoth = () => Promise.all([pool.end().catch(() => {}), checkPool.end().catch(() => {})]);
    let s;
    try {
      s = await sessionSecret({ env, pool });
    } catch (e) {
      await endBoth();
      throw e;
    }
    if ("reason" in s) {
      await endBoth();
      return { reason: s.reason };
    }
    const auth = betterAuth(
      authOptions({
        pool,
        checkPool,
        secret: s.secret,
        where,
        appName: settings?.product?.name,
        env,
        mayJoin,
        limits,
        now
      })
    );
    const context = await auth.$context;
    return {
      auth,
      pool,
      endBoth,
      cookie: context.authCookies.sessionToken.name,
      node: toNodeHandler(auth),
      telemetry: context.options?.telemetry?.enabled === true
    };
  }

  /** The request headers that carry a session cookie, built by the library's own cookie helper. */
  const withSession = (/** @type {string} */ cookie, /** @type {string} */ session) => {
    const h = new Headers();
    setRequestCookie(h, cookie, String(session));
    return h;
  };
  /** The session cookie the library set on a response, or null. */
  const sessionSet = (/** @type {Response} */ res, /** @type {string} */ cookie) =>
    parseSetCookieHeader(res.headers.get("set-cookie") ?? "").get(cookie)?.value ?? null;

  async function userOf(/** @type {unknown} */ session) {
    if (typeof session !== "string" || !session) return null;
    const s = await state();
    if ("reason" in s) return null;
    try {
      const r = await s.auth.api.getSession({
        headers: withSession(s.cookie, session),
        query: { disableCookieCache: true }
      });
      return r?.user ?? null;
    } catch (e) {
      if (prop(e, "statusCode") === 401 || prop(e, "status") === "UNAUTHORIZED") return null;
      throw new ConnectorError("unavailable", reasonOf(e));
    }
  }

  return {
    label: "Accounts of this app",
    connect: {
      async test() {
        const s = await state();
        if ("reason" in s) return { state: "failed", reason: s.reason };
        try {
          await s.pool.query('select 1 from "user" limit 1');
          await s.pool.query("select 1 from session limit 1");
          return { state: "connected" };
        } catch (e) {
          return { state: "failed", reason: reasonOf(e) };
        }
      }
    },

    async start() {
      return { kind: "form" };
    },

    async signIn(/** @type {{ email: unknown, password: unknown }} */ { email, password }) {
      const s = await state();
      if ("reason" in s) return { ok: false, reason: s.reason };
      let res;
      try {
        res = await s.auth.api.signInEmail({
          body: { email: String(email), password: String(password), rememberMe: true },
          asResponse: true
        });
      } catch (e) {
        return { ok: false, reason: reasonOf(e) };
      }
      if (res.status === 401 || res.status === 400) return { ok: false, reason: WRONG };
      if (!res.ok) return { ok: false, reason: `the sign-in failed (${res.status})` };
      const body = await res.json();
      const session = sessionSet(res, s.cookie);
      if (!session) return { ok: false, reason: "the sign-in made no session" };
      return { ok: true, person: personFrom(body.user), session };
    },

    async personOf(/** @type {{ session: unknown }} */ { session }) {
      const u = await userOf(session);
      return u ? personFrom(u) : null;
    },

    async accountOf(/** @type {{ session: unknown }} */ { session }) {
      const u = await userOf(session);
      return u ? accountFrom(u) : null;
    },

    async signUp(
      /** @type {{ email?: unknown, password?: unknown, name?: unknown, code?: unknown }} */ {
        email,
        password,
        name,
        code
      }
    ) {
      const s = await state();
      if ("reason" in s) return { ok: false, reason: s.reason };
      const mail = String(email ?? "");
      let res;
      try {
        res = await s.auth.api.signUpEmail({
          body: {
            email: mail,
            password: String(password ?? ""),
            name: String(name ?? "").trim() || mail.split("@")[0],
            ...(typeof code === "string" ? { code } : {})
          },
          asResponse: true
        });
      } catch (e) {
        // A refusal of the connector's own sign-up hooks (lib/auth.mjs) arrives thrown, even with asResponse.
        if (prop(prop(e, "body"), "code") === INVITE_CODE) return { ok: false, reason: INVITE_REASON };
        return { ok: false, reason: reasonOf(e) };
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        if (body?.code === INVITE_CODE) return { ok: false, reason: INVITE_REASON };
        if (body?.code === "USER_ALREADY_EXISTS" || body?.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL")
          return { ok: false, reason: TAKEN };
        return {
          ok: false,
          reason: body?.message
            ? `the account was not made: ${body.message}`
            : `the account was not made (${res.status})`
        };
      }
      const body = await res.json();
      const session = sessionSet(res, s.cookie);
      return {
        ok: true,
        person: personFrom(body.user),
        session,
        role: body.user.role,
        administrator: body.user.administrator === true
      };
    },

    async signOut(/** @type {{ session: unknown }} */ { session }) {
      const s = await state();
      if ("reason" in s || typeof session !== "string" || !session) return { ok: true };
      try {
        await s.auth.api.signOut({ headers: withSession(s.cookie, session) });
      } catch (e) {
        const status = prop(e, "statusCode");
        if (!(typeof status === "number" && status >= 400 && status < 500))
          throw new ConnectorError("unavailable", reasonOf(e));
      }
      return { ok: true };
    },

    async sessionOf(/** @type {import("node:http").IncomingHttpHeaders | undefined} */ nodeHeaders) {
      const s = await state();
      if ("reason" in s) return null;
      const r = await s.auth.api.getSession({ headers: fromNodeHeaders(nodeHeaders ?? {}) });
      return r?.user ? accountFrom(r.user) : null;
    },

    async handler(
      /** @type {import("node:http").IncomingMessage} */ req,
      /** @type {import("node:http").ServerResponse} */ res
    ) {
      const host = String(req.headers.host ?? "").toLowerCase();
      if (!where.reason && !where.hosts?.has(host)) {
        res.statusCode = 403;
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify({ error: { code: "forbidden", message: foreignWords(where) } }));
        return;
      }
      const s = await state();
      if ("reason" in s) {
        res.statusCode = 503;
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify({ error: { code: "unavailable", message: s.reason } }));
        return;
      }
      /* The library's rate limit reads the address from PEER_HEADER only (lib/auth.mjs): the socket's, never a client's value. */
      for (const k of Object.keys(req.headers)) if (k.toLowerCase() === PEER_HEADER) delete req.headers[k];
      req.headers[PEER_HEADER] = clientAddress(req, trusted);
      return s.node(req, strippingTokens(res));
    },

    /** A removed person (H6): every session of the account ended at once, then the account deleted, by the library. */
    async endAccount(/** @type {{ accountId?: unknown }} */ { accountId }) {
      const s = await state();
      if ("reason" in s) throw new ConnectorError("unavailable", s.reason);
      const id = String(accountId ?? "");
      if (!id) return { ok: false, ended: 0 };
      const ctx = await s.auth.$context;
      const before = Number(
        (await s.pool.query('select count(*)::int as n from session where "userId" = $1', [id])).rows[0].n
      );
      await ctx.internalAdapter.deleteUserSessions(id);
      if (await ctx.internalAdapter.findUserById(id)) await ctx.internalAdapter.deleteUser(id);
      return { ok: true, ended: before };
    },

    /** Which address sign-in accepts, in words (the Connections card can show it). */
    async accepts() {
      return where.reason
        ? where.reason
        : `sign-in accepts ${where.origins?.join(" and ")}${where.typed ? "" : " (set BETTER_AUTH_URL to sign in from another address)"}`;
    },

    /** Whether the library reports usage to its makers (off unless BETTER_AUTH_TELEMETRY is 1 or true). */
    async usageReporting() {
      const s = await state();
      return "reason" in s ? null : s.telemetry;
    },

    async sessionCookie() {
      const s = await state();
      return "reason" in s ? null : s.cookie;
    },

    async close() {
      const s = ready ? await ready : null;
      ready = null;
      if (s && "endBoth" in s) await s.endBoth();
    }
  };
}
