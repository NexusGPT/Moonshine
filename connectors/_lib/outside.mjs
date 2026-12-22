/* Reading what an outside service answers. A field that is missing, or of another type than the service's page says, reads as
   undefined and never refuses the whole answer: a service adds, leaves out and changes fields without asking.
   A record is z.object({ id: str, total: num }).catch({}): something that is not an object reads as a record of nothing.
   A list is maybe(z.array(record)): undefined when the answer holds none. */

import { z } from "zod";

/** @template {z.ZodType} T @param {T} schema */
export const maybe = schema => schema.optional().catch(undefined);
export const str = maybe(z.string());
export const num = maybe(z.number());
export const bool = maybe(z.boolean());
/** An outside record whose fields the caller checks one by one. @param {unknown} v @returns {v is Record<string, unknown>} */
export const isRecord = v => typeof v === "object" && v !== null && !Array.isArray(v);
/** The records of a list, anything else in it left out. @param {unknown} v */
export const records = v => (Array.isArray(v) ? v.filter(isRecord) : []);
/** A value whose type the caller checks itself. */
export const raw = z.unknown().optional();
