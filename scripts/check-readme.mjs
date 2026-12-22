#!/usr/bin/env node
/* node scripts/check-readme.mjs [--file <readme>]
   Checks that the README tells the truth about this repository:
     1. headings: the six required "## " headings are there, in this order, with these words;
        "How it is put together" and "Make it yours" sit between "Prove it" and "Where things are";
     2. commands: every command of a code block, and every inline command (pnpm, node), exists:
        "pnpm run <name>" and "pnpm test" need that script in package.json, "node <file>" needs the file,
        "pnpm install" needs package.json; a command of an outside tool is accepted only when its tool is
        in OUTSIDE_TOOLS below (it is printed, not run);
     3. paths: every repository path the README names (a link target or an inline code span that is a path)
        exists; a part written <like-this> stands for one folder or file name and needs one match;
     4. pictures: every picture the README shows exists and is on the allow list scan/allow-pictures.json;
     5. dashes: no em dash and no en dash in the README.
   Prints one line per finding and one PASS or FAIL line per check; exits 1 when one check fails. */

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const fi = args.indexOf("--file");
const FILE = fi >= 0 ? path.resolve(args[fi + 1]) : path.join(ROOT, "README.md");

export const REQUIRED = [
  "What is it, and who is it for",
  "Run it",
  "Prove it",
  "Where things are",
  "What it deliberately does NOT do",
  "What is not built yet"
];
const BETWEEN = ["How it is put together", "Make it yours"];
// Tools a reader has from outside this repository. Their commands are printed, never run, never counted as missing.
const OUTSIDE_TOOLS = ["createdb", "curl", "git", "psql"];

const md = existsSync(FILE) ? readFileSync(FILE, "utf8") : "";
const pkg = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8"));
const scripts = pkg.scripts ?? {};
/** @type {{ check: string, ok: boolean }[]} */
const results = [];
const note = (/** @type {string} */ check, /** @type {boolean} */ ok, /** @type {string} */ line) => {
  console.log(`${ok ? "  ok  " : "  BAD "} ${check}: ${line}`);
  const found = results.find(r => r.check === check);
  if (!ok && found) found.ok = false;
};
for (const check of ["headings", "commands", "paths", "pictures", "dashes"]) results.push({ check, ok: true });

if (!md) note("headings", false, `no README at ${path.relative(ROOT, FILE) || FILE}`);

// The text outside code blocks, and the code blocks' lines.
const lines = md.split("\n");
const prose = [];
const codeLines = [];
let inFence = false;
let fenceLang = "";
for (const l of lines) {
  const f = /^```\s*([a-z]*)/.exec(l);
  if (f) {
    inFence = !inFence;
    fenceLang = inFence ? f[1] : "";
    continue;
  }
  if (inFence) {
    if (fenceLang !== "mermaid") codeLines.push(l);
  } else prose.push(l);
}
const proseText = prose.join("\n");

// 1. headings
const heads = prose.filter(l => /^##\s+/.test(l)).map(l => l.replace(/^##\s+/, "").trim());
let last = -1;
for (const h of REQUIRED) {
  const at = heads.indexOf(h);
  if (at < 0) note("headings", false, `missing "## ${h}"`);
  else if (at < last) note("headings", false, `"## ${h}" is out of order`);
  else note("headings", true, `"## ${h}"`);
  if (at >= 0) last = Math.max(last, at);
}
const prove = heads.indexOf("Prove it");
const where = heads.indexOf("Where things are");
for (const h of BETWEEN) {
  const at = heads.indexOf(h);
  if (at < 0) note("headings", false, `missing "## ${h}"`);
  else if (!(prove >= 0 && where >= 0 && at > prove && at < where))
    note("headings", false, `"## ${h}" is not between "Prove it" and "Where things are"`);
  else note("headings", true, `"## ${h}"`);
}

// 2. commands
const commands = [];
for (const l of codeLines) {
  const c = l.replace(/^\$\s*/, "").trim();
  if (c && !c.startsWith("#")) commands.push(c);
}
for (const m of proseText.matchAll(/`((?:pnpm|node)\s[^`\n]+)`/g)) commands.push(m[1].trim());
/**
 * @param {string} c
 * @returns {[boolean, string]}
 */
function checkCommand(c) {
  const words = c.split(/\s+/);
  while (words.length && /^[A-Z_][A-Z0-9_]*=/.test(words[0])) words.shift();
  const [tool, a, b] = words;
  if (!tool) return [false, "an empty command"];
  if (tool === "pnpm") {
    if (a === "run") return [Object.hasOwn(scripts, b ?? ""), `package script "${b}"`];
    if (a === "test" || a === "start") return [Object.hasOwn(scripts, a), `package script "${a}"`];
    if (a === "install") return [existsSync(path.join(ROOT, "package.json")), "package.json"];
    if (a === "exec" || a === "dlx") return [true, `pnpm ${a} ${b}, not run`];
    return [false, `pnpm ${a}: not a known pnpm command here`];
  }
  if (tool === "node") {
    const file = words.slice(1).find(w => !w.startsWith("-"));
    return [!!file && existsSync(path.join(ROOT, file)), `file ${file}`];
  }
  if (OUTSIDE_TOOLS.includes(tool)) return [true, `outside tool ${tool}, not run`];
  return [false, `tool "${tool}" is neither a package script, a file of this repository, nor a listed outside tool`];
}
if (!commands.length) note("commands", false, "the README names no command");
for (const c of commands) {
  const [ok, why] = checkCommand(c);
  note("commands", ok, `${c}  (${why})`);
}

// 3. paths
function exists(/** @type {string} */ p) {
  const clean = p.replace(/[#?].*$/, "").replace(/\/$/, "");
  if (!clean) return false;
  if (!/<[^>]+>/.test(clean)) return existsSync(path.join(ROOT, clean));
  // a part <like-this> stands for one name: walk the parts
  let bases = [ROOT];
  for (const part of clean.split("/")) {
    const next = [];
    for (const base of bases) {
      if (!existsSync(base) || !statSync(base).isDirectory()) continue;
      if (/^<[^>]+>$/.test(part)) for (const n of readdirSync(base)) next.push(path.join(base, n));
      else if (existsSync(path.join(base, part))) next.push(path.join(base, part));
    }
    bases = next;
  }
  return bases.length > 0;
}
const looksLikePath = (/** @type {string} */ s) =>
  !/\s/.test(s) &&
  !/^[a-z]+:\/\//i.test(s) &&
  !s.startsWith("#") &&
  (/\//.test(s) || /^[\w.-]+\.(md|ts|mjs|js|json|yaml|yml|html|png|jpg|txt)$/.test(s) || /^(LICENSE|VERSION)$/.test(s));
const paths = new Set();
for (const m of proseText.matchAll(/\]\(([^)\s]+)\)/g)) if (looksLikePath(m[1]) || /\.\w+$/.test(m[1])) paths.add(m[1]);
for (const m of proseText.matchAll(/`([^`\n]+)`/g)) {
  const s = m[1].trim();
  if (/^(pnpm|node|git|curl|createdb|psql)\s/.test(s) || /^[A-Z_]+=/.test(s)) continue;
  if (/^https?:/.test(s) || /^\/api\//.test(s) || /^[a-z-]+:\s/.test(s)) continue;
  if (looksLikePath(s)) paths.add(s);
}
for (const m of proseText.matchAll(/\bsrc="([^"]+)"/g)) paths.add(m[1]);
if (!paths.size) note("paths", false, "the README names no path");
for (const p of [...paths].filter(x => !/^https?:/.test(x))) note("paths", exists(p), p);

// 4. pictures
/** @type {string[]} */
const allow = JSON.parse(readFileSync(path.join(ROOT, "scan", "allow-pictures.json"), "utf8")).pictures ?? [];
const globRe = (/** @type {string} */ g) =>
  new RegExp(
    "^" +
      g
        .split("**")
        .map(x =>
          x
            .split("*")
            .map(y => y.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
            .join("[^/]*")
        )
        .join(".*") +
      "$"
  );
const pictures = new Set();
for (const m of proseText.matchAll(/<img[^>]*\bsrc="([^"]+)"/g)) pictures.add(m[1]);
for (const m of proseText.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)) pictures.add(m[1]);
for (const p of pictures) {
  if (/^https?:/.test(p)) {
    note("pictures", /^https:\/\/img\.shields\.io\/badge\//.test(p), `${p} (an outside picture: only static badges)`);
    continue;
  }
  const rel = p.replace(/^\.\//, "");
  const onList = allow.some(g => globRe(g).test(rel));
  note(
    "pictures",
    existsSync(path.join(ROOT, rel)) && onList,
    `${rel} (${existsSync(path.join(ROOT, rel)) ? "exists" : "missing"}, ${onList ? "on the allow list" : "not on the allow list"})`
  );
}

// 5. dashes
lines.forEach((l, i) => {
  if (/[\u2013\u2014]/.test(l)) note("dashes", false, `line ${i + 1} holds an em or en dash`);
});

for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"} ${r.check}`);
const failed = results.filter(r => !r.ok).length;
console.log(
  failed
    ? `check-readme: ${failed} of ${results.length} checks fail`
    : `check-readme: all ${results.length} checks pass`
);
process.exit(failed ? 1 : 0);
