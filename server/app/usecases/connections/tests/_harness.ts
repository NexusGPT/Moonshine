/* Test harness of the connections part: a scratch database `zz_api_connections_<pid>_<hex>` (created,
   migrated, dropped), the real router over the connections route files, the Unipile double of the
   adapter on a free port, a publish spy that also calls the real publish (it checks the contract),
   and a log tap. Every value is invented. */

import http from "node:http";
import net from "node:net";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";
import { randomBytes } from "node:crypto";
import pg from "pg";
import { createDatabase } from "../../../db/index.ts";
import { createAppRouter } from "../../../router.ts";
import { loadState } from "../../../seed/index.ts";
import { publish as realPublish } from "../../../stream/index.ts";
import { startDouble } from "../../../../../connectors/messaging/unipile/lib/tests/double.ts";
import { deps } from "../../../routes/connections/_deps.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const MIGRATE = join(HERE, "../../../migrations/run.ts");
export const ROUTES = join(HERE, "../../../routes/connections");
const freePort = () =>
  new Promise<number>((ok, no) => {
    const s = net.createServer();
    s.once("error", no);
    s.listen(0, "127.0.0.1", () => {
      const a = s.address();
      const port = typeof a === "object" && a ? a.port : 0;
      s.close(() => ok(port));
    });
  }); /* a port free now, chosen by the system: two runs at once never share one */
export const DOUBLE_PORT = await freePort();
export const NOW = new Date("2026-12-03T14:42:00Z");
export const KEY = "invented-key-7Hq2Lm9Zx";
export const SECRET = "invented-secret-Pw3Nc8Rt";
export const CONFIGURED = {
  APP_UNIPILE_DSN: `http://127.0.0.1:${DOUBLE_PORT}`,
  APP_UNIPILE_API_KEY: KEY,
  APP_UNIPILE_NOTIFY_SECRET: SECRET,
  APP_PUBLIC_URL: "http://app.invented.test"
};

export async function startHarness() {
  const adminUrl = process.env.DATABASE_URL;
  if (!adminUrl) throw new Error("DATABASE_URL is not set: these tests need the local Postgres");
  if (!["127.0.0.1", "localhost"].includes(new URL(adminUrl).hostname))
    throw new Error("tests run on the local Postgres only");
  const name = `zz_api_connections_${process.pid}_${randomBytes(3).toString("hex")}`;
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
  const db = createDatabase({ connectionString: url, applicationName: "app-connections-test" });

  // Log tap: every console line of this process, to check no key, secret or link is written.
  const logs: string[] = [];
  const orig = { log: console.log, error: console.error, warn: console.warn };
  for (const k of Object.keys(orig))
    console[k] = (...a) => {
      logs.push(a.map(String).join(" "));
      orig[k](...a);
    };

  const router = await createAppRouter({ db, twin: true, roots: [ROUTES] });
  const server = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://x")));
  await new Promise(r => server.listen(0, "127.0.0.1", () => r(undefined)));
  const address = server.address();
  const base = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;
  const double = await startDouble({ port: DOUBLE_PORT, apiKey: KEY });

  const published: { event: string; payload: object; to: string }[] = [];
  deps.publish = (to, ev) => {
    const out = realPublish(to, ev);
    published.push({ to, ...ev });
    return out;
  };
  deps.now = () => NOW;
  deps.env = {};

  const bodies: string[] = [];
  async function call(
    method: string,
    path: string,
    { person = "member-lena", body }: { person?: string | null; body?: unknown } = {}
  ) {
    const r = await fetch(`${base}${path}`, {
      method,
      headers: { "content-type": "application/json", ...(person ? { "x-app-test-person": person } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const text = await r.text();
    bodies.push(text);
    return { status: r.status, sql: r.headers.get("x-app-sql"), body: text ? JSON.parse(text) : null };
  }

  async function load(state) {
    await loadState(state, { db, now: NOW, env: { APP_TWIN: "1" } });
    published.length = 0;
    double.requests.length = 0;
  }
  const rows = async (sql, params: unknown[] = []) => (await db.query(sql, params)).rows;

  async function close() {
    for (const k of Object.keys(orig)) console[k] = orig[k];
    await double.close();
    await new Promise(r => server.close(() => r(undefined)));
    await db.close();
    const a = new pg.Client({ connectionString: adminUrl });
    await a.connect();
    await a.query(`drop database if exists "${name}" with (force)`);
    const left = await a.query("select count(*)::int as n from pg_database where datname = $1", [name]);
    await a.end();
    return left.rows[0].n;
  }
  return { db, call, load, rows, published, double, logs, bodies, close, name };
}
