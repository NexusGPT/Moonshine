/* A small mail client over node:net and node:tls: one session sends one e-mail, or only signs in (the Connect test).

   session({ host, port, security, user, password, ca, timeoutMs }, work) opens the connection, signs in and runs
   work(cmd) with cmd(line, okCodes) -> the reply; it ends with QUIT. security "tls" opens TLS at once (port 465);
   "starttls" opens plain, asks STARTTLS and goes on only over TLS (a server that does not offer it is refused). The
   server's certificate is always checked (ca: the certificates to trust instead of the system's; tests only).
   No line of the session is logged; an error says which step failed and the server's code, never an address or a text. */

import net from "node:net";
import tls from "node:tls";
import { randomBytes } from "node:crypto";
import { ConnectorError, codeOf } from "../../../../server/connectors/errors.mjs";

/** One reply of the server. @typedef {{ code: number, lines: string[] }} Reply */
/** The connection of a session. @typedef {{ host: string, port: number, security: string, user: string, password: string, ca?: string | Buffer | null, timeoutMs?: number }} Conn */
/** One command of a session: the line sent (null: none), the codes that are fine, the step in words. @typedef {(line: string | null, ok: number[], step: string) => Promise<Reply>} Cmd */

export const TIMEOUT_MS = 20_000;

/* A reply of the server: its code and its lines; a line "250-..." goes on, "250 ..." ends it. */
function replyReader() {
  let buf = "",
    /** @type {string[]} */
    lines = [],
    /** @type {{ ok: (reply: Reply) => void, no: (e: Error) => void } | null} */
    waiting = null,
    /** @type {Error | null} */
    failed = null;
  const take = () => {
    let i;
    while ((i = buf.indexOf("\r\n")) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 2);
      lines.push(line);
      if (!/^\d{3}-/.test(line)) {
        const reply = { code: Number(line.slice(0, 3)) || 0, lines: lines.map(l => l.slice(4)) };
        lines = [];
        if (waiting) {
          const w = waiting;
          waiting = null;
          w.ok(reply);
        } else failed = failed ?? new ConnectorError("unavailable", "the mail server spoke out of turn");
      }
    }
  };
  return {
    feed: (/** @type {Buffer | string} */ chunk) => {
      buf += chunk.toString("utf8");
      if (buf.length > 65536) failed = new ConnectorError("unavailable", "the mail server's reply is too long");
      take();
    },
    fail: (/** @type {Error} */ e) => {
      failed = failed ?? e;
      if (waiting) {
        const w = waiting;
        waiting = null;
        w.no(failed);
      }
    },
    /** @returns {Promise<Reply>} */
    next: () =>
      new Promise((ok, no) => {
        if (failed) return no(failed);
        waiting = { ok, no };
        take();
      })
  };
}

const plainError = (/** @type {unknown} */ e) => {
  if (e instanceof ConnectorError) return e;
  const code = codeOf(e);
  if (
    code === "ECONNREFUSED" ||
    code === "ENOTFOUND" ||
    code === "EAI_AGAIN" ||
    code === "ECONNRESET" ||
    code === "EHOSTUNREACH"
  )
    return new ConnectorError("unavailable", `the mail server did not answer (${code})`);
  if (typeof code === "string" && /CERT|SELF_SIGNED|ALTNAME|TLS|SSL/i.test(code))
    return new ConnectorError("refused", `the mail server's certificate is not trusted (${code})`);
  return new ConnectorError("unavailable", `the mail server's connection failed (${code ?? "error"})`);
};

/* A refused reply in words: the step and the server's code (5xx refused, 4xx unavailable). */
const refusedAt = (/** @type {string} */ step, /** @type {Reply} */ reply) =>
  new ConnectorError(reply.code >= 500 ? "refused" : "unavailable", `the mail server refused ${step} (${reply.code})`);

/** @template T @param {Conn} conn @param {(cmd: Cmd) => Promise<T>} work @returns {Promise<T>} */
export async function session({ host, port, security, user, password, ca, timeoutMs = TIMEOUT_MS }, work) {
  const reader = replyReader();
  const ip = net.isIP(host) !== 0;
  /** @type {tls.ConnectionOptions} */
  const tlsOpts = { host, port, ...(ip ? {} : { servername: host }), ...(ca ? { ca } : {}), minVersion: "TLSv1.2" };
  /** @type {net.Socket | undefined} */
  let sock;
  const listen = (/** @type {net.Socket} */ s) => {
    s.on("data", reader.feed);
    s.on("error", (/** @type {unknown} */ e) => reader.fail(plainError(e)));
    s.on("close", () => reader.fail(new ConnectorError("unavailable", "the mail server closed the connection")));
  };
  const timer = setTimeout(() => {
    reader.fail(new ConnectorError("unavailable", "the mail server did not answer in time"));
    sock?.destroy();
  }, timeoutMs);
  try {
    sock = security === "tls" ? tls.connect(tlsOpts) : net.connect({ host, port });
    listen(sock);
    const send = (/** @type {string} */ line) => sock?.write(line + "\r\n");
    /** @type {Cmd} */
    const cmd = async (line, ok, step) => {
      if (line !== null) send(line);
      const r = await reader.next();
      if (!ok.includes(r.code)) throw refusedAt(step, r);
      return r;
    };
    await cmd(null, [220], "the greeting");
    let caps = await cmd("EHLO moonshine.invalid", [250], "EHLO");
    if (security !== "tls") {
      if (!caps.lines.some((/** @type {string} */ l) => /^STARTTLS\b/i.test(l)))
        throw new ConnectorError(
          "refused",
          "the mail server does not offer STARTTLS: the app sends no e-mail without TLS"
        );
      await cmd("STARTTLS", [220], "STARTTLS");
      sock?.removeAllListeners("data");
      sock?.removeAllListeners("error");
      sock?.removeAllListeners("close");
      const raw = sock;
      /** @type {Promise<tls.TLSSocket>} */
      const upgraded = new Promise((ok, no) => {
        const t = tls.connect({ ...tlsOpts, socket: raw }, () => ok(t));
        t.once("error", (/** @type {unknown} */ e) => no(plainError(e)));
      });
      sock = await upgraded;
      listen(sock);
      caps = await cmd("EHLO moonshine.invalid", [250], "EHLO");
    }
    const auth = (caps.lines.find((/** @type {string} */ l) => /^AUTH\b/i.test(l)) || "").toUpperCase().split(/[\s=]+/);
    if (auth.includes("PLAIN")) {
      await cmd(
        `AUTH PLAIN ${Buffer.from(`\0${user}\0${password}`, "utf8").toString("base64")}`,
        [235],
        "the user and the password"
      );
    } else if (auth.includes("LOGIN")) {
      await cmd("AUTH LOGIN", [334], "AUTH LOGIN");
      await cmd(Buffer.from(user, "utf8").toString("base64"), [334], "the user");
      await cmd(Buffer.from(password, "utf8").toString("base64"), [235], "the user and the password");
    } else
      throw new ConnectorError("refused", "the mail server offers no sign-in the connector knows (PLAIN or LOGIN)");
    const out = await work(cmd);
    send("QUIT");
    return out;
  } catch (e) {
    throw plainError(e);
  } finally {
    clearTimeout(timer);
    sock?.end();
    sock?.destroy();
  }
}

const b64lines = (/** @type {string} */ s) =>
  Buffer.from(s, "utf8")
    .toString("base64")
    .replace(/.{76}(?=.)/g, "$&\r\n");
const header = (/** @type {string} */ s) =>
  /^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s, "utf8").toString("base64")}?=`;

/** The e-mail as the DATA step sends it: plain text in UTF-8, its body in base64 (no line of it can be a lone dot). */
/** @param {{ from: string, to: string, subject: string, text: string, id: string, date?: Date }} given */
export function message({ from, to, subject, text, id, date = new Date() }) {
  return [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${header(subject)}`,
    `Date: ${date.toUTCString().replace("GMT", "+0000")}`,
    `Message-ID: <${id}>`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: base64",
    "",
    b64lines(text.replace(/\r?\n/g, "\r\n"))
  ].join("\r\n");
}

/** Send one e-mail; answers its Message-ID (without the angle brackets). */
/** @param {Conn} conn @param {{ from: string, to: string, subject: string, text: string }} given */
export async function sendMail(conn, { from, to, subject, text }) {
  const id = `${randomBytes(12).toString("hex")}@${from.split("@")[1]}`;
  await session(conn, async cmd => {
    await cmd(`MAIL FROM:<${from}>`, [250], "the sender");
    await cmd(`RCPT TO:<${to}>`, [250, 251], "the recipient");
    await cmd("DATA", [354], "DATA");
    await cmd(`${message({ from, to, subject, text, id })}\r\n.`, [250], "the e-mail");
  });
  return id;
}
