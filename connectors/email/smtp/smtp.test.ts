/* The "smtp" e-mail connector against the stand-in mail server of this machine (stand-in.ts): every connection the tests
   open goes through a guard that refuses any host but 127.0.0.1, so a test pointed at another host fails.
   Run: node --test connectors/email/smtp/smtp.test.ts */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import tls from "node:tls";
import path from "node:path";
import { hostname } from "node:os";
import { fileURLToPath } from "node:url";
import create from "./index.ts";
import { signIn } from "./lib/smtp.ts";
import { startStandIn } from "./stand-in.ts";
import { runContract } from "../../../server/connectors/contract-tests/run.ts";
import contract from "../../../server/connectors/contracts/email.ts";
import { el } from "../../../server/page-of.ts";
import { mountWindow } from "../../typing-suggestions/window-harness.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const PASSWORD = "invented-mail-password";
const USER = "moonshine.mail@example.test";
const TO = "ines.vandaal@example.test";

/* The guard: a connection to any host but 127.0.0.1 throws before a packet leaves. */
const refusedHosts: string[] = [];
const real = { net: net.connect, tls: tls.connect };
const hostOf = a => (a && typeof a === "object" ? (a.socket ? "127.0.0.1" : a.host) : undefined);
before(() => {
  /* the guards take the options form of the call, the one the connector uses; the overloads of the library are not
     assignable from one function, so the property is set by its descriptor */
  Object.defineProperty(net, "connect", {
    value: (...a: [net.NetConnectOpts, (() => void)?]) => {
      const h = hostOf(a[0]);
      if (h !== "127.0.0.1") {
        refusedHosts.push(h);
        throw new Error(`test guard: ${h} is not this machine`);
      }
      return real.net(...a);
    }
  });
  Object.defineProperty(tls, "connect", {
    value: (...a: [tls.ConnectionOptions, (() => void)?]) => {
      const h = hostOf(a[0]);
      if (h !== "127.0.0.1") {
        refusedHosts.push(h);
        throw new Error(`test guard: ${h} is not this machine`);
      }
      return real.tls(...a);
    }
  });
});
after(() => {
  net.connect = real.net;
  tls.connect = real.tls;
});

let starttls, direct;
before(async () => {
  starttls = await startStandIn({ security: "starttls", user: USER, password: PASSWORD });
  direct = await startStandIn({ security: "tls", user: USER, password: PASSWORD });
});
after(async () => {
  await starttls?.stop();
  await direct?.stop();
});

const own = (s, more = {}) => ({ host: "127.0.0.1", port: s.port, from: USER, ...more });

test("smtp: the contract tests with no settings and no password: send() answers not-connected, every other test passes", async () => {
  const results = await runContract("email", "smtp");
  assert.deepEqual(
    results.filter(r => !r.ok && r.test !== "send").map(r => `${r.test}: ${r.detail}`),
    []
  );
  const send = results.find(r => r.test === "send");
  assert.ok(send);
  assert.match(send.detail, /^send\(\) answered not-connected:/);
});

test("smtp: one e-mail over STARTTLS reaches the stand-in with its words; the answer is the id only; nothing is logged", async () => {
  const logged: string[] = [],
    keep = { log: console.log, error: console.error, info: console.info, warn: console.warn };
  for (const k of Object.keys(keep)) console[k] = (...a) => logged.push(a.join(" "));
  let out;
  try {
    out = await create({ own: own(starttls), key: PASSWORD, ca: starttls.ca }).send({
      to: TO,
      subject: "Your invitation",
      text: "Your code: ABCD-EFGH-JKMN\nSign in at http://127.0.0.1:7460/"
    });
  } finally {
    Object.assign(console, keep);
  }
  assert.ok(contract.functions.send.output.safeParse(out).success, JSON.stringify(out));
  assert.deepEqual(Object.keys(out), ["id"]);
  assert.equal(starttls.received.length, 1);
  const m = starttls.received[0];
  assert.equal(m.from, USER);
  assert.equal(m.to, TO);
  assert.match(m.data, /^Subject: Your invitation$/m);
  assert.match(m.data, /^Your code: ABCD-EFGH-JKMN$/m);
  assert.deepEqual(logged, []);
  /* nothing of this computer or of the library goes out with it */
  assert.ok(!m.data.includes(hostname()) && !/^X-Mailer:/im.test(m.data), m.data);
  assert.deepEqual(
    starttls.greetings.filter(g => g !== "moonshine.invalid"),
    []
  );
});

test("smtp: a server without STARTTLS, one silent after it, and one that is not there fail in words; no password leaves", async () => {
  const conn = { host: "127.0.0.1", security: "starttls", user: USER, password: PASSWORD };
  for (const [refuse, code, words] of [
    ["starttls", "refused", "the mail server does not offer STARTTLS: the app sends no e-mail without TLS"],
    ["silent", "unavailable", "the mail server did not answer in time"]
  ] as const) {
    const s = await startStandIn({ user: USER, password: PASSWORD, refuse });
    try {
      await assert.rejects(signIn({ ...conn, port: s.port, ca: s.ca, timeoutMs: 300 }), { code, message: words });
      assert.deepEqual(s.logins, []);
    } finally {
      await s.stop();
    }
  }
  const gone = await startStandIn();
  await gone.stop();
  await assert.rejects(signIn({ ...conn, port: gone.port }), {
    code: "unavailable",
    message: "the mail server did not answer (ECONNREFUSED)"
  });
});

test("smtp: TLS at once signs in; a wrong password and a refused recipient fail in words without the address", async () => {
  assert.deepEqual(
    await create({ own: own(direct, { security: "tls" }), key: PASSWORD, ca: direct.ca }).connect.test({}),
    { state: "connected", account: USER }
  );
  const wrong = await create({
    own: own(direct, { security: "tls" }),
    key: "invented-wrong",
    ca: direct.ca
  }).connect.test({});
  assert.equal(wrong.state, "failed");
  assert.ok(wrong.reason != null);
  assert.match(wrong.reason, /refused the user and the password \(535\)/);
  const refusing = await startStandIn({ security: "tls", user: USER, password: PASSWORD, refuse: "rcpt" });
  try {
    await assert.rejects(
      create({ own: own(refusing, { security: "tls" }), key: PASSWORD, ca: refusing.ca }).send({
        to: TO,
        subject: "S",
        text: "T"
      }),
      e => e instanceof Error && "code" in e && e.code === "refused" && !e.message.includes(TO)
    );
  } finally {
    await refusing.stop();
  }
  await assert.rejects(
    create({ own: own(direct, { security: "tls" }), key: null }).send({ to: TO, subject: "S", text: "T" }),
    { code: "not-connected" }
  );
  /* an untrusted certificate (no ca given) is refused: the connector never sends past a certificate it cannot check */
  await assert.rejects(
    create({ own: own(direct, { security: "tls" }), key: PASSWORD }).send({ to: TO, subject: "S", text: "T" }),
    { code: "refused" }
  );
  await assert.rejects(
    create({ own: own(direct, { security: "tls" }), key: PASSWORD, ca: direct.ca }).send({
      to: "a@b.c\r\nRCPT TO:<x@y.z>",
      subject: "S",
      text: "T"
    }),
    { code: "invalid" }
  );
});

test("smtp: pointed at another host, the test guard refuses the connection and the send fails", async () => {
  const before = refusedHosts.length;
  await assert.rejects(
    create({ own: { host: "192.0.2.1", port: 587, from: USER }, key: PASSWORD }).send({
      to: TO,
      subject: "S",
      text: "T"
    })
  );
  assert.deepEqual(refusedHosts.slice(before), ["192.0.2.1"]);
});

/* what the window posts for the values typed in it */
const mount = (state: object = { state: "waits for its key" }, answers: { [path: string]: unknown } = {}) =>
  mountWindow(path.join(here, "connect-window.js"), {
    kind: "email",
    name: "smtp",
    state,
    answers: { test: { state: "connected", account: USER }, ...answers }
  });
const boxes = (w: Awaited<ReturnType<typeof mount>>) =>
  [...w.doc.querySelectorAll("[data-ck-field]")].map(n => n.getAttribute("data-ck-field"));
async function typedIn(values: { [field: string]: string }, provider = "Another provider") {
  const w = await mount();
  await w.press(provider);
  w.type(values);
  await w.pressTest();
  return w;
}
const keyOf = (w: Awaited<ReturnType<typeof typedIn>>) => {
  const body = w.calls[0]?.[1];
  assert.ok(body && typeof body === "object" && "key" in body && typeof body.key === "string");
  return body.key;
};

test("smtp: everything typed in the window is enough, with nothing in the settings file: it signs in, sends, and says as whom", async () => {
  const w = await typedIn({ server: "127.0.0.1", port: String(starttls.port), password: PASSWORD, address: USER });
  const key = keyOf(w);
  assert.deepEqual(w.urls, ["/api/v3/connections/email/smtp/test"]);
  assert.deepEqual(await create({ ca: starttls.ca }).connect.test({ key }), { state: "connected", account: USER });
  const sent = starttls.received.length;
  await create({ key, ca: starttls.ca }).send({ to: TO, subject: "S", text: "T" });
  assert.equal(starttls.received.length, sent + 1);
  assert.equal(starttls.received.at(-1).from, USER);
});

test("smtp: a password with a bar, a percent, an accent and spaces, at its ends too, and a user of its own, reach the server unchanged", async () => {
  const hard = " a|b %é c ";
  const server = await startStandIn({ security: "starttls", user: "mail user|1", password: hard });
  try {
    const key = keyOf(
      await typedIn({
        server: "127.0.0.1",
        port: String(server.port),
        user: "mail user|1",
        password: hard,
        address: USER
      })
    );
    assert.equal((await create({ ca: server.ca }).connect.test({ key })).state, "connected");
    assert.deepEqual(server.logins, [true]);
  } finally {
    await server.stop();
  }
});

test("smtp: a password alone, kept before this window asked for more, still works with the settings file's server", async () => {
  assert.deepEqual(await create({ own: own(starttls), key: PASSWORD, ca: starttls.ca }).connect.test({}), {
    state: "connected",
    account: USER
  });
});

test("smtp: the window names the value that is missing, and asks the server nothing", async () => {
  const none = await typedIn({});
  assert.match(none.text() ?? "", /Type the email address, such as you@example\.com\./);
  const second = await typedIn({ address: USER, password: "x" });
  assert.match(second.text() ?? "", /Type the mail server, such as smtp\.example\.com\./);
  assert.deepEqual([none.calls, second.calls], [[], []]);
});

test("smtp: the window first asks who the email is with, and nothing else", async () => {
  const w = await mount();
  assert.match(w.text() ?? "", /Who is your email with\?/);
  assert.deepEqual(boxes(w), []);
  assert.equal(w.doc.querySelectorAll(".ck-test").length, 0);
});

test("smtp: with Gmail, an address and an app password are all it asks; the server and the port are filled in", async () => {
  const w = await mount();
  await w.press("Gmail");
  assert.deepEqual(boxes(w), ["address", "password"]);
  const page = [...w.doc.querySelectorAll("a")].map(a => a.getAttribute("href"));
  assert.deepEqual(page, ["https://myaccount.google.com/apppasswords"]);
  w.type({ address: USER, password: "abcd efgh ijkl mnop" });
  await w.pressTest();
  assert.deepEqual(keyOf(w).split("|").map(decodeURIComponent), [
    "smtp.gmail.com",
    "465",
    "",
    "abcdefghijklmnop",
    USER
  ]);
});

test("smtp: the address typed stays when another provider is picked", async () => {
  const w = await mount();
  await w.press("Gmail");
  w.type({ address: USER });
  await w.press("Microsoft 365");
  w.type({ password: "x" });
  await w.pressTest();
  assert.deepEqual(keyOf(w).split("|").map(decodeURIComponent), ["smtp.office365.com", "587", "", "x", USER]);
});

test("smtp: a sign-in Google refuses says what to do about it", async () => {
  const refused = { state: "failed", reason: "the mail server refused the user and the password (535)" };
  const w = await mount(undefined, { test: refused });
  await w.press("Gmail");
  w.type({ address: USER, password: "my usual password" });
  await w.pressTest();
  assert.match(el(w.doc, ".ck-state").textContent, /^Google refused it: paste an app password, not your usual one/);
  assert.equal(el(w.doc, ".ck-test").textContent, "Try again");
  await w.press("Another provider");
  assert.equal(el(w.doc, ".ck-test").textContent, "Connect", "another provider is a new start");
});

test("smtp: once connected, it says which address is used, sends a test to it, and Done closes the window", async () => {
  const w = await mount(undefined, { "send-test": { to: USER } });
  await w.press("Gmail");
  w.type({ address: USER, password: "x" });
  await w.pressTest();
  assert.match(w.text() ?? "", new RegExp(`Team invitations are now sent from ${USER}`));
  assert.deepEqual(boxes(w), []);
  await w.press("Send me a test email");
  assert.match(w.text() ?? "", new RegExp(`Sent to ${USER}`));
  assert.deepEqual(w.calls.at(-1), ["send-test", {}]);
  await w.press("Done");
  assert.deepEqual(w.done, [{ result: "connected" }]);
});

test("smtp: a test email that does not leave says why", async () => {
  const w = await mount(
    { state: "connected", last4: "····", account: USER },
    { "send-test": { error: { message: "the mail server refused the sender (550)" } } }
  );
  await w.press("Send me a test email");
  assert.match(w.text() ?? "", /The email was not sent: the mail server refused the sender \(550\)\./);
});

test("smtp: opened again, it shows the address in use, and changes it on demand", async () => {
  const w = await mount({ state: "connected", last4: "····", account: USER });
  assert.match(w.text() ?? "", new RegExp(`Team invitations are sent from ${USER}`));
  await w.press("Use another address");
  assert.match(w.text() ?? "", /Who is your email with\?/);
  assert.equal(w.doc.querySelector(".ck-test"), null, "nothing to connect before a provider is picked");
});

test("smtp: a connection that failed can be tried again as it is, or set up anew", async () => {
  const w = await mount({ state: "failed", last4: "····", reason: "the mail server did not answer in time" });
  assert.match(w.text() ?? "", /the mail server did not answer in time/);
  await w.pressTest();
  assert.deepEqual(w.calls, [["test", {}]]);
});

test("smtp: the test email goes from the address in use to itself", async () => {
  const key = ["127.0.0.1", String(starttls.port), "", PASSWORD, USER].map(encodeURIComponent).join("|");
  const connect = create({ key, ca: starttls.ca }).connect;
  assert.deepEqual(await connect["send-test"](), { to: USER });
  const got = starttls.received.at(-1);
  assert.deepEqual([got.from, got.to], [USER, USER]);
  await assert.rejects(async () => create({}).connect["send-test"](), { code: "not-connected" });
});

test("smtp: a value that cannot work is said in words, never with the value", async () => {
  const say = async (...v: string[]) => {
    const r = await create({}).connect.test({ key: v.map(x => encodeURIComponent(x)).join("|") });
    return r.reason ?? "";
  };
  assert.match(await say("https://mail.example.com", "465", "", "x", USER), /only a name, such as smtp\.example\.com/);
  assert.match(await say("mail.example.com", "99999", "", "x", USER), /port/);
  assert.match(await say("mail.example.com", "465", "", "x", "not an address"), /sender/);
});
