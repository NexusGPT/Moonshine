/* The "smtp" e-mail connector: sends through a mail server, over TLS (port 465) or STARTTLS (any other port), signed in
   with a user and a password (lib/smtp.ts, node:net and node:tls only).

   create({ own, key }) answers the connector:
     send({ to, subject, text })  -> { id }   one e-mail of plain text from the settings' from address
     connect.test({ key? })       -> { state: "connected", account: the sender } when the server signs the user in, or
                                     { state: "failed", reason }
     connect["send-test"]({ key? }) -> { to: the sender }   one e-mail from the sender's address to itself
   Everything is typed in its Connect window and kept sealed as one key: the server, the port, the user, the password and the
   sender (_lib/packed-key.ts). A password alone (typed before the window asked for the rest, or set as
   MOONSHINE_KEY_EMAIL_SMTP) goes with the settings file's own values (connector_settings.email.smtp, never a secret):
     host      the mail server's name
     port      465 for TLS at once; 587 (or another) for STARTTLS
     from      the address the e-mails come from
     user      the user of the sign-in (unset: the from address)
     security  "tls" or "starttls" (unset: tls on port 465, starttls on any other)
   What is typed on Connections wins over MOONSHINE_KEY_EMAIL_SMTP (server/connectors/registry.ts).
   Errors: ConnectorError with the words of server/connectors/errors.ts. No answer, error or log line carries the
   password, a recipient or the text of an e-mail; a test that passes answers the sender's address, which Connections shows. Contract: server/connectors/contracts/email.ts. */

import contract from "../../../server/connectors/contracts/email.ts";
import { ConnectorError } from "../../../server/connectors/errors.ts";
import { unpack } from "../../_lib/packed-key.ts";
import { sendMail, session } from "./lib/smtp.ts";

import type { Given, Own } from "../../../server/connectors/contracts/_shapes.ts";
export type Connection = { host: string; port: number; from: string; user: string; security: string; password: string };

const NO_PASSWORD = "no password: type it on Connections";
const SECURITY = ["tls", "starttls"];

/** The connection of what was typed on Connections, else of the settings file with a password alone; or { reason } in words. */
function connectionOf(settings: Own, key: string | null): { reason: string } | Connection {
  const typed = unpack(key, 5);
  const own: Own = typed ? { host: typed[0], port: typed[1], user: typed[2], from: typed[4] } : settings;
  const password = typed ? typed[3] : key;
  const or = (name: string) =>
    typed ? "" : `: type it on Connections, or set connector_settings.email.smtp.${name} in the settings file`;
  const host = typeof own.host === "string" ? own.host.trim() : "";
  const port = Number(own.port);
  const from = typeof own.from === "string" ? own.from.trim() : "";
  if (!host) return { reason: `no mail server${or("host")}` };
  if (/[\s/@]/.test(host)) return { reason: "the mail server is only a name, such as smtp.example.com" };
  if (!Number.isInteger(port) || port < 1 || port > 65535) return { reason: `the port is a number${or("port")}` };
  if (!contract.functions.send.input.shape.to.safeParse(from).success)
    return { reason: `the sender is not an email address${or("from")}` };
  const security = own.security === undefined ? (port === 465 ? "tls" : "starttls") : String(own.security);
  if (!SECURITY.includes(security)) return { reason: "security is tls or starttls" };
  if (!password) return { reason: NO_PASSWORD };
  const user = typeof own.user === "string" && own.user.trim() ? own.user.trim() : from;
  return { host, port, from, user, security, password };
}

/** ca: certificates to trust instead of the system's (the tests' stand-in only; the registry never passes it). */
export default function create({ own = {}, key = null, ca = null }: Given & { ca?: string | Buffer | null } = {}) {
  const conn = (typed: unknown) => connectionOf(own || {}, (typeof typed === "string" && typed.trim()) || key);
  return {
    label: "Your mail server",
    connect: {
      async test({ key: typed }: { key?: string } = {}) {
        const c = conn(typed);
        if ("reason" in c) return { state: "failed", reason: c.reason };
        try {
          await session({ ...c, ca }, async () => {});
          return { state: "connected", account: c.from };
        } catch (e) {
          return {
            state: "failed",
            reason: e instanceof ConnectorError ? e.message : "the mail server could not be reached"
          };
        }
      },
      /** One e-mail from the sender's address to itself, so the person sees it arrive. */
      async "send-test"({ key: typed }: { key?: string } = {}) {
        const c = conn(typed);
        if ("reason" in c) throw new ConnectorError("not-connected", c.reason);
        const text = "Your email is connected. Invitations to your team now leave from this address.";
        await sendMail({ ...c, ca }, { from: c.from, to: c.from, subject: "Your email is connected", text });
        return { to: c.from };
      }
    },
    async send(input: unknown) {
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
