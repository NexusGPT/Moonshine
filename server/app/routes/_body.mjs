/* The request body of a route, parsed by the route's zod schema where it is read (AGENTS.md rule 7). The router
   skips this file (its name starts with "_"). A body outside the schema fails `invalid` with the message the schema
   gives and the field it names (docs/CONTRACT.md "Error shape"), so a schema's own messages are what a caller reads.
   The field is the issue's path down to its first list index ("need.title", or "levels" for a fault inside a level);
   a key the schema does not take names itself. */

/**
 * The body of the request, as the schema answers it; a body the schema refuses fails `invalid`.
 * @template {import("zod").ZodType} S
 * @param {{ readJson: () => Promise<unknown>, fail: (code: string, message: string, field?: string | null) => never }} ctx
 * @param {S} schema
 * @returns {Promise<import("zod").output<S>>}
 */
export async function bodyOf(ctx, schema) {
  const parsed = schema.safeParse(await ctx.readJson());
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0];
  const at = issue.path.findIndex(p => typeof p === "number");
  const keys = at < 0 ? issue.path : issue.path.slice(0, at);
  const field = issue.code === "unrecognized_keys" ? issue.keys[0] : keys.length ? keys.join(".") : null;
  return ctx.fail("invalid", issue.message, field);
}

/** @param {unknown} raw @returns {raw is Record<string, unknown>} */
const isObject = raw => raw !== null && typeof raw === "object" && !Array.isArray(raw);
/** A body that is not an object (none, null, a list, a text) read as an empty object, as the routes always have.
    @param {unknown} raw @returns {Record<string, unknown>} */
export const objectOf = raw => (isObject(raw) ? raw : {});
