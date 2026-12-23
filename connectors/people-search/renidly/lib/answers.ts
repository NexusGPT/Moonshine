/* What the provider answers, as far as both ways in read it: lib/client.ts (the app's own routes) and lib/connector/call.ts
   (connectors/_lib/outside.ts: a missing field is undefined, never a refusal). */

import { z } from "zod";
import { maybe, raw, str } from "../../../_lib/outside.ts";

export const Answer = z
  .object({
    success: raw,
    message: raw,
    errors: raw,
    data: raw,
    pagination: maybe(z.object({ next_cursor: str, has_more: raw }))
  })
  .catch({});
export type AnswerRead = z.infer<typeof Answer>;

/** The page after this one: its cursor, and whether there is more to read. */
export const nextOf = (pagination: AnswerRead["pagination"] | null, rows: number) => {
  const next = pagination?.next_cursor || null;
  return { next, more: pagination?.has_more === true && !!next && rows > 0 };
};
