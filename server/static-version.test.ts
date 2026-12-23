/* Versioned screen file addresses (server/static-version.ts and the static part of server/server.ts).
   Part one runs the module's pure functions on a temp folder: local script and stylesheet addresses get
   ?v=<first 10 hex of the sha1 of the file>, the same content keeps its version, a changed content gets
   another, an outside, data:, query or missing address stays as it is, and every other byte of the page
   is kept. Part two starts the real server (server/server.ts) on a free port with no database and no
   Nexus key (no outside call), and asks it for the screen page and a script, with and without ?v=.
   It needs the built folder dist/ (pnpm test builds it).
   Run: node --test server/static-version.test.ts  (or, to test another module: node server/static-version.test.ts <a static-version.ts>) */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import http from "node:http";
import net from "node:net";
import crypto from "node:crypto";
import { spawn, type ChildProcess } from "node:child_process";
import { pathToFileURL, fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(HERE);
const arg = process.argv.slice(2).find(a => a.endsWith(".ts") && !a.endsWith(".test.ts"));
const file = arg ? path.resolve(arg) : path.join(HERE, "static-version.ts");
const M = await import(pathToFileURL(file).href);
const sha10 = b => crypto.createHash("sha1").update(b).digest("hex").slice(0, 10);

/* ---------------- part one: the module ---------------- */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "static-version-"));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const put = (rel, body) => {
  const f = path.join(tmp, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, body);
  return f;
};
put("app/ui/a.js", "console.log('a');\n");
put("app/_kit/b.js", "console.log('b');\n");
put("app/ui/s.css", "body{color:red}\n");
put("app/_kit/k.css", "p{margin:0}\n");
const PAGE = "/app/ui/index.html";
const run = (html, versionOf = M.createVersioner(fs)) => M.versionHtml(html, { pagePath: PAGE, root: tmp, versionOf });

test("a page with two local scripts and one stylesheet gets three versioned addresses", () => {
  const html = '<link rel="stylesheet" href="s.css"><script src="a.js"></script><script src="/app/_kit/b.js"></script>';
  const out = run(html);
  const va = sha10(fs.readFileSync(path.join(tmp, "app/ui/a.js")));
  const vb = sha10(fs.readFileSync(path.join(tmp, "app/_kit/b.js")));
  const vs = sha10(fs.readFileSync(path.join(tmp, "app/ui/s.css")));
  assert.equal(
    out,
    `<link rel="stylesheet" href="s.css?v=${vs}"><script src="a.js?v=${va}"></script><script src="/app/_kit/b.js?v=${vb}"></script>`
  );
  assert.equal((out.match(/\?v=[0-9a-f]{10}"/g) || []).length, 3);
  const rel = run('<script src="../_kit/b.js"></script><link href="../_kit/k.css" rel="stylesheet">');
  assert.equal(
    rel,
    `<script src="../_kit/b.js?v=${vb}"></script><link href="../_kit/k.css?v=${sha10(fs.readFileSync(path.join(tmp, "app/_kit/k.css")))}" rel="stylesheet">`,
    "a ../ address resolves like the browser does"
  );
});

test("the same content gives the same version, a changed content another; a file is hashed once while unchanged", () => {
  const f = put("app/ui/c.js", "one\n");
  const versionOf = M.createVersioner(fs);
  const v1 = run('<script src="c.js"></script>', versionOf);
  const v2 = run('<script src="c.js"></script>', versionOf);
  assert.equal(v1, v2);
  assert.match(v1, /\?v=[0-9a-f]{10}"/);
  if (versionOf.hashCount)
    assert.equal(versionOf.hashCount(), 1, "hashed once while size and change time stay the same");
  put("app/ui/c.js", "two, longer\n");
  const later = new Date(Date.now() + 5000);
  fs.utimesSync(f, later, later);
  const v3 = run('<script src="c.js"></script>', versionOf);
  assert.notEqual(v3, v1, "a changed content gives another version");
  assert.equal(v3, `<script src="c.js?v=${sha10("two, longer\n")}"></script>`);
  put("app/ui/d.js", "two, longer\n");
  assert.equal(
    run('<script src="d.js"></script>', versionOf),
    `<script src="d.js?v=${sha10("two, longer\n")}"></script>`,
    "the same content in another file gives the same version"
  );
});

test("an outside address, a data: address, an address with a query and a missing file stay unchanged", () => {
  const keep = [
    '<script src="https://cdn.example.test/x.js"></script>',
    '<script src="http://cdn.example.test/x.js"></script>',
    '<script src="//cdn.example.test/x.js"></script>',
    '<script src="data:text/javascript,1;x.js"></script>',
    '<link rel="stylesheet" href="data:text/css,p{}.css">',
    '<script src="a.js?x=1"></script>',
    '<link rel="stylesheet" href="s.css?v=old">',
    '<script src="missing.js"></script>',
    '<link rel="stylesheet" href="/app/missing.css">',
    '<script src="a.css"></script>',
    '<a href="s.css">s</a>'
  ];
  for (const h of keep) assert.equal(run(h), h, h);
});

test("the page outside the addresses is byte-equal (bytes that are not UTF-8 included)", () => {
  const head = Buffer.from(
    '<!doctype html>\n<html lang="fr"><head><meta charset="utf-8"><title>Été · ✓</title>\r\n  <link  rel="stylesheet"\n href=\'s.css\' >'
  );
  const odd = Buffer.from([0xff, 0xfe, 0x80, 0x0a]);
  const tail = Buffer.from(
    '<script src="a.js" defer></script><script src="https://x.example.test/y.js"></script>\n<!-- <script src="a.js"> -->\n</body></html>\n'
  );
  const bytes = Buffer.concat([head, odd, tail]);
  const out = M.versionPageBytes(bytes, { pagePath: PAGE, root: tmp, versionOf: M.createVersioner(fs) });
  const n = (out.toString("latin1").match(/\?v=[0-9a-f]{10}/g) || []).length;
  assert.ok(n >= 2, "the addresses were versioned (" + n + ")");
  const stripped = Buffer.from(out.toString("latin1").replace(/\?v=[0-9a-f]{10}/g, ""), "latin1");
  assert.ok(stripped.equals(bytes), "removing the versions gives back the exact bytes");
  assert.equal(out.length, bytes.length + 13 * n);
});

/* ---------------- part two: the real server ---------------- */
const DIST = path.join(ROOT, "dist");
const freePort = () =>
  new Promise((ok, no) => {
    const s = net.createServer();
    s.once("error", no);
    s.listen(0, () => {
      const a = s.address();
      const p = typeof a === "object" && a ? a.port : 0;
      s.close(() => ok(p));
    });
  });
let server: ChildProcess | null = null,
  base: string | null = null;
async function startServer() {
  if (base) return base;
  const port = await freePort();
  // No database and no usable Nexus key: a placeholder key aimed at a closed local port, so nothing reaches outside.
  const env = {
    ...process.env,
    PORT: String(port),
    DATABASE_URL: "",
    MOONSHINE_TEST_HOOKS: "1" /* no database: allowed only under the test switch */,
    NEXUS_API_KEY: "nxs_placeholder_not_a_key",
    NEXUS_BASE_URL: "http://127.0.0.1:9",
    NODE_ENV: "development"
  };
  const child = spawn(process.execPath, ["--no-warnings", path.join(ROOT, "server", "server.ts")], {
    cwd: ROOT,
    env,
    stdio: ["ignore", "pipe", "pipe"]
  });
  server = child;
  let log = "";
  await new Promise((ok, no) => {
    const t = setTimeout(() => no(new Error("the server did not start in 20 s:\n" + log)), 20000);
    const on = d => {
      log += d;
      if (log.includes(`on :${port}`)) {
        clearTimeout(t);
        ok(undefined);
      }
    };
    child.stdout.on("data", on);
    child.stderr.on("data", on);
    child.once("exit", c => {
      clearTimeout(t);
      no(new Error("the server exited " + c + ":\n" + log));
    });
  });
  base = `http://127.0.0.1:${port}`;
  return base;
}
after(() => {
  if (server) server.kill("SIGTERM");
});

test("the screen page is answered no-cache, its local addresses versioned by the file the server sends", async () => {
  const b = await startServer();
  const health = await (await fetch(b + "/api/healthz")).json();
  assert.equal(health.uiBuilt, true, "the health answer knows the screens are built");
  const r = await fetch(b + "/app/ui/index.html");
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("cache-control"), "no-cache");
  const body = Buffer.from(await r.arrayBuffer());
  const html = body.toString("latin1");
  const srcs = [...html.matchAll(/<script\b[^>]*\ssrc="([^"]+)"/g)].map(m => m[1]);
  assert.ok(srcs.length > 0);
  // a built file has its version in its name; every other address carries it
  for (const s of srcs.filter(x => !x.startsWith("/assets/"))) {
    const m = s.match(/^([^?]+)\?v=([0-9a-f]{10})$/);
    assert.ok(m, "versioned: " + s);
    const f = path.join(DIST, new URL(m[1], "http://x/app/ui/index.html").pathname);
    assert.equal(m[2], sha10(fs.readFileSync(f)), "the version is the sha1 of " + m[1]);
  }
  const plain = fs.readFileSync(path.join(DIST, "app", "ui", "index.html"));
  assert.ok(
    Buffer.from(html.replace(/\?v=[0-9a-f]{10}/g, ""), "latin1").equals(plain),
    "the page is byte-equal outside the addresses"
  );
});

test("a request with ?v= serves the same bytes as without", async () => {
  const b = await startServer();
  for (const p of ["/app/_kit/connect-kit.js"]) {
    const a = await fetch(b + p),
      q = await fetch(b + p + "?v=0123456789");
    assert.equal(a.status, 200);
    assert.equal(q.status, 200);
    const ab = Buffer.from(await a.arrayBuffer()),
      qb = Buffer.from(await q.arrayBuffer());
    assert.ok(ab.equals(fs.readFileSync(path.join(DIST, p))), "without ?v= the file itself");
    assert.ok(qb.equals(ab), "with ?v= the same bytes: " + p);
    assert.equal(q.headers.get("content-type"), a.headers.get("content-type"));
  }
});

test("an address that is not one is refused, and the server stays up", async () => {
  const b = await startServer();
  // node:http sends the path as it is written; fetch would mend it
  const status = await new Promise((ok, no) =>
    http.get({ port: new URL(b).port, host: "127.0.0.1", path: "//" }, r => ok(r.resume().statusCode)).once("error", no)
  );
  assert.equal(status, 400);
  assert.equal((await fetch(b + "/api/healthz")).status, 200);
});
