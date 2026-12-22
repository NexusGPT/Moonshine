/* The secret that signs the sessions of the local sign-in.
   - BETTER_AUTH_SECRET in the environment (the variable the library Better Auth reads), when it is set: at least
     32 characters, else the sign-in refuses to start and says why.
   - Else the secret this server made on its first start: a row of the app's key-value table app_state, key
     SECRET_KEY. A key starting with "@server/" is a server row: the state route refuses it to every screen (the same
     home as the connector keys, server/app/adapters/providers/store.mjs). It is made once, with the library's own
     random generator; two servers starting at once keep the first one written.
   The secret is never written to the settings file, the repository, a log or an answer. */

import { generateRandomString } from "better-auth/crypto";

export const SECRET_VAR = "BETTER_AUTH_SECRET";
export const SECRET_KEY = "@server/sign-in-secret";
export const MIN_LENGTH = 32;
const MADE_LENGTH = 64;

/** { secret, source: "environment" | "database" } or { reason } (never the secret in a reason). */
/** @returns {Promise<{ reason: string } | { secret: string, source: string }>} */
/** @param {{ env: import("../../../../server/connectors/contracts/_shapes.mjs").Env, pool: import("../../../../server/connectors/contracts/_shapes.mjs").Db }} given
    @returns {Promise<{ reason: string } | { secret: string, source: string }>} */
export async function sessionSecret({ env, pool }) {
  const typed = typeof env[SECRET_VAR] === "string" ? env[SECRET_VAR].trim() : "";
  if (typed) {
    if (typed.length < MIN_LENGTH)
      return {
        reason: `${SECRET_VAR} is shorter than ${MIN_LENGTH} characters: set a longer one, or unset it and the app makes one`
      };
    return { secret: typed, source: "environment" };
  }
  await pool.query(
    "insert into app_state (key, value, updated_by) values ($1, $2, 'sign-in/local') on conflict (key) do nothing",
    [SECRET_KEY, { secret: generateRandomString(MADE_LENGTH), at: new Date().toISOString() }]
  );
  const r = await pool.query("select value from app_state where key = $1", [SECRET_KEY]);
  const value = r.rows[0]?.value;
  const kept = typeof value === "object" && value !== null && "secret" in value ? value.secret : undefined;
  if (typeof kept !== "string" || kept.length < MIN_LENGTH)
    return {
      reason: `the kept sign-in secret (app_state ${SECRET_KEY}) is not usable: delete that row and start again`
    };
  return { secret: kept, source: "database" };
}
