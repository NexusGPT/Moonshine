/* Test harness of the identity rule on the sequences routes: a scratch database `zz_identity_rule_seq_<pid>_<hex>`
   (created, migrated, one seed state loaded, dropped at the end) and the real router with the twin switch OFF
   (the hosted path: identity comes from the edge headers and the probe door), serving ONLY this route folder.
   Same shape as the People part's harness (read, not imported: a test file of another part). */

import http from "node:http";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { createDatabase } from "../../../db/index.mjs";
import { createAppRouter } from "../../../router.mjs";
import { loadState } from "../../../seed/index.mjs";
import { portOf } from "../../../../port-of.mjs";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROUTES = path.resolve(HERE, "..");
const MIGRATE = path.resolve(HERE, "../../../migrations/run.mjs");

/** An invented probe secret: set as APP_PROBE_SECRET for the test process only. */
export const SECRET = `zz-invented-probe-secret-${randomBytes(4).toString("hex")}`;

export async function scratch(state, now) {
  const adminUrl = process.env.DATABASE_URL;
  if (!adminUrl) throw new Error("DATABASE_URL is not set: these tests need postgres://app@127.0.0.1:54329/app_test");
  if (!["127.0.0.1", "localhost"].includes(new URL(adminUrl).hostname))
    throw new Error("tests run on the local Postgres only");
  const name = `zz_identity_rule_seq_${process.pid}_${randomBytes(3).toString("hex")}`;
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
  const db = createDatabase({ connectionString: url, applicationName: "app-identity-rule-seq-test" });
  await loadState(state, { db, now, env: { APP_TWIN: "1" } });
  const router = await createAppRouter({ db, twin: false, roots: [ROUTES] });
  const server = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
  await new Promise(resolve => server.listen(0, "127.0.0.1", () => resolve(undefined)));
  return {
    db,
    base: `http://127.0.0.1:${portOf(server)}`,
    report: router.report,
    async drop() {
      await new Promise(resolve => {
        server.closeAllConnections();
        server.close(() => resolve(undefined));
      });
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

/** The three callers of the hosted path. */
export const CALLERS = {
  /** a Nexus session person in the group (x-vibe-user-id = their Nexus identity) */
  session: identity => ({ "x-vibe-auth-via": "session", "x-vibe-user-id": identity }),
  /** an app-token caller through the probe door, acting as a sample member row */
  door: (memberId, secret = SECRET) => ({
    "x-vibe-auth-via": "app-token",
    "x-app-probe-secret": secret,
    "x-app-probe-person": memberId
  }),
  /** callers that resolve to no person */
  none: () => ({}),
  publicVia: () => ({ "x-vibe-auth-via": "public" }),
  appTokenNoDoor: () => ({ "x-vibe-auth-via": "app-token" })
};

/** @param {string} base @param {string} method @param {string} pathname
    @param {{ headers?: { [name: string]: string }, body?: unknown }} [options] */
export async function call(base, method, pathname, { headers = {}, body } = {}) {
  const res = await fetch(`${base}${pathname}`, {
    method,
    headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, sql: res.headers.get("x-app-sql") };
}
