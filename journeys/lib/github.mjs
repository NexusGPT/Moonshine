/* Runner part L6, app.github.copy(): a LOCAL stand-in of the public repository's host. Never a call to GitHub.
   It makes, under the run folder:
     - a bare repository on this Mac (the "public repository"), whose main is one commit holding the files of the
       repository's HEAD (git archive), made by an invented committer;
     - a post-receive hook that prints, on a push of a branch, the address that opens a pull request;
     - a small page server on 127.0.0.1 (a free port outside the browsers' blocked list):
         GET  /pull/new/<branch>    the form: Title, Description, "Create pull request"
         POST /pull                 records the pull request, then shows it
         GET  /pull/<n>             its title, its "Checks" (the checks the branch's .github/workflows would run, each
                                    "not run": the stand-in runs no check), its "Files changed", a "Merge" button
         POST /pull/<n>/merge       a squash merge into main; the page then says "Merged"
   Answers { remoteUrl, url, pullRequest(branch), publicFile(path), stop() }:
     pullRequest(branch) -> { branch, base: "main", files: [...], checks: [{ name, state: "not run" }], state, number }
                           (the record of what a pull request of that branch would run; state "not opened" until the form is sent)
     publicFile(path)    -> the text of that file on the public repository's main ("" when absent). */

import { createServer } from "node:http";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { listenLocal } from "./stand-ins.mjs";
import { REPO } from "./repo-copy.mjs";

const WHO = ["-c", "user.name=Invented Stand-in", "-c", "user.email=stand-in@example.com"];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function git(gitDir, args, input) {
  const r = spawnSync("git", [...WHO, `--git-dir=${gitDir}`, ...args], { encoding: "utf8", input, maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`github stand-in: git ${args[0]} failed: ${String(r.stderr).trim()}`);
  return r.stdout;
}

const page = (title, body) => `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title></head><body>
<p>Local stand-in of the public repository's host (journey runner part L6): nothing here reaches GitHub.</p>
${body}</body></html>`;

export async function githubCopy({ dir, repo = REPO }) {
  mkdirSync(dir, { recursive: true });
  const bare = path.join(dir, "public.git");
  const init = spawnSync("git", ["init", "-q", "--bare", "--initial-branch=main", bare], { encoding: "utf8" });
  if (init.status !== 0) throw new Error(`github stand-in: git init failed: ${init.stderr}`);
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

  const prs = [];
  const checksOf = (ref) => {
    const out = spawnSync("git", [`--git-dir=${bare}`, "ls-tree", "--name-only", `${ref}:.github/workflows`], { encoding: "utf8" });
    if (out.status !== 0) return [];
    return out.stdout.split("\n").filter((f) => /\.ya?ml$/.test(f)).flatMap((f) => {
      const text = git(bare, ["show", `${ref}:.github/workflows/${f}`]);
      const names = [...text.matchAll(/^\s{4}name:\s*(.+)$/gm)].map((m) => m[1].trim().replace(/^["']|["']$/g, ""));
      return (names.length ? names : [f]).map((name) => ({ name, state: "not run" }));
    });
  };
  const filesOf = (branch) => git(bare, ["diff", "--name-only", "main", `refs/heads/${branch}`]).split("\n").filter(Boolean);
  const hasBranch = (b) => spawnSync("git", [`--git-dir=${bare}`, "rev-parse", "--verify", "-q", `refs/heads/${b}`], { encoding: "utf8" }).status === 0;

  const server = createServer(async (req, res) => {
    const u = new URL(req.url, "http://127.0.0.1");
    const html = (status, title, body) => { res.writeHead(status, { "content-type": "text/html; charset=utf-8" }); res.end(page(title, body)); };
    const back = (to) => { res.writeHead(303, { location: to }); res.end(); };
    const parts = [];
    for await (const c of req) parts.push(c);
    const form = new URLSearchParams(Buffer.concat(parts).toString("utf8"));
    try {
      let m;
      if (req.method === "GET" && (m = /^\/pull\/new\/(.+)$/.exec(u.pathname))) {
        const branch = decodeURIComponent(m[1]);
        if (!hasBranch(branch)) return html(404, "No such branch", `<p>No branch ${esc(branch)} on the public repository.</p>`);
        return html(200, "Open a pull request", `<h1>Open a pull request on the public repository</h1>
<form method="post" action="/pull"><input type="hidden" name="branch" value="${esc(branch)}">
<label>Title <input name="title"></label><label>Description <textarea name="description"></textarea></label>
<button type="submit">Create pull request</button></form>`);
      }
      if (req.method === "POST" && u.pathname === "/pull") {
        const branch = form.get("branch") ?? "";
        if (!hasBranch(branch)) return html(404, "No such branch", `<p>No branch ${esc(branch)}.</p>`);
        prs.push({ number: prs.length + 1, branch, title: form.get("title") ?? "", description: form.get("description") ?? "", state: "open" });
        return back(`/pull/${prs.length}`);
      }
      if ((m = /^\/pull\/(\d+)(\/merge)?$/.exec(u.pathname))) {
        const pr = prs[Number(m[1]) - 1];
        if (!pr) return html(404, "No such pull request", "<p>No such pull request.</p>");
        if (req.method === "POST" && m[2]) {
          const t = git(bare, ["rev-parse", `refs/heads/${pr.branch}^{tree}`]).trim();
          const c = git(bare, ["commit-tree", t, "-p", "main", "-m", `${pr.title} (#${pr.number})`]).trim();
          git(bare, ["update-ref", "refs/heads/main", c]);
          pr.state = "merged";
          return back(`/pull/${pr.number}`);
        }
        const checks = checksOf(`refs/heads/${pr.branch}`);
        const diff = pr.state === "merged" ? "" : git(bare, ["diff", "main", `refs/heads/${pr.branch}`]);
        return html(200, pr.title, `<h1>${esc(pr.title)}</h1><p>${esc(pr.description)}</p>
<p>${pr.state === "merged" ? "Merged into main" : "Open: wants to merge " + esc(pr.branch) + " into main"}</p>
<section><h2>Checks</h2>${checks.length ? `<ul>${checks.map((c) => `<li>${esc(c.name)}: not run (the local stand-in runs no check)</li>`).join("")}</ul>` : "<p>No check: the branch has no workflow in .github/workflows.</p>"}</section>
<section><h2>Files changed</h2><pre>${esc(diff)}</pre></section>
${pr.state === "merged" ? "" : `<form method="post" action="/pull/${pr.number}/merge"><button type="submit">Merge pull request</button></form>`}`);
      }
      return html(404, "Not found", "<p>Not found.</p>");
    } catch (e) {
      return html(500, "Stand-in error", `<pre>${esc(e.message)}</pre>`);
    }
  });
  const port = await listenLocal(server);
  const url = `http://127.0.0.1:${port}`;
  const hook = path.join(bare, "hooks", "post-receive");
  writeFileSync(hook, [
    "#!/bin/sh",
    "# journey runner part L6: the address that opens a pull request (local stand-in)",
    "while read old new ref; do",
    "  b=$(echo \"$ref\" | sed 's#^refs/heads/##')",
    "  [ \"$b\" = main ] && continue",
    "  echo \"Create a pull request for '$b' on the public repository by visiting:\"",
    `  echo "     ${url}/pull/new/$b"`,
    "done",
    "",
  ].join("\n"));
  chmodSync(hook, 0o755);
  const sockets = new Set();
  server.on("connection", (s) => { sockets.add(s); s.on("close", () => sockets.delete(s)); });
  return {
    remoteUrl: bare,
    url,
    pullRequest: (branch) => {
      if (!hasBranch(branch)) throw new Error(`github stand-in: no branch ${branch} was pushed`);
      const pr = [...prs].reverse().find((p) => p.branch === branch);
      return { branch, base: "main", files: filesOf(branch), checks: checksOf(`refs/heads/${branch}`), state: pr?.state ?? "not opened", number: pr?.number ?? null };
    },
    publicFile: (file) => {
      const r = spawnSync("git", [`--git-dir=${bare}`, "show", `main:${file}`], { encoding: "utf8", maxBuffer: 1 << 26 });
      return r.status === 0 ? r.stdout : "";
    },
    stop: async () => { for (const s of sockets) s.destroy(); await new Promise((r) => server.close(r)); },
  };
}
