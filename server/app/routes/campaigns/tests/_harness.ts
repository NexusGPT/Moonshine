/* Test harness of the campaigns part: a scratch database `zz_api_campaigns_<pid>_<hex>` (created, the six
   creation scripts applied, a seed state loaded, dropped at the end), and the real router serving ONLY
   server/app/routes/campaigns on a real HTTP server with the twin switch on. No outside call: the Nexus
   task ids are removed from the environment, so a judge call fails at once and the profile is kept unscored. */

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
import { portOf } from "../../../../port-of.ts";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROUTES = path.resolve(HERE, "..");
const MIGRATE = path.resolve(HERE, "../../../migrations/run.ts");

export const NOW = new Date("2026-12-03T10:00:00Z"); // a Thursday
export const TICK_SECRET = `zz-test-${randomBytes(8).toString("hex")}`;

for (const k of Object.keys(process.env)) if (k.startsWith("NEXUS_")) delete process.env[k];
process.env.APP_TICK_SECRET = TICK_SECRET;

export async function scratch(state) {
  const adminUrl = process.env.DATABASE_URL;
  if (!adminUrl)
    throw new Error("DATABASE_URL is not set: campaign tests need postgres://app@127.0.0.1:54329/app_test");
  if (!["127.0.0.1", "localhost"].includes(new URL(adminUrl).hostname))
    throw new Error("campaign tests run on the local Postgres only");
  const name = `zz_api_campaigns_${process.pid}_${randomBytes(3).toString("hex")}`;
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
  const db = createDatabase({ connectionString: url, applicationName: "app-campaigns-test" });
  await loadState(state, { db, now: NOW, env: { APP_TWIN: "1" } });
  /* the older search job finds its sample people only on an installation that has the sample agency */
  await db.query("insert into app_state (key, value) values ($1, '{}'::jsonb)", [MARK]);
  const router = await createAppRouter({ db, twin: true, roots: [ROUTES] });
  const server = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
  await new Promise(resolve => server.listen(0, "127.0.0.1", () => resolve(undefined)));
  const base = `http://127.0.0.1:${portOf(server)}`;
  return {
    db,
    name,
    base,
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

/** GET or POST as JSON, as a twin person (their Nexus identity), at a test time. */
export async function call(
  base: string,
  method: string,
  pathname: string,
  {
    as = "member-lena",
    body,
    now,
    headers = {}
  }: { as?: string | null; body?: unknown; now?: string; headers?: { [name: string]: string } } = {}
) {
  const h = {
    ...(as ? { "x-app-test-person": as } : {}),
    ...(now ? { "x-app-test-now": now } : {}),
    ...(body === undefined ? {} : { "content-type": "application/json" }),
    ...headers
  };
  const res = await fetch(`${base}${pathname}`, {
    method,
    headers: h,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, sql: Number(res.headers.get("x-app-sql")) };
}

/** The scheduled tick, as the Nexus workflow calls it (app token + secret), at a test time. */
export const tick = (base, now, secret = TICK_SECRET) =>
  call(base, "POST", "/api/campaigns/run-due", {
    as: null,
    now,
    headers: { "x-vibe-auth-via": "app-token", "x-app-tick-secret": secret }
  });

/** Wait until `fn` returns a truthy value (poll every 100 ms), or throw after `ms`. */
export async function until(fn, ms = 30000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error("timed out waiting");
    await new Promise(r => setTimeout(r, 100));
  }
}
