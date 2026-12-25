// Moonshine contracts: the sign-in part of the app's first read (server/app/routes/settings/signin.ts).
import { z } from "zod";
import { screenReadSchema } from "../envelopes.ts";

/**
 * Who is calling, as the sign-in and first sign-in screens branch on it. `member` and `no access` are the
 * contract's words (TwinSignInResponse.access); `first sign-in` is the identity part's word;
 * `signed out` is this file's word for a request with no identity (the Sign in page itself).
 */
export const ACCESS_STATES = ["signed out", "no access", "first sign-in", "member"] as const;
export const accessStateSchema = z.enum(ACCESS_STATES);

export const signinPayloadSchema = z
  .object({
    access: accessStateSchema,
    /** The Moonshine name when Moonshine knows the person; else null. */
    name: z.string().nullable(),
    /** The address the Nexus sign-in gave ("signed in to Nexus as ..." on the no-access page); null when none. */
    email: z.string().nullable(),
    /** Where the app goes after the sign-in: the first sign-in while a step is open, else Home; null = stay. */
    next: z.enum(["onboarding", "home"]).nullable(),
    openSteps: z.number().int().min(0).max(3)
  })
  .strict();
export const signinReadSchema = screenReadSchema(signinPayloadSchema);
