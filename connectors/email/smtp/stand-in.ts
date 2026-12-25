/* Tests only: a small stand-in mail server on 127.0.0.1, for the smtp connector's tests and the page check.
   It speaks TLS at once (security "tls") or plain with STARTTLS ("starttls"), signs in one user with one password
   (AUTH PLAIN and LOGIN), and keeps each e-mail it receives in memory: { from, to, data }. Its certificate is made by
   openssl for 127.0.0.1 in a new temporary folder, valid one day; the test trusts it through the connector's ca.

   startStandIn({ security, user, password, refuse }) -> { port, ca, caFile, received, logins, greetings, stop() }
     refuse: "auth" (every sign-in fails, 535), "rcpt" (every recipient refused, 550),
     "starttls" (STARTTLS is not offered and is refused, 502), "silent" (no word after STARTTLS is accepted) or null. */

import net from "node:net";
import tls from "node:tls";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

function certificate() {
  const dir = mkdtempSync(path.join(tmpdir(), "ms-mail-stand-in-"));
  const keyFile = path.join(dir, "k.pem"),
    certFile = path.join(dir, "c.pem");
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "ec",
      "-pkeyopt",
      "ec_paramgen_curve:prime256v1",
      "-nodes",
      "-keyout",
      keyFile,
      "-out",
      certFile,
      "-days",
      "1",
      "-subj",
      "/CN=127.0.0.1",
      "-addext",
      "subjectAltName=IP:127.0.0.1"
    ],
    { stdio: "ignore" }
  );
  return { dir, key: readFileSync(keyFile), cert: readFileSync(certFile), certFile };
}

export type Received = { from?: string; to?: string; data: string };
export async function startStandIn({
  security = "starttls",
  user = "mail.user@example.test",
  password = "invented-password",
  refuse = null
}: {
  security?: string;
  user?: string;
  password?: string;
  refuse?: "auth" | "rcpt" | "starttls" | "silent" | null;
} = {}) {
  const { dir, key, cert, certFile } = certificate();
  const ctx = tls.createSecureContext({ key, cert });
  const received: Received[] = [],
    logins: boolean[] = [],
    greetings: string[] = [],
    sockets = new Set<import("node:net").Socket>();

  const talk = (sock: net.Socket, secure: boolean) => {
    let buf = "",
      mail: { from: string; to?: string } | null = null,
      inData = false,
      data: string[] = [],
      wantLogin: "user" | { user: string } | null = null;
    const say = (line: string) => sock.write(line + "\r\n");
    const caps = () => [
      "250-stand-in.invalid",
      ...(secure ? ["250-AUTH PLAIN LOGIN"] : refuse === "starttls" ? [] : ["250-STARTTLS"]),
      "250 8BITMIME"
    ];
    const signIn = (u: string, p: string) => {
      const ok = refuse !== "auth" && u === user && p === password;
      logins.push(ok);
      say(ok ? "235 2.7.0 signed in" : "535 5.7.8 sign-in refused");
    };
    const line = (l: string) => {
      if (inData) {
        if (l === ".") {
          inData = false;
          received.push({ ...mail, data: data.join("\r\n") });
          mail = null;
          data = [];
          return say("250 2.0.0 kept");
        }
        return data.push(l.startsWith("..") ? l.slice(1) : l);
      }
      if (wantLogin) {
        const v = Buffer.from(l, "base64").toString("utf8");
        if (wantLogin === "user") {
          wantLogin = { user: v };
          return say("334 UGFzc3dvcmQ6");
        }
        const u = wantLogin.user;
        wantLogin = null;
        return signIn(u, v);
      }
      const [verb, ...rest] = l.split(" ");
      const arg = rest.join(" ");
      switch (verb.toUpperCase()) {
        case "EHLO":
          greetings.push(arg);
          return caps().forEach(say);
        case "STARTTLS":
          if (secure) return say("503 already secure");
          if (refuse === "starttls") return say("502 5.5.1 not here");
          say("220 2.0.0 go ahead");
          sock.removeAllListeners("data");
          return refuse === "silent" ? undefined : upgrade(sock);
        case "AUTH": {
          if (!secure) return say("530 5.7.0 TLS first");
          const [how, first] = arg.split(" ");
          if (how.toUpperCase() === "PLAIN") {
            const [, u, p] = Buffer.from(first || "", "base64")
              .toString("utf8")
              .split("\0");
            return signIn(u, p);
          }
          if (how.toUpperCase() === "LOGIN") {
            wantLogin = "user";
            return say("334 VXNlcm5hbWU6");
          }
          return say("504 unknown");
        }
        case "MAIL":
          mail = { from: arg.replace(/^FROM:<|>$/gi, "") };
          return say("250 2.1.0 ok");
        case "RCPT":
          if (refuse === "rcpt") return say("550 5.1.1 no such recipient");
          if (!mail) throw new TypeError("RCPT came before MAIL");
          mail.to = arg.replace(/^TO:<|>$/gi, "");
          return say("250 2.1.5 ok");
        case "DATA":
          inData = true;
          return say("354 end with a lone dot");
        case "QUIT":
          say("221 2.0.0 bye");
          return sock.end();
        default:
          return say("502 5.5.2 unknown");
      }
    };
    sock.on("data", (c: Buffer) => {
      buf += c.toString("utf8");
      let i;
      while ((i = buf.indexOf("\r\n")) >= 0) {
        const l = buf.slice(0, i);
        buf = buf.slice(i + 2);
        line(l);
      }
    });
    sock.on("error", () => {});
  };
  const upgrade = (raw: net.Socket) => {
    const t = new tls.TLSSocket(raw, { isServer: true, secureContext: ctx });
    sockets.add(t);
    t.on("error", () => {});
    talk(t, true);
  };
  const server =
    security === "tls"
      ? tls.createServer({ key, cert }, s => {
          sockets.add(s);
          s.write("220 stand-in.invalid ready\r\n");
          talk(s, true);
        })
      : net.createServer(s => {
          sockets.add(s);
          s.write("220 stand-in.invalid ready\r\n");
          talk(s, false);
        });
  const listening: Promise<void> = new Promise(ok => server.listen(0, "127.0.0.1", ok));
  await listening;
  const address = server.address();
  return {
    port: address && typeof address === "object" ? address.port : 0,
    ca: cert,
    caFile: certFile,
    received,
    logins,
    greetings,
    stop: async () => {
      for (const s of sockets) s.destroy();
      await new Promise(ok => server.close(ok));
      rmSync(dir, { recursive: true, force: true });
    }
  };
}
