/* The e-mail contract: send() sends one e-mail and answers its id. The kind is off by default (connectors/email/off):
   send() then throws ConnectorError "not-connected" and nothing leaves the app. A connector never answers, keeps or logs
   the address or the text of an e-mail: its answer is the id only, and its errors say what failed, never to whom.
   Guide: docs/connectors/email.md. */

import { z } from "zod";
import { contract, id } from "./_shapes.mjs";

/* One address: a name, an at sign and a domain with a dot; no space, no angle bracket, no line break (a header cannot be cut in two). */
const PART = '[^\\s@<>,;"]+';
export const address = z
  .string()
  .max(254)
  .regex(new RegExp(`^${PART}@${PART}\\.${PART}$`), "an e-mail address");

const spec = contract({
  kind: "email",
  functions: {
    send: {
      required: true,
      input: z
        .object({
          to: address,
          subject: z
            .string()
            .min(1)
            .max(200)
            .regex(/^[^\r\n]*$/, "a subject is one line"),
          text: z.string().min(1).max(20000)
        })
        .strict(),
      output: z.object({ id }).strict(),
      example: {
        to: "ines.vandaal@example.test",
        subject: "Invented subject for a contract test",
        text: "Invented text for a contract test."
      },
      words: "send one e-mail of plain text; answers its id; not-connected when the connector is off or has no password"
    }
  }
});
export default spec;

/** @typedef {import("./_shapes.mjs").ConnectorOf<typeof spec>} EmailConnector */
