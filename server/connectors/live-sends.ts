/* Real sending: messages leave the app only while it is on. The server's setting APP_LIVE_SENDS decides when it holds a value:
   exactly "on" is on, any other is off, and no screen changes it. Without one, what an administrator chose on Connections
   decides, kept in app_state LIVE_KEY; nobody chose: off. Read at each send, so a change counts from the next one on. */

import type { Queryable, Rows } from "../app/db/database.ts";

export const LIVE_VAR = "APP_LIVE_SENDS";
export const LIVE_KEY = "@server/live-sends";
export type LiveSends = { on: boolean; by: "server" | "screen" };

export async function liveSends({
  env = process.env,
  db
}: {
  env?: NodeJS.Dict<string>;
  db?: Queryable | null;
}): Promise<LiveSends> {
  if (env[LIVE_VAR]) return { on: env[LIVE_VAR] === "on", by: "server" };
  if (!db) return { on: false, by: "screen" };
  const { rows }: Rows<{ value: { on?: unknown } | null }> = await db.query(
    "select value from app_state where key = $1",
    [LIVE_KEY]
  );
  return { on: rows[0]?.value?.on === true, by: "screen" };
}

export const keepLiveSends = (db: Queryable, on: boolean, by: string) =>
  db.query(
    `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, $3)
     on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by`,
    [LIVE_KEY, JSON.stringify({ on }), by]
  );
