/* Work item fn-no-send-guard: no code outside this adapter may reach a Unipile send route.
   Scans every code file under server/ and src/ of the tree (node_modules and this adapter's
   folder excepted) for a Unipile send route written as text, and fails on the first hit.
   Run: node --test server/app/adapters/unipile/tests/no-send-guard.test.ts */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ADAPTER = path.resolve(HERE, "..");
const REPO = path.resolve(ADAPTER, "../../../..");
const ROOTS = ["server", "src"].map(d => path.join(REPO, d));
const CODE = /\.(mjs|cjs|js|ts|tsx|mts|cts|jsx)$/;

/** A Unipile send route as the vendor documents it: start a chat or InMail, send in a chat, invite, send a mail. */
export const SEND_ROUTE_TEXT = /\/api\/v1\/(chats\b|users\/invite\b|emails\b)/;

function* codeFiles(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || full === ADAPTER) continue;
      yield* codeFiles(full);
    } else if (CODE.test(entry.name)) yield full;
  }
}

test("no file outside the Unipile adapter writes a request to a Unipile send route", () => {
  const scanned: string[] = [];
  const hits: string[] = [];
  for (const root of ROOTS) {
    for (const file of codeFiles(root)) {
      scanned.push(file);
      const lines = readFileSync(file, "utf8").split("\n");
      lines.forEach((line, i) => {
        if (SEND_ROUTE_TEXT.test(line))
          hits.push(`${path.relative(REPO, file)}:${i + 1}: ${line.trim().slice(0, 160)}`);
      });
    }
  }
  assert.ok(scanned.length > 50, `the scan read only ${scanned.length} files`);
  assert.deepEqual(hits, [], `a direct send outside the adapter:\n${hits.join("\n")}`);
});
