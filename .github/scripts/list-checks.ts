#!/usr/bin/env node
/* The lists the public checks run over, read from the tree at run time (a new connector or AI step is checked with
   no edit of the workflow).

     node .github/scripts/list-checks.ts matrix            prints kinds=, steps= and parts=<JSON list> (for $GITHUB_OUTPUT)
     node .github/scripts/list-checks.ts contracts <kind>  runs the contract tests (scripts/test-connector.ts) of the
                                                            kind's fixture and of every folder connectors/<kind>/<name>/,
                                                            then prints "<kind>: <n> of <m> connectors pass"
   Exit 0 all pass, 1 a connector failed, 2 wrong use. A folder whose name starts with _ or . is shared code, not a
   connector. */

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { KINDS } from "../../server/connectors/kinds.ts";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const folders = dir =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true })
        .filter(d => d.isDirectory() && !/^[_.]/.test(d.name))
        .map(d => d.name)
        .sort()
    : [];

const [what, kind] = process.argv.slice(2);
if (what === "matrix") {
  console.log(`kinds=${JSON.stringify(KINDS)}`);
  console.log(`steps=${JSON.stringify(folders(path.join(REPO, "ai-steps")))}`);
  console.log(`parts=${JSON.stringify(["1/3", "2/3", "3/3"])}`); // the click tests, in parts that run at the same time
} else if (what === "contracts") {
  if (!KINDS.includes(kind)) {
    console.log(`unknown kind ${kind}; kinds: ${KINDS.join(", ")}`);
    process.exit(2);
  }
  const names = ["fixture", ...folders(path.join(REPO, "connectors", kind))];
  let passed = 0;
  for (const name of names) {
    console.log(`== ${kind} ${name}`);
    const r = spawnSync(process.execPath, [path.join(REPO, "scripts/test-connector.ts"), kind, name], {
      cwd: REPO,
      encoding: "utf8"
    });
    process.stdout.write(r.stdout + r.stderr);
    if (r.status === 0) passed++;
  }
  console.log(`${kind}: ${passed} of ${names.length} connectors pass`);
  process.exit(passed === names.length ? 0 : 1);
} else {
  console.log("usage: node .github/scripts/list-checks.ts matrix | contracts <kind>");
  process.exit(2);
}
