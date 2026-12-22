#!/usr/bin/env node
/* node scripts/check-code-rules.mjs [--update]
   The code rules of AGENTS.md that a scan can check. Each rule counts its findings per file. A file may hold no
   more findings than scripts/code-rules-baseline.json allows: the counts of the files as they were when the rule came
   in. A file the baseline does not name allows 0, so new code meets every rule from its first line
   (scripts/lib/ratchet.mjs: a count under its allowance fails until --update lowers it).
   Prints one PASS or FAIL line per rule; exits 1 when one fails. */

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
/** @import { Counts } from "./lib/ratchet.mjs" */
import { ratchet } from "./lib/ratchet.mjs";
import { codeLinesOf, typeEscapesOf } from "./lib/source-text.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASELINE = path.join(ROOT, "scripts/code-rules-baseline.json");
const MAX_LINES = 800;

const isCode = (/** @type {string} */ f) => /\.(mjs|js|ts|mts)$/.test(f);
const isScreen = (/** @type {string} */ f) => f.startsWith("public/") && f.endsWith(".js");
const isRoute = (/** @type {string} */ f) =>
  f.startsWith("server/app/routes/") && /\.(ts|mjs)$/.test(f) && !f.endsWith(".test.mjs");
const count = (/** @type {string} */ text, /** @type {RegExp} */ re) => (text.match(re) || []).length;
/* The comments of a file: block comments and line comments (a "//" inside a string can be read as one; it only adds). */
const commentsOf = (/** @type {string} */ text) => (text.match(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g) || []).join("\n");

/** @typedef {{ id: string, says: string, applies(f: string): boolean, count(t: string, f: string): number }} Rule */
/** The rules: id, what it says, the files it reads, and the number of findings in one file's text. */
/** The body reads of a route's text that no zod parse takes in the same statement or the 7 lines after it.
    @param {string} t */
function unparsedReads(t) {
  const lines = t.split("\n");
  return lines.reduce((n, l, i) => {
    const reads = count(l, /\breadJson\(\)/g);
    const parsed = /\bbodyOf\(|\bparseActionInput\(|\bparseWith\(|\.safeParse\(|\.parse\(/.test(
      lines.slice(i, i + 8).join("\n")
    );
    return n + (parsed ? 0 : reads);
  }, 0);
}

/** @type {Rule[]} */
export const RULES = [
  {
    id: "no-casts",
    says: "no type cast: not `as X` (`as const` is fine), not a JSDoc cast /** @type {X} */ (value) (/** @type {const} */ is fine); fix the type where it comes from",
    applies: isCode,
    count: (t, f) => typeEscapesOf(t, f).casts
  },
  {
    id: "no-any",
    says: "no any: not `: any`, `<any>`, `as any`, nor {any} or {*} in a JSDoc type",
    applies: isCode,
    // the word also stands in comments and strings: only a match that holds `any` read as a type counts
    count: (t, f) => {
      const found = [...t.matchAll(/:\s*any\b|<any>|\bas\s+any\b|\bany\[\]|,\s*any\s*>|\{\s*(?:any|\*)\s*\}/g)];
      if (!found.length) return 0;
      const { anys } = typeEscapesOf(t, f);
      return found.filter(m => anys.some(at => at >= m.index && at < m.index + m[0].length)).length;
    }
  },
  {
    id: "no-ts-ignore",
    says: "no @ts-ignore, @ts-expect-error or @ts-nocheck (src/contracts/probes/ holds the probes that must not compile, on purpose)",
    applies: f => isCode(f) && !f.startsWith("src/contracts/probes/"),
    count: t => count(t, /@ts-(?:ignore|expect-error|nocheck)\b/g)
  },
  {
    id: "route-body-parsed",
    says: "a route parses its request body with a zod schema where it reads it: await bodyOf(ctx, Body) (server/app/routes/_body.ts)",
    applies: isRoute,
    // a read counts as parsed when a zod parse takes it in the same statement or the few lines after (a contract
    // action's parseActionInput, a schema's parse or safeParse, bodyOf, the CRM copy's parseWith)
    count: t => unparsedReads(t)
  },
  {
    id: "file-lines",
    says: `a file holds at most ${MAX_LINES} lines of code, comments and written types left out; each line past that is one finding`,
    applies: isCode,
    count: (t, f) => Math.max(0, codeLinesOf(t, f) - MAX_LINES)
  },
  {
    id: "window-globals",
    says: "a screen exports and imports; it adds no global on window",
    applies: isScreen,
    count: t => count(t, /\bwindow\.[A-Za-z_$][\w$]*\s*=(?![=>])/g)
  },
  {
    id: "sync-requests",
    says: "no synchronous request: an XMLHttpRequest opened with async false freezes the page",
    applies: isScreen,
    count: t => count(t, /\.open\(\s*["'][A-Z]+["']\s*,[^)\n]*,\s*false\s*\)/g)
  },
  {
    id: "raw-html",
    says: "HTML goes in through the escaping helper, never a string written to innerHTML, outerHTML or insertAdjacentHTML",
    applies: isScreen,
    count: t => count(t, /\.(?:innerHTML|outerHTML)\s*=(?!=)|\.insertAdjacentHTML\(/g)
  },
  {
    id: "plain-comments",
    says: 'a comment says why in plain words, with no label from a build round ("empty-states r3", "style C", "J22.3")',
    applies: isCode,
    count: t => count(commentsOf(t), /\b[a-z]+(?:-[a-z]+)+ r\d+\b|\bstyle [A-H]\b|\bJ\d+\.\d+\b/g)
  }
];

/** The files the rules read: every tracked file, less the copied libraries and the planted test files. */
function files() {
  const out = execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8" });
  return out
    .split("\0")
    .filter(f => f && !/^(public\/app\/_vendor|scan\/fixtures)\//.test(f) && !f.includes("/testfiles/"));
}

/** { rule: { file: count } } for every file with at least one finding. */
/**
 * @param {string[]} list
 * @param {(f: string) => string} read
 */
export function countAll(list = files(), read = (/** @type {string} */ f) => readFileSync(path.join(ROOT, f), "utf8")) {
  /** @type {Counts} */
  const counts = Object.fromEntries(RULES.map(r => [r.id, {}]));
  for (const f of list) {
    const rules = RULES.filter(r => r.applies(f));
    if (!rules.length) continue;
    const text = read(f);
    for (const r of rules) {
      const n = r.count(text, f);
      if (n > 0) counts[r.id][f] = n;
    }
  }
  return counts;
}

function main() {
  const says = Object.fromEntries(RULES.map(r => [r.id, r.says]));
  const code = ratchet({
    counts: countAll(),
    file: BASELINE,
    command: "node scripts/check-code-rules.mjs",
    update: process.argv.includes("--update"),
    says
  });
  process.exit(code);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
