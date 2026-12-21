#!/usr/bin/env node
/* pnpm run test:connector -- <kind> <name>
   Runs the contract tests of the kind (server/connectors/contract-tests/run.mjs) on the connector
   connectors/<kind>/<name>/ ("fixture": server/connectors/fixtures/<kind>/; a name with a slash: that folder).
   Prints one line per test (pass, or FAIL with the function and the expected shape), then "all pass" and the
   settings line to set, and exits 0; or "<n> of <m> fail" and exits 1. */

import { KINDS } from "../server/connectors/kinds.mjs";
import { runContract } from "../server/connectors/contract-tests/run.mjs";

const [kind, name] = process.argv.slice(2);
if (!KINDS.includes(kind) || !name) {
  console.log(`usage: pnpm run test:connector -- <kind> <name>   (kinds: ${KINDS.join(", ")})`);
  process.exit(2);
}
const results = await runContract(kind, name);
for (const r of results) console.log(r.ok ? `pass  ${r.test}` : `FAIL  ${r.test}: ${r.detail}`);
const failed = results.filter((r) => !r.ok).length;
if (failed) {
  console.log(`${failed} of ${results.length} fail`);
  process.exit(1);
}
console.log("all pass");
console.log(`set in moonshine.settings.yaml, under connectors:   ${kind}: ${name}`);
