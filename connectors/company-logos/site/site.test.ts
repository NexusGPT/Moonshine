/* Tests of the company-site logo connector (connectors/company-logos/site/), against a local stub site.
   The stub is a plain http server on 127.0.0.1 (port 0); it answers for invented company hosts (brivane.com,
   kadenwyck.com, lumenhal.com: names of sample/invented-names.json). The connector is built with makeSite({ get, lookup }):
   `get` carries each https request of the reader to the stub (the host in the Host header), `lookup` is a fake name
   service answering invented public addresses (or a private one, to see it refused). No request leaves this machine.
   Run: node --test connectors/company-logos/site/site.test.ts */

import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { runContract } from "../../../server/connectors/contract-tests/run.ts";
import type { HttpsAnswer } from "./lib/reader.ts";
import { portOf } from "../../../server/port-of.ts";

type Loaded<T> = Partial<T> & { importError?: string };
let site: Loaded<typeof import("./index.ts")> = {};
try {
  site = await import("./index.ts");
} catch (e) {
  site = { importError: String(e?.message ?? e) };
}
let reader: Loaded<typeof import("./lib/reader.ts")> = {};
try {
  reader = await import("./lib/reader.ts");
} catch (e) {
  reader = { importError: String(e?.message ?? e) };
}

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 1)]);
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40, 3)]);
const WEBP = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4, 0), Buffer.from("WEBP"), Buffer.alloc(30, 4)]);
const GIF = Buffer.concat([Buffer.from("GIF89a"), Buffer.alloc(30, 5)]);
/** An ICO file of one entry; png: the entry is a PNG picture (else a bitmap). */
function ico(png) {
  const pic = png ? PNG : Buffer.alloc(40, 7);
  const head = Buffer.alloc(6 + 16);
  head.writeUInt16LE(0, 0);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(1, 4);
  head[6] = 32;
  head[7] = 32;
  head.writeUInt32LE(pic.length, 6 + 8);
  head.writeUInt32LE(22, 6 + 12);
  return Buffer.concat([head, pic]);
}

/* the stub site: pages[host][path] = { status, type, body, location } */
export type Page = { status?: number; type?: string; body?: string | Buffer; location?: string };
let pages: { [host: string]: { [path: string]: Page } } = {};
let asked: string[] = [];
let dns = {};
const stub = http.createServer((req, res) => {
  const host = String(req.headers.host || "");
  asked.push(host + req.url);
  const p = pages[host]?.[req.url ?? ""];
  if (!p) {
    res.writeHead(404, { "content-type": "text/plain" });
    return res.end("far site: no such page");
  }
  const h: { [name: string]: string } = {};
  if (p.type) h["content-type"] = p.type;
  if (p.location) h.location = p.location;
  res.writeHead(p.status ?? 200, h);
  res.end(p.body ?? "");
});
let port;
/** The reader's one request, carried to the stub: same answer shape as the real transport. */
const stubGet = (url, { maxBytes, accept }) =>
  new Promise<HttpsAnswer>((resolve, reject) => {
    const u = new URL(url);
    const req = http.get(
      { host: "127.0.0.1", port, path: u.pathname + u.search, headers: { host: u.host, accept } },
      res => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", c => {
          chunks.push(c);
          size += c.length;
          if (size > maxBytes) {
            res.destroy();
            resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) });
          }
        });
        res.on("end", () =>
          resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) })
        );
      }
    );
    req.on("error", reject);
  });
/* invented public addresses (TEST-NET ranges are refused by the reader, so these are plain unicast numbers) */
const fakeLookup = async host => dns[host] ?? [{ address: "84.17.40.12", family: 4 }];

let c;
before(async () => {
  await new Promise(r => stub.listen(0, "127.0.0.1", () => r(undefined)));
  port = portOf(stub);
});
after(() => new Promise(r => stub.close(r)));
beforeEach(() => {
  pages = {};
  asked = [];
  dns = {};
  assert.equal(typeof site.makeSite, "function", `index.ts exports makeSite: ${site.importError ?? "missing"}`);
  assert.ok(site.makeSite);
  c = site.makeSite({ get: stubGet, lookup: fakeLookup });
});

const html = (links, pad = "") => ({
  type: "text/html; charset=utf-8",
  body: `<html><head>${links}</head><body>far site page text${pad}</body></html>`
});
const img = (body, type = "image/png") => ({ type, body });
const b64 = buf => buf.toString("base64");

test("contract: every test of the kind passes on connectors/company-logos/site, connect-window included", async () => {
  const results = await runContract("company-logos", "site");
  assert.deepEqual(
    results.filter(r => !r.ok).map(r => `${r.test}: ${r.detail}`),
    []
  );
  assert.ok(
    results.some(r => r.test === "connect-window" && r.ok),
    JSON.stringify(results)
  );
});

test("the largest icon link of the home page is answered as the contract's picture", async () => {
  pages["brivane.com"] = {
    "/": html(
      '<link rel="icon" href="/small.png" sizes="16x16"><link rel="apple-touch-icon" href="https://cdn.brivane.com/big.png" sizes="180x180"><link rel="icon" href="/mid.png" sizes="32x32">'
    )
  };
  pages["cdn.brivane.com"] = { "/big.png": img(PNG) };
  const r = await c.find({ company: "Brivane", site: "https://brivane.com/about" });
  assert.deepEqual(r.picture, { type: "png", base64: b64(PNG) });
  assert.match(r.via, /brivane\.com/);
  assert.ok(!asked.includes("brivane.com/small.png"), asked.join(" "));
});

test("a bare host is read as https://<host>/; jpeg answers jpg and webp answers webp", async () => {
  pages["brivane.com"] = { "/": html('<link rel="icon" href="/a.jpg">'), "/a.jpg": img(JPG, "image/jpeg") };
  pages["kadenwyck.com"] = { "/": html('<link rel="icon" href="/a.webp">'), "/a.webp": img(WEBP, "image/webp") };
  assert.deepEqual((await c.find({ company: "Brivane", site: "brivane.com" })).picture, {
    type: "jpg",
    base64: b64(JPG)
  });
  assert.deepEqual((await c.find({ company: "Kadenwyck", site: "kadenwyck.com" })).picture, {
    type: "webp",
    base64: b64(WEBP)
  });
});

test("favicon fallback: a page with no icon link, or whose named icon fails, falls back to /favicon.ico", async () => {
  pages["brivane.com"] = { "/": html(""), "/favicon.ico": img(ico(true), "image/x-icon") };
  pages["kadenwyck.com"] = { "/": html('<link rel="icon" href="/gone.png">'), "/favicon.ico": img(PNG) };
  pages["lumenhal.com"] = { "/favicon.ico": img(ico(true), "image/vnd.microsoft.icon") }; // no home page at all
  const a = await c.find({ company: "Brivane", site: "brivane.com" });
  assert.deepEqual(a.picture, { type: "png", base64: b64(PNG) }, "the PNG inside the ICO file");
  assert.match(a.via, /favicon/);
  assert.deepEqual((await c.find({ company: "Kadenwyck", site: "kadenwyck.com" })).picture, {
    type: "png",
    base64: b64(PNG)
  });
  assert.ok(asked.includes("kadenwyck.com/gone.png") && asked.includes("kadenwyck.com/favicon.ico"), asked.join(" "));
  assert.deepEqual((await c.find({ company: "Lumenhal", site: "lumenhal.com" })).picture, {
    type: "png",
    base64: b64(PNG)
  });
});

test("a picture the contract cannot carry is no picture: a bitmap-only ICO, a GIF, an SVG link (never taken)", async () => {
  pages["brivane.com"] = { "/": html(""), "/favicon.ico": img(ico(false), "image/x-icon") };
  pages["kadenwyck.com"] = { "/": html('<link rel="icon" href="/a.gif">'), "/a.gif": img(GIF, "image/gif") };
  pages["lumenhal.com"] = {
    "/": html('<link rel="icon" type="image/svg+xml" href="/a.svg">'),
    "/a.svg": { type: "image/svg+xml", body: "<svg></svg>" }
  };
  for (const [company, host] of [
    ["Brivane", "brivane.com"],
    ["Kadenwyck", "kadenwyck.com"],
    ["Lumenhal", "lumenhal.com"]
  ]) {
    const r = await c.find({ company, site: host });
    assert.equal(r.picture, null, host);
    assert.match(r.via, new RegExp(host.replace(".", "\\.")));
  }
  assert.ok(!asked.includes("lumenhal.com/a.svg"), asked.join(" "));
});

test("300 KB cap: a home page over 300 KB is not read; the favicon is used", async () => {
  pages["brivane.com"] = {
    "/": html('<link rel="icon" href="/big.png" sizes="512x512">', "x".repeat(310 * 1024)),
    "/big.png": img(PNG),
    "/favicon.ico": img(JPG, "image/jpeg")
  };
  const r = await c.find({ company: "Brivane", site: "brivane.com" });
  assert.deepEqual(r.picture, { type: "jpg", base64: b64(JPG) });
  assert.ok(!asked.includes("brivane.com/big.png"), asked.join(" "));
  assert.equal(reader.PAGE_MAX, 300 * 1024);
});

test("an image over the image cap is refused", async () => {
  pages["brivane.com"] = {
    "/": html('<link rel="icon" href="/huge.png">'),
    "/huge.png": img(Buffer.concat([PNG, Buffer.alloc(reader.IMAGE_MAX ?? 0, 1)]))
  };
  assert.equal((await c.find({ company: "Brivane", site: "brivane.com" })).picture, null);
});

test("public hosts only: an address, localhost, a reserved name, a host resolving to a private address; nothing is asked", async () => {
  dns["intra.brivane.com"] = [{ address: "10.0.0.5", family: 4 }];
  dns["mixed.brivane.com"] = [
    { address: "84.17.40.12", family: 4 },
    { address: "::1", family: 6 }
  ];
  for (const s of [
    "127.0.0.1",
    "http://[::1]/",
    "localhost",
    "brivane.test",
    "brivane.internal",
    "intra.brivane.com",
    "mixed.brivane.com",
    "https://brivane.com:8443/",
    "ftp://brivane.com/",
    Object.assign(new URL("https://brivane.com/"), { username: "someone" }).href
  ]) {
    const r = await c.find({ company: "Brivane", site: s });
    assert.equal(r.picture, null, s);
    assert.ok(r.via.length > 0);
  }
  assert.deepEqual(asked, []);
});

test("a redirect to a host that is not public is not followed", async () => {
  dns["intra.kadenwyck.com"] = [{ address: "192.168.1.9", family: 4 }];
  pages["kadenwyck.com"] = { "/": { status: 302, location: "https://intra.kadenwyck.com/" } };
  pages["intra.kadenwyck.com"] = {
    "/": html('<link rel="icon" href="/a.png">'),
    "/a.png": img(PNG),
    "/favicon.ico": img(PNG)
  };
  assert.equal((await c.find({ company: "Kadenwyck", site: "kadenwyck.com" })).picture, null);
  assert.ok(!asked.some(a => a.startsWith("intra.")), asked.join(" "));
});

test("the connection's own lookup refuses a private address (the address connected to is the one checked)", async () => {
  assert.equal(typeof reader.checkedLookup, "function", reader.importError);
  assert.ok(reader.checkedLookup && reader.isPublicAddress);
  const look = reader.checkedLookup(async () => [{ address: "127.0.0.1", family: 4 }]);
  const err = await new Promise<Error | null>(r => look("brivane.com", {}, e => r(e)));
  assert.match(String(err?.message), /not public/);
  const ok = reader.checkedLookup(async () => [{ address: "84.17.40.12", family: 4 }]);
  const addr = await new Promise<unknown>(r => ok("brivane.com", {}, (e, a) => r(e ?? a)));
  assert.equal(addr, "84.17.40.12");
  for (const a of ["10.1.2.3", "172.16.0.1", "169.254.1.1", "100.64.0.1", "::ffff:127.0.0.1", "fe80::1", "fd00::1"])
    assert.equal(reader.isPublicAddress(a), false, a);
});

test("no site: no picture, no request; the answer is kept, a second find asks nothing", async () => {
  const r = await c.find({ company: "Brivane", site: null });
  assert.equal(r.picture, null);
  assert.match(r.via, /no web site/);
  assert.equal((await c.find({ company: "Brivane" })).picture, null);
  pages["lumenhal.com"] = { "/": html('<link rel="icon" href="/a.png">'), "/a.png": img(PNG) };
  await c.find({ company: "Lumenhal", site: "lumenhal.com" });
  const n = asked.length;
  assert.deepEqual((await c.find({ company: "Lumenhal", site: "https://lumenhal.com/" })).picture, {
    type: "png",
    base64: b64(PNG)
  });
  assert.equal(asked.length, n);
});

test("a wrong input throws ConnectorError invalid; connect.test answers connected (no key needed)", async () => {
  await assert.rejects(() => c.find({ company: "" }), { code: "invalid" });
  await assert.rejects(() => c.find({ company: "Brivane", site: 7 }), { code: "invalid" });
  assert.deepEqual(await c.connect.test({}), { state: "connected" });
  assert.equal(typeof site.default, "function");
  assert.ok(site.default);
  const made = site.default();
  assert.ok(made.label && typeof made.find === "function");
});
