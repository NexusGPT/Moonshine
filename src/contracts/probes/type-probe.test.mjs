// Runs the type-level probe type-probe.ts with the pinned TypeScript (package.json devDependencies, typescript 5.9.3).
// Its head asks for a strict tsc check: each illegal state there must NOT compile, so each line after
// an @ts-expect-error marker must fail to type; tsc exits 0 only when every marker is used and every legal line types.
// The repository has no tsconfig, so the options are given here: strict, module and resolution nodenext, target
// es2022, .ts imports allowed, no output.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../", import.meta.url)); // the repository: this file is src/contracts/probes/
const tsc = `${root}node_modules/typescript/bin/tsc`;
const probe = fileURLToPath(new URL("./type-probe.ts", import.meta.url));

test("the type probe: every illegal state of type-probe.ts is refused by tsc, every legal one types", () => {
  assert.ok(existsSync(tsc), "the pinned typescript is installed (pnpm install --frozen-lockfile)");
  const r = spawnSync(
    process.execPath,
    [
      tsc,
      "--noEmit",
      "--strict",
      "--skipLibCheck",
      "--module",
      "nodenext",
      "--moduleResolution",
      "nodenext",
      "--target",
      "es2022",
      "--allowImportingTsExtensions",
      probe
    ],
    { cwd: root, encoding: "utf8" }
  );
  assert.equal(r.status, 0, `tsc on type-probe.ts:\n${r.stdout}${r.stderr}`);
});
