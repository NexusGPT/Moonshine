/* Tests of the outside caller (connectors/scheduled-jobs/caller/): an outside scheduler starts a job with
   POST /api/schedule/<job> and the secret header; every job route checks the secret.
   Requests go to a real Node server on 127.0.0.1, port 0 (the port it got is read back), that mounts the connector's
   handler. The secret is made at random for each run and never written down; the job answers are invented test data.
   Run: node --test connectors/scheduled-jobs/caller/caller.test.ts */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";
import { runContract } from "../../../server/connectors/contract-tests/run.ts";
import create, { SECRET_VAR, SECRET_HEADER, PATH_PREFIX } from "./index.ts";
import { portOf } from "../../../server/port-of.ts";
import { el, input } from "../../../server/page-of.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../..");
const JOBS = ["crm-copy", "searches", "sequences"];
const SECRET = randomBytes(24).toString("hex");

/** One server on port 0 around a connector's handler; answers { port, close }. */
async function serve(connector) {
  const server = http.createServer((req, res) => {
    if ((req.url ?? "").startsWith(PATH_PREFIX)) return connector.handler(req, res);
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "not-found" }));
  });
  await new Promise(ok => server.listen(0, "127.0.0.1", () => ok(undefined)));
  return { port: portOf(server), close: () => new Promise(ok => server.close(ok)) };
}

type Reply = {
  status: number | undefined;
  headers: http.IncomingHttpHeaders;
  text: string;
  json: { error?: string } | null;
};
function send(port, method, p, headers = {}, body?) {
  const data = body === undefined ? null : JSON.stringify(body);
  const h = { ...headers };
  if (data) {
    h["content-type"] = "application/json";
    h["content-length"] = Buffer.byteLength(data);
  }
  return new Promise<Reply>((ok, no) => {
    const r = http.request({ host: "127.0.0.1", port, path: p, method, headers: h }, res => {
      let text = "";
      res.setEncoding("utf8");
      res.on("data", c => {
        text += c;
      });
      res.on("end", () =>
        ok({ status: res.statusCode, headers: res.headers, text, json: text ? JSON.parse(text) : null })
      );
    });
    r.on("error", no);
    if (data) r.write(data);
    r.end();
  });
}

describe("POST /api/schedule/<job>", () => {
  let c, srv;
  const ran: string[] = [];
  let hold: Promise<unknown> | null = null;
  before(async () => {
    c = await create({ env: { [SECRET_VAR]: SECRET } });
    await c.start({
      jobs: JOBS.map(name => ({ name, everyMinutes: 5 })),
      run: async name => {
        ran.push(name);
        if (hold) await hold;
        if (name === "searches") throw new Error("invented failure of the job");
        return { ok: true, note: `invented note of ${name}` };
      }
    });
    srv = await serve(c);
  });
  after(async () => {
    await c.stop();
    await srv.close();
  });

  for (const job of JOBS) {
    it(`${job}: no secret header answers 401 and runs nothing`, async () => {
      const before = ran.length;
      const r = await send(srv.port, "POST", PATH_PREFIX + job);
      assert.equal(r.status, 401);
      assert.equal(r.json?.error, "unauthenticated");
      assert.equal(ran.length, before);
    });
    it(`${job}: a wrong secret answers 401 and runs nothing`, async () => {
      const before = ran.length;
      const r = await send(srv.port, "POST", PATH_PREFIX + job, { [SECRET_HEADER]: SECRET.slice(0, -1) + "x" });
      assert.equal(r.status, 401);
      assert.equal(ran.length, before);
    });
  }

  it("the secret never comes back in an answer", async () => {
    const r = await send(srv.port, "POST", PATH_PREFIX + "crm-copy", { [SECRET_HEADER]: "invented-wrong-secret" });
    assert.ok(!r.text.includes(SECRET) && !r.text.includes("invented-wrong-secret"));
  });

  it("the right secret runs the job once and answers its result", async () => {
    const r = await send(srv.port, "POST", PATH_PREFIX + "sequences", { [SECRET_HEADER]: SECRET });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { job: "sequences", ok: true, note: "invented note of sequences" });
    assert.equal(ran.filter(n => n === "sequences").length, 1);
  });

  it("a job that throws answers 500 internal, without the job's message", async () => {
    const r = await send(srv.port, "POST", PATH_PREFIX + "searches", { [SECRET_HEADER]: SECRET });
    assert.equal(r.status, 500);
    assert.equal(r.json?.error, "internal");
    assert.ok(!r.text.includes("invented failure"));
  });

  it("a job not started answers 404, and only after the secret (no job name is told to a caller without it)", async () => {
    assert.equal((await send(srv.port, "POST", PATH_PREFIX + "no-such-job")).status, 401);
    const r = await send(srv.port, "POST", PATH_PREFIX + "no-such-job", { [SECRET_HEADER]: SECRET });
    assert.equal(r.status, 404);
    assert.equal(r.json?.error, "not-found");
  });

  it("a GET changes nothing: 405 with Allow: POST", async () => {
    const before = ran.length;
    const r = await send(srv.port, "GET", PATH_PREFIX + "crm-copy", { [SECRET_HEADER]: SECRET });
    assert.equal(r.status, 405);
    assert.equal(r.headers.allow, "POST");
    assert.equal(ran.length, before);
  });

  it("a call from a page (an Origin header) is refused 403: only an outside scheduler calls a job", async () => {
    const before = ran.length;
    const r = await send(srv.port, "POST", PATH_PREFIX + "crm-copy", {
      [SECRET_HEADER]: SECRET,
      origin: "http://127.0.0.1:9"
    });
    assert.equal(r.status, 403);
    assert.equal(r.json?.error, "forbidden");
    assert.equal(ran.length, before);
  });

  it("a second call while the job still runs answers 409 conflict", async () => {
    let release: (value?: unknown) => void = () => {};
    hold = new Promise(ok => {
      release = ok;
    });
    const first = send(srv.port, "POST", PATH_PREFIX + "crm-copy", { [SECRET_HEADER]: SECRET });
    await new Promise(ok => setTimeout(ok, 50));
    const second = await send(srv.port, "POST", PATH_PREFIX + "crm-copy", { [SECRET_HEADER]: SECRET });
    hold = null;
    release();
    assert.equal(second.status, 409);
    assert.equal(second.json?.error, "conflict");
    assert.equal((await first).status, 200);
  });
});

describe("no secret set, a short secret, after stop()", () => {
  it("with no secret set on the server, every job answers 401 even with a header", async () => {
    const c = await create({ env: {} });
    await c.start({ jobs: JOBS.map(name => ({ name, everyMinutes: 5 })), run: async () => ({ ok: true }) });
    const srv = await serve(c);
    try {
      for (const job of JOBS)
        assert.equal((await send(srv.port, "POST", PATH_PREFIX + job, { [SECRET_HEADER]: "" })).status, 401);
    } finally {
      await c.stop();
      await srv.close();
    }
  });

  it("a secret under 16 characters is refused: every job answers 401", async () => {
    const short = randomBytes(4).toString("hex");
    const c = await create({ env: { [SECRET_VAR]: short } });
    await c.start({ jobs: [{ name: "crm-copy", everyMinutes: 5 }], run: async () => ({ ok: true }) });
    const srv = await serve(c);
    try {
      assert.equal((await send(srv.port, "POST", PATH_PREFIX + "crm-copy", { [SECRET_HEADER]: short })).status, 401);
    } finally {
      await c.stop();
      await srv.close();
    }
  });

  it("after stop(), the right secret answers 503 unavailable and runs nothing", async () => {
    let n = 0;
    const c = await create({ env: { [SECRET_VAR]: SECRET } });
    await c.start({
      jobs: [{ name: "crm-copy", everyMinutes: 5 }],
      run: async () => {
        n++;
        return { ok: true };
      }
    });
    assert.deepEqual(await c.stop(), { stopped: true });
    const srv = await serve(c);
    try {
      const r = await send(srv.port, "POST", PATH_PREFIX + "crm-copy", { [SECRET_HEADER]: SECRET });
      assert.equal(r.status, 503);
      assert.equal(r.json?.error, "unavailable");
      assert.equal(n, 0);
    } finally {
      await srv.close();
    }
  });
});

describe("connect.test", () => {
  it("connected with a secret of 16 characters or more, from the environment or typed", async () => {
    assert.deepEqual(await (await create({ env: { [SECRET_VAR]: SECRET } })).connect.test({}), { state: "connected" });
    assert.deepEqual(await (await create({ env: {} })).connect.test({ key: SECRET }), { state: "connected" });
  });
  it("failed with a reason in words when there is no secret or a short one; the reason never holds the secret", async () => {
    const none = await (await create({ env: {} })).connect.test({});
    assert.equal(none.state, "failed");
    assert.ok(none.reason != null);
    assert.match(none.reason, new RegExp(SECRET_VAR));
    const short = await (await create({ env: {} })).connect.test({ key: "invented" });
    assert.equal(short.state, "failed");
    assert.ok(short.reason != null);
    assert.match(short.reason, /16 characters/);
    assert.ok(!short.reason.includes("invented"));
  });
  it("a key typed on Connections wins over the environment's (useKey)", async () => {
    const typed = randomBytes(24).toString("hex");
    const c = await create({ env: { [SECRET_VAR]: SECRET } });
    c.useKey(typed);
    await c.start({ jobs: [{ name: "crm-copy", everyMinutes: 5 }], run: async () => ({ ok: true }) });
    const srv = await serve(c);
    try {
      assert.equal((await send(srv.port, "POST", PATH_PREFIX + "crm-copy", { [SECRET_HEADER]: SECRET })).status, 401);
      assert.equal((await send(srv.port, "POST", PATH_PREFIX + "crm-copy", { [SECRET_HEADER]: typed })).status, 200);
    } finally {
      await c.stop();
      await srv.close();
    }
  });
});

describe("the kind's contract tests", () => {
  it("pnpm run test:connector scheduled-jobs caller: every test passes, connect-window and window-calls included", async () => {
    const results = await runContract("scheduled-jobs", "caller");
    assert.deepEqual(
      results.filter(r => !r.ok).map(r => `${r.test}: ${r.detail}`),
      []
    );
    for (const t of ["loads", "start", "stop", "connect-test", "connect-window", "window-calls"])
      assert.ok(
        results.some(r => r.test === t && r.ok),
        t
      );
  });
});

describe("connect-window", () => {
  const WIN = path.join(HERE, "connect-window.js");
  async function render(answer) {
    const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only" });
    const calls: { url: RequestInfo | URL; body: unknown }[] = [];
    dom.window.fetch = async (url, init) => {
      calls.push({ url, body: JSON.parse(String(init?.body)) });
      return Response.json(answer);
    };
    dom.window.eval(readFileSync(path.join(ROOT, "public/app/_kit/connect-kit.js"), "utf8"));
    const mod = await import(pathToFileURL(WIN).href);
    const done: unknown[] = [];
    dom.window.ConnectKit.open(mod, {
      kind: "scheduled-jobs",
      name: "caller",
      state: { state: "not-connected", last4: "invented9wxyz" },
      brand: {},
      done: a => done.push({ ...a })
    });
    return { doc: dom.window.document, calls, done };
  }
  const settle = () => new Promise(ok => setTimeout(ok, 20));

  it("is built from the kit: no route named, no raw page calls", () => {
    const src = readFileSync(WIN, "utf8");
    assert.doesNotMatch(src, /\/api\//);
    assert.doesNotMatch(src, /innerHTML|fetch\(/);
  });

  it("shows the secret box with only the last 4 characters, the header name in words, and a darkened, blurred backdrop", async () => {
    const { doc } = await render({ state: "connected" });
    assert.equal(el(doc, ".ck-key").getAttribute("type"), "password");
    assert.equal(el(doc, ".ck-last4").textContent, "Kept key ends in wxyz");
    assert.ok(!doc.body.innerHTML.includes("invented9wxyz"));
    assert.match(doc.body.textContent, new RegExp(SECRET_HEADER));
    assert.match(el(doc, "[data-ck-veil]").getAttribute("style") ?? "", /backdrop-filter:blur/);
    assert.equal(doc.querySelectorAll("button.ck-test").length, 1);
  });

  it("answers connected after a passing test, through the connector's own route", async () => {
    const { doc, calls, done } = await render({ state: "connected" });
    input(doc, ".ck-key").value = "invented-typed-secret-0001";
    el(doc, ".ck-test").click();
    await settle();
    assert.deepEqual(calls, [
      { url: "/api/v3/connections/scheduled-jobs/caller/test", body: { key: "invented-typed-secret-0001" } }
    ]);
    assert.deepEqual(done, [{ result: "connected" }]);
  });

  it("answers failed with the reason after a failing test, and shows the reason", async () => {
    const { doc, done } = await render({ state: "failed", reason: "the secret is shorter than 16 characters" });
    el(doc, ".ck-test").click();
    await settle();
    assert.deepEqual(done, [{ result: "failed", reason: "the secret is shorter than 16 characters" }]);
    assert.match(el(doc, ".ck-state").textContent, /shorter than 16 characters/);
  });

  it("answers closed when closed", async () => {
    const { doc, done } = await render({ state: "connected" });
    el(doc, ".ck-close").click();
    assert.deepEqual(done, [{ result: "closed" }]);
    assert.equal(doc.querySelector("[data-ck-veil]"), null);
  });
});
