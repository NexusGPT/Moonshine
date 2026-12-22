#!/usr/bin/env node
/* The public tree: the files of the allow list, at one commit of this repository, in a new repository whose
   history is one commit (R-014). The private repository is never turned public; this tree is pushed instead.

     node scripts/export-public.mjs --out <folder>      writes the tree into <folder> (absent or empty) and commits it
     node scripts/export-public.mjs --list              prints the files it would export, one per line
     --ref <commit>   the commit to export (default HEAD); --repo <folder>  the repository (default this one)

   It reads the committed files of the ref (git archive), never the working folder: an untracked or ignored file
   cannot enter the export. The allow list is the plan's export list (docs/RELEASE.md says where it differs); a file
   that is a private document or a build record is refused even inside an allowed folder.
   Exit 0 written (last line: "export: <n> files, 1 commit, in <folder>"), 1 git failed, 2 wrong use. */

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// The plan's export list (lane_dag.scan_scope.export_allow), plus VERSION: the server reads it at start.
export const ALLOW = [
  "server/**",
  "public/**",
  "src/**",
  "connectors/**",
  "ai-steps/**",
  "journeys/**",
  "journeys/steps.json",
  "journeys/passing.json",
  "sample/**",
  "brand/**",
  "scan/**",
  "scripts/**",
  "docs/connectors/**",
  "docs/guides/**",
  "docs/ai-steps.md",
  "docs/CONTRACT.md",
  "docs/TESTS.md",
  "docs/assets/readme/**",
  "README.md",
  "LICENSE",
  "CONTRIBUTING.md",
  "SECURITY.md",
  "package.json",
  "pnpm-lock.yaml",
  "moonshine.settings.yaml",
  ".github/**",
  ".gitignore",
  ".gitleaks.toml",
  "docker-compose.yml",
  "Dockerfile",
  ".dockerignore",
  ".env.example",
  "playwright.config.mjs",
  "VERSION",
  "AGENTS.md",
  "CLAUDE.md",
  "biome.json",
  "tsconfig.json"
];

// Never exported, even under an allowed folder: the cut's own tooling (docs/CUT.md, "After the count") and the
// private documents of lane_dag.scan_scope.private_docs.
export const DENY = [
  "scripts/cut/**",
  "docs/plans/**",
  "docs/lanes/**",
  "docs/verify/**",
  "docs/surfaces/**",
  "design/**"
];

// Build records by name, refused anywhere (the scan's class "build records"); the scan's own planted markers
// under scan/fixtures/planted/ are the one exception: the scan's tests read them.
const RECORD = [
  // AGENTS.md at the root is the public rules of the code (it is on ALLOW); one in a folder is a build record.
  /(^|\/)(boards|_review|_captures)\//,
  /\/AGENTS\.md$/,
  /(^|\/)(CONTRIBUTING-AGENTS|PROVENANCE)\.md$/,
  /(^|\/)llms\.txt$/,
  /PROCESS-LOG/i,
  /dossier/i,
  /(^|\/)tracker[-_.]/i,
  /(^|\/)mn-[^/]*\.md$/,
  /(^|\/)live-prompts\.md$/,
  /(^|\/)\.env($|\.)(?!example$)/
];
const PLANTED = "scan/fixtures/planted/";

const match = (/** @type {string} */ glob, /** @type {string} */ f) =>
  glob.endsWith("/**") ? f.startsWith(glob.slice(0, -2)) : f === glob;

/** The files of `all` (repository paths) the export keeps, sorted. */
export function selectFiles(/** @type {string[]} */ all) {
  return all
    .filter(
      f =>
        ALLOW.some(g => match(g, f)) &&
        !DENY.some(g => match(g, f)) &&
        (f.startsWith(PLANTED) || !RECORD.some(re => re.test(f)))
    )
    .sort();
}

function run(/** @type {string} */ cmd, /** @type {string[]} */ args, opts = {}) {
  const r = spawnSync(cmd, args, { maxBuffer: 1 << 30, ...opts });
  if (r.status !== 0) {
    console.error(`export: ${cmd} ${args.slice(0, 3).join(" ")} failed: ${String(r.stderr || r.error || "").trim()}`);
    process.exit(1);
  }
  return r.stdout;
}

function main(/** @type {string[]} */ argv) {
  const opt = (/** @type {string} */ n) => {
    const i = argv.indexOf(n);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const repo = path.resolve(opt("--repo") || HERE);
  const ref = opt("--ref") || "HEAD";
  const out = opt("--out");
  const list = argv.includes("--list");
  if (!list && !out) {
    console.log(
      "usage: node scripts/export-public.mjs --out <folder> [--ref <commit>] [--repo <folder>]   (or --list)"
    );
    process.exit(2);
  }
  const all = String(run("git", ["-C", repo, "ls-tree", "-r", "-z", "--name-only", ref]))
    .split("\0")
    .filter(Boolean);
  const files = selectFiles(all);
  if (list) {
    process.stdout.write(files.map(f => f + "\n").join(""));
    return;
  }

  const dest = path.resolve(out ?? "");
  if (existsSync(dest) && readdirSync(dest).length) {
    console.error(`export: ${dest} is not empty; give a new or empty folder`);
    process.exit(2);
  }
  mkdirSync(dest, { recursive: true });
  // git archive of the chosen paths (literal pathspecs), 500 paths per call
  const tar = [];
  for (let i = 0; i < files.length; i += 500) {
    tar.push(
      run("git", ["-C", repo, "--literal-pathspecs", "archive", "--format=tar", ref, "--", ...files.slice(i, i + 500)])
    );
  }
  for (const t of tar) run("tar", ["-x", "-C", dest], { input: t });

  const who = ["-c", "user.name=Moonshine", "-c", "user.email=moonshine@example.invalid", "-c", "commit.gpgsign=false"];
  run("git", ["-C", dest, "init", "-q", "--initial-branch=main"]);
  run("git", ["-C", dest, ...who, "add", "-A"]);
  const added = String(run("git", ["-C", dest, "ls-files", "-z"]))
    .split("\0")
    .filter(Boolean);
  if (added.length !== files.length) {
    console.error(`export: ${files.length} files chosen, ${added.length} in the new tree (a .gitignore rule?)`);
    process.exit(1);
  }
  run("git", ["-C", dest, ...who, "commit", "-q", "-m", "Moonshine: the public repository"]);
  console.log(`export: ${files.length} files, 1 commit, in ${dest}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
