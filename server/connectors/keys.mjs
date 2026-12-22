/* The key precedence rule (docs/CONTRACT.md "Key precedence"): a key typed on the Connections screen wins over the
   environment's copy; the card names the source. A key is never in the settings file (server/settings/schema.mjs).

   keyFor({ typed, env }) -> { key, source }   source: "connections", "environment" or null (no key) */

/** @param {{ typed?: unknown, env?: unknown }} [keys]
    @returns {{ key: string, source: "connections" | "environment" } | { key: null, source: null }} */
export function keyFor({ typed, env } = {}) {
  const t = typeof typed === "string" ? typed.trim() : "";
  if (t) return { key: t, source: "connections" };
  const e = typeof env === "string" ? env.trim() : "";
  if (e) return { key: e, source: "environment" };
  return { key: null, source: null };
}

/** The last 4 characters a screen may show of a key (the Connect kit's key box). @param {unknown} key */
export const last4 = key => (typeof key === "string" && key.length >= 8 ? key.slice(-4) : null);
