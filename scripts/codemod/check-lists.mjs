#!/usr/bin/env node
// check-lists: public/app/ui/lists.js was carried unchanged (todo functionality-lists-carried).
//   node scripts/codemod/check-lists.mjs --seed <seed tree> --ref <commit>
// 1. the bytes from the line `window.O01LISTS = {` to the end equal the seed's (public/<seed app>/app/ui/lists.js at <ref>);
// 2. the head before that line holds no path (the plan's pattern [A-Za-z0-9_-]+/[A-Za-z0-9_./-]+\.(py|mjs|html), 0 matches);
// 3. the 7 sections the seed's Search start reads are present (the keys of window.O01LISTS in the seed).
// Prints one line per check and "lists: N of 3 checks pass"; exit 1 below 3.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const arg = n => process.argv[process.argv.indexOf(n) + 1];
const seed = arg("--seed"),
  ref = arg("--ref");
if (!process.argv.includes("--seed") || !process.argv.includes("--ref")) {
  console.error("--seed <tree> --ref <commit>");
  process.exit(2);
}
const MARK = "window.O01LISTS = {";
const ours = readFileSync(join(REPO, "public/app/ui/lists.js"));
const seedPath = execFileSync("git", ["-C", seed, "ls-tree", "-r", "--name-only", ref], {
  encoding: "utf8",
  maxBuffer: 1 << 28
})
  .split("\n")
  .find(f => /^public\/[^/]+\/app\/ui\/lists\.js$/.test(f));
const theirs = execFileSync("git", ["-C", seed, "show", `${ref}:${seedPath}`], { maxBuffer: 1 << 28 });
const at = b => b.indexOf(Buffer.from("\n" + MARK)) + 1;
const tailOk = at(ours) > 0 && at(theirs) > 0 && ours.subarray(at(ours)).equals(theirs.subarray(at(theirs)));
console.log(
  `1 bytes from "${MARK}" to the end equal the seed's: ${tailOk ? "yes" : "NO"} (ours ${ours.length - at(ours)} bytes, seed ${theirs.length - at(theirs)} bytes)`
);
const head = ours.subarray(0, at(ours)).toString("utf8");
const paths = head.match(/[A-Za-z0-9_-]+\/[A-Za-z0-9_./-]+\.(py|mjs|html)/g) || [];
console.log(`2 paths in the head: ${paths.length}`);
const keysOf = buf => {
  const box = { window: {} };
  vm.createContext(box);
  vm.runInContext(buf.toString("utf8"), box, { timeout: 5000 });
  return Object.keys(box.window.O01LISTS || {});
};
const want = keysOf(theirs),
  have = new Set(keysOf(ours));
const missing = want.filter(k => !have.has(k));
console.log(
  `3 sections of the seed present: ${want.length - missing.length} of ${want.length}${missing.length ? ` (missing: ${missing.join(", ")})` : ""}`
);
const pass = [tailOk, paths.length === 0, missing.length === 0 && want.length > 0].filter(Boolean).length;
console.log(`lists: ${pass} of 3 checks pass`);
process.exitCode = pass === 3 ? 0 : 1;
