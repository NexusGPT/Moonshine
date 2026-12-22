/* The database part of GET /api/health: exactly ONE statement, the database's own
   clock. Never a second statement here: the route's `x-app-sql` header must read 1. */

import { DatabaseError, faultOf } from "./database.ts";

export async function readDatabaseHealth(
  db: Pick<import("./database.ts").Database, "configured" | "query">
): Promise<
  | { state: "not configured" }
  | { state: "up"; now: string; queryMs: number }
  | { state: "down"; code: string; error: string }
> {
  if (!db.configured) return { state: "not configured" };
  const started = performance.now();
  try {
    const { rows }: import("./database.ts").Rows<{ now: string }> = await db.query("select now() as now");
    return { state: "up", now: rows[0].now, queryMs: Math.round((performance.now() - started) * 10) / 10 };
  } catch (e) {
    const code = e instanceof DatabaseError ? e.code : "internal";
    return { state: "down", code, error: String(faultOf(e).message ?? e) };
  }
}
