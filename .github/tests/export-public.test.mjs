/* Tests of scripts/export-public.mjs: the public tree, with one commit, from the allow list.
   Every file these tests write is invented data in a temporary folder; no outside service is called. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync, rmSync, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SCRIPT = path.join(REPO, "scripts/export-public.mjs");
const WHO = {
  GIT_AUTHOR_NAME: "Test",
  GIT_AUTHOR_EMAIL: "test@example.invalid",
  GIT_COMMITTER_NAME: "Test",
  GIT_COMMITTER_EMAIL: "test@example.invalid"
};

const git = (cwd, args) => {
  const r = spawnSync("git", args, { cwd, encoding: "utf8", env: { ...process.env, ...WHO } });
  assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout;
};
const exportRun = args => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8" });

// A small repository with two commits: files the allow list keeps and files it must leave out.
const KEPT = [
  ".github/workflows/checks.yml",
  ".gitignore",
  "README.md",
  "VERSION",
  "ai-steps/read-need/prompt.md",
  "docs/CONTRACT.md",
  "docs/connectors/crm.md",
  "package.json",
  "scan/fixtures/planted/AGENTS.md",
  "scripts/scan-markers.mjs",
  "server/server.mjs"
];
const LEFT_OUT = [
  "docs/PRD.md",
  "docs/DIGEST.md",
  "docs/plans/moonshine-plan.json",
  "docs/lanes/some-lane.md",
  "docs/PROCESS-LOG.jsonl",
  "docs/verify/markers.md",
  "design/tokens.css",
  "scripts/cut/words.mjs",
  "scripts/dossier-never-publish.md",
  "server/tracker-ids.txt",
  "server/AGENTS.md",
  "notes.txt"
];

function makeRepo() {
  const dir = mkdtempSync(path.join(os.tmpdir(), "ms-export-src-"));
  git(dir, ["init", "-q", "--initial-branch=main"]);
  for (const f of [...KEPT, ...LEFT_OUT]) {
    mkdirSync(path.join(dir, path.dirname(f)), { recursive: true });
    writeFileSync(path.join(dir, f), `invented content of ${f}\n`);
  }
  git(dir, ["add", "-A"]);
  git(dir, ["commit", "-q", "-m", "first"]);
  writeFileSync(path.join(dir, "README.md"), "invented content, second version\n");
  git(dir, ["commit", "-q", "-am", "second"]);
  writeFileSync(path.join(dir, "server/untracked.mjs"), "// never committed\n");
  return dir;
}

test("the export holds the allow-listed files of the ref, in a new history of one commit", () => {
  const src = makeRepo();
  const out = path.join(mkdtempSync(path.join(os.tmpdir(), "ms-export-out-")), "public");
  try {
    const r = exportRun(["--repo", src, "--out", out]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.equal(git(out, ["log", "--oneline"]).trim().split("\n").length, 1);
    assert.deepEqual(git(out, ["ls-files"]).trim().split("\n").sort(), [...KEPT].sort());
    assert.equal(git(out, ["status", "--porcelain"]).trim(), "", "the export's tree is committed whole");
    assert.equal(git(out, ["show", "HEAD:README.md"]), "invented content, second version\n");
    assert.match(r.stdout.trim().split("\n").at(-1), /^export: 11 files, 1 commit, in /);
  } finally {
    rmSync(src, { recursive: true, force: true });
    rmSync(path.dirname(out), { recursive: true, force: true });
  }
});

test("the export refuses a folder that is not empty and writes nothing in it", () => {
  const src = makeRepo();
  const out = mkdtempSync(path.join(os.tmpdir(), "ms-export-full-"));
  writeFileSync(path.join(out, "keep.txt"), "already here\n");
  try {
    const r = exportRun(["--repo", src, "--out", out]);
    assert.equal(r.status, 2);
    assert.match(r.stdout + r.stderr, /not empty/);
    assert.deepEqual(readdirSync(out), ["keep.txt"]);
  } finally {
    rmSync(src, { recursive: true, force: true });
    rmSync(out, { recursive: true, force: true });
  }
});

test("the export without --out prints its usage and exits 2", () => {
  const r = exportRun([]);
  assert.equal(r.status, 2);
  assert.match(r.stdout + r.stderr, /usage: node scripts\/export-public\.mjs --out <folder>/);
});

test("on this repository, --list names no private document and no build record", () => {
  const r = exportRun(["--list"]);
  assert.equal(r.status, 0, r.stderr);
  const files = r.stdout.trim().split("\n");
  assert.ok(files.includes("server/server.mjs") && files.includes("VERSION") && files.includes("package.json"));
  const bad = files.filter(f =>
    /^docs\/(plans|lanes|verify|surfaces)\/|^design\/|^scripts\/cut\/|PROCESS-LOG|dossier|(^|\/)tracker[-_.]|^docs\/(PRD|SPEC|JOURNEYS|DIGEST|CUT|lane-dag)/i.test(
      f
    )
  );
  assert.deepEqual(bad, []);
  assert.ok(!existsSync(path.join(REPO, "--list")));
});
