/* Test harness of the api-pipeline part: a scratch database `zz_api_pipeline_<pid>_<hex>` (created,
   migrated with the six creation scripts, seeded with journey states, dropped), the real router with only
   the pipeline route files behind a real HTTP server, and a spy on the stream hub's publish.
   No public table of app_test or app_dev is read or written. */

import http from "node:http";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { createDatabase } from "../../../db/index.ts";
import { createAppRouter } from "../../../router.ts";
import { loadState } from "../../../seed/index.ts";
import { MARK } from "../../../usecases/setup/start.ts";
import { streamHub } from "../../../stream/index.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MIGRATE = path.resolve(HERE, "../../../migrations/run.ts");
const ROUTES = path.resolve(HERE, "..");

export async function scratch() {
  const adminUrl = process.env.DATABASE_URL;
  if (!adminUrl) throw new Error("DATABASE_URL is not set: these tests need postgres://app@127.0.0.1:54329/app_test");
  if (!["127.0.0.1", "localhost"].includes(new URL(adminUrl).hostname))
    throw new Error("tests run on the local Postgres only");
  const name = `zz_api_pipeline_${process.pid}_${randomBytes(3).toString("hex")}`;
  const u = new URL(adminUrl);
  u.pathname = `/${name}`;
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`create database "${name}"`);
  await admin.end();
  const m = spawnSync(process.execPath, [MIGRATE, "up"], {
    env: { ...process.env, DATABASE_URL: u.toString() },
    encoding: "utf8"
  });
  if (m.status !== 0) throw new Error(`migrations failed: ${m.stderr}`);
  const db = createDatabase({ connectionString: u.toString(), applicationName: "app-pipeline-test" });
  return {
    name,
    db,
    /* a named state is invented, so it stands with the mark of the sample agency: without it the sample CRM refuses */
    load: async state => {
      const out = await loadState(state, { db, now: new Date(), env: { APP_TWIN: "1" } });
      await db.query("insert into app_state (key, value) values ($1, '{}'::jsonb)", [MARK]);
      return out;
    },
    async drop() {
      await db.close();
      const a = new pg.Client({ connectionString: adminUrl });
      await a.connect();
      await a.query(`drop database if exists "${name}" with (force)`);
      const left = await a.query("select count(*)::int as n from pg_database where datname = $1", [name]);
      await a.end();
      return left.rows[0].n;
    }
  };
}

export async function serve(db) {
  const router = await createAppRouter({ db, twin: true, roots: [ROUTES] });
  const server = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
  await new Promise(resolve => server.listen(0, "127.0.0.1", () => resolve(undefined)));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  return {
    base: `http://127.0.0.1:${port}`,
    report: router.report,
    close: () =>
      new Promise(resolve => {
        server.closeAllConnections();
        server.close(() => resolve(undefined));
      })
  };
}

/** Every event published while the spy is on: [{ to, event, payload }]. */
export function spyEvents() {
  const seen: { event?: string; payload?: unknown; to: string }[] = [];
  const real = streamHub.publish;
  streamHub.publish = (to, ev) => {
    seen.push({ to, ...ev });
    return real(to, ev);
  };
  return {
    seen,
    off: () => {
      streamHub.publish = real;
    }
  };
}

/** A database port that counts its statements (the "one query per read" check). */
export const counting = (db: import("../../../db/database.ts").Database) => {
  const port = {
    ...db,
    n: 0,
    query: ((...a) => {
      port.n += 1;
      return db.query(...a);
    }) satisfies typeof db.query,
    transaction: (fn => db.transaction(fn)) satisfies typeof db.transaction
  };
  return port;
};

/** A call as one test person (header x-app-test-person = their nexus identity). */
export async function call(base, person, method, pathname, body?) {
  const t0 = performance.now();
  const res = await fetch(`${base}${pathname}`, {
    method,
    headers: {
      ...(person ? { "x-app-test-person": person } : {}),
      ...(body === undefined ? {} : { "content-type": "application/json" })
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const text = await res.text();
  return {
    status: res.status,
    body: text ? JSON.parse(text) : null,
    sql: Number(res.headers.get("x-app-sql")),
    ms: performance.now() - t0
  };
}
