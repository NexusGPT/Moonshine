/* The key precedence rule (docs/CONTRACT.md "Key precedence"): a key typed on the Connections screen wins over the
   environment's copy; the card names the source. A key is never in the settings file (server/settings/schema.ts).

   keyFor({ typed, env }) -> { key, source }   source: "connections", "environment" or null (no key) */

export function keyFor({
  typed,
  env
}: {
  typed?: unknown;
  env?: unknown;
} = {}): { key: string; source: "connections" | "environment" } | { key: null; source: null } {
  const t = typeof typed === "string" ? typed.trim() : "";
  if (t) return { key: t, source: "connections" };
  const e = typeof env === "string" ? env.trim() : "";
  if (e) return { key: e, source: "environment" };
  return { key: null, source: null };
}

/** What a screen shows of several values kept together (connectors/_lib/packed-key.ts): that they are there, and no more. */
export const PACKED = "····";
/** The last 4 characters a screen may show of a key (the Connect kit's key box). */
export const last4 = (key: unknown) => {
  if (typeof key !== "string") return null;
  if (key.includes("|")) return PACKED;
  return key.length >= 8 ? key.slice(-4) : null;
};
