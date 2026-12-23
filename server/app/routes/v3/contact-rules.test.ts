/* GET /api/v3/rules/contact is mounted (server/app/routes/v3/contact-rules.ts re-exports server/app/rules/route.ts):
   the rules of contact as the reader answers them, here the settings' first values (no saved team value). The database
   is a fake in memory; the caller is the in-process test's headers. */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { portOf } from "../../../port-of.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const { fakeDb } = await import(pathToFileURL(path.join(here, "../../adapters/providers/fixtures/fakes.ts")).href);
const { createAppRouter } = await import(pathToFileURL(path.join(here, "../../router.ts")).href);

const servers: http.Server[] = [];
after(async () => {
  for (const s of servers) await new Promise(ok => s.close(ok));
});

test("the Team screen's rules of contact are answered, not 404", async () => {
  const router = await createAppRouter({ db: fakeDb(), twin: false, roots: [here] });
  const s = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
  await new Promise(ok => s.listen(0, "127.0.0.1", () => ok(undefined)));
  servers.push(s);
  const r = await fetch(`http://127.0.0.1:${portOf(s)}/api/v3/rules/contact`, {
    headers: { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-inv-lead" }
  });
  const text = await r.text();
  assert.equal(r.status, 200, text);
  const body = JSON.parse(text);
  assert.equal(typeof body.daysBetweenContacts, "number", text);
  assert.equal(typeof body.contactOwnClientsPeople, "boolean", text);
});
