// The LinkedIn sign-in's return address (redirect_uri of POST <base>/auth/link): https for a host that is not localhost or 127.0.0.1, with no
// setting (seen online 7 Dec 18:06: Unipile answered 400 "redirect_uri must use the https scheme", the edge sends no x-forwarded-proto);
// localhost keeps what it has; the setting APP_UNIPILE_REDIRECT wins. Unipile is a FAKE on a free local port that keeps each body it gets;
// the key file named here does not exist and the key is invented; any fetch outside 127.0.0.1 throws.
import { test, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { portOf } from "../../../../../server/port-of.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const { ApiError } = await import(pathToFileURL(path.join(here, "../../../../../server/app/router.ts")).href);
const U = await import(pathToFileURL(path.join(here, "unipile.ts")).href);
const ENV = [U.BASE_VAR, U.KEY_FILE_VAR, U.KEY_VAR, U.REDIRECT_VAR];
const saved: { [name: string]: string | undefined } = {},
  bodies: { redirect_uri: string }[] = [];
const realFetch = globalThis.fetch;
let server, base;
before(async () => {
  for (const k of ENV) saved[k] = process.env[k];
  server = http.createServer((req, res) => {
    let t = "";
    req.on("data", c => {
      t += c;
    });
    req.on("end", () => {
      bodies.push(JSON.parse(t || "{}"));
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ object: "HostedAuthLink", link: "https://invented.invalid/unipile.com/link" }));
    });
  });
  await new Promise(ok => server.listen(0, "127.0.0.1", () => ok(undefined)));
  base = `http://127.0.0.1:${portOf(server)}/v2`;
});
after(async () => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  await new Promise(ok => server.close(ok));
});
beforeEach(() => {
  bodies.length = 0;
  for (const k of ENV) delete process.env[k];
  process.env[U.BASE_VAR] = base;
  process.env[U.KEY_FILE_VAR] = path.join(here, "no-such-unipile-key-file");
  process.env[U.KEY_VAR] = "invented-unipile-key-0001";
  globalThis.fetch = async (url, init) => {
    if (/^https?:\/\/127\.0\.0\.1[:/]/.test(String(url))) return realFetch(url, init);
    throw new Error("an outside call in a test: refused");
  };
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

const connect = U.routes.find(r => r.method === "POST" && r.path === "/api/v3/unipile/connect");
/** The redirect_uri the route sends for a request with these headers (the server itself speaks plain http, as behind the edge). */
async function redirectFor(headers) {
  const host = headers.host || "localhost:5173";
  const ctx = {
    req: { headers: { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-o11", ...headers } },
    res: {},
    url: new URL(`http://${host}/api/v3/unipile/connect`),
    requestId: "o11",
    twin: false,
    readJson: async () => ({ provider: "LINKEDIN" }),
    fail: (c, m, f = null) => {
      throw new ApiError(c, m, f);
    }
  };
  await connect.handler(ctx);
  return bodies[bodies.length - 1].redirect_uri;
}
const TAIL = "/app/ui/index.html?view=o01-connections";

test("O11 a public host with no x-forwarded-proto: the return address is https", async () => {
  assert.equal(await redirectFor({ host: "app.invented.example" }), "https://app.invented.example" + TAIL);
});
test("O11 a public host named by x-forwarded-host, the edge saying http: still https", async () => {
  assert.equal(
    await redirectFor({
      host: "10.0.0.7:8080",
      "x-forwarded-host": "app.invented.example",
      "x-forwarded-proto": "http"
    }),
    "https://app.invented.example" + TAIL
  );
});
test("O11 localhost and 127.0.0.1 keep what they have today", async () => {
  assert.equal(await redirectFor({ host: "localhost:5173" }), "http://localhost:5173" + TAIL);
  assert.equal(await redirectFor({ host: "127.0.0.1:8787" }), "http://127.0.0.1:8787" + TAIL);
  assert.equal(
    await redirectFor({ host: "localhost:5173", "x-forwarded-proto": "https" }),
    "https://localhost:5173" + TAIL
  );
});
test("O11 the setting APP_UNIPILE_REDIRECT wins", async () => {
  process.env[U.REDIRECT_VAR] = "http://app.invented.example/back";
  assert.equal(await redirectFor({ host: "app.invented.example" }), "http://app.invented.example/back");
});
