/* The messaging contract: send() and listThreads(); optional channels(), live(), repliedSince() and connectedWith(). A connector sends nothing for real
   unless the person turned real sending on: by default send() answers state "dry-run". Guide: docs/connectors/messaging.md. */

import { z } from "zod";
import { id, isoTime } from "./_shapes.mjs";

/* The dry-run text (docs/CONTRACT.md "Dry-run text"): the one copy of the words a screen shows for a message that
   was not sent because real sending is off. */
export const DRY_RUN_TEXT = "Dry run: nothing was sent. Real sending is off; turn it on in Connections to send.";

export const thread = z.object({
  id,
  with: z.string().min(1),
  channel: z.string().min(1),
  last: z.object({ at: isoTime, from: z.enum(["me", "them"]), text: z.string() }).strict(),
}).strict();

export default {
  kind: "messaging",
  functions: {
    send: {
      required: true,
      input: z.object({ channel: z.string().min(1), to: z.string().min(1), text: z.string().min(1), account: z.string().min(1).optional() }).strict(),
      output: z.object({ id, state: z.enum(["sent", "dry-run"]) }).strict(),
      example: { channel: "email", to: "ines.vandaal@example.test", text: "Invented message for a contract test." },
      words: "send one message; answers dry-run when real sending is off",
    },
    listThreads: {
      required: true,
      input: z.object({ since: isoTime.optional() }).strict(),
      output: z.object({ threads: z.array(thread) }).strict(),
      example: {},
      words: "the conversations, newest first",
    },
    channels: {
      required: false,
      input: z.object({}).strict(),
      output: z.array(z.object({ id: z.string().min(1), label: z.string().min(1) }).strict()),
      example: {},
      words: "optional: the channels this connector sends on (email, a network's messages)",
    },
    live: {
      required: false,
      input: z.object({}).strict(),
      output: z.object({ live: z.boolean() }).strict(),
      example: {},
      words: "optional: whether a send goes for real now (real sending is on); a connector without it sends dry runs only",
    },
    repliedSince: {
      required: false,
      input: z.object({ channel: z.string().min(1), to: z.string().min(1), since: isoTime, account: z.string().min(1).optional() }).strict(),
      output: z.object({ replied: z.boolean() }).strict(),
      example: { channel: "email", to: "ines.vandaal@example.test", since: "2026-12-01T09:00:00.000Z" },
      words: "optional: whether the person `to` wrote back on this channel since a time; not-connected when the connector has no key or no sign-in yet",
    },
    connectedWith: {
      required: false,
      input: z.object({ to: z.string().min(1), account: z.string().min(1).optional() }).strict(),
      output: z.object({ connected: z.boolean(), invited: z.boolean().optional() }).strict(),
      example: { to: "https://www.linkedin.com/in/inv-ines-vandaal" },
      words: "optional: whether the person `to` is a connection of the account on the network now (an invitation accepted), and whether an invitation of the account to them waits (invited); not-connected when the connector has no key or no sign-in yet",
    },
  },
};
