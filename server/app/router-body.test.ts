/* The size of a request body: 1 MB, or the route's own bodyLimit. The shared documents of the screens have a larger one:
   a sequence of 2 000 people is over 1 MB, and a refused save would lose what the person did.
   Run: node --test server/app/router-body.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createAppRouter } from "./router.ts";
import { createDatabase } from "./db/index.ts";
import { TEST_SERVER } from "./db/test-server.ts";
import { portOf } from "../port-of.ts";
import { DOC_LIMIT, routes } from "./routes/v3/state.ts";

test("a body over 1 MB is refused, except on a route with a larger bodyLimit; a document's save has one", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "ms-body-"));
  writeFileSync(
    path.join(root, "sizes.mjs"),
    `const handler = async ctx => ({ read: (await ctx.readJson()).text.length });
     export const routes = [
       { method: "PUT", path: "/api/plain", handler },
       { method: "PUT", path: "/api/large", bodyLimit: 3 * 1048576, handler }
     ];`
  );
  const db = createDatabase({ connectionString: TEST_SERVER, applicationName: "router-body-test" });
  const app = await createAppRouter({ db, roots: [root] });
  const server = http.createServer((q, s) => void app.handle(q, s, new URL(q.url ?? "/", "http://x")));
  await new Promise<void>(ok => server.listen(0, "127.0.0.1", () => ok()));
  const put = async (at: string, size: number) =>
    (
      await fetch(`http://127.0.0.1:${portOf(server)}${at}`, {
        method: "PUT",
        body: JSON.stringify({ text: "x".repeat(size) })
      })
    ).status;
  try {
    assert.equal(await put("/api/plain", 1000), 200);
    assert.equal(await put("/api/plain", 1_048_600), 400);
    assert.equal(await put("/api/large", 1_300_000), 200);
  } finally {
    server.closeAllConnections();
    server.close();
    await db.close();
    rmSync(root, { recursive: true });
  }
  assert.ok(DOC_LIMIT > 8 * 1_048_576);
  assert.equal(routes.find(r => r.method === "PUT")?.bodyLimit, DOC_LIMIT);
});
