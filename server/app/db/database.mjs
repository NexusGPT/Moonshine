/* The Moonshine database: ONE pg pool per process, created lazily on the first statement.

   Boot never waits on the database: with no connection string the server boots and every
   statement fails with `not-configured`; with one, nothing connects until a request needs
   it. An unreachable database fails that request with `unavailable` (HTTP 503) after the
   connect timeout, and the next request tries again.

   Every statement goes through `query` (or a transaction's `query`), which
   - counts it for the current request, and logs it when it failed, was slow or
     MOONSHINE_SQL_LOG=1 (sql-log.mjs),
   - renames columns to wire fields (names.mjs) and converts values (types.mjs),
   - on failure logs the REAL Postgres message and code, then throws a DatabaseError whose
     `code` is a docs/CONTRACT.md error code (`unavailable` or `internal`). */

import pg from "pg";
import { appTypes } from "./types.mjs";
import { rowToWire } from "./names.mjs";
import { noteStatement } from "./sql-log.mjs";

// Sizing: one Node process, requests are short. The pool caps at 10 connections (a Neon
// pooled endpoint takes far more); a connect waits 5 s at most, a statement 10 s.
const POOL_MAX = 10;
const CONNECT_TIMEOUT_MS = 5_000;
const STATEMENT_TIMEOUT_MS = 10_000;
const IDLE_TIMEOUT_MS = 30_000;

// Connection-class failures: the database is not reachable or went away (503, retry later).
// Node socket errors, plus Postgres classes 08 (connection), 57P (operator intervention:
// shutdown, cannot connect now) and 53300 (too many connections).
const UNAVAILABLE_NODE = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ENOTFOUND",
  "EAI_AGAIN",
  "ETIMEDOUT",
  "EHOSTUNREACH",
  "EPIPE"
]);
const isUnavailable = e =>
  UNAVAILABLE_NODE.has(e?.code) ||
  /^08|^57P|^53300$/.test(String(e?.code ?? "")) ||
  /timeout exceeded when trying to connect|Connection terminated/i.test(String(e?.message ?? ""));

export class DatabaseError extends Error {
  /** @param {"not-configured"|"unavailable"|"internal"} code @param {string} message @param {string|null} pgCode */
  constructor(code, message, pgCode = null) {
    super(message);
    this.name = "DatabaseError";
    this.code = code;
    this.pgCode = pgCode;
  }
}

/**
 * @param {{ connectionString?: string, applicationName?: string }} options
 * @returns {{ configured: boolean, query: (text: string, params?: unknown[]) => Promise<{ rows: Record<string, any>[], rowCount: number }>, transaction: <T>(fn: (tx: { query: (text: string, params?: unknown[]) => Promise<{ rows: Record<string, any>[], rowCount: number }> }) => Promise<T>) => Promise<T>, close: () => Promise<void> }}
 */
export function createDatabase({ connectionString, applicationName = "app" } = {}) {
  const configured = Boolean(connectionString);
  let pool = null;

  const getPool = () => {
    if (!configured)
      throw new DatabaseError("not-configured", "the database is not configured (DATABASE_URL is not set)");
    if (!pool) {
      pool = new pg.Pool({
        connectionString,
        max: POOL_MAX,
        connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
        idleTimeoutMillis: IDLE_TIMEOUT_MS,
        statement_timeout: STATEMENT_TIMEOUT_MS,
        application_name: applicationName,
        types: appTypes
      });
      // An idle client that dies (a restart of the database, a dropped TLS link) emits
      // 'error' on the pool; unhandled, that event kills the process.
      pool.on("error", e => console.error(`[db] idle connection lost: ${e.code ?? ""} ${e.message}`));
    }
    return pool;
  };

  const run = async (runner, text, params) => {
    const started = performance.now();
    try {
      const result = await runner.query({ text, values: params });
      noteStatement(text, performance.now() - started);
      return { rows: result.rows.map(rowToWire), rowCount: result.rowCount ?? 0 };
    } catch (e) {
      const code = isUnavailable(e) ? "unavailable" : "internal";
      noteStatement(text, performance.now() - started, `error:${e.code ?? code}`);
      console.error(`[db] ${code}: ${e.code ?? "-"} ${e.message}`);
      throw new DatabaseError(code, e.message, e.code ?? null);
    }
  };

  return {
    configured,
    async query(text, params = []) {
      return run(getPool(), text, params);
    },
    async transaction(fn) {
      let client;
      try {
        client = await getPool().connect();
      } catch (e) {
        if (e instanceof DatabaseError) throw e;
        const code = isUnavailable(e) ? "unavailable" : "internal";
        console.error(`[db] ${code}: ${e.code ?? "-"} ${e.message}`);
        throw new DatabaseError(code, e.message, e.code ?? null);
      }
      const tx = { query: (text, params = []) => run(client, text, params) };
      try {
        await tx.query("BEGIN");
        const value = await fn(tx);
        await tx.query("COMMIT");
        return value;
      } catch (e) {
        try {
          await tx.query("ROLLBACK");
        } catch (rollbackError) {
          console.error(`[db] rollback failed: ${rollbackError.message}`);
        }
        throw e;
      } finally {
        client.release();
      }
    },
    async close() {
      if (pool) await pool.end();
      pool = null;
    }
  };
}
