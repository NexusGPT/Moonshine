/* One e-mail, or only a sign-in (the Connect test), through nodemailer.

   security "tls" opens TLS at once (port 465); "starttls" opens plain and goes on only over TLS (a server that does not
   offer it is refused). The server's certificate is always checked (ca: the certificates to trust instead of the system's;
   tests only). Nothing is logged; an error says which step failed and the server's code, never an address or a text:
   nodemailer's own messages quote the server's reply, so they are never passed on. */

import { createTransport } from "nodemailer";
import { isRecord } from "../../../_lib/outside.ts";
import { ConnectorError, codeOf } from "../../../../server/connectors/errors.ts";

/** The connection to a mail server. */
export type Conn = {
  host: string;
  port: number;
  security: string;
  user: string;
  password: string;
  ca?: string | Buffer | null;
  timeoutMs?: number;
};

const TIMEOUT_MS = 20_000;

/* the step a refused command belongs to, in words */
const step = (command: unknown) => {
  const c = String(command);
  if (c.startsWith("AUTH")) return "the user and the password";
  return c === "MAIL FROM"
    ? "the sender"
    : c === "RCPT TO"
      ? "the recipient"
      : c === "DATA"
        ? "the e-mail"
        : "the connection";
};

function plainError(e: unknown) {
  const { command, responseCode, originalCode } = isRecord(e) ? e : {};
  const code = String(originalCode ?? codeOf(e) ?? "error");
  if (command === "STARTTLS" && responseCode)
    return new ConnectorError(
      "refused",
      "the mail server does not offer STARTTLS: the app sends no e-mail without TLS"
    );
  if (typeof responseCode === "number")
    return new ConnectorError(
      responseCode >= 500 ? "refused" : "unavailable",
      `the mail server refused ${step(command)} (${responseCode})`
    );
  if (/CERT|SELF_SIGNED|ALTNAME|ERR_TLS|SSL/i.test(code))
    return new ConnectorError("refused", `the mail server's certificate is not trusted (${code})`);
  if (code === "ETIMEDOUT") return new ConnectorError("unavailable", "the mail server did not answer in time");
  if (/^(ECONNREFUSED|ENOTFOUND|EAI_AGAIN|ECONNRESET|EHOSTUNREACH|EDNS)$/.test(code))
    return new ConnectorError("unavailable", `the mail server did not answer (${code})`);
  return new ConnectorError("unavailable", `the mail server's connection failed (${code})`);
}

const transport = ({ host, port, security, user, password, ca, timeoutMs = TIMEOUT_MS }: Conn) =>
  createTransport({
    host,
    port,
    secure: security === "tls",
    requireTLS: security !== "tls",
    auth: { user, pass: password },
    tls: { minVersion: "TLSv1.2", ...(ca ? { ca } : {}) },
    /* the name the app greets with: without it nodemailer says this computer's own name */
    name: "moonshine.invalid",
    /* each step's longest wait, not the whole session's */
    connectionTimeout: timeoutMs,
    greetingTimeout: timeoutMs,
    socketTimeout: timeoutMs,
    disableFileAccess: true,
    disableUrlAccess: true
  });

/** Sign in and leave: the Connect test. */
export async function signIn(conn: Conn) {
  try {
    await transport(conn).verify();
  } catch (e) {
    throw plainError(e);
  }
}

/** Send one e-mail of plain text; answers its Message-ID (without the angle brackets). */
export async function sendMail(
  conn: Conn,
  { from, to, subject, text }: { from: string; to: string; subject: string; text: string }
) {
  try {
    const sent = await transport(conn).sendMail({
      from: { name: "", address: from },
      to: { name: "", address: to },
      subject,
      text,
      xMailer: false
    });
    return sent.messageId.replace(/^<|>$/g, "");
  } catch (e) {
    throw plainError(e);
  }
}
