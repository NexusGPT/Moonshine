#!/usr/bin/env node
/* node scripts/check-invented.mjs <folder> [<folder> ...]
   Reads every name-shaped field of the JSON files under the folders, at any depth (name, firstName, lastName,
   company, employer, client, organisation, organization) and fails on any value not in sample/invented-names.json:
   a company field must be one of its names (or of scan/invented-names-used.json); a name may be a company or a
   person of its people; firstName and lastName must be the first or the last part of one of its people.
   The `name` of an item of a list of values (languages, skills, factors, searches, sequences) is not read.
   Prints one line per value not in the list ("<file>: <path> = <value>") and exits 1, or
   "check-invented: ok, <n> files, <m> names read" and exits 0. */

import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LIST = JSON.parse(readFileSync(path.join(ROOT, "sample/invented-names.json"), "utf8"));
const USED = existsSync(path.join(ROOT, "scan/invented-names-used.json"))
  ? JSON.parse(readFileSync(path.join(ROOT, "scan/invented-names-used.json"), "utf8")).names || []
  : [];
const companies = new Set([...(LIST.names || []), ...USED]);
const people = new Set(LIST.people || []);
const firsts = new Set([...people].map(p => p.split(" ")[0]));
const lasts = new Set([...people].map(p => p.split(" ").slice(1).join(" ")));
const COMPANY = new Set(["company", "employer", "client", "organisation", "organization"]);
const ok = (/** @type {string} */ key, /** @type {string} */ v) => {
  if (COMPANY.has(key)) return companies.has(v);
  if (key === "name") return companies.has(v) || people.has(v);
  if (key === "firstName") return firsts.has(v);
  if (key === "lastName") return lasts.has(v);
  return true;
};
const SHAPED = new Set([...COMPANY, "name", "firstName", "lastName"]);
/* Where a `name` sits tells a value's name from a person's or a company's: in an item of a list under one of these
   keys (a language, a skill, a factor, a search, a sequence) it is the value's own name and is not read. Every other
   name-shaped field of such an item (firstName, company, ...) is still read. */
/** @type {Set<unknown>} */
const VALUE_LISTS = new Set(["languages", "skills", "factors", "searches", "sequences"]);

/** @param {string} dir @returns {string[]} */
function files(dir) {
  const out = [];
  for (const n of readdirSync(dir)) {
    if (n === "node_modules" || n.startsWith(".")) continue;
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) out.push(...files(p));
    else if (n.endsWith(".json")) out.push(p);
  }
  return out;
}

const folders = process.argv.slice(2);
if (!folders.length) {
  console.log("usage: node scripts/check-invented.mjs <folder> [<folder> ...]");
  process.exit(2);
}
const bad = [];
let nfiles = 0,
  nnames = 0;
for (const f of folders.flatMap(d => files(path.resolve(d)))) {
  nfiles++;
  let json;
  try {
    json = JSON.parse(readFileSync(f, "utf8"));
  } catch (e) {
    bad.push(`${path.relative(process.cwd(), f)}: not JSON (${e instanceof Error ? e.message : String(e)})`);
    continue;
  }
  /**
   * @param {unknown} v
   * @param {(string | number)[]} at
   */
  const walk = (v, at, valueItem = false) => {
    if (Array.isArray(v)) v.forEach((x, i) => walk(x, [...at, i], VALUE_LISTS.has(at[at.length - 1])));
    else if (v && typeof v === "object") {
      for (const [k, x] of Object.entries(v)) {
        if (valueItem && k === "name") continue;
        if (SHAPED.has(k) && typeof x === "string" && x.trim()) {
          nnames++;
          if (!ok(k, x))
            bad.push(
              `${path.relative(process.cwd(), f)}: ${[...at, k].join(".")} = ${x} is not in sample/invented-names.json`
            );
        } else walk(x, [...at, k]);
      }
    }
  };
  walk(json, []);
}
for (const b of bad) console.log(b);
if (bad.length) process.exit(1);
console.log(`check-invented: ok, ${nfiles} files, ${nnames} names read`);
