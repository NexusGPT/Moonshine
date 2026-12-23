/* Runner part L6, app.github.copy(): a LOCAL stand-in of the public repository's host. Never a call to GitHub.
   It makes, under the run folder:
     - a bare repository on this machine (the "public repository"), whose main is one commit holding the files of the
       repository's HEAD (git archive), made by an invented committer;
     - a post-receive hook that prints, on a push of a branch, the address that opens a pull request;
     - a small page server on 127.0.0.1 (a free port outside the browsers' blocked list):
         GET  /pull/new/<branch>    the form: Title, Description, "Create pull request"
         POST /pull                 records the pull request, starts its checks, then shows it
         GET  /pull/<n>             its title, a summary of its checks, a "Merge" button; tabs "Checks", "Files changed"
         GET  /pull/<n>/checks      each check: queued, running, passed or failed (a failed one shows the end of its output)
         GET  /pull/<n>/files       the diff of the branch against main
         POST /pull/<n>/merge       a squash merge into main; the page then says "Merged"
       A page of a pull request whose checks are not all ended reloads itself every 2 seconds.
   The checks: the jobs of the branch's .github/workflows/*.yml, one per job, a matrix job once per value (read from
   the output of the job it needs). Each check runs the job's "run" commands, here, in a clone of the branch (its outputs and temporary
   files beside it) with node_modules linked to this repository's, in an environment without DATABASE_URL and
   without any name ending in KEY, TOKEN or SECRET. Commands that would reach outside this machine are answered by
   the stand-in instead:
     corepack enable, pnpm install,
     pnpm exec playwright install   skipped: the packages and the browser are already on this machine;
     pnpm run journeys                 the journey runner's own tests (node --test journeys/lib/*.test.ts): the
                                      browser run of the journeys is the run that opened this pull request;
     pnpm run test:all                skipped: the same, for every test file (the stand-in's checks must end in two minutes);
     check-types, check-lint          skipped: the same, for the whole-repository type check and lint;
     the gitleaks steps               a local scan of the lines the branch adds, with key-shaped patterns and the
                                      allow-list of the branch's .gitleaks.toml (paths and regexes).
   Answers { remoteUrl, url, pullRequest(branch), publicFile(path), stop() }:
     pullRequest(branch) -> { branch, base: "main", files: [...], checks: [{ name, state }], state, number }
                           (state of a check: "queued", "running", "passed", "failed"; before the form is sent the
                           checks the branch would run, each "not started", and state "not opened")
     publicFile(path)    -> the text of that file on the public repository's main ("" when absent). */

import { createServer } from "node:http";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import type { Socket } from "node:net";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from "node:fs";
import path from "node:path";
import { listenLocal } from "./stand-ins.ts";
import { REPO } from "./repo-copy.ts";

const WHO = ["-c", "user.name=Invented Stand-in", "-c", "user.email=stand-in@example.com"];
const ESCAPED: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = s => String(s).replace(/[&<>"']/g, c => ESCAPED[c]);
const PARALLEL = 4;

function git(gitDir, args, input?) {
  const r = spawnSync("git", [...WHO, `--git-dir=${gitDir}`, ...args], { encoding: "utf8", input, maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`github stand-in: git ${args[0]} failed: ${String(r.stderr).trim()}`);
  return r.stdout;
}

const page = (
  title,
  body,
  { reload = false } = {}
) => `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
${reload ? '<meta http-equiv="refresh" content="2">' : ""}</head><body>
<p>Local stand-in of the public repository's host (journey runner part L6): nothing here reaches GitHub.</p>
${body}</body></html>`;

/** The jobs of a workflow text: [{ id, name, needs, matrix: { key, job, output } | null, runs: [{ command, env }] }]
    (env: the step's own env, its values as written). */
export type Run = { command: string; env: { [name: string]: string } };
export type Job = {
  id: string;
  name: string;
  needs: string | null;
  matrix: { key: string; job: string; output: string } | null;
  runs: Run[];
};
export type Check = { name: string; state: string; output?: string; taken?: boolean };
export type PullRequest = {
  number: number;
  branch: string;
  title: string;
  description: string;
  state: string;
  checks: Check[];
  done?: Promise<void>;
};
export function workflowJobs(text: string): Job[] {
  const lines = text.split("\n");
  const start = lines.findIndex(l => /^jobs:\s*$/.test(l));
  if (start < 0) return [];
  const jobs: Job[] = [];
  let job: Job | null = null;
  let stepEnv: { [name: string]: string } = {};
  let inEnv = 0;
  for (let i = start + 1; i < lines.length; i += 1) {
    const l = lines[i];
    if (/^\S/.test(l)) break;
    let m;
    if ((m = /^ {2}([\w-]+):\s*$/.exec(l))) {
      job = { id: m[1], name: m[1], needs: null, matrix: null, runs: [] };
      jobs.push(job);
      continue;
    }
    if (!job) continue;
    if (/^ {6}- /.test(l)) {
      stepEnv = {};
      inEnv = 0;
    }
    if (inEnv && l.search(/\S/) > inEnv && (m = /^\s+([A-Z_][A-Z0-9_]*):\s*(.*)$/.exec(l))) {
      stepEnv[m[1]] = m[2].trim();
      continue;
    }
    inEnv = 0;
    if ((m = /^( {8,})env:\s*$/.exec(l))) {
      inEnv = m[1].length;
      continue;
    }
    if ((m = /^ {4}name:\s*(.+)$/.exec(l))) job.name = m[1].trim().replace(/^["']|["']$/g, "");
    else if ((m = /^ {4}needs:\s*([\w-]+)\s*$/.exec(l))) job.needs = m[1];
    else if ((m = /^ {8}([\w-]+):\s*\$\{\{\s*fromJSON\(needs\.([\w-]+)\.outputs\.([\w-]+)\)\s*\}\}/.exec(l)))
      job.matrix = { key: m[1], job: m[2], output: m[3] };
    else if ((m = /^(\s+)(?:- )?run:\s*(.*)$/.exec(l))) {
      if (m[2].trim() === "|") {
        const block: string[] = [];
        const indent = m[1].length + (l.includes("- run:") ? 2 : 0);
        while (i + 1 < lines.length && (lines[i + 1].trim() === "" || lines[i + 1].search(/\S/) > indent))
          block.push(lines[(i += 1)].trim());
        job.runs.push({ command: block.filter(Boolean).join("\n"), env: stepEnv });
      } else {
        job.runs.push({ command: m[2].trim().replace(/^'(.*)'$/, "$1"), env: stepEnv });
      }
    }
  }
  return jobs;
}

/** What the stand-in does for one command of a job: { skip } or { command }. */
export function standInCommand(command) {
  if (/^corepack enable\b/.test(command)) return { skip: "pnpm is already on this machine" };
  if (/^pnpm install\b/.test(command)) return { skip: "the packages are linked from this machine" };
  if (/^pnpm exec playwright install\b/.test(command)) return { skip: "the browser is on this machine" };
  if (/^pnpm run journeys\b/.test(command)) return { command: "node --test journeys/lib/*.test.ts" };
  if (/^pnpm run test:all\b/.test(command))
    return { skip: "every test file runs in the server tests job of the run that opened this pull request" };
  if (/^pnpm run lint:dead\b/.test(command))
    return { skip: "the unused-code check runs in the code rules job of the run that opened this pull request" };
  if (/^node scripts\/check-(types|lint)\.ts\b/.test(command))
    return {
      skip: "the type check and the lint of every file run in the code rules job of the run that opened this pull request"
    };
  if (/\bcurl\b/.test(command)) return { skip: "no web request from the stand-in" };
  if (/\bgitleaks\b/.test(command)) return { local: "secret-scan" };
  return { command };
}

// key-shaped values: a word naming a key beside a long token, and the well-known key prefixes
const KEY_SHAPES = [
  /(?:api|access|secret|private|client)[_-]?(?:key|token|secret)\s*[:=]\s*["']?([A-Za-z0-9_\-+/=]{16,})/i,
  /\b(?:sk|pk|rk)[-_](?:live|test|proj|ant)[-_][A-Za-z0-9_-]{12,}/,
  /\bgh[pousr]_[A-Za-z0-9]{30,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/
];

/** The local secret scan of a branch: the lines it adds against main, minus the allow-list of its .gitleaks.toml. */
function secretScan(bare, branch, work) {
  const toml = existsSync(path.join(work, ".gitleaks.toml"))
    ? readFileSync(path.join(work, ".gitleaks.toml"), "utf8")
    : "";
  const listOf = key => {
    const m = new RegExp(`^${key}\\s*=\\s*\\[([\\s\\S]*?)^\\]`, "m").exec(toml);
    return m
      ? [...m[1].matchAll(/'''(.+?)'''/g)].map(x =>
          x[1].startsWith("(?i)") ? new RegExp(x[1].slice(4), "i") : new RegExp(x[1])
        )
      : [];
  };
  const paths = listOf("paths");
  const allowed = listOf("regexes");
  const diff = git(bare, ["diff", "-U0", "main", `refs/heads/${branch}`]);
  const found: string[] = [];
  let file = "";
  let line = 0;
  for (const l of diff.split("\n")) {
    let m;
    if ((m = /^\+\+\+ b\/(.+)$/.exec(l))) {
      file = m[1];
      continue;
    }
    if ((m = /^@@ -\S+ \+(\d+)/.exec(l))) {
      line = Number(m[1]);
      continue;
    }
    if (!l.startsWith("+") || l.startsWith("+++")) continue;
    if (!paths.some(p => p.test(file))) {
      for (const shape of KEY_SHAPES) {
        const hit = shape.exec(l);
        if (hit && !allowed.some(a => a.test(hit[1] ?? hit[0]) || a.test(l)))
          found.push(`${file}:${line}: a key-shaped value`);
      }
    }
    line += 1;
  }
  return found.length
    ? { code: 1, out: found.join("\n") }
    : { code: 0, out: "secret scan of the added lines: none found" };
}

export async function githubCopy({ dir, repo = REPO }) {
  mkdirSync(dir, { recursive: true });
  const bare = path.join(dir, "public.git");
  const init = spawnSync("git", ["init", "-q", "--bare", "--initial-branch=main", bare], { encoding: "utf8" });
  if (init.status !== 0) throw new Error(`github stand-in: git init failed: ${init.stderr}`);
  // no automatic repacking: the stand-in's repository stays as its pushes leave it
  git(bare, ["config", "gc.auto", "0"]);
  // main: one commit holding the files of the repository's HEAD
  const work = mkdtempSync(path.join(dir, "seed-"));
  const tar = spawnSync("git", ["-C", repo, "archive", "--format=tar", "HEAD"], { maxBuffer: 1 << 30 });
  if (tar.status !== 0) throw new Error(`github stand-in: git archive failed: ${String(tar.stderr).trim()}`);
  const x = spawnSync("tar", ["-x", "-C", work], { input: tar.stdout });
  if (x.status !== 0) throw new Error(`github stand-in: tar failed: ${String(x.stderr).trim()}`);
  spawnSync("git", [...WHO, `--git-dir=${bare}`, `--work-tree=${work}`, "add", "-A"], { encoding: "utf8" });
  const tree = git(bare, ["write-tree"]).trim();
  const commit = git(bare, ["commit-tree", tree, "-m", "The public repository as published"]).trim();
  git(bare, ["update-ref", "refs/heads/main", commit]);
  rmSync(work, { recursive: true, force: true });
  rmSync(path.join(bare, "index"), { force: true });

  const prs: PullRequest[] = [];
  const children = new Set<ChildProcess>();
  let stopped = false;
  const workflowsOf = ref => {
    const out = spawnSync("git", [`--git-dir=${bare}`, "ls-tree", "--name-only", `${ref}:.github/workflows`], {
      encoding: "utf8"
    });
    if (out.status !== 0) return [];
    return out.stdout
      .split("\n")
      .filter(f => /\.ya?ml$/.test(f))
      .map(f => ({ file: f, jobs: workflowJobs(git(bare, ["show", `${ref}:.github/workflows/${f}`])) }));
  };
  // the checks a branch would run before its matrices are known: one per job
  const plannedChecks = ref =>
    workflowsOf(ref).flatMap(w =>
      (w.jobs.length ? w.jobs : [{ name: w.file }]).map(j => ({ name: j.name, state: "not started" }))
    );
  const filesOf = branch =>
    git(bare, ["diff", "--name-only", "main", `refs/heads/${branch}`])
      .split("\n")
      .filter(Boolean);
  const hasBranch = b =>
    spawnSync("git", [`--git-dir=${bare}`, "rev-parse", "--verify", "-q", `refs/heads/${b}`], { encoding: "utf8" })
      .status === 0;

  const sh = (command, cwd, env) =>
    new Promise<{ code: number; out: string }>(resolve => {
      if (stopped) return resolve({ code: 1, out: "stopped" });
      const child = spawn("bash", ["-c", command], { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
      children.add(child);
      let out = "";
      child.stdout.on("data", d => {
        out += d;
      });
      child.stderr.on("data", d => {
        out += d;
      });
      child.on("close", code => {
        children.delete(child);
        resolve({ code: code ?? 1, out });
      });
    });

  /** Runs the checks of a pull request: fills pr.checks and updates each state as it goes. */
  async function runChecks(pr: PullRequest) {
    const ref = `refs/heads/${pr.branch}`;
    const tmp = mkdtempSync(path.join(dir, `checks-${pr.number}-`));
    const base = path.join(tmp, "repo");
    // --no-local: read the objects through git's own transport, not by copying the files of the bare repository: a
    // push repacks that repository in the background, and a plain local clone then fails on a file that moved away.
    const clone = spawnSync("git", ["clone", "-q", "--no-local", "--branch", pr.branch, bare, base], {
      encoding: "utf8"
    });
    if (clone.status !== 0) throw new Error(`git clone failed: ${String(clone.stderr).trim()}`);
    const modules = path.join(repo, "node_modules");
    // a branch may carry its own node_modules link (a copy committed with git add -A)
    if (existsSync(modules) && !existsSync(path.join(base, "node_modules")))
      symlinkSync(realpathSync(modules), path.join(base, "node_modules"), "dir");
    const env = Object.fromEntries(
      Object.entries(process.env).filter(
        ([k]) => !/(KEY|TOKEN|SECRET)$/i.test(k) && k !== "DATABASE_URL" && !k.startsWith("JOURNEYS_")
      )
    );
    const jobs = workflowsOf(ref).flatMap(w => w.jobs);
    const outputs = {};
    const runJob = async (job, check, matrix: Record<string, string> = {}) => {
      check.state = "running";
      const outFile = path.join(tmp, `.output-${job.id}-${Math.random().toString(36).slice(2)}`);
      writeFileSync(outFile, "");
      const jobEnv = { ...env, GITHUB_OUTPUT: outFile, RUNNER_TEMP: tmp, CI: "true" };
      let log = "";
      for (const run of job.runs) {
        const what = standInCommand(run.command);
        if (what.skip) continue;
        const stepEnv = Object.fromEntries(
          Object.entries<string>(run.env).map(([k, v]) => [
            k,
            v.replace(/\$\{\{\s*matrix\.([\w-]+)\s*\}\}/g, (_, key) => matrix[key] ?? "")
          ])
        );
        const r =
          what.local === "secret-scan"
            ? secretScan(bare, pr.branch, base)
            : await sh(what.command, base, { ...jobEnv, ...stepEnv });
        log += r.out;
        if (r.code !== 0) {
          check.state = "failed";
          check.output = log.split("\n").filter(Boolean).slice(-12).join("\n");
          return;
        }
      }
      outputs[job.id] = Object.fromEntries(
        readFileSync(outFile, "utf8")
          .split("\n")
          .filter(l => l.includes("="))
          .map(l => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)])
      );
      check.state = "passed";
    };
    // first the jobs that others' matrices read, then the rest, PARALLEL at a time
    const listed = new Set(jobs.flatMap(j => (j.matrix ? [j.matrix.job] : [])));
    const first = jobs.filter(j => listed.has(j.id));
    pr.checks = first.map(j => ({ name: j.name, state: "queued" }));
    const later = jobs.filter(j => !listed.has(j.id));
    for (const j of later) if (!j.matrix) pr.checks.push({ name: j.name, state: "queued" });
    await Promise.all(first.map((j, k) => runJob(j, pr.checks[k])));
    const tasks: Array<[Job, Check, { [name: string]: string }?]> = [];
    for (const j of later) {
      if (!j.matrix) {
        const c = pr.checks.find(k => k.name === j.name && k.state === "queued" && !k.taken);
        if (!c) throw new Error(`the check of ${j.name} is not queued`);
        tasks.push([j, c]);
        c.taken = true;
        continue;
      }
      let values = [];
      try {
        values = JSON.parse(outputs[j.matrix.job]?.[j.matrix.output] ?? "[]");
      } catch {
        values = [];
      }
      for (const v of values) {
        const check = { name: j.name.replace(/\$\{\{\s*matrix\.[\w-]+\s*\}\}/g, v), state: "queued", taken: true };
        pr.checks.push(check);
        tasks.push([j, check, { [j.matrix.key]: v }]);
      }
    }
    let next = 0;
    await Promise.all(
      Array.from({ length: PARALLEL }, async () => {
        while (next < tasks.length) {
          const [j, c, e] = tasks[next++];
          await runJob(j, c, e);
        }
      })
    );
    for (const c of pr.checks) delete c.taken;
    rmSync(tmp, { recursive: true, force: true });
  }

  const ended = pr => pr.checks.length > 0 && pr.checks.every(c => c.state === "passed" || c.state === "failed");
  const tabs = pr =>
    `<nav role="tablist"><a role="tab" href="/pull/${pr.number}">Conversation</a> <a role="tab" href="/pull/${pr.number}/checks">Checks</a> <a role="tab" href="/pull/${pr.number}/files">Files changed</a></nav>`;
  const head = pr => `<h1>${esc(pr.title)}</h1>
<p>${pr.state === "merged" ? "Merged into main" : "Open: wants to merge " + esc(pr.branch) + " into main"}</p>${tabs(pr)}`;
  const mergeBox = pr =>
    pr.state === "merged"
      ? ""
      : `<form method="post" action="/pull/${pr.number}/merge"><button type="submit">Merge pull request</button></form>`;
  const summary = pr => {
    if (!pr.checks.length) return "<p>Checks: queued</p>";
    const count = s => pr.checks.filter(c => c.state === s).length;
    return `<p>Checks: ${["running", "queued", "passed", "failed"]
      .filter(s => count(s))
      .map(s => `${count(s)} ${s}`)
      .join(", ")}</p>`;
  };

  const server = createServer(async (req, res) => {
    const u = new URL(req.url ?? "", "http://127.0.0.1");
    const html = (status, title, body, opts?) => {
      res.writeHead(status, { "content-type": "text/html; charset=utf-8" });
      res.end(page(title, body, opts));
    };
    const back = to => {
      res.writeHead(303, { location: to });
      res.end();
    };
    const parts: Buffer[] = [];
    for await (const c of req) parts.push(c);
    const form = new URLSearchParams(Buffer.concat(parts).toString("utf8"));
    try {
      let m;
      if (req.method === "GET" && (m = /^\/pull\/new\/(.+)$/.exec(u.pathname))) {
        const branch = decodeURIComponent(m[1]);
        if (!hasBranch(branch))
          return html(404, "No such branch", `<p>No branch ${esc(branch)} on the public repository.</p>`);
        return html(
          200,
          "Open a pull request",
          `<h1>Open a pull request on the public repository</h1>
<form method="post" action="/pull"><input type="hidden" name="branch" value="${esc(branch)}">
<label>Title <input name="title"></label><label>Description <textarea name="description"></textarea></label>
<button type="submit">Create pull request</button></form>`
        );
      }
      if (req.method === "POST" && u.pathname === "/pull") {
        const branch = form.get("branch") ?? "";
        if (!hasBranch(branch)) return html(404, "No such branch", `<p>No branch ${esc(branch)}.</p>`);
        const pr: PullRequest = {
          number: prs.length + 1,
          branch,
          title: form.get("title") ?? "",
          description: form.get("description") ?? "",
          state: "open",
          checks: []
        };
        prs.push(pr);
        pr.done = runChecks(pr).catch(e => {
          // the whole error beside the stand-in's folder, which outlives it (the page shows only its message)
          writeFileSync(`${dir}-checks-${pr.number}-error.log`, `${e.stack ?? e.message}\n`);
          pr.checks.push({ name: "the stand-in's run of the checks", state: "failed", output: e.message });
        });
        return back(`/pull/${pr.number}`);
      }
      if ((m = /^\/pull\/(\d+)(\/merge|\/checks|\/files)?$/.exec(u.pathname))) {
        const pr = prs[Number(m[1]) - 1];
        if (!pr) return html(404, "No such pull request", "<p>No such pull request.</p>");
        if (req.method === "POST" && m[2] === "/merge") {
          const t = git(bare, ["rev-parse", `refs/heads/${pr.branch}^{tree}`]).trim();
          const c = git(bare, ["commit-tree", t, "-p", "main", "-m", `${pr.title} (#${pr.number})`]).trim();
          git(bare, ["update-ref", "refs/heads/main", c]);
          pr.state = "merged";
          return back(`/pull/${pr.number}`);
        }
        const reload = !ended(pr);
        if (m[2] === "/checks") {
          return html(
            200,
            `${pr.title} · Checks`,
            `${head(pr)}<section><h2>Checks</h2>${summary(pr)}<ul>${pr.checks.map(c => `<li data-check="${esc(c.name)}">${esc(c.name)}: ${c.state}${c.output ? `<pre>${esc(c.output)}</pre>` : ""}</li>`).join("")}</ul></section>${mergeBox(pr)}`,
            { reload }
          );
        }
        if (m[2] === "/files") {
          const diff = pr.state === "merged" ? "" : git(bare, ["diff", "main", `refs/heads/${pr.branch}`]);
          return html(
            200,
            `${pr.title} · Files changed`,
            `${head(pr)}<section><h2>Files changed</h2><pre>${esc(diff)}</pre></section>${mergeBox(pr)}`
          );
        }
        return html(200, pr.title, `${head(pr)}<p>${esc(pr.description)}</p>${summary(pr)}${mergeBox(pr)}`, { reload });
      }
      return html(404, "Not found", "<p>Not found.</p>");
    } catch (e) {
      return html(500, "Stand-in error", `<pre>${esc(e.message)}</pre>`);
    }
  });
  const port = await listenLocal(server);
  const url = `http://127.0.0.1:${port}`;
  const hook = path.join(bare, "hooks", "post-receive");
  writeFileSync(
    hook,
    [
      "#!/bin/sh",
      "# journey runner part L6: the address that opens a pull request (local stand-in)",
      "while read old new ref; do",
      "  b=$(echo \"$ref\" | sed 's#^refs/heads/##')",
      '  [ "$b" = main ] && continue',
      "  echo \"Create a pull request for '$b' on the public repository by visiting:\"",
      `  echo "     ${url}/pull/new/$b"`,
      "done",
      ""
    ].join("\n")
  );
  chmodSync(hook, 0o755);
  const sockets = new Set<Socket>();
  server.on("connection", s => {
    sockets.add(s);
    s.on("close", () => sockets.delete(s));
  });
  return {
    remoteUrl: bare,
    url,
    pullRequest: branch => {
      if (!hasBranch(branch)) throw new Error(`github stand-in: no branch ${branch} was pushed`);
      const pr = [...prs].reverse().find(p => p.branch === branch);
      return {
        branch,
        base: "main",
        files: filesOf(branch),
        checks: pr ? pr.checks.map(({ name, state }) => ({ name, state })) : plannedChecks(`refs/heads/${branch}`),
        state: pr?.state ?? "not opened",
        number: pr?.number ?? null
      };
    },
    publicFile: file => {
      const r = spawnSync("git", [`--git-dir=${bare}`, "show", `main:${file}`], {
        encoding: "utf8",
        maxBuffer: 1 << 26
      });
      return r.status === 0 ? r.stdout : "";
    },
    stop: async () => {
      stopped = true;
      for (const c of children) c.kill("SIGTERM");
      await Promise.all(prs.map(p => p.done));
      for (const s of sockets) s.destroy();
      await new Promise(r => server.close(r));
    }
  };
}
