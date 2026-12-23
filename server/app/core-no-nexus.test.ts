/* The core reaches Nexus only through a connector the settings chose (connectors/ai-steps/nexus, connectors/sign-in/nexus,
   connectors/people-search/nexus-similar, and the shared Nexus client under connectors/_lib that they use). This test reads every
   code file of the core (server/app, server/ai, server/connectors, public, scripts) and fails, naming the file and the
   line, when one imports the Nexus client: a static import, an export-from, a dynamic import() or a require().
   WAITING lists the imports that are known and wait for another part of the code; an entry that no longer imports
   the client fails too, so the list only shrinks.
   Run: node --test server/app/core-no-nexus.test.ts */

import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CORE = ["server/app", "server/ai", "server/connectors", "public", "scripts"];
const CODE = /\.(m?js|cjs|ts|html)$/;
/** This file: its own examples of imports are text, not imports. */
const SELF = "server/app/core-no-nexus.test.ts";

/* The client's folder name, put together so that this file's own text names no import of it. */
const CLIENT = ["nexus", "client"].join("-");
const LIB = ["_lib", "nexus"].join("/");
/** A module name that is the Nexus client: its folder under connectors/_lib, or any Nexus path under _lib. */
export const isNexusClient = spec => spec.split("/").includes(CLIENT) || spec.includes(LIB);

const SPEC = [
  /\bimport\s+(?:[^"'`;]*?\s+from\s+)?["']([^"']+)["']/g,
  /\bexport\s+[^"'`;]*?\s+from\s+["']([^"']+)["']/g,
  /\bimport\s*\(\s*["'`]([^"'`]+)["'`]\s*\)/g,
  /\brequire\s*\(\s*["'`]([^"'`]+)["'`]\s*\)/g
];

/** Every import of the Nexus client in one file's text: [{ line, spec }]. */
export function nexusImports(text) {
  const out: { line: number; spec: string }[] = [];
  for (const re of SPEC) {
    for (const m of text.matchAll(re)) {
      if (!isNexusClient(m[1])) continue;
      out.push({ line: text.slice(0, m.index).split("\n").length, spec: m[1] });
    }
  }
  return out.sort((a, b) => a.line - b.line);
}

function* walk(rel) {
  const abs = path.join(ROOT, rel);
  if (!existsSync(abs)) return;
  for (const name of readdirSync(abs)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const r = `${rel}/${name}`;
    if (statSync(path.join(ROOT, r)).isDirectory()) yield* walk(r);
    else if (CODE.test(name) && r !== SELF) yield r;
  }
}

/** Known imports that wait for another part of the code: file -> the reason. */
const WAITING: Record<string, string> = {};

test("the matcher finds each form of import of the Nexus client, and nothing else", () => {
  const text = [
    `import { runTask } from "../../connectors/_lib/${CLIENT}/index.mjs";`,
    `export { runTask } from "../../../connectors/_lib/${CLIENT}/index.mjs";`,
    `const m = await import("../connectors/_lib/${CLIENT}/config.ts");`,
    `const c = require("../../connectors/${LIB}/client.js");`,
    `import "../connectors/_lib/${CLIENT}/errors.mjs";`,
    'import { runStep } from "../../ai/step.ts";',
    'import x from "../connectors/ai-steps/nexus/index.ts";',
    `// the words ${CLIENT} in a comment are not an import`
  ].join("\n");
  assert.deepEqual(
    nexusImports(text).map(x => x.line),
    [1, 2, 3, 4, 5]
  );
});

test("no core file imports the Nexus client", () => {
  const found: { file: string; line: number; spec: string }[] = [];
  for (const dir of CORE)
    for (const f of walk(dir)) {
      for (const hit of nexusImports(readFileSync(path.join(ROOT, f), "utf8"))) found.push({ file: f, ...hit });
    }
  const bad = found.filter(x => !WAITING[x.file]);
  assert.deepEqual(
    bad.map(x => `${x.file}:${x.line} imports ${x.spec}`),
    [],
    "a core file imports the Nexus client: run the call through its connector"
  );
  const stale = Object.keys(WAITING).filter(f => !found.some(x => x.file === f));
  assert.deepEqual(stale, [], "these files no longer import the Nexus client: take them off WAITING");
});
