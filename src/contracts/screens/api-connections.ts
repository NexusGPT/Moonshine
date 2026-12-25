// Moonshine contracts: the payload of the connect-signin read, a member's own account.
// No field here can hold a password, a cookie, a key or a sign-in link: Unipile holds the session.
import { z } from "zod";
import { idSchema, isoTimeSchema, filledTextSchema, PRODUCTS, CONNECTION_STATES } from "../base.ts";
import { screenReadSchema } from "../envelopes.ts";

/** Is Unipile configured on this server: `missing` names each unset environment variable (never a value). */
export const unipileConfigSchema = z.object({ ok: z.boolean(), missing: z.array(filledTextSchema) }).strict();

export const connectSigninPayloadSchema = z
  .object({
    product: z.enum(PRODUCTS),
    /** The page the member signs in on: LinkedIn's or Microsoft's. Moonshine never sees the password. */
    provider: z.enum(["LinkedIn", "Microsoft"]),
    connectionId: idSchema.nullable(),
    state: z.enum(CONNECTION_STATES),
    /** `reconnect` when Unipile already knows this account (sign in again), else `create`. */
    kind: z.enum(["create", "reconnect"]),
    stoppedAt: isoTimeSchema.nullable(),
    stopReason: z.string().nullable(),
    /** Until when the network limits the account, so that nothing goes from it; null when it does not, or it is not known. */
    restsUntil: isoTimeSchema.nullable(),
    unipile: unipileConfigSchema,
    /** A sign-in can start: the messaging service in use signs members in. */
    ready: z.boolean(),
    sample: z.boolean()
  })
  .strict();
export const connectSigninReadSchema = screenReadSchema(connectSigninPayloadSchema);
