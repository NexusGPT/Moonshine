/* The sign-in contract: start(), signIn(), personOf(). Guide: docs/connectors/sign-in.md. */

import { z } from "zod";
import { contract, id } from "./_shapes.mjs";

export const signedPerson = z.object({ id, email: z.string().email(), name: z.string().min(1) }).strict();

const spec = contract({
  kind: "sign-in",
  functions: {
    start: {
      required: true,
      input: z.object({ returnTo: z.string().startsWith("/") }).strict(),
      output: z.union([
        z.object({ kind: z.literal("form") }).strict(),
        z.object({ kind: z.literal("redirect"), url: z.string().url() }).strict()
      ]),
      example: { returnTo: "/app/ui/index.html" },
      words: "how a person signs in: the app's own form, or a redirect to an outside sign-in page"
    },
    signIn: {
      required: true,
      input: z.object({ email: z.string().email(), password: z.string().min(1) }).strict(),
      output: z.union([
        z.object({ ok: z.literal(true), person: signedPerson, session: z.string().min(16) }).strict(),
        z.object({ ok: z.literal(false), reason: z.string().min(1) }).strict()
      ]),
      example: { email: "ines.vandaal@example.test", password: "invented-password" },
      words: "check an e-mail and a password; answers the person and a session, or ok false with a reason"
    },
    personOf: {
      required: true,
      input: z.object({ session: z.string() }).strict(),
      output: signedPerson.nullable(),
      example: { session: "no-such-session-0000" },
      words: "the person of a session, or null"
    }
  }
});
export default spec;

/** @typedef {z.infer<typeof signedPerson>} SignedPerson */

/** @typedef {import("./_shapes.mjs").ConnectorOf<typeof spec>} SignInConnector */
