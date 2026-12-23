#!/usr/bin/env node
/* The Moonshine server. Node built-ins plus the app's own modules:
   - /api/: the app router (server/app/router.ts), which loads the route files of server/app/routes/**
     and server/app/proofs/** at boot; an unknown /api/ path is a contract 404. With DATABASE_URL unset
     it boots and reports the database "not configured".
   - Serves dist/ (built screens) with an index fallback that never crash-loops; in production a missing
     build answers 503.
   - Binds PORT + 3000 + 8080 at once (hosts may probe an unspecified port).
   The starter's record store, warehouse, teams, webhooks, API keys, schema editor, PDF export and the
   chat proxy are not part of Moonshine (docs/CUT.md, exclude class 3; the chat assistant left). */

// First: the line that says the start listens on every interface, before any other module prints (identity/first-line.ts).
import "./app/identity/first-line.ts";
import http from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { env, APP_TWIN } from "./env.ts";
import { createDatabase } from "./app/db/index.ts";
import { faultOf } from "./app/db/database.ts";
import { createAppRouter } from "./app/router.ts";
import { publish as publishAppEvent } from "./app/stream/index.ts";
import { resumeOpenJobs, defaultSteps as searchJobSteps } from "./app/jobs/search-score/index.ts";
import { wireCrmAtBoot, crmMode } from "../src/contracts/crm-connector.ts";
import { prepareTables } from "./app/crm-copy/schema.ts";
import { loadSettings, settingsFile, SettingsError } from "./settings/load.ts";
import { currentConnectors, connectWindowFile } from "./connectors/registry.ts";
import { applyChoices } from "./app/usecases/connections/connector-choice.ts";
import { ConnectorLoadError } from "./connectors/errors.ts";
import { up as applyDatabaseSteps, MigrationError } from "./app/migrations/runner.ts";
import { useSignIn } from "./app/identity/signin.ts";
import { createRequestHandler } from "./app/identity/gate.ts";
import { invitationCheck } from "./app/identity/invitations.ts";
import { FIXTURE } from "./connectors/kinds.ts";
import { startSchedule, stopSchedule } from "./app/schedule/index.ts";
import { seedSample, seedsFor } from "../scripts/seed-sample.mjs";
import { createRequire } from "node:module";

const pg = createRequire(import.meta.url)("pg");
/** The sample connectors of the settings: the sample's documents are written for them on an empty database. */

const NO_DATABASE_SETTING =
  "database: no database is set: set DATABASE_URL to a Postgres database (postgres://<role>@<host>:<port>/<database>) and start again; the server does not start";
const isTestConnector = (name: string) => name === FIXTURE || String(name).startsWith(FIXTURE + "-");
import { testIdentityOn, TEST_IDENTITY_LINE } from "./app/identity/test-opening.ts";
import { listenPlan, wideLine, narrowLine } from "./app/identity/listen.ts";

/* Where this start listens (server/app/identity/listen.ts): 127.0.0.1 and one port unless MOONSHINE_LISTEN=all,
   which is said in the first line. The connectors read PORT (the local sign-in accepts http://localhost:<PORT>). */
const LISTEN = listenPlan(process.env, env.PORT);
if (!process.env.PORT) process.env.PORT = String(env.PORT);

/* The settings and the connectors, before anything else (restart to apply). The settings file
   (MOONSHINE_SETTINGS, else moonshine.settings.yaml) names the connector of each of the nine kinds; each loads
   through server/connectors/registry.ts. A setting or a connector that fails stops the start with one line:
   "<setting>: <problem>" or "connector <kind>/<name> did not load: <reason>".
   `node server/server.ts --check` loads them, prints one line per connector and exits: 0 when all nine loaded. */
const CHECK_ONLY = process.argv.includes("--check");
/* The app's database: one lazy pool (no connection until the first statement); the invitation check reads it. */
const appDb = createDatabase({ connectionString: env.DATABASE_URL });
let settings: import("./settings/schema.ts").Settings;
let connectors: import("./connectors/registry.ts").LoadedMap;
/* The setup code of a network start is asked for only after the database steps (MAY_JOIN.announce() below). */
const MAY_JOIN = invitationCheck(appDb, { announce: false });
try {
  settings = loadSettings();
  // The services picked on Connections win over the file's; --check speaks of the file alone.
  if (!CHECK_ONLY) await applyChoices(settings, appDb.configured ? appDb : null);
  // The invitation check of the local sign-in (server/app/identity/invitations.ts): a pending member row of the e-mail.
  // The connectors share the app's pool (the timer keeps its lease in app_state through it).
  connectors = await currentConnectors(settings, { mayJoin: MAY_JOIN, db: appDb.configured ? appDb : null });
} catch (e) {
  if (e instanceof SettingsError || e instanceof ConnectorLoadError) {
    console.log(e.message);
    process.exit(1);
  }
  throw e;
}
/* One line per kind at every start, as --check prints them: the kind, the connector's name and its label (never a key, never an
   address). With --check the listening line comes first, as before. */
const connectorLines = () => {
  for (const c of Object.values(connectors)) console.log(`connector ${c.kind}/${c.name} loaded: ${c.label}`);
};
if (!CHECK_ONLY) connectorLines();
if (CHECK_ONLY) {
  if (!LISTEN.wide) console.log(narrowLine(LISTEN));
  connectorLines();
  console.log(
    `${Object.keys(connectors).length} connectors loaded from ${path.relative(process.cwd(), settingsFile()) || settingsFile()}`
  );
  process.exit(0);
}

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DIST = path.join(ROOT, "dist");
/* The screens a browser gets: dist/ when a build made it, else public/ (the screens as they are in the repository). */
const PUBLIC = path.join(ROOT, "public");
const SCREENS = () => (existsSync(DIST) ? DIST : PUBLIC);
const BRAND = path.join(ROOT, "brand");
/* Whether the built UI is present. Re-checked per call, not captured at boot:
   in dev the bundle appears while the server is already running.
   In production its absence is a FAILED DELIVERY, not a state to serve through —
   an image whose build silently no-opped has no UI to show. /api/healthz and the
   static handler both report on it so that such an image can never roll out
   green. */
const uiBuilt = () => existsSync(path.join(DIST, "index.html"));
const IS_PROD = process.env.NODE_ENV === "production";
const APP = { name: settings.product.name, slug: "moonshine" };
const VERSION = readFileSync(path.join(ROOT, "VERSION"), "utf8").trim();

/* Moonshine: its state lives in Postgres (server/app/db), its API under /api/ is served
   by the router, which loads the route files of server/app/routes/** and
   server/app/proofs/** at boot. Neither waits on the database: with DATABASE_URL unset
   the server boots and reports the database "not configured". */
/* The database steps of the app (server/app/migrations/sql), applied at every start: an empty database gets them all,
   an up-to-date one changes nothing. A refused step (an applied file that changed, a remote host without
   APP_MIGRATE_ALLOW_REMOTE=1) stops the start with its line; a database that does not answer is logged and the start goes on. */
if (env.DATABASE_URL) {
  try {
    for (const l of await applyDatabaseSteps({
      connectionString: env.DATABASE_URL,
      allowRemote: process.env.APP_MIGRATE_ALLOW_REMOTE === "1"
    }))
      console.log(`[server] database steps: ${l}`);
  } catch (e) {
    if (e instanceof MigrationError) {
      console.log(`[server] database steps: ${e.message}`);
      process.exit(1);
    }
    // Never listen with no step applied: a database that does not exist or does not answer stops the start.
    const fault = faultOf(e);
    const code = fault.code ?? faultOf(fault.cause).code ?? "";
    console.log(
      code === "3D000"
        ? "database: the database does not exist: create it, or check DATABASE_URL; the server does not start"
        : `database: the database does not answer${code ? ` (${code})` : ""}: check DATABASE_URL and that the database server runs; the server does not start`
    );
    console.error(`[server] database steps not applied: ${code} ${fault.message ?? e}`);
    process.exit(1);
  }
  /* The invented sample agency (scripts/seed-sample.mjs), when the settings name the sample CRM connector: written once,
     on a database that holds no page document; any later start writes nothing. Another CRM starts with its own people
     and no sample. A failure is logged; the start goes on. */
  if (!CHECK_ONLY && seedsFor(settings)) {
    const client = new pg.Client({ connectionString: env.DATABASE_URL });
    try {
      await client.connect();
      const r = await seedSample(client);
      console.log(
        r.wrote ? `[server] sample data: wrote ${r.wrote} documents` : `[server] sample data: wrote nothing (${r.why})`
      );
    } catch (e) {
      const fault = faultOf(e);
      console.error(`[server] sample data: not written: ${fault.code ?? fault.name ?? "error"}`);
    } finally {
      await client.end().catch(() => {});
    }
  }
}
/* Hardening round 3: the setup code of a network start, now that the table of the accounts exists. */
if (!CHECK_ONLY) await MAY_JOIN.announce();
/* The identity of every request: a session of the sign-in connector of the settings (server/app/identity). The test
   identity (APP_TWIN=1) only with MOONSHINE_TEST_HOOKS=1 outside production, for requests from this machine. */
/* Never open by absence: a start that cannot hand over a sign-in connector able to read a session does not listen.
   (The loader already stops a connector that does not exist, does not load, or lacks the contract's personOf.) */
const SIGN_IN = connectors["sign-in"];
if (
  !SIGN_IN?.connector ||
  (!("sessionOf" in SIGN_IN.connector && typeof SIGN_IN.connector.sessionOf === "function") &&
    typeof SIGN_IN.connector.personOf !== "function")
) {
  console.log(`sign-in: the connector ${SIGN_IN?.name ?? "(none)"} cannot read a session; the server does not start`);
  process.exit(1);
}
/* A connector of server/connectors/fixtures/ is a test part: a fixture sign-in only under the test opening
   (MOONSHINE_TEST_HOOKS=1, not production), said loudly; otherwise the start refuses and says why. */
if (isTestConnector(SIGN_IN.name)) {
  if (!testIdentityOn()) {
    console.log(
      `sign-in: the settings name a test connector (${SIGN_IN.name}); name a real one (for example sign-in: local), or start a test with MOONSHINE_TEST_HOOKS=1`
    );
    process.exit(1);
  }
  console.log(
    `[server] TEST SIGN-IN CONNECTOR (${SIGN_IN.name}) under MOONSHINE_TEST_HOOKS=1: its invented people sign in. Never on a real installation.`
  );
}
/* No database setting at all: the start stops, it never listens with no database step applied. The one exception is for tests:
   the test switch (MOONSHINE_TEST_HOOKS=1, not production), said loudly. */
if (!env.DATABASE_URL) {
  if (!testIdentityOn()) {
    console.log(NO_DATABASE_SETTING);
    process.exit(1);
  }
  console.log(
    "[server] NO DATABASE under MOONSHINE_TEST_HOOKS=1: the server starts for tests without one; nobody can sign in. Never on a real installation."
  );
}
useSignIn(SIGN_IN.connector, SIGN_IN.name);
const TWIN = APP_TWIN && testIdentityOn();
if (TWIN) console.log(TEST_IDENTITY_LINE);
else if (APP_TWIN)
  console.log("[server] APP_TWIN=1 is ignored: the test identity needs MOONSHINE_TEST_HOOKS=1 outside production");
const app = await createAppRouter({ db: appDb, twin: TWIN });
const handleApi = createRequestHandler({
  app,
  signIn: connectors["sign-in"].connector,
  scheduledJobs: connectors["scheduled-jobs"].connector,
  twin: TWIN,
  productName: settings.product.name
});
const databaseState = () => (appDb.configured ? "configured" : "not configured");
console.log(`[server] database ${databaseState()}${TWIN ? "; test twin ON" : ""}`);
/* The tables a request would otherwise make on its first use (app_state; the CRM copy's in real CRM mode) are made now, in the
   background: the start never waits on it and never fails by it (schema.ts prepareTables: not configured = skipped, no answer = logged,
   the first request that needs them tries again). A request that comes before it ended waits for the same work once. */
const tablesReady = prepareTables(appDb, { copy: crmMode() === "real" });
/* The scheduled-jobs connector of the settings gets the job registry's three jobs once the tables are prepared (the timer
   keeps its leases in app_state; the outside caller keeps the jobs its address may start). Logged; never stops the start. */
if (appDb.configured) {
  tablesReady
    .then(() => startSchedule({ db: appDb, connectors, settings }))
    .then(o =>
      console.log(`[server] scheduled jobs (${connectors["scheduled-jobs"].name}): ${(o?.running ?? []).join(", ")}`)
    )
    .catch(e => console.error(`[server] scheduled jobs did not start: ${String(e?.message ?? e).split("\n")[0]}`));
}
/* The real CRM adapter reads the firm's CRM tool through the firm's Nexus key when CRM_MODE is "real";
   "sample" (the default) wires nothing. A missing tool or credential id is logged by name; the server still boots. */
wireCrmAtBoot();
/* A search job left open by a restart or a deploy continues at boot. The job skips every
   person it already wrote, so nobody is written twice. A failure here is logged and never
   stops the server (for example: the tables are not created yet). */
if (appDb.configured) {
  resumeOpenJobs({ db: appDb, publish: publishAppEvent, steps: searchJobSteps })
    .then(ids => {
      if (Array.isArray(ids) && ids.length) console.log(`[server] resumed ${ids.length} open search job(s)`);
    })
    .catch(e => console.error(`[server] search job resume failed: ${e?.message ?? e}`));
}

// The type of a static file lives in static-mime.ts (with ".mjs": the PDF reader's script modules), checked by server/app/static/static-mime.test.mjs.
import { typeOf as staticTypeOf } from "./static-mime.ts";
import { answerStatic } from "./static-answer.ts";

/* Which files may be cached FOREVER — read from the build, never guessed from the name.

   A content-hashed asset cannot change under its own name (a new build gets a new name),
   so `immutable` is safe and saves a revalidation round trip per asset per visit. The
   danger is deciding WHICH files those are. `public/` is copied into dist/ verbatim, so
   a hand-authored file lands beside the hashed chunks under the same path shape, and a
   name-shape heuristic cannot separate them: `-[A-Za-z0-9_-]{8}\.` — the hash's exact
   length, measured off this build — also matches `logo-wordmark.svg`. Getting that wrong
   pins an editable file in every visitor's browser for a YEAR with no way to recall it.

   So ask the build. `manifest: true` (vite.config.ts) writes .vite/manifest.json naming
   every file Vite hashed. Anything in that set is immutable; everything else is not.

   Fails SAFE in both directions: no manifest (an older build, a hand-assembled dist)
   leaves the set empty and every static file keeps the short max-age it had before. */
function hashedAssets() {
  try {
    const manifest: Record<string, { file: string; css?: string[]; assets?: string[] }> = JSON.parse(
      readFileSync(path.join(DIST, ".vite", "manifest.json"), "utf8")
    );
    return new Set(
      Object.values(manifest)
        .flatMap(entry => [entry.file, ...(entry.css ?? []), ...(entry.assets ?? [])])
        .filter(Boolean)
    );
  } catch {
    return new Set();
  }
}
const HASHED_ASSETS = hashedAssets();
const isHashedAsset = (fp: string) => HASHED_ASSETS.has(path.relative(DIST, fp).split(path.sep).join("/"));

/* A screen page (an .html under dist/app/) names its scripts and stylesheets by plain address, and
   the hosting edge keeps a .js or .css for 4 hours. So the page is sent with each local address
   carrying ?v=<sha1 of the file served> (server/static-version.ts): a push gives new addresses at
   once. Each file is hashed once while its size and change time stay the same. */
const staticVersion = await import("./static-version.ts");
const versionOfFile = staticVersion.createVersioner({ statSync: (await import("node:fs")).statSync, readFileSync });

async function send(
  res: http.ServerResponse,
  code: number,
  body: unknown,
  type = "application/json",
  filePath: string | null = null
) {
  const asIs = type !== "application/json" && (typeof body === "string" || Buffer.isBuffer(body));
  const data = asIs ? body : JSON.stringify(body);
  // API JSON is NEVER browser-cacheable: a max-age here serves stale lists/timelines
  // for 60s after every write — the "moved card still in the old column" class
  // (measured by this repo's own journey suite).
  // index.html must never be cached either — it is what names the current asset hashes.
  const cache =
    type === "application/json"
      ? "no-store"
      : type === "text/html"
        ? "no-cache"
        : filePath && isHashedAsset(filePath)
          ? "public, max-age=31536000, immutable"
          : "public, max-age=60";
  if (type !== "application/json")
    return answerStatic(res.req, res, code, data, { "content-type": type, "cache-control": cache });
  res.writeHead(code, { "content-type": type, "cache-control": cache });
  res.end(data);
}

async function handler(req: http.IncomingMessage, res: http.ServerResponse) {
  if (req.url === undefined) throw new TypeError("a request with no url");
  const url = new URL(req.url, "http://x");
  // Moonshine first: its sign-in is its own (the Nexus login, lane identity), never the
  // starter's AUTH_USERS gate, and an unknown /api/ path is a contract 404.
  if (url.pathname === "/api/healthz") {
    // Readiness, not just liveness: a production container without a built UI is a failed delivery (503).
    // The database is never queried here (the container probe, every 30 s): GET /api/health does that.
    const ready = uiBuilt() || !IS_PROD;
    return send(res, ready ? 200 : 503, {
      ok: ready,
      version: VERSION,
      app: APP.slug,
      uiBuilt: uiBuilt(),
      database: databaseState()
    });
  }
  // Every /api request: /api/auth/* to the sign-in connector before any body is read, the allow list, else a session.
  if (url.pathname.startsWith("/api/")) return handleApi(req, res, url);

  /* The Connect window of a connector of the settings (docs/connectors/connect-window.md):
     /connectors/<kind>/<name>/connect-window.js, served from the connector's own folder; any other connector: 404. */
  if (url.pathname.startsWith("/connectors/")) {
    const file = connectWindowFile(connectors, url.pathname);
    if (!file) return send(res, 404, { error: "not found" });
    try {
      return await send(res, 200, await readFile(file), "text/javascript");
    } catch {
      return send(res, 404, { error: "not found" });
    }
  }

  /* The pictures of the brand folder (a product logo of the settings may be brand/<file>): GET /brand/<file>.svg|png|webp,
     one plain file name directly in brand/, nothing else of that folder. */
  const brand = /^\/brand\/([A-Za-z0-9][A-Za-z0-9._-]*\.(svg|png|webp))$/.exec(url.pathname);
  if (brand && !brand[1].includes("..")) {
    const fp = path.join(BRAND, brand[1]);
    try {
      return await send(res, 200, await readFile(fp), staticTypeOf(fp), fp);
    } catch {
      return send(res, 404, { error: "not found" });
    }
  }

  // The product is the screens under public/app (copied into dist/ by the build): the root opens them.
  // Answered with 200 so a health probe of "/" reads a live app.
  // Round 3 of the hardening: the first page is <screens>/app/ui/index.html (before: DIST/app/app/ui/index.html, one "app"
  // too many, never true). The screens are dist/ when a build made it, else public/ itself (no build step ships today).
  if (url.pathname === "/" && existsSync(path.join(SCREENS(), "app", "ui", "index.html"))) {
    return send(
      res,
      200,
      `<!doctype html><meta charset="utf-8"><title>${APP.name}</title><meta http-equiv="refresh" content="0;url=/app/ui/index.html"><script>location.replace("/app/ui/index.html")</script>`,
      "text/html"
    );
  }

  // static: dist/ with SPA fallback; placeholder when dist is missing
  let fp = path.join(SCREENS(), url.pathname === "/" ? "index.html" : url.pathname);
  if (!existsSync(fp)) fp = path.join(SCREENS(), "index.html");
  if (!existsSync(fp)) {
    // Still explain it in HTML — a human hitting this needs to know why the app
    // is blank. But in production the status must say the truth the page says:
    // 503, so probes and platforms see a failed delivery instead of a live app.
    return send(
      res,
      IS_PROD ? 503 : 200,
      `<!doctype html><meta charset="utf-8"><title>${APP.name}</title>
       <body style="font-family:system-ui;display:grid;place-items:center;height:100vh;margin:0">
       <div style="text-align:center"><h1>${APP.name}</h1>
       <p>UI bundle not built yet — run <code>pnpm run build</code>. API is live at <code>/api/healthz</code> (v${VERSION}).</p>
       </div></body>`,
      "text/html"
    );
  }
  try {
    let data = await readFile(fp);
    // A screen page: its local script and stylesheet addresses get ?v=<version of the file>; the
    // request path (the query is never part of the lookup above) is what the browser resolves against.
    if (staticVersion.isScreenPage(fp, DIST)) {
      data = staticVersion.versionPageBytes(data, {
        pagePath: url.pathname,
        root: DIST,
        // a built file already carries its version in its name; a second address for it would run it twice
        versionOf: file => (isHashedAsset(file) ? null : versionOfFile(file)),
        readText: (file: string) => readFileSync(file, "latin1")
      });
    }
    // the RESOLVED path decides the cache policy, never the request URL: a missing
    // hashed asset falls back to index.html above and must not inherit `immutable`
    await send(res, 200, data, staticTypeOf(fp), fp);
  } catch {
    return send(res, 404, { error: "not found" });
  }
}

const servers: http.Server[] = [];
if (!LISTEN.wide) console.log(narrowLine(LISTEN));
for (const p of LISTEN.ports) {
  const srv = http.createServer(handler);
  srv.on("error", (e: NodeJS.ErrnoException) => console.error(`[server] port ${p}: ${e.code}`));
  srv.listen(p, LISTEN.host, () =>
    console.log(`[server] ${APP.slug} v${VERSION} on :${p} (${LISTEN.host ?? "every interface"})`)
  );
  servers.push(srv);
}

// A deploy stops the container with SIGTERM: stop taking requests, then close the pool so
// Postgres sees clean disconnects instead of dropped sockets.
process.once("SIGTERM", () => {
  for (const srv of servers) srv.close();
  stopSchedule()
    .catch(() => {})
    .then(() => appDb.close())
    .then(
      () => process.exit(0),
      e => {
        console.error(`[db] pool close failed: ${e.message}`);
        process.exit(1);
      }
    );
  setTimeout(() => process.exit(0), 5_000).unref();
});
