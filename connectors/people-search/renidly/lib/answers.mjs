/* What the provider answers, as far as both ways in read it: lib/client.mjs (the app's own routes) and lib/connector/call.mjs
   (connectors/_lib/outside.mjs: a missing field is undefined, never a refusal). */

import { z } from "zod";
import { maybe, raw, str } from "../../../_lib/outside.mjs";

export const Answer = z
  .object({
    success: raw,
    message: raw,
    errors: raw,
    data: raw,
    pagination: maybe(z.object({ next_cursor: str, has_more: raw }))
  })
  .catch({});
/** @typedef {z.infer<typeof Answer>} AnswerRead */

/** The page after this one: its cursor, and whether there is more to read. @param {AnswerRead["pagination"] | null} pagination @param {number} rows */
export const nextOf = (pagination, rows) => {
  const next = pagination?.next_cursor || null;
  return { next, more: pagination?.has_more === true && !!next && rows > 0 };
};
