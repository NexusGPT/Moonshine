/* How the server answers its files (server/static-answer.ts), asked of the real server (server/server.ts, no database):
   compressed when the browser takes it, as it is when not, 304 for a content the browser holds, a Range answered whole,
   a picture never compressed, and an /api/ answer never compressed.
   Run: node --test server/static-answer.test.mjs */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import zlib from "node:zlib";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { encodingFor } from "./static-answer.ts";
import { startServer, stopServer } from "./app/identity/tests/start-server.mjs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
/* what the server serves: the built screens when there are some (server.ts SCREENS) */
const SCREENS = path.join(ROOT, existsSync(path.join(ROOT, "dist")) ? "dist" : "public");
const SCRIPT = "/app/_kit/connect-kit.js";
const file = readFileSync(path.join(SCREENS, SCRIPT));

/** @type {Awaited<ReturnType<typeof startServer>>} */
let server;
before(async () => {
  const env = { ...process.env, MOONSHINE_TEST_HOOKS: "1", DATABASE_URL: "" };
  server = await startServer({ serverFile: path.join(ROOT, "server/server.ts"), root: ROOT, env });
});
after(() => stopServer(server.child));

/** One request, its body as it came over the wire (fetch would open it).
 * @param {string} address @param {http.OutgoingHttpHeaders} [headers] @param {string} [method]
 * @returns {Promise<{ status: number | undefined, headers: http.IncomingHttpHeaders, body: Buffer }>} */
const ask = (address, headers = {}, method = "GET") =>
  new Promise((ok, no) => {
    const req = http.request(server.base + address, { headers, method }, res => {
      /** @type {Buffer[]} */
      const parts = [];
      res.on("data", d => parts.push(d));
      res.on("end", () => ok({ status: res.statusCode, headers: res.headers, body: Buffer.concat(parts) }));
    });
    req.on("error", no);
    req.end();
  });

test("the encoding follows Accept-Encoding, its weights and its refusals", () => {
  assert.equal(encodingFor("gzip, deflate, br, zstd"), "br");
  assert.equal(encodingFor("gzip, deflate"), "gzip");
  assert.equal(encodingFor("br;q=0.5, gzip;q=0.8"), "gzip");
  assert.equal(encodingFor("br;q=0, gzip"), "gzip");
  assert.equal(encodingFor("*"), "br");
  assert.equal(encodingFor("*;q=0"), null);
  assert.equal(encodingFor("identity"), null);
  assert.equal(encodingFor(undefined), null);
});

test("a text file goes out in the encoding asked for, and opens to the file", async () => {
  const br = await ask(SCRIPT, { "accept-encoding": "gzip, deflate, br" });
  const gz = await ask(SCRIPT, { "accept-encoding": "gzip" });
  assert.equal(br.headers["content-encoding"], "br");
  assert.equal(gz.headers["content-encoding"], "gzip");
  assert.ok(zlib.brotliDecompressSync(br.body).equals(file));
  assert.ok(zlib.gunzipSync(gz.body).equals(file));
  for (const r of [br, gz]) {
    assert.equal(r.headers.vary, "Accept-Encoding");
    assert.equal(r.headers["content-length"], String(r.body.length));
    assert.ok(r.body.length < file.length / 2);
  }
  const again = await ask(SCRIPT, { "accept-encoding": "br" });
  assert.ok(again.body.equals(br.body), "the kept content is the same");
  const head = await ask(SCRIPT, { "accept-encoding": "br" }, "HEAD");
  assert.equal(head.headers["content-length"], String(br.body.length));
  assert.equal(head.body.length, 0);
});

test("with no encoding asked, the file itself, and a cache is still told the answer varies", async () => {
  const r = await ask(SCRIPT);
  assert.equal(r.headers["content-encoding"], undefined);
  assert.equal(r.headers.vary, "Accept-Encoding");
  assert.equal(r.headers["content-length"], String(file.length));
  assert.ok(r.body.equals(file));
});

test("a content the browser holds is answered 304 with no body; another one is sent", async () => {
  const { etag = "" } = (await ask(SCRIPT, { "accept-encoding": "br" })).headers;
  assert.match(etag, /^W\/"[\w-]+"$/);
  const held = await ask(SCRIPT, { "accept-encoding": "br", "if-none-match": `"other", ${etag}` });
  assert.equal(held.status, 304);
  assert.equal(held.body.length, 0);
  assert.equal(held.headers.etag, etag);
  assert.equal(held.headers.vary, "Accept-Encoding");
  assert.equal(held.headers["cache-control"], "public, max-age=60");
  assert.equal((await ask(SCRIPT, { "if-none-match": '"other"' })).status, 200);
});

test("a Range is answered with the whole file, never a part of the compressed one", async () => {
  const r = await ask(SCRIPT, { "accept-encoding": "br", range: "bytes=0-9" });
  assert.equal(r.status, 200);
  assert.equal(r.headers["content-range"], undefined);
  assert.ok(zlib.brotliDecompressSync(r.body).equals(file));
});

test("a picture, a small page and an /api/ answer are not compressed", async () => {
  const accept = { "accept-encoding": "gzip, br" };
  const jpg = readdirSync(SCREENS, { recursive: true, encoding: "utf8" }).find(f => f.endsWith(".jpg"));
  assert.ok(jpg, "the screens ship a photograph");
  const picture = await ask("/" + jpg.split(path.sep).join("/"), accept);
  assert.equal(picture.headers["content-type"], "image/jpeg");
  assert.equal(picture.headers.vary, undefined);
  assert.ok(picture.body.equals(readFileSync(path.join(SCREENS, jpg))));
  for (const address of ["/", "/api/healthz", "/api/health"]) {
    const r = await ask(address, accept);
    assert.equal(r.headers["content-encoding"], undefined, address);
    assert.ok(r.body.length > 0, address);
  }
});
