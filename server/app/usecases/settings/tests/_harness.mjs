/* Test harness of the settings part.
   - A scratch database `zz_api_settings_<pid>_<hex>`: created, the six creation scripts applied, dropped at the end.
     DATABASE_URL only names the server; nothing is written to app_test or app_dev.
   - The real router (server/app/router.mjs) with twin: true and ONLY the settings route folder, behind a real
     HTTP server on a free port. The person is the header x-app-test-person (a Nexus identity). */

import http from "node:http";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { createDatabase } from "../../../db/index.mjs";
import { createAppRouter } from "../../../router.mjs";
import { loadState } from "../../../seed/index.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MIGRATE = path.resolve(HERE, "../../../migrations/run.mjs");
export const ROUTES = path.resolve(HERE, "../../../routes/settings");

export async function scratch() {
  const adminUrl = process.env.DATABASE_URL;
  if (!adminUrl) throw new Error("DATABASE_URL is not set: these tests need postgres://app@127.0.0.1:54329/app_test");
  if (!["127.0.0.1", "localhost"].includes(new URL(adminUrl).hostname))
    throw new Error("tests run on the local Postgres only");
  const name = `zz_api_settings_${process.pid}_${randomBytes(3).toString("hex")}`;
  const u = new URL(adminUrl);
  u.pathname = `/${name}`;
  const url = u.toString();
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`create database "${name}"`);
  await admin.end();
  const m = spawnSync(process.execPath, [MIGRATE, "up"], {
    env: { ...process.env, DATABASE_URL: url },
    encoding: "utf8"
  });
  if (m.status !== 0) throw new Error(`migrations failed: ${m.stderr}`);
  const db = createDatabase({ connectionString: url, applicationName: "app-settings-test" });
  return {
    db,
    name,
    load: (state, now = new Date()) => loadState(state, { db, now, env: { APP_TWIN: "1" } }),
    async drop() {
      await db.close();
      const a = new pg.Client({ connectionString: adminUrl });
      await a.connect();
      await a.query(`drop database if exists "${name}" with (force)`);
      await a.end();
    }
  };
}

/** Scratch databases of this part still on the server (0 expected after a run). */
export async function leftovers() {
  const a = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await a.connect();
  const { rows } = await a.query("select datname from pg_database where datname like 'zz_api_settings_%'");
  await a.end();
  return rows.map(r => r.datname);
}

export async function serve(db) {
  const router = await createAppRouter({ db, twin: true, roots: [ROUTES] });
  const server = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
  await new Promise(resolve => server.listen(0, "127.0.0.1", () => resolve(undefined)));
  const address = server.address();
  return {
    base: `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`,
    report: router.report,
    close: () =>
      new Promise(resolve => {
        server.closeAllConnections();
        server.close(() => resolve(undefined));
      })
  };
}

/** One request; `as` = the Nexus identity of the caller (twin header), or none. */
/** @param {string} base @param {string} method @param {string} pathname @param {{ as?: string, body?: unknown }} [options] */
export async function call(base, method, pathname, { as, body } = {}) {
  const headers = {
    ...(as ? { "x-app-test-person": as } : {}),
    ...(body === undefined ? {} : { "content-type": "application/json" })
  };
  const started = performance.now();
  const res = await fetch(`${base}${pathname}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const text = await res.text();
  return {
    status: res.status,
    body: text ? JSON.parse(text) : null,
    sql: res.headers.get("x-app-sql"),
    ms: performance.now() - started
  };
}

export const read = (base, screen, as) => call(base, "GET", `/api/screens/${screen}`, { as });
export const act = (base, action, as, body) => call(base, "POST", `/api/actions/${action}`, { as, body });
