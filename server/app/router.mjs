/* The Moonshine router: every request under /api/ comes here.

   ROUTE FILES (owned by the api, identity, stream and proof lanes, never edited here)
   The router scans `server/app/routes/**` and `server/app/proofs/**` once at boot and
   imports every `.mjs` file, except
     - a file whose name starts with "_" (a helper of that folder), and
     - a test file (`*.test.mjs`).
   Each imported file must export
       export const routes = [
         { method: "GET", path: "/api/screens/need", handler: async (ctx) => ({ ... }) },
         { method: "POST", path: "/api/actions/save-decision", handler },
         { method: "POST", path: "/api/test/reset", handler, twin: true },
       ];
   - method: GET, POST, PUT, PATCH or DELETE. path: starts with /api/; a segment
     ":name" is a parameter (ctx.params.name).
   - twin: true = registered ONLY when the server runs with APP_TWIN=1; otherwise that
     path answers 404 `not-found` (docs/CONTRACT.md "Test twin").
   Adding a file adds its routes: no shared file is edited. A file that fails to import,
   exports no `routes` array, declares a bad route, or repeats a method+path already taken
   is NOT loaded; the boot log names it at error level and GET /api/health lists it
   under routes.failed (health then answers 503).

   THE HANDLER gets one `ctx`:
     req, res, url, params, query (URLSearchParams), requestId, twin (boolean),
     db            the database (server/app/db): db.query(sql, params), db.transaction(fn)
     readJson()    the request body parsed as JSON; {} when empty; `invalid` on bad JSON or > 1 MB
     json(status, body)   send a JSON answer
     fail(code, message, field = null)   throw a contract error (docs/CONTRACT.md "Error shape")
   Return a value -> it is sent as 200 JSON. Write to `res` yourself (a stream) -> return
   nothing. Return nothing without answering -> 500 `internal`, logged.
   A thrown DatabaseError maps to its contract code (`unavailable` -> 503); any other throw
   -> 500 `internal`; the real message is logged with the request id.

   Every JSON answer carries `x-app-request-id` and `x-app-sql` (the SQL statements run
   for this request), and is never cached. */

import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { faultOf } from "./db/database.mjs";
import { readDatabaseHealth } from "./db/health.mjs";
import { withRequestScope, statementCount } from "./db/sql-log.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "..", "..");
export const DEFAULT_ROUTE_ROOTS = [path.join(HERE, "routes"), path.join(HERE, "proofs")];

const PREFIX = "/api/";
const METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE"]);
const BODY_LIMIT = 1_048_576;
const HEALTH_PATH = "/api/health";

/** docs/CONTRACT.md "Error shape": code -> HTTP status. */
/** @typedef {"invalid" | "unauthenticated" | "forbidden" | "not-found" | "conflict" | "refused" | "unavailable" | "internal"} ErrorCode */
/** @type {Record<ErrorCode, number>} */
export const ERROR_STATUS = {
  invalid: 400,
  unauthenticated: 401,
  forbidden: 403,
  "not-found": 404,
  conflict: 409,
  refused: 422,
  unavailable: 503,
  internal: 500
};

/**
 * What every handler, read and use case of a request receives (the header, "THE HANDLER").
 * @typedef {{
 *   req: import("node:http").IncomingMessage,
 *   res: import("node:http").ServerResponse,
 *   url: URL,
 *   requestId: string,
 *   twin: boolean,
 *   db: import("./db/database.mjs").Database,
 *   params: Record<string, string>,
 *   query: URLSearchParams,
 *   readJson: () => Promise<unknown>,
 *   json: (status: number, body: unknown) => void,
 *   fail: (code: ErrorCode, message: string, field?: string | null) => never
 * }} Ctx
 */
/**
 * One route of a route file, as it declares it.
 * @typedef {{ method: string, path: string, handler: (ctx: Ctx) => unknown, twin?: boolean }} Route
 */
/** @typedef {{ method: string, path: string, segments: string[], handler: Route["handler"], file: string, statics: number }} TableRoute */

export class ApiError extends Error {
  /** @param {ErrorCode} code @param {string} message @param {string | null} [field] */
  constructor(code, message, field = null) {
    super(message);
    this.name = "ApiError";
    this.code = ERROR_STATUS[code] ? code : "internal";
    this.field = field;
  }
}

/** Every route file under `roots`, sorted, helpers and tests left out. @param {string[]} roots */
function routeFiles(roots) {
  const files = [];
  for (const root of roots) {
    if (!existsSync(root)) continue;
    for (const rel of readdirSync(root, { recursive: true, encoding: "utf8" })) {
      const name = path.basename(rel);
      if (!name.endsWith(".mjs") || name.startsWith("_") || name.endsWith(".test.mjs")) continue;
      files.push(path.join(root, rel));
    }
  }
  return files.sort();
}

/** @param {string} p */
const segmentsOf = p => p.split("/").filter(Boolean);
// Two paths collide when they match the same URLs: parameter names do not matter.
/** @param {string} method @param {string} p */
const shapeOf = (method, p) =>
  `${method} /${segmentsOf(p)
    .map(s => (s.startsWith(":") ? ":" : s))
    .join("/")}`;

/** What is wrong with a declared route, or null: a route file is any module of the folder, checked here. @param {Route} r */
function checkRoute(r) {
  if (!r || typeof r !== "object") return "a route is not an object";
  if (!METHODS.has(r.method)) return `method ${JSON.stringify(r.method)} is not one of ${[...METHODS].join(", ")}`;
  if (typeof r.path !== "string" || !r.path.startsWith(PREFIX))
    return `path ${JSON.stringify(r.path)} does not start with ${PREFIX}`;
  if (segmentsOf(r.path).some(s => s === ":" || (s.includes(":") && !s.startsWith(":"))))
    return `path ${r.path} has a malformed parameter`;
  if (typeof r.handler !== "function") return `${r.method} ${r.path} has no handler function`;
  if (r.twin !== undefined && typeof r.twin !== "boolean") return `${r.method} ${r.path}: twin must be true or false`;
  return null;
}

/** @param {TableRoute} route @param {string[]} segs */
function match(route, segs) {
  if (route.segments.length !== segs.length) return null;
  /** @type {Record<string, string>} */
  const params = {};
  for (let i = 0; i < segs.length; i++) {
    const s = route.segments[i];
    if (s.startsWith(":")) {
      try {
        params[s.slice(1)] = decodeURIComponent(segs[i]);
      } catch {
        throw new ApiError("invalid", `the path segment ${JSON.stringify(segs[i])} is not valid URL encoding`);
      }
    } else if (s !== segs[i]) return null;
  }
  return params;
}

/** @param {import("node:http").IncomingMessage} req @returns {Promise<unknown>} */
async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > BODY_LIMIT) throw new ApiError("invalid", "the request body is larger than 1 MB");
    chunks.push(c);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new ApiError("invalid", "the request body is not valid JSON");
  }
}

/**
 * @param {{ db: import("./db/database.mjs").Database, twin?: boolean, roots?: string[] }} options
 */
export async function createAppRouter({ db, twin = false, roots = DEFAULT_ROUTE_ROOTS }) {
  /** @type {TableRoute[]} */
  const table = [];
  const taken = new Map([[shapeOf("GET", HEALTH_PATH), "built-in health route"]]);
  /** @type {{ file: string, reason: string }[]} */
  const failed = [];
  let twinSkipped = 0;
  const files = routeFiles(roots);
  /** @param {string} f */
  const rel = f => path.relative(REPO, f);

  for (const file of files) {
    /** @type {{ routes: Route[] }} */
    let mod;
    try {
      mod = await import(pathToFileURL(file).href);
    } catch (e) {
      failed.push({ file: rel(file), reason: `import failed: ${faultOf(e).message}` });
      continue;
    }
    if (!Array.isArray(mod.routes)) {
      failed.push({ file: rel(file), reason: "exports no `routes` array (name a helper file with a leading _)" });
      continue;
    }
    // A file loads whole or not at all: one bad route keeps all its routes out.
    const problem =
      mod.routes.map(checkRoute).find(Boolean) ??
      mod.routes
        .map(r =>
          taken.has(shapeOf(r.method, r.path))
            ? `${r.method} ${r.path} is already declared by ${taken.get(shapeOf(r.method, r.path))}`
            : null
        )
        .find(Boolean) ??
      (new Set(mod.routes.map(r => shapeOf(r.method, r.path))).size !== mod.routes.length
        ? "declares the same method and path twice"
        : null);
    if (problem) {
      failed.push({ file: rel(file), reason: problem });
      continue;
    }
    for (const r of mod.routes) {
      taken.set(shapeOf(r.method, r.path), rel(file));
      if (r.twin && !twin) {
        twinSkipped += 1;
        continue;
      }
      const segments = segmentsOf(r.path);
      table.push({
        method: r.method,
        path: r.path,
        segments,
        handler: r.handler,
        file: rel(file),
        statics: segments.filter(s => !s.startsWith(":")).length
      });
    }
  }
  // A literal segment beats a parameter: /screens/need wins over /screens/:id.
  table.sort((a, b) => b.statics - a.statics);

  for (const f of failed) console.error(`[router] NOT LOADED ${f.file}: ${f.reason}`);
  console.log(
    `[router] ${table.length} route(s) from ${files.length - failed.length} file(s); ${failed.length} failed; ${twinSkipped} twin-only skipped${twin ? "" : " (APP_TWIN off)"}`
  );

  const report = () => ({
    roots: roots.map(rel),
    files: files.length,
    registered: table.length,
    twin,
    twinSkipped,
    failed
  });

  /** @param {Ctx["res"]} res @param {string} requestId @param {number} status @param {unknown} body */
  function sendJson(res, requestId, status, body) {
    if (res.headersSent) return;
    res.writeHead(status, {
      "content-type": "application/json",
      "cache-control": "no-store",
      "x-app-request-id": requestId,
      "x-app-sql": String(statementCount())
    });
    res.end(JSON.stringify(body));
  }

  /** @param {Ctx["res"]} res @param {string} requestId @param {unknown} err */
  function sendError(res, requestId, err) {
    const fault = faultOf(err);
    const code =
      err instanceof ApiError
        ? err.code
        : fault.name === "DatabaseError"
          ? fault.code === "unavailable" || fault.code === "not-configured"
            ? "unavailable"
            : "internal"
          : "internal";
    const known = err instanceof ApiError || code === "unavailable";
    if (!known) console.error(`[router] req=${requestId} internal: ${fault.stack ?? err}`);
    const message = known ? fault.message : `internal error (request ${requestId})`;
    sendJson(res, requestId, ERROR_STATUS[code], {
      error: { code, message, field: err instanceof ApiError ? err.field : null }
    });
  }

  /** @param {Ctx} ctx */
  async function health(ctx) {
    const database = await readDatabaseHealth(db);
    const routes = report();
    const ok = database.state === "up" && routes.failed.length === 0;
    return ctx.json(ok ? 200 : 503, { ok, database, routes });
  }

  /** Answers every /api/* request. @param {Ctx["req"]} req @param {Ctx["res"]} res @param {URL} url */
  async function handle(req, res, url) {
    const requestId = randomUUID().slice(0, 8);
    return withRequestScope(requestId, async () => {
      /** @type {Ctx} */
      const ctx = {
        req,
        res,
        url,
        requestId,
        twin,
        db,
        params: {},
        query: url.searchParams,
        readJson: () => readJson(req),
        json: (status, body) => sendJson(res, requestId, status, body),
        fail: (code, message, field = null) => {
          throw new ApiError(code, message, field);
        }
      };
      try {
        if (req.method === "GET" && url.pathname === HEALTH_PATH) return await health(ctx);
        const segs = segmentsOf(url.pathname);
        let route = null;
        for (const r of table) {
          if (r.method !== req.method) continue;
          const params = match(r, segs);
          if (params) {
            route = r;
            ctx.params = params;
            break;
          }
        }
        if (!route) throw new ApiError("not-found", `no route for ${req.method} ${url.pathname}`);
        const value = await route.handler(ctx);
        if (res.headersSent || res.writableEnded) return;
        if (value === undefined) {
          console.error(
            `[router] req=${requestId} ${route.method} ${route.path} (${route.file}) returned nothing and sent nothing`
          );
          throw new ApiError("internal", `the route sent no answer (request ${requestId})`);
        }
        return sendJson(res, requestId, 200, value);
      } catch (err) {
        if (res.headersSent) {
          console.error(`[router] req=${requestId} failed after answering: ${faultOf(err).message ?? err}`);
          if (!res.writableEnded) res.end();
          return;
        }
        return sendError(res, requestId, err);
      }
    });
  }

  return { handle, report };
}
