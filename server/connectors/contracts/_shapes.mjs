/* Shapes shared by the connector contracts. Every record shape is strict: a field the contract does not name
   is a wrong shape, so no connector can pass a person's protected part (server/connectors/protected.mjs). */

import { z } from "zod";

export const id = z.string().min(1).max(200);
export const text = z.string();
export const maybeText = z.string().nullable();
export const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "a day as YYYY-MM-DD");
export const isoTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/, "a time as YYYY-MM-DDThh:mm");
export const cursor = z.string().min(1).nullable();
export const page = item => z.object({ items: z.array(item), next: cursor }).strict();

/* Every connector answers its Connect window's Test through connect.test({ key? }). */
export const connectTestInput = z.object({ key: z.string().optional() }).strict();
export const connectTestOutput = z.union([
  z.object({ state: z.literal("connected") }).strict(),
  z.object({ state: z.literal("failed"), reason: z.string().min(1) }).strict()
]);

export const position = z
  .object({ title: z.string(), company: maybeText, from: isoDay.nullable(), to: isoDay.nullable() })
  .strict();
export const language = z.object({ name: z.string(), level: maybeText }).strict();
