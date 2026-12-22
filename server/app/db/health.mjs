/* The database part of GET /api/health: exactly ONE statement, the database's own
   clock. Never a second statement here: the route's `x-app-sql` header must read 1. */

import { DatabaseError, faultOf } from "./database.mjs";

/**
 * @param {Pick<import("./database.mjs").Database, "configured" | "query">} db
 * @returns {Promise<{ state: "not configured" } | { state: "up", now: string, queryMs: number } | { state: "down", code: string, error: string }>}
 */
export async function readDatabaseHealth(db) {
  if (!db.configured) return { state: "not configured" };
  const started = performance.now();
  try {
    /** @type {import("./database.mjs").Rows<{ now: string }>} */
    const { rows } = await db.query("select now() as now");
    return { state: "up", now: rows[0].now, queryMs: Math.round((performance.now() - started) * 10) / 10 };
  } catch (e) {
    const code = e instanceof DatabaseError ? e.code : "internal";
    return { state: "down", code, error: String(faultOf(e).message ?? e) };
  }
}
