/* The dry-run messaging connector (kind "messaging", name "dry-run"): the default. It connects without a key and sends
   nothing, ever: a network message, an invitation, a paid message and an e-mail each answer state "dry-run" and write a dry-run record
   of what would have been sent. No request leaves this machine; no switch turns real sending on here (a connector for
   an outside service does that behind its own switch). Contract: server/connectors/contracts/messaging.mjs; guide:
   docs/connectors/messaging.md. From the seed's send gate (connectors/messaging/unipile/lib/send-gate.mjs, gateSend):
   its "dry run" branch only, which answers what would be sent and makes no request.

   create({ settings, env, db }) answers the connector:
     label                              "Dry run (nothing is sent)"
     connect.test({ key? })             -> { state: "connected" }  (no key is needed; a key typed is not kept)
     send({ channel, to, text, subject? }) -> { id, state: "dry-run" }  and one dry-run record
     listThreads({ since? })            -> { threads: [] }  (nothing was sent, so no conversation comes back)
     channels({})                       -> the four channels [{ id, label }]
     repliedSince({ channel, to, since }) -> { replied: false }: nothing was sent, so nobody wrote back
     connectedWith({ to })              -> { connected: false }: no invitation was sent, so none was accepted
     records()                          -> copies of this connector's dry-run records, oldest first (the last 500):
                                           { id, state: "dry-run", sent: false, channel, to, text, subject, at, words }
   A send with a channel outside the four, or an empty address or text, throws ConnectorError "invalid". */

import { randomUUID } from "node:crypto";
import { ConnectorError } from "../../../server/connectors/errors.mjs";
import { DRY_RUN_TEXT } from "../../../server/connectors/contracts/messaging.mjs";

/* The four channels, [id, label]. Written as pairs: scripts/check-policies.mjs (service-names) reads each
   `label: "..."` of an index.mjs as the name of an outside service, and these labels are plain words of the screens.
   The ids are the page's (public/app/ui/words.js reads "network" and "email"); a label written as a phrase ("a ...", "an ...")
   is read by the page as no name, so the screens draw their neutral words. */
export const CHANNELS = Object.freeze(
  [
    ["network", "a network message"],
    ["invitation", "an invitation"],
    ["paid", "a paid message"],
    ["email", "an e-mail"]
  ].map(([id, label]) => Object.freeze({ id, label }))
);
/* the channels that carry a subject */
const WITH_SUBJECT = new Set(["paid", "email"]);
const KEEP = 500;

/** @typedef {import("../../../server/connectors/contracts/messaging.mjs").MessagingConnector} MessagingConnector */
/** @param {unknown} v @returns {v is string} */
const filled = v => typeof v === "string" && v.trim() !== "";

export default function create() {
  /** @type {{ id: string, state: "dry-run", sent: false, channel: string, to: string, text: string, subject: string | null,
        at: string, words: string }[]} */
  const kept = [];
  /** @satisfies {MessagingConnector & { records: () => typeof kept }} */
  const connector = {
    label: "Dry run (nothing is sent)",
    sample: true,
    /* nothing is sent, no outside account: nothing for a person to connect (the Connections card says connected) */
    noAccount: true,
    connect: { test: async () => ({ state: "connected" }) },

    /** @param {import("../../../server/connectors/contracts/messaging.mjs").MessagingInput<"send"> & { subject?: string }} input */
    async send(input) {
      /** @type {Partial<typeof input>} */
      const given = input && typeof input === "object" ? input : {};
      const { channel, to, text, subject } = given;
      if (!channel || !CHANNELS.some(c => c.id === channel))
        throw new ConnectorError(
          "invalid",
          `Not sent: the channel must be one of ${CHANNELS.map(c => c.id).join(", ")}`
        );
      if (!filled(to)) throw new ConnectorError("invalid", "Not sent: the address is empty");
      if (!filled(text)) throw new ConnectorError("invalid", "Not sent: the text is empty");
      /** @type {(typeof kept)[number]} */
      const record = {
        id: `dry-run-${randomUUID()}`,
        state: "dry-run",
        sent: false,
        channel,
        to,
        text,
        subject: WITH_SUBJECT.has(channel) && filled(subject) ? subject : null,
        at: new Date().toISOString(),
        words: DRY_RUN_TEXT
      };
      kept.push(record);
      if (kept.length > KEEP) kept.splice(0, kept.length - KEEP);
      return { id: record.id, state: "dry-run" };
    },

    listThreads: async () => ({ threads: [] }),
    repliedSince: async () => ({ replied: false }),
    connectedWith: async () => ({ connected: false }),
    channels: async () => CHANNELS.map(c => ({ ...c })),
    records: () => kept.map(r => ({ ...r }))
  };
  return connector;
}
