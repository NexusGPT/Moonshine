/* Unit tests for the in-process-database predicate (scripts/inprocess-db.mjs) — the
   precheck step that keeps a second source of truth off the app container.

   Runs under node's own test runner (`pnpm test`) — no browser, no build.

   The case that decides whether this gate is usable at all is "devDependencies are
   exempt": a PGLite dev twin for credential-free local parity is explicitly permitted,
   and a gate that refuses correct work gets deleted, after which the real violations
   flow again. The case that decides whether it is worth having is "fires with no store
   file on disk" — the measured defect left nothing for a working-tree scan to find. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import {
  DUAL_MODE_DB_PACKAGES,
  dualModeDbDependencies,
  dualModeDbMessage,
  INPROCESS_DB_PACKAGES,
  inprocessDbDependencies,
  inprocessDbMessage,
} from "../../scripts/inprocess-db.mjs";

type Manifest = Record<string, unknown>;

const made: string[] = [];
function repo(manifest: Manifest | null, at = "package.json", raw?: string): string {
  const dir = mkdtempSync(path.join(tmpdir(), "inprocdb-"));
  made.push(dir);
  if (manifest !== null || raw !== undefined) {
    const p = path.join(dir, at);
    mkdirSync(path.dirname(p), { recursive: true });
    writeFileSync(p, raw ?? JSON.stringify(manifest));
  }
  return dir;
}
const names = (hits: { pkg: string }[]) => hits.map((h) => h.pkg).sort();

test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }); });

test("runtime dependencies are the observable", () => {
  assert.deepEqual(
    names(inprocessDbDependencies(repo({ dependencies: { "@electric-sql/pglite": "^0.2.0" } }))),
    ["@electric-sql/pglite"],
  );
  // optionalDependencies install at runtime, so they reach the image identically.
  assert.deepEqual(
    names(inprocessDbDependencies(repo({ optionalDependencies: { duckdb: "^1.0.0" } }))),
    ["duckdb"],
  );
});

test("devDependencies are exempt — the permitted LOCAL-ONLY dev twin", () => {
  // Refusing this would refuse correct work, and a gate that does that gets removed.
  assert.deepEqual(inprocessDbDependencies(repo({ devDependencies: { "@electric-sql/pglite": "^0.2.0" } })), []);
  assert.deepEqual(inprocessDbDependencies(repo({ peerDependencies: { "better-sqlite3": "^11.0.0" } })), []);
});

test("the same engine in both sections still reports the runtime one", () => {
  const hits = inprocessDbDependencies(repo({
    dependencies: { lowdb: "^7.0.0" },
    devDependencies: { lowdb: "^7.0.0" },
  }));
  assert.equal(hits.length, 1);
  assert.equal(hits[0].section, "dependencies");
});

test("clients are never engines — they talk to a store that outlives the container", () => {
  assert.deepEqual(inprocessDbDependencies(repo({
    dependencies: { pg: "^8.0.0", mysql2: "^3.0.0", redis: "^4.0.0", mongoose: "^8.0.0" },
  })), []);
  // The starter's own runtime set must stay clean, react-query included.
  assert.deepEqual(inprocessDbDependencies(repo({
    dependencies: { "@tanstack/react-query": "^5.101.4", zod: "^3.23.0", react: "^18.3.1" },
  })), []);
});

test("matching is by exact name, never substring", () => {
  assert.deepEqual(inprocessDbDependencies(repo({
    dependencies: { "eslint-plugin-sqlite-lint": "^1.0.0", "pglite-utils-fake": "^1.0.0" },
  })), []);
});

test("fires with NO store file on disk — the working-tree scan's blind spot", () => {
  // The whole reason the predicate reads the manifest: the measured PGLite projection
  // lived only in the container's memory and left nothing to stat.
  const dir = repo({ dependencies: { "@electric-sql/pglite": "^0.2.0" } });
  assert.equal(inprocessDbDependencies(dir).length, 1);
});

test("a nested server manifest is read; node_modules never is", () => {
  assert.deepEqual(
    names(inprocessDbDependencies(repo({ dependencies: { nedb: "^1.8.0" } }, "server/package.json"))),
    ["nedb"],
  );
  assert.deepEqual(
    inprocessDbDependencies(repo({ dependencies: { pglite: "^1.0.0" } }, "node_modules/x/package.json")),
    [],
  );
});

test("an unreadable manifest yields no opinion, never a crash and never a pass", () => {
  assert.deepEqual(inprocessDbDependencies(repo(null, "package.json", "{ not json ")), []);
  assert.deepEqual(inprocessDbDependencies(repo(null, "package.json", "[1,2,3]")), []);
  assert.deepEqual(inprocessDbDependencies(repo({ dependencies: "pglite" })), []);
  assert.deepEqual(inprocessDbDependencies(repo(null)), []);
});

test("the message names the package, the manifest, the section and both ways out", () => {
  const msg = inprocessDbMessage([{ pkg: "@electric-sql/pglite", manifest: "package.json", section: "dependencies" }]);
  assert.match(msg, /@electric-sql\/pglite/);
  assert.match(msg, /package\.json, dependencies/);
  assert.match(msg, /devDependencies/);          // way out 1: the local twin
  assert.match(msg, /Read-path:/);               // way out 2: home it in a managed store
  assert.match(msg, /never the lockfile/);       // the limit is stated, not implied
});

test("the engine list covers the families that actually ship", () => {
  for (const p of ["@electric-sql/pglite", "better-sqlite3", "duckdb", "lowdb", "classic-level", "pouchdb"]) {
    assert.ok(INPROCESS_DB_PACKAGES.has(p), p);
  }
  for (const p of ["pg", "redis", "mysql2", "@tanstack/react-query"]) {
    assert.ok(!INPROCESS_DB_PACKAGES.has(p), p);
  }
});

test("every entry names a package that exists and is actually an engine", () => {
  // Two entries were wrong on the first pass and both are pinned here by name,
  // because the failure is silent in opposite directions:
  //   `loki` is Storybook visual-regression tooling — listing it REFUSES correct
  //   work, which is how a gate gets switched off.
  //   `pglite` does not exist on npm — listing it can never match, so it pads
  //   the list and implies coverage that is not there.
  assert.ok(!INPROCESS_DB_PACKAGES.has("loki"), "loki is Storybook tooling, not a database");
  assert.ok(!INPROCESS_DB_PACKAGES.has("pglite"), "pglite is not a real npm package");
  assert.ok(INPROCESS_DB_PACKAGES.has("lokijs"), "lokijs IS the database");
  assert.ok(INPROCESS_DB_PACKAGES.has("@lokidb/loki"), "@lokidb/loki is its successor");
  assert.ok(INPROCESS_DB_PACKAGES.has("@electric-sql/pglite"), "the real PGlite package");
});

test("a Storybook loki dependency does not fail the gate", () => {
  // The end-to-end shape of the false positive, not just the set membership.
  assert.deepEqual(inprocessDbDependencies(repo({ dependencies: { loki: "^0.35.0" } })), []);
});

test("a remote Turso driver does not fail the gate", () => {
  // `@libsql/client` is the libSQL driver and remote (`libsql://…`) is its documented
  // purpose — the same shape as `pg` and `redis`, which are never denied. Denying it
  // refuses correct work, and the manifest cannot see the URL that would say otherwise.
  assert.deepEqual(inprocessDbDependencies(repo({ dependencies: { "@libsql/client": "^0.15.0" } })), []);
  assert.ok(!INPROCESS_DB_PACKAGES.has("@libsql/client"), "the driver is not unconditionally in-process");
});

test("the engine `libsql` declared DIRECTLY is still denied", () => {
  // The dual-mode carve-out is for the DRIVER, not for the engine it depends on.
  // `libsql` is "a better-sqlite3 compatible API" and has no remote-only mode.
  assert.deepEqual(
    names(inprocessDbDependencies(repo({ dependencies: { libsql: "^0.5.0" } }))),
    ["libsql"],
  );
});

test("a dual-mode driver is reported as an advisory, in the runtime sections only", () => {
  assert.deepEqual(
    names(dualModeDbDependencies(repo({ dependencies: { "@libsql/client": "^0.15.0" } }))),
    ["@libsql/client"],
  );
  assert.deepEqual(
    names(dualModeDbDependencies(repo({ optionalDependencies: { "@libsql/client": "^0.15.0" } }))),
    ["@libsql/client"],
  );
  // Same exemption as the deny scan — a local-only dev twin is permitted and silent.
  assert.deepEqual(dualModeDbDependencies(repo({ devDependencies: { "@libsql/client": "^0.15.0" } })), []);
  // And a genuine engine is not double-reported as merely dual-mode.
  assert.deepEqual(dualModeDbDependencies(repo({ dependencies: { "@electric-sql/pglite": "^0.2.0" } })), []);
});

test("the two sets are disjoint — no package is both denied and advised", () => {
  // A name in both would deny and then print a note telling the reader it is fine.
  for (const p of DUAL_MODE_DB_PACKAGES) {
    assert.ok(!INPROCESS_DB_PACKAGES.has(p), `${p} is in both sets`);
  }
});

test("the advisory reads as a question, never as a finding", () => {
  const msg = dualModeDbMessage([{ pkg: "@libsql/client", manifest: "package.json", section: "dependencies" }]);
  assert.match(msg, /@libsql\/client/);
  assert.match(msg, /package\.json, dependencies/);
  assert.match(msg, /NOT flagged/);        // remote use is correct and is told so
  assert.match(msg, /Confirm the connection URL/);  // the one action the reader can take
  assert.match(msg, /Read-path:/);
});
