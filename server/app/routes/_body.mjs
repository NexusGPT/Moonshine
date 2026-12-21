/* The request body of a route, parsed by the route's zod schema where it is read (AGENTS.md rule 7). The router
   skips this file (its name starts with "_"). A body outside the schema fails `invalid` with the message the schema
   gives and the field it names (docs/CONTRACT.md "Error shape"), so a schema's own messages are what a caller reads. */

/** The body of the request, as the schema answers it; a body the schema refuses fails `invalid`. */
export async function bodyOf(ctx, schema) {
  const parsed = schema.safeParse(await ctx.readJson());
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0];
  const field = issue.path.length ? String(issue.path[0]) : null;
  return ctx.fail("invalid", issue.message, field);
}

/** A body that is not an object (none, null, a list, a text) read as an empty object, as the routes always have. */
export const objectOf = raw => (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {});
