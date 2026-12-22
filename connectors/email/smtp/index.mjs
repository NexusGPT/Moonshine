/* The "smtp" e-mail connector: sends through a mail server, over TLS (port 465) or STARTTLS (any other port), signed in
   with a user and a password (lib/smtp.mjs, node:net and node:tls only).

   create({ own, key }) answers the connector:
     send({ to, subject, text })  -> { id }   one e-mail of plain text from the settings' from address
     connect.test({ key? })       -> { state: "connected" } when the server signs the user in, or { state: "failed", reason }
   Settings (connector_settings.email.smtp of the settings file, never a secret):
     host      the mail server's name
     port      465 for TLS at once; 587 (or another) for STARTTLS
     from      the address the e-mails come from
     user      the user of the sign-in (unset: the from address)
     security  "tls" or "starttls" (unset: tls on port 465, starttls on any other)
   The password is the connector's key: typed on Connections, else MOONSHINE_KEY_EMAIL_SMTP (server/connectors/registry.mjs).
   Errors: ConnectorError with the words of server/connectors/errors.mjs. No answer, error or log line carries the
   password, an address or the text of an e-mail. Contract: server/connectors/contracts/email.mjs. */

import contract from "../../../server/connectors/contracts/email.mjs";
import { ConnectorError } from "../../../server/connectors/errors.mjs";
import { sendMail, session } from "./lib/smtp.mjs";

/** @import { Given, Own } from "../../../server/connectors/contracts/_shapes.mjs" */
/** @typedef {{ host: string, port: number, from: string, user: string, security: string, password: string }} Connection */

const NO_PASSWORD = "no password: type the mail server's password on Connections";
const SECURITY = ["tls", "starttls"];

/** The connection of the settings, or { reason } in words. */
/** @param {Own} [own] @param {string | null} [password] @returns {{ reason: string } | Connection} */
export function connectionOf(own = {}, password = null) {
  const host = typeof own.host === "string" ? own.host.trim() : "";
  const port = Number(own.port);
  const from = typeof own.from === "string" ? own.from.trim() : "";
  if (!host) return { reason: "no mail server: set connector_settings.email.smtp.host in the settings file" };
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    return { reason: "no port: set connector_settings.email.smtp.port in the settings file (465 or 587)" };
  if (!contract.functions.send.input.shape.to.safeParse(from).success)
    return { reason: "no from address: set connector_settings.email.smtp.from in the settings file" };
  const security = own.security === undefined ? (port === 465 ? "tls" : "starttls") : String(own.security);
  if (!SECURITY.includes(security)) return { reason: "security is tls or starttls" };
  if (!password) return { reason: NO_PASSWORD };
  const user = typeof own.user === "string" && own.user.trim() ? own.user.trim() : from;
  return { host, port, from, user, security, password };
}

/** ca: certificates to trust instead of the system's (the tests' stand-in only; the registry never passes it). */
/** @param {Given & { ca?: string | Buffer | null }} [given] */
export default function create({ own = {}, key = null, ca = null } = {}) {
  const conn = (/** @type {unknown} */ typed) => connectionOf(own, (typeof typed === "string" && typed.trim()) || key);
  return {
    label: "E-mail through a mail server",
    connect: {
      async test(/** @type {{ key?: string }} */ { key: typed } = {}) {
        const c = conn(typed);
        if ("reason" in c) return { state: "failed", reason: c.reason };
        try {
          await session({ ...c, ca }, async () => {});
          return { state: "connected" };
        } catch (e) {
          return {
            state: "failed",
            reason: e instanceof ConnectorError ? e.message : "the mail server could not be reached"
          };
        }
      }
    },
    async send(/** @type {unknown} */ input) {
      const p = contract.functions.send.input.safeParse(input);
      if (!p.success)
        throw new ConnectorError(
          "invalid",
          `send(): ${p.error.issues[0].path.join(".") || "input"} does not have the contract's shape`
        );
      const c = conn(null);
      if ("reason" in c) throw new ConnectorError("not-connected", c.reason);
      const id = await sendMail({ ...c, ca }, { from: c.from, ...p.data });
      return { id };
    }
  };
}
