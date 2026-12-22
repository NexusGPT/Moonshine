/* The shared part of the live checks of this connector (carried from the seed's drives drive-renidly-full, -info and -run).
   A live check calls the provider for real and may spend credits: it runs only when the person running it sets
   APP_RENIDLY_API_KEY (never printed), and it is never part of the public checks (no file here is a *.test.mjs).
   Without a key it prints "skipped: no key ..." and exits 0, before any call.
   It prints counts and pass or fail lines only: never a key, a person's name or a record. */

import { protectedPaths } from "../../../../server/connectors/protected.mjs";
import contract from "../../../../server/connectors/contracts/people-search.mjs";
import create, { KEY_VAR } from "../index.mjs";

export async function liveConnector(/** @type {string} */ name) {
  if (!String(process.env[KEY_VAR] || "").trim()) {
    console.log(`skipped: no key (${name} runs only with ${KEY_VAR} set; it calls the provider and may spend credits)`);
    process.exit(0);
  }
  return create({ settings: { liveCheck: name }, env: process.env });
}

let failed = 0;
export function check(/** @type {string} */ what, /** @type {unknown} */ ok, detail = "") {
  if (!ok) failed++;
  console.log(`${ok ? "pass" : "FAIL"}  ${what}${!ok && detail ? `: ${detail}` : ""}`);
}
/** The answer has the contract's shape of `fn` and no protected part. */
export function shaped(/** @type {keyof typeof contract.functions} */ fn, /** @type {unknown} */ out) {
  const p = contract.functions[fn].output.safeParse(out);
  check(`${fn}() answers the contract's shape`, p.success, p.success ? "" : p.error.issues[0]?.message);
  check(`${fn}() answers no private part`, protectedPaths(out).length === 0, protectedPaths(out).join(", "));
}
export function end() {
  console.log(failed ? `${failed} fail` : "all pass");
  process.exit(failed ? 1 : 0);
}
