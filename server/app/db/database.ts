/* The Moonshine database: ONE pg pool per process, created lazily on the first statement.

   Boot never waits on the database: with no connection string the server boots and every
   statement fails with `not-configured`; with one, nothing connects until a request needs
   it. An unreachable database fails that request with `unavailable` (HTTP 503) after the
   connect timeout, and the next request tries again.

   Every statement goes through `query` (or a transaction's `query`), which
   - counts it for the current request, and logs it when it failed, was slow or
     MOONSHINE_SQL_LOG=1 (sql-log.ts),
   - renames columns to wire fields (names.ts) and converts values (types.ts),
   - on failure logs the REAL Postgres message and code, then throws a DatabaseError whose
     `code` is a docs/CONTRACT.md error code (`unavailable` or `internal`). */

import pg from "pg";
import { appTypes } from "./types.ts";
import { rowToWire } from "./names.ts";
import { noteStatement } from "./sql-log.ts";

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
/** The fields a caught value may carry (a Node or Postgres error, a DatabaseError, or anything thrown). */
export const faultOf = (
  e: unknown
): { name?: string; message?: string; stack?: string; code?: string; pgCode?: string | null; cause?: unknown } =>
  typeof e === "object" && e !== null ? e : {};
const isUnavailable = (e: ReturnType<typeof faultOf>) =>
  UNAVAILABLE_NODE.has(e.code ?? "") ||
  /^08|^57P|^53300$/.test(String(e.code ?? "")) ||
  /timeout exceeded when trying to connect|Connection terminated/i.test(String(e.message ?? ""));

export class DatabaseError extends Error {
  code: "not-configured" | "unavailable" | "internal";
  pgCode: string | null;
  constructor(code: "not-configured" | "unavailable" | "internal", message: string, pgCode: string | null = null) {
    super(message);
    this.name = "DatabaseError";
    this.code = code;
    this.pgCode = pgCode;
  }
}

/** The part of the driver's client and pool used here: the "pg" package ships no types of its own. Its rows keep the
   column names of the table. */
export type PgQuery = <R = Record<string, unknown>>(
  query: string | { text: string; values?: unknown[] },
  values?: unknown[]
) => Promise<{ rows: R[]; rowCount: number | null }>;
export type PgClient = { query: PgQuery; connect: () => Promise<unknown>; end: () => Promise<void> };
export type PgPoolClient = { query: PgQuery; release: () => void };
export type PgPool = {
  query: PgQuery;
  connect: () => Promise<PgPoolClient>;
  end: () => Promise<void>;
  on: (event: "error", listener: (e: Error & { code?: string }) => void) => void;
};
/** The answer of one statement: its rows, renamed to wire fields, and how many lines it wrote or read. */
export type Rows<R = Record<string, unknown>> = { rows: R[]; rowCount: number };
/** What runs a statement: the database, or a transaction of it. The reader declares the row its statement answers:
   `Rows<PersonRow>` as the type of the variable that takes the answer. With no declared row, every column is unknown. */
export type Queryable = { query: <R = Record<string, unknown>>(text: string, params?: unknown[]) => Promise<Rows<R>> };
export type Database = Queryable & {
  configured: boolean;
  transaction: <T>(fn: (tx: Queryable) => Promise<T>) => Promise<T>;
  close: () => Promise<void>;
};

export function createDatabase({
  connectionString,
  applicationName = "app"
}: {
  connectionString?: string;
  applicationName?: string;
} = {}): Database {
  const configured = Boolean(connectionString);
  let pool: PgPool | null = null;

  const getPool = () => {
    if (!configured)
      throw new DatabaseError("not-configured", "the database is not configured (DATABASE_URL is not set)");
    if (!pool) {
      const made: PgPool = new pg.Pool({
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
      made.on("error", e => console.error(`[db] idle connection lost: ${e.code ?? ""} ${e.message}`));
      pool = made;
    }
    return pool;
  };

  /* The one place where the declared row of a statement is taken at its word: Postgres types no answer. */
  function run<R>(runner: PgPool | PgPoolClient, text: string, params: unknown[]): Promise<Rows<R>>;
  async function run(runner: PgPool | PgPoolClient, text: string, params: unknown[]): Promise<Rows> {
    const started = performance.now();
    try {
      const result = await runner.query({ text, values: params });
      noteStatement(text, performance.now() - started);
      return { rows: result.rows.map(rowToWire), rowCount: result.rowCount ?? 0 };
    } catch (thrown) {
      const e = faultOf(thrown);
      const code = isUnavailable(e) ? "unavailable" : "internal";
      noteStatement(text, performance.now() - started, `error:${e.code ?? code}`);
      console.error(`[db] ${code}: ${e.code ?? "-"} ${e.message}`);
      throw new DatabaseError(code, String(e.message), e.code ?? null);
    }
  }

  return {
    configured,
    async query(text, params = []) {
      return run(getPool(), text, params);
    },
    async transaction(fn) {
      let client: PgPoolClient;
      try {
        client = await getPool().connect();
      } catch (thrown) {
        if (thrown instanceof DatabaseError) throw thrown;
        const e = faultOf(thrown);
        const code = isUnavailable(e) ? "unavailable" : "internal";
        console.error(`[db] ${code}: ${e.code ?? "-"} ${e.message}`);
        throw new DatabaseError(code, String(e.message), e.code ?? null);
      }
      const tx: Queryable = { query: (text, params = []) => run(client, text, params) };
      try {
        await tx.query("BEGIN");
        const value = await fn(tx);
        await tx.query("COMMIT");
        return value;
      } catch (e) {
        try {
          await tx.query("ROLLBACK");
        } catch (rollbackError) {
          console.error(`[db] rollback failed: ${faultOf(rollbackError).message}`);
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
