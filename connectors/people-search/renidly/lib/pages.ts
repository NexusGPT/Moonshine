/* Where a search goes on: the provider's cursor or the reading state before a page, by search and page. Kept in the app's
   database, so a page asked after a restart is still known; without a database (the tests of the kind), in this process. */

import { createHash } from "node:crypto";
import type { Given } from "../../../../server/connectors/contracts/_shapes.ts";

/* "@server/": the state route never answers, reads or writes these rows (server/app/routes/v3/state.ts) */
const ROW = "@server/renidly-page.";
/** The searches kept in this process; the oldest goes first. */
const MEMO_MAX = 200;
/** The days a page nobody asks again is kept. */
const DAYS = 30;

export function pageStore<T extends object>(db: Given["db"]) {
  const memory: Map<string, T> = new Map();
  const rowOf = (at: string) => ROW + createHash("sha256").update(at).digest("hex");
  return {
    async get(at: string): Promise<T | null> {
      if (!db) return structuredClone(memory.get(at) ?? null);
      const { rows }: { rows: { value: T }[] } = await db.query("select value from app_state where key = $1", [
        rowOf(at)
      ]);
      return rows[0]?.value ?? null;
    },
    async set(at: string, value: T) {
      if (db) {
        await db.query(
          `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, 'renidly')
           on conflict (key) do update set value = excluded.value, updated_at = now()`,
          [rowOf(at), JSON.stringify(value)]
        );
        await db.query(
          `delete from app_state where left(key, length($1)) = $1 and updated_at < now() - interval '${DAYS} days'`,
          [ROW]
        );
        return;
      }
      memory.delete(at);
      memory.set(at, structuredClone(value));
      const [oldest] = memory.keys();
      if (memory.size > MEMO_MAX && oldest !== undefined) memory.delete(oldest);
    }
  };
}
