/* The "smtp" e-mail connector against the stand-in mail server of this machine (stand-in.mjs): every connection the tests
   open goes through a guard that refuses any host but 127.0.0.1, so a test pointed at another host fails.
   Run: node --test connectors/email/smtp/smtp.test.mjs */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import tls from "node:tls";
import path from "node:path";
import { fileURLToPath } from "node:url";
import create from "./index.mjs";
import { startStandIn } from "./stand-in.mjs";
import { runContract } from "../../../server/connectors/contract-tests/run.mjs";
import contract from "../../../server/connectors/contracts/email.mjs";
import { mountWindow } from "../../typing-suggestions/window-harness.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const PASSWORD = "invented-mail-password";
const USER = "moonshine.mail@example.test";
const TO = "ines.vandaal@example.test";

/* The guard: a connection to any host but 127.0.0.1 throws before a packet leaves. */
const refusedHosts = [];
const real = { net: net.connect, tls: tls.connect };
const hostOf = a => (a && typeof a === "object" ? (a.socket ? "127.0.0.1" : a.host) : undefined);
before(() => {
  /* the guards take the options form of the call, the one the connector uses; the overloads of the library are not
     assignable from one function, so the property is set by its descriptor */
  Object.defineProperty(net, "connect", {
    value: (/** @type {[net.NetConnectOpts, (() => void)?]} */ ...a) => {
      const h = hostOf(a[0]);
      if (h !== "127.0.0.1") {
        refusedHosts.push(h);
        throw new Error(`test guard: ${h} is not this machine`);
      }
      return real.net(...a);
    }
  });
  Object.defineProperty(tls, "connect", {
    value: (/** @type {[tls.ConnectionOptions, (() => void)?]} */ ...a) => {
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
  const logged = [],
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
  const body = Buffer.from(m.data.split("\r\n\r\n")[1].replace(/\r\n/g, ""), "base64").toString("utf8");
  assert.match(body, /Your code: ABCD-EFGH-JKMN/);
  assert.deepEqual(logged, []);
});

test("smtp: TLS at once signs in; a wrong password and a refused recipient fail in words without the address", async () => {
  assert.deepEqual(
    await create({ own: own(direct, { security: "tls" }), key: PASSWORD, ca: direct.ca }).connect.test({}),
    { state: "connected" }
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
    create({ own: { host: "mail.invented.test", port: 587, from: USER }, key: PASSWORD }).send({
      to: TO,
      subject: "S",
      text: "T"
    })
  );
  assert.deepEqual(refusedHosts.slice(before), ["mail.invented.test"]);
});

test("smtp: the Connect window sends the typed password to its own test and answers the result", async () => {
  const w = await mountWindow(path.join(here, "connect-window.js"), {
    kind: "email",
    name: "smtp",
    state: { state: "waits for its key" },
    answers: { test: { state: "connected" } }
  });
  assert.equal(w.keyBoxes, 1);
  w.typeKey(PASSWORD);
  await w.pressTest();
  assert.deepEqual(w.calls, [["test", { key: PASSWORD }]]);
  assert.ok(
    w.urls.every(u => String(u).startsWith("/api/v3/connections/email/smtp/")),
    w.urls.join(", ")
  );
  assert.deepEqual(w.done, [{ result: "connected" }]);
});
