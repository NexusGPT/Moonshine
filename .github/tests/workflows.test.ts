/* Tests of the public checks workflow (.github/workflows/*.yml) and of its helper .github/scripts/list-checks.ts.
   They read files of this repository and run the helper on the fixture connectors; no outside service is called. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, globSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";
import { KINDS } from "../../server/connectors/kinds.ts";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const WF = path.join(REPO, ".github/workflows");
const files = existsSync(WF) ? readdirSync(WF).filter(f => /\.ya?ml$/.test(f)) : [];
const docs = files
  .map(f => ({ f, text: readFileSync(path.join(WF, f), "utf8") }))
  .map(d => ({ ...d, y: YAML.parse(d.text) }));
const steps = y => Object.values(y.jobs).flatMap(j => j.steps || []);
const helper = args =>
  spawnSync(process.execPath, [path.join(REPO, ".github/scripts/list-checks.ts"), ...args], {
    cwd: REPO,
    encoding: "utf8"
  });

test("there is a workflow, and no workflow names a repository secret", () => {
  assert.ok(files.length >= 1, "no file in .github/workflows");
  for (const d of docs) assert.doesNotMatch(d.text, /secrets\./, d.f);
});

test("a pull request from a copy runs the checks with read-only rights and no stored credential", () => {
  for (const { f, y } of docs) {
    const on = typeof y.on === "string" ? { [y.on]: null } : y.on;
    assert.ok("pull_request" in on, `${f}: runs on pull_request`);
    assert.ok(
      !("pull_request_target" in on) && !("workflow_run" in on),
      `${f}: never pull_request_target or workflow_run`
    );
    assert.deepEqual(y.permissions, { contents: "read" }, `${f}: permissions`);
    for (const s of steps(y)) {
      if (!s.uses) continue;
      assert.match(s.uses, /^actions\/(checkout|setup-node)@v\d+$/, `${f}: only the two official actions (${s.uses})`);
      if (s.uses.startsWith("actions/checkout"))
        assert.equal(s.with?.["persist-credentials"], false, `${f}: checkout keeps no credential`);
    }
    for (const s of steps(y))
      if (s.run)
        assert.doesNotMatch(s.run, /github\.(event|head_ref)/, `${f}: a run line takes no text of the pull request`);
  }
});

test("the checks of J3.6 are each a job: build, server tests, click tests, contracts per kind, cases per step, marker scan, secret scanner", () => {
  const names = docs.flatMap(({ y }) => Object.values(y.jobs).map(j => String(j.name || "")));
  for (const want of [
    /^build$/,
    /^server tests$/,
    /^click tests/,
    /^contract tests/,
    /^case tests/,
    /^private-marker scan$/,
    /^secret scanner$/
  ]) {
    assert.ok(
      names.some(n => want.test(n)),
      `a job named ${want}; jobs: ${names.join(", ")}`
    );
  }
});

test("every command of the workflow exists: package scripts, node files, the gitleaks config", () => {
  const scripts = JSON.parse(readFileSync(path.join(REPO, "package.json"), "utf8")).scripts;
  for (const { f, y } of docs) {
    for (const s of steps(y)) {
      if (!s.run) continue;
      for (const m of s.run.matchAll(/pnpm run ([\w:-]+)/g)) assert.ok(scripts[m[1]], `${f}: pnpm run ${m[1]}`);
      for (const m of s.run.matchAll(
        /(?:^|\s)node (?:--test )?((?:\.github\/|scripts\/|server\/|journeys\/)[\w./-]+\.(?:ts|m?js))/g
      ))
        assert.ok(existsSync(path.join(REPO, m[1])), `${f}: node ${m[1]}`);
      if (/gitleaks /.test(s.run))
        assert.match(s.run, /--config \.gitleaks\.toml/, `${f}: gitleaks reads .gitleaks.toml`);
    }
  }
  assert.ok(existsSync(path.join(REPO, ".gitleaks.toml")));
});

test("list-checks matrix names the nine kinds and every AI step folder", () => {
  const r = helper(["matrix"]);
  assert.equal(r.status, 0, r.stderr);
  const out = Object.fromEntries(
    r.stdout
      .trim()
      .split("\n")
      .map(l => [l.slice(0, l.indexOf("=")), JSON.parse(l.slice(l.indexOf("=") + 1))])
  );
  assert.deepEqual(out.kinds, [...KINDS]);
  const stepDirs = readdirSync(path.join(REPO, "ai-steps"), { withFileTypes: true })
    .filter(d => d.isDirectory())
    .map(d => d.name)
    .sort();
  assert.deepEqual(out.steps, stepDirs);
});

test("list-checks contracts runs the kind's fixture and every connector folder of the kind, and counts them", () => {
  const kind = "sign-in";
  const folders = readdirSync(path.join(REPO, "connectors", kind), { withFileTypes: true })
    .filter(d => d.isDirectory() && !/^[_.]/.test(d.name))
    .map(d => d.name);
  const r = helper(["contracts", kind]);
  const lines = r.stdout.trim().split("\n");
  for (const n of ["fixture", ...folders]) assert.ok(lines.includes(`== ${kind} ${n}`), `ran ${n}`);
  const m = /^sign-in: (\d+) of (\d+) connectors pass$/.exec(lines.at(-1));
  assert.ok(m, lines.at(-1));
  assert.equal(Number(m[2]), folders.length + 1);
  assert.equal(r.status, m[1] === m[2] ? 0 : 1);
});

test("list-checks refuses an unknown kind", () => {
  const r = helper(["contracts", "no-such-kind"]);
  assert.equal(r.status, 2);
  assert.match(r.stdout + r.stderr, /unknown kind no-such-kind/);
});

test("every test file runs in a check: pnpm run test:all or the build job reach each one", () => {
  const { scripts } = JSON.parse(readFileSync(path.join(REPO, "package.json"), "utf8"));
  assert.ok(
    docs.some(({ y }) => steps(y).some(s => /^pnpm run test:all\b/.test(s.run ?? ""))),
    "a job runs pnpm run test:all"
  );
  // the checks run test:all only, so every file of the short pnpm test must be in it
  const lines = [scripts["test:all"]];
  const globs = lines.flatMap(l => [...l.matchAll(/'([^']+)'|(\S+\.test\.m?[jt]s)/g)].map(m => m[1] ?? m[2]));
  const reached = new Set([...globs, ".github/tests/*.test.ts"].flatMap(g => globSync(g, { cwd: REPO })));
  const all = globSync("**/*.test.{mjs,js,ts}", { cwd: REPO, exclude: f => f.includes("node_modules") });
  assert.deepEqual(
    all.filter(f => !reached.has(f)),
    [],
    "test files that no check runs"
  );
});
