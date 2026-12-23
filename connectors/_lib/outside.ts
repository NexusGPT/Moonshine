/* Reading what an outside service answers. A field that is missing, or of another type than the service's page says, reads as
   undefined and never refuses the whole answer: a service adds, leaves out and changes fields without asking.
   A record is z.object({ id: str, total: num }).catch({}): something that is not an object reads as a record of nothing.
   A list is maybe(z.array(record)): undefined when the answer holds none. */

import { z } from "zod";

export const maybe = <T extends z.ZodType>(schema: T) => schema.optional().catch(undefined);
export const str = maybe(z.string());
/** An id, an address or a time that may come as text or as a number: read as text either way, as a template string read it. */
export const text = maybe(z.union([z.string(), z.number().transform(String)]));
/** One raw value read as `text` reads it. */
export const asText = (v: unknown) => text.parse(v);
export const num = maybe(z.number());
export const bool = maybe(z.boolean());
/** An outside record whose fields the caller checks one by one. */
export const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
/** Why a request got no answer: the cause fetch names, else the error itself. */
export const faultWords = (err: unknown) =>
  (isRecord(err) ? ((isRecord(err.cause) ? err.cause.message : null) ?? err.message) : null) ?? err;
/** The records of a list, anything else in it left out. */
export const records = (v: unknown) => (Array.isArray(v) ? v.filter(isRecord) : []);
/** A value whose type the caller checks itself. */
export const raw = z.unknown().optional();
