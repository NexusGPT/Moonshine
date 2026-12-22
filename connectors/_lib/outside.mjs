/* Reading what an outside service answers. A field that is missing, or of another type than the service's page says, reads as
   undefined and never refuses the whole answer: a service adds, leaves out and changes fields without asking.
   A record is z.object({ id: str, total: num }).catch({}): something that is not an object reads as a record of nothing.
   A list is maybe(z.array(record)): undefined when the answer holds none. */

import { z } from "zod";

/** @template {z.ZodType} T @param {T} schema */
export const maybe = schema => schema.optional().catch(undefined);
export const str = maybe(z.string());
/** An id, an address or a time that may come as text or as a number: read as text either way, as a template string read it. */
export const text = maybe(z.union([z.string(), z.number().transform(String)]));
/** One raw value read as `text` reads it. @param {unknown} v */
export const asText = v => text.parse(v);
export const num = maybe(z.number());
export const bool = maybe(z.boolean());
/** An outside record whose fields the caller checks one by one. @param {unknown} v @returns {v is Record<string, unknown>} */
export const isRecord = v => typeof v === "object" && v !== null && !Array.isArray(v);
/** Why a request got no answer: the cause fetch names, else the error itself. @param {unknown} err */
export const faultWords = err =>
  (isRecord(err) ? ((isRecord(err.cause) ? err.cause.message : null) ?? err.message) : null) ?? err;
/** The records of a list, anything else in it left out. @param {unknown} v */
export const records = v => (Array.isArray(v) ? v.filter(isRecord) : []);
/** A value whose type the caller checks itself. */
export const raw = z.unknown().optional();
