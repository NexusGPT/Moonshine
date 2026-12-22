/* Harness of the Inbox tests: a scratch database `zz_api_inbox_<pid>_<hex>` (created, migrated, seeded
   with state J13, dropped after), and the real router serving ONLY server/app/routes/inbox. */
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
export const ROUTES_INBOX = path.resolve(HERE, "../../../routes/inbox");
export const NOW = "2026-12-03T10:00:00Z";

export async function scratch() {
  const adminUrl = process.env.DATABASE_URL;
  if (!adminUrl) throw new Error("DATABASE_URL is not set: these tests need postgres://app@127.0.0.1:54329/app_test");
  if (!["127.0.0.1", "localhost"].includes(new URL(adminUrl).hostname))
    throw new Error("tests run on the local Postgres only");
  const name = `zz_api_inbox_${process.pid}_${randomBytes(3).toString("hex")}`;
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
  const db = createDatabase({ connectionString: u.toString(), applicationName: "app-inbox-test" });
  await loadState("J13", { db, now: new Date(NOW), env: { APP_TWIN: "1" } });
  return {
    db,
    name,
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
  const router = await createAppRouter({ db, twin: true, roots: [ROUTES_INBOX] });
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

/** @param {string} base @param {string} method @param {string} pathname @param {{ person?: string, body?: unknown }} [options] */
export async function call(base, method, pathname, { person, body } = {}) {
  const res = await fetch(`${base}${pathname}`, {
    method,
    headers: {
      ...(person ? { "x-app-test-person": person } : {}),
      ...(body === undefined ? {} : { "content-type": "application/json" })
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, sql: Number(res.headers.get("x-app-sql")) };
}

/** Plain inserts for a case. */
export async function addThread(
  db,
  { id, connectionId, personId, channel = "email", sourceKind = null, owner, status = "open" }
) {
  await db.query(
    "insert into thread (id, connection_id, person_id, channel, source_kind, owner_member_id, status, sample) values ($1,$2,$3,$4,$5,$6,$7,true)",
    [id, connectionId, personId, channel, sourceKind, owner, status]
  );
}
/** @param {import("../../../db/database.mjs").Queryable} db @param {{ id: string, threadId: string, connectionId: string, direction: "in" | "out", at: string, text?: string, mode?: "live" | "dry run" | null }} message */
export async function addMessage(db, { id, threadId, connectionId, direction, at, text = "Sample text", mode = null }) {
  const sendMode = direction === "in" ? null : (mode ?? "dry run");
  const providerMessageId = direction === "in" || sendMode === "live" ? `u-${id}` : null;
  await db.query(
    "insert into message (id, connection_id, thread_id, text, at, sample, direction, send_mode, provider_message_id) values ($1,$2,$3,$4,$5,true,$6,$7,$8)",
    [id, connectionId, threadId, text, at, direction, sendMode, providerMessageId]
  );
}
export async function addPerson(db, id, first, last) {
  await db.query(
    "insert into person (id, first_name, last_name, headline, location, profile_url, languages, experiences, education, notice, fetched_at, sample) values ($1,$2,$3,null,null,null,'[]','[]','[]',null,$4,true)",
    [id, first, last, NOW]
  );
}
