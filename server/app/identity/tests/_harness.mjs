/* Test harness of the identity part.
   - A scratch schema per test file in the test database, holding copies of the real tables
     member, membership and team (LIKE ... INCLUDING ALL: same columns, checks and unique keys).
     The router's database runs with search_path set to that schema, so the real query runs
     unchanged and no row of the public tables is read or written. Dropped at the end.
   - The real router (server/app/router.mjs) behind a real HTTP server on a free port. */

import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createDatabase } from "../../db/index.mjs";
import { createAppRouter } from "../../router.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROUTES_IDENTITY = path.resolve(HERE, "..", "..", "routes", "identity");
export const FIXTURES = path.join(HERE, "fixtures");

const URL_BASE = process.env.DATABASE_URL;
const TABLES = ["member", "membership", "team"];

/** @param {string} tag */
export async function scratchDatabase(tag) {
  if (!URL_BASE)
    throw new Error("DATABASE_URL is not set: identity tests need postgres://app@127.0.0.1:54329/app_test");
  const schema = `zz_identity_${tag}`;
  const admin = createDatabase({ connectionString: URL_BASE });
  await admin.query(`drop schema if exists ${schema} cascade`);
  await admin.query(`create schema ${schema}`);
  for (const t of TABLES) await admin.query(`create table ${schema}.${t} (like public.${t} including all)`);
  const sep = URL_BASE.includes("?") ? "&" : "?";
  const db = createDatabase({
    connectionString: `${URL_BASE}${sep}options=${encodeURIComponent(`-c search_path=${schema}`)}`
  });
  return {
    db,
    schema,
    /** @param {string} id @param {string} nexusIdentity @param {string} name */
    async member(id, nexusIdentity, name) {
      await db.query(
        "insert into member (id, identity, identity_kind, name, unit, sample) values ($1, $2, 'nexus', $3, null, true)",
        [id, nexusIdentity, name]
      );
    },
    /** @param {string} id @param {string} name @param {string | null} [partnerId] */
    async team(id, name, partnerId = null) {
      await db.query(
        "insert into team (id, name, entity_id, partner_id, sample) values ($1, $2, 'entity-zz', $3, true)",
        [id, name, partnerId]
      );
    },
    /** @param {string} id @param {string} memberId @param {string} teamId @param {string} role @param {string} effectiveFrom */
    async membership(id, memberId, teamId, role, effectiveFrom) {
      await db.query(
        "insert into membership (id, member_id, team_id, role, effective_from, sample) values ($1, $2, $3, $4, $5, true)",
        [id, memberId, teamId, role, effectiveFrom]
      );
    },
    async drop() {
      await db.close();
      await admin.query(`drop schema if exists ${schema} cascade`);
      await admin.close();
    }
  };
}

/** The real router on a real HTTP server.
    @param {{ db: import("../../db/database.mjs").Database, twin?: boolean, roots?: string[] }} options
    @returns {Promise<{ base: string, report: () => unknown, close: () => Promise<void> }>} */
export async function serve({ db, twin, roots }) {
  const router = await createAppRouter({ db, twin, roots });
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
        server.close(() => resolve());
      })
  };
}

/** GET or POST as JSON. @param {string} base @param {string} method @param {string} pathname
    @param {{ headers?: { [name: string]: string }, body?: unknown }} [options] */
export async function call(base, method, pathname, { headers = {}, body } = {}) {
  const res = await fetch(`${base}${pathname}`, {
    method,
    headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, headers: res.headers };
}

/** @param {string} userId @param {string} [via] @param {string} [email] */
export const edge = (userId, via = "session", email = "") => ({
  "x-vibe-auth-via": via,
  "x-vibe-user-id": userId,
  "x-vibe-user-email": email
});

export const today = () => new Date().toISOString().slice(0, 10);
/** @param {number} n */
export const daysFromToday = n => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
