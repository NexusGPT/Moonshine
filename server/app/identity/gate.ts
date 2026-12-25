/* The door of every /api/ request of a started server (server/server.ts: createRequestHandler).

   1. /api/auth/*: the sign-in connector's own handler (the library reads the body itself, so nothing here reads it).
      A sign-in way with no handler: 404 in words.
   2. /api/schedule/*: the scheduled-jobs connector's own handler when it has one (the outside caller checks its own
      secret); else the rules of a closed route (4).
      The allow list OPEN_ROUTES: answered with no session (tests: tests/routes-closed.test.ts ALLOWED).
   3. /api/test/*: only the guarded test identity (test-opening.ts), on a twin router, from this machine.
      /api/test-hooks and below: the router, with no session, only while the test opening is on (hooksOn).
   4. Everything else: a session of the sign-in connector in use (caller.ts), else 401 unauthenticated.
   The route itself still checks the person's rights (identity/person.ts). */

import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { faultOf } from "../db/database.ts";
import { DEFAULT_ROUTE_ROOTS } from "../router.ts";
import { loadSettings } from "../../settings/load.ts";
import { NOTIFY_PATH, STATUS_PATH } from "../usecases/connections/constants.ts";
import { resolveCaller } from "./caller.ts";
import { hooksOn, forwarded } from "../test-hooks/hooks.ts";

export const TEST_HOOKS_PATH = "/api/test-hooks";
import { testIdentityOn, fromThisMachine } from "./test-opening.ts";

export const AUTH_PREFIX = "/api/auth/";
/** The outside scheduler's addresses (connectors/scheduled-jobs/caller: POST /api/schedule/<job>). */
export const SCHEDULE_PREFIX = "/api/schedule/";
/* The routes answered before a sign-in. Each connector assignment that needs an address an outside service calls (a timer,
   a webhook) adds it here with its own secret check and its own test; until then those addresses stay closed. */
export const OPEN_ROUTES = new Set([
  "GET /api/health",
  "GET /api/v3/boot/app",
  "GET /api/welcome",
  /* Unipile's own calls: no session and no page behind them; the route checks the token the app signed into the address */
  `POST ${NOTIFY_PATH}`,
  `POST ${STATUS_PATH}`
]);
/** The 401 words, with the product's name from the settings (a copy renamed by its settings says its own name). */
export const unauthenticatedWords = (productName: string) => `sign in to use ${productName}`;

export type Ctx = import("../router.ts").Ctx;
/** A connector's own handler of its addresses. */
export type OwnHandler = { handler?: (req: Ctx["req"], res: Ctx["res"]) => unknown };

function sendJson(res: Ctx["res"], status: number, body: unknown) {
  if (res.headersSent) return;
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}

/* The routes the router declares, read the way it reads them (route files of its roots), so an address no route
   declares keeps the router's own 404 even signed out (it shows nothing). Loaded once, on the first request. */
function routeFiles(dir: string): string[] {
  const out: string[] = [];
  let names: string[] = [];
  try {
    names = readdirSync(dir);
  } catch {
    return out;
  }
  for (const n of names) {
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) out.push(...routeFiles(p));
    else if (/\.(ts|mjs)$/.test(n) && !n.startsWith("_") && !/\.test\.\w+$/.test(n)) out.push(p);
  }
  return out;
}
export type Pattern = { method: string; segs: string[] };
async function routePatterns(roots: string[]) {
  const list: Pattern[] = [];
  for (const f of roots.flatMap(routeFiles)) {
    let mod;
    try {
      mod = await import(pathToFileURL(f).href);
    } catch {
      continue;
    }
    for (const r of Array.isArray(mod.routes) ? mod.routes : []) {
      if (typeof r?.path === "string") list.push({ method: r.method, segs: r.path.split("/").filter(Boolean) });
    }
  }
  return list;
}
const matches = (pattern: Pattern, segs: string[]) =>
  pattern.segs.length === segs.length && pattern.segs.every((s, i) => s.startsWith(":") || s === segs[i]);

/* The app's own address, as the sign-in trusts it (connectors/sign-in/local: BETTER_AUTH_URL, else this machine and the
   server's port): never taken from a request. */
export function appOrigins(env = process.env) {
  const typed = typeof env.BETTER_AUTH_URL === "string" ? env.BETTER_AUTH_URL.trim() : "";
  if (typed) {
    try {
      return [new URL(typed).origin];
    } catch {
      return [];
    }
  }
  const port = String(env.PORT ?? "").trim() || "3000";
  return [`http://localhost:${port}`, `http://127.0.0.1:${port}`];
}
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
export const FOREIGN_WRITE = "a change is accepted only from this app's own pages";
export const NOT_JSON = "a change is sent as JSON (content-type application/json)";
/** Why a request that changes something is refused, or null: its Origin (else its Referer) must be the app's own address, its body JSON. */
export function writeRefusal(req: import("./signin.ts").Asked, origins: Set<string>) {
  const origin = req.headers.origin;
  if (typeof origin === "string" && origin !== "") {
    if (!origins.has(origin)) return FOREIGN_WRITE;
  } else {
    const referer = typeof req.headers.referer === "string" ? req.headers.referer : "";
    if (![...origins].some(o => referer === o || referer.startsWith(o + "/"))) return FOREIGN_WRITE;
  }
  const hasBody = Number(req.headers["content-length"] ?? 0) > 0 || req.headers["transfer-encoding"] !== undefined;
  if (hasBody && !/^application\/json\s*(;|$)/i.test(String(req.headers["content-type"] ?? ""))) return NOT_JSON;
  return null;
}

export function createRequestHandler({
  app,
  signIn = null,
  scheduledJobs = null,
  twin = false,
  roots = DEFAULT_ROUTE_ROOTS,
  productName = loadSettings().product.name,
  env = process.env
}: {
  app: { handle: (req: Ctx["req"], res: Ctx["res"], url: URL) => unknown };
  signIn?: (import("./signin.ts").SignIn & OwnHandler) | null;
  scheduledJobs?: (import("../../connectors/contracts/scheduled-jobs.ts").ScheduledJobsConnector & OwnHandler) | null;
  twin?: boolean;
  roots?: string[];
  productName?: string;
  env?: Partial<NodeJS.ProcessEnv>;
}) {
  const unauthenticated = unauthenticatedWords(productName);
  const origins = new Set(appOrigins(env));
  let patterns: Promise<Pattern[]> | null = null;
  const known = async (method: string | undefined, pathname: string) => {
    patterns ??= routePatterns(roots);
    const segs = pathname.split("/").filter(Boolean);
    return (await patterns).some(p => p.method === method && matches(p, segs));
  };
  return async function handleApi(req: Ctx["req"], res: Ctx["res"], url: URL) {
    if (url.pathname.startsWith(AUTH_PREFIX)) {
      if (typeof signIn?.handler === "function") return signIn.handler(req, res);
      return sendJson(res, 404, {
        error: { code: "not-found", message: "this sign-in way has no address under /api/auth/", field: null }
      });
    }
    // The outside caller's job addresses: the scheduled-jobs connector's own handler checks its secret and refuses an
    // Origin itself, before any body is read and with no session. A connector with no handler (the timer): the rules of
    // every closed route below, as before.
    if (url.pathname.startsWith(SCHEDULE_PREFIX) && typeof scheduledJobs?.handler === "function")
      return scheduledJobs.handler(req, res);
    if (OPEN_ROUTES.has(`${req.method} ${url.pathname}`)) return app.handle(req, res, url);
    // The server's test opening (server/app/test-hooks/hooks.ts), only while it is on: its addresses reach the router with
    // no session; its routes keep their own checks (this machine only, never a forwarded request). Off, they are
    // addresses no route declares (the router's 404).
    if (hooksOn() && (url.pathname === TEST_HOOKS_PATH || url.pathname.startsWith(TEST_HOOKS_PATH + "/")))
      return app.handle(req, res, url);
    if (url.pathname.startsWith("/api/test/")) {
      if (twin && testIdentityOn() && fromThisMachine(req) && !forwarded(req)) return app.handle(req, res, url);
      return sendJson(res, 404, {
        error: { code: "not-found", message: `no route for ${req.method} ${url.pathname}`, field: null }
      });
    }
    // Never open by absence: holding no sign-in connector, every closed route answers 401 (caller.ts would read an
    // in-process test's headers when none was handed over; the start's handler never lets it).
    // A change (every method but GET, HEAD and OPTIONS) to a closed route: only from the app's own pages, as JSON.
    if (!SAFE_METHODS.has(req.method ?? "")) {
      const why = writeRefusal(req, origins);
      if (why) return sendJson(res, 403, { error: { code: "forbidden", message: why, field: null } });
    }
    if (!signIn)
      return sendJson(res, 401, { error: { code: "unauthenticated", message: unauthenticated, field: null } });
    let caller;
    try {
      caller = await resolveCaller({ req, twin, requestId: "gate" });
    } catch (thrown) {
      const e = faultOf(thrown);
      console.error(`[identity] the sign-in did not answer: ${e.code ?? e.name ?? ""} ${e.message ?? thrown}`);
      return sendJson(res, 503, {
        error: { code: "unavailable", message: "the sign-in did not answer: try again in a moment", field: null }
      });
    }
    if (!caller.userId) {
      if (!(await known(req.method, url.pathname))) return app.handle(req, res, url); // no such route: the router's 404
      return sendJson(res, 401, { error: { code: "unauthenticated", message: unauthenticated, field: null } });
    }
    return app.handle(req, res, url);
  };
}
