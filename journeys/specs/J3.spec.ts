/* J3 · Send my change back. Rows: docs/test-plan/tests-builders.md (J3#1 to J3#7).
   Invented data only: one invented line appended to a prompt, an invented committer at example.com.
   Runner parts this journey waits for (docs/TEST-PLAN.md, "What the runner lacks"):
     L6 GitHub: a copy of the repository, a push that answers the pull-request address, the pull request's page and checks.
   J3#1 to J3#3 run in repoCopy(); J3#4 to J3#7 need L6. A missing part shows as its own message, never as an exception. */

import { test, expect, step } from "../lib/journey.ts";
import { REPO } from "../lib/repo-copy.ts";
import { existsSync, appendFileSync, readFileSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

const L6 =
  "GitHub: a copy of the repository, a push that answers the pull-request address, the pull request's page and its checks (app.github.copy)";
const LINE = "Invented line of the journey test J3: prefer the keywords a recruiter would type.";
const PROMPT = "ai-steps/write-keywords/prompt.md";
const CHECKS = [
  "build",
  "server tests",
  "click tests",
  "contract tests",
  "case tests",
  "private-marker scan",
  "secret scanner"
];

const section = (md, headingRe) => {
  const lines = md.split("\n");
  const at = lines.findIndex(l => /^##\s+/.test(l) && headingRe.test(l.replace(/^##\s+/, "")));
  if (at < 0) return "";
  const out: string[] = [];
  for (let i = at + 1; i < lines.length && !/^##\s+/.test(lines[i]); i += 1) out.push(lines[i]);
  return out.join("\n");
};
const firstCommand = text => {
  const fence = /```[a-z]*\n([^`]+?)```/s.exec(text);
  if (fence)
    return (
      fence[1]
        .split("\n")
        .map(l => l.replace(/^\$\s*/, "").trim())
        .find(l => l && !l.startsWith("#")) ?? ""
    );
  const span = /`([^`\n]+)`/.exec(text);
  return span ? span[1].trim() : "";
};
const isCommand = c => /^(pnpm|node|bash|sh|make|docker|podman)\b/.test(c);
const walk = root => {
  const out: string[] = [];
  const go = dir => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (
        [".git", "node_modules", ".runs", ".DS_Store", "dist"].includes(e.name) ||
        e.name === ".env" ||
        (e.name.startsWith(".env.") && e.name !== ".env.example")
      )
        continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) go(p);
      else out.push(path.relative(root, p));
    }
  };
  go(root);
  return out.sort();
};
const git = (cwd, args) =>
  spawnSync("git", ["-c", "user.name=Invented Contributor", "-c", "user.email=contributor@example.com", ...args], {
    cwd,
    encoding: "utf8"
  });

test("J3: send my change back", async ({ page, app, repoCopy }) => {
  test.setTimeout(240_000); // J3#3 and J3#6 run the checks themselves
  const copy = repoCopy(); // "her own copy"
  const st: { remote: Awaited<ReturnType<typeof app.github.copy>> | null; pushOut: string } = {
    remote: null,
    pushOut: ""
  };
  const remoteOf = () => {
    if (!st.remote) throw new Error("J3: the remote is used before J3#1 made it");
    return st.remote;
  };

  await step("J3#1", async () => {
    const msg = "J3: expected: her own copy on GitHub";
    expect(existsSync(path.join(copy, "README.md")), msg).toBe(true);
    expect(walk(copy), msg).toEqual(walk(REPO));
  });

  await step("J3#2", async () => {
    const msg = "J3: expected: the change sits on a branch";
    // clone stand-in: the runner's copy carries no .git, so the copy is committed once as cloned
    git(copy, ["init", "-q"]);
    git(copy, ["add", "-A"]);
    git(copy, ["commit", "-q", "-m", "the copy as cloned"]);
    expect(git(copy, ["branch", "--show-current"]).stdout.trim(), msg).not.toBe("improve-keywords");
    expect(git(copy, ["checkout", "-q", "-b", "improve-keywords"]).status, msg).toBe(0);
    expect(existsSync(path.join(copy, PROMPT)), msg).toBe(true);
    appendFileSync(path.join(copy, PROMPT), `\n${LINE}\n`);
    expect(git(copy, ["branch", "--show-current"]).stdout.trim(), msg).toBe("improve-keywords");
    const status = git(copy, ["status", "--short"])
      .stdout.split("\n")
      .filter(Boolean)
      .map(l => l.slice(3));
    expect(status, msg).toEqual([PROMPT]);
    // the change sits on the branch: committed, so the push of J3#4 carries it
    expect(
      git(copy, ["commit", "-q", "-m", "Prefer the keywords a recruiter would type", "--", PROMPT]).status,
      msg
    ).toBe(0);
    expect(git(copy, ["diff", "--name-only", "HEAD~1", "HEAD"]).stdout.split("\n").filter(Boolean), msg).toEqual([
      PROMPT
    ]);
  });

  await step("J3#3", async () => {
    const msg = "J3: expected: every check passes on her machine";
    // The command is read from README > "Prove it" (rule T13). The real command exists today: package.json scripts.test = node --test 'server/**/*.test.ts' 'connectors/**/*.test.ts' (pnpm test);
    // the README of ce4503f does not name it (finding 2 of HANDOFF.md).
    const command = firstCommand(section(readFileSync(path.join(copy, "README.md"), "utf8"), /^prove it$/i));
    expect(isCommand(command), msg).toBe(true);
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/(KEY|TOKEN|SECRET)$/i.test(k)));
    const r = spawnSync("bash", ["-c", command], { cwd: copy, env, encoding: "utf8", timeout: 80_000 });
    expect(r.status, msg).toBe(0);
  });

  await step("J3#4", async () => {
    const msg = "J3: expected: git prints the address that opens a pull request";
    expect(typeof app.github?.copy, `J3#4: needs the runner part L6: ${L6}`).toBe("function");
    st.remote = await app.github.copy();
    expect(git(copy, ["remote"]).stdout.trim(), msg).toBe("");
    expect(git(copy, ["remote", "add", "origin", st.remote.remoteUrl]).status, msg).toBe(0);
    const r = git(copy, ["push", "-u", "origin", "improve-keywords"]);
    st.pushOut = `${r.stdout}${r.stderr}`;
    expect(st.pushOut, msg).toMatch(/https?:\/\/\S+\/pull\/new\/\S+|https?:\/\/\S+\/compare\/\S+/);
  });

  await step("J3#5", async () => {
    const msg = "J3: expected: the pull request exists; the public checks start";
    expect(typeof app.github?.copy, `J3#5: needs the runner part L6: ${L6}`).toBe("function");
    const address = /https?:\/\/\S+\/(?:pull\/new|compare)\/\S+/.exec(st.pushOut)?.[0] ?? "";
    expect(address !== "", msg).toBe(true);
    await page.goto(address);
    await expect(page.getByText(/public repository/i).first(), msg).toBeVisible();
    await page.getByLabel(/title/i).fill("Improve the keyword prompt");
    await page
      .getByLabel(/description|comment/i)
      .first()
      .fill("One line added to the prompt of the write keywords step.");
    await page.getByRole("button", { name: /create pull request|open a pull request/i }).click();
    await expect(page.getByText("Improve the keyword prompt").first(), msg).toBeVisible();
    await expect(page.getByText(/checks?/i).first(), msg).toBeVisible();
    await expect(page.getByText(/running|pending|started|queued/i).first(), msg).toBeVisible();
  });

  await step("J3#6", async () => {
    const msg =
      "J3: expected: every check is green: build, server tests, click tests, contract tests per connector kind, case tests per AI step, the private-marker scan, the secret scanner";
    expect(typeof app.github?.copy, `J3#6: needs the runner part L6: ${L6}`).toBe("function");
    await page
      .getByRole("tab", { name: /^checks/i })
      .or(page.getByText("Checks", { exact: true }))
      .first()
      .click();
    // "waits for the end": no check queued or running any more
    await expect(page.getByText(/\b(running|queued|pending)\b/i), msg).toHaveCount(0, { timeout: 150_000 });
    for (const name of CHECKS) {
      const row = page
        .locator("li, tr, div")
        .filter({ hasText: new RegExp(name, "i") })
        .last();
      await expect(row, msg).toBeVisible();
      await expect(row, msg).toContainText(/success|passed|green|ok/i);
    }
    await expect(page.getByText(/fail|red|error/i), msg).toHaveCount(0);
  });

  await step("J3#7", async () => {
    const msg = 'J3: expected: "Merged": the change is in the public repository';
    expect(typeof app.github?.copy, `J3#7: needs the runner part L6: ${L6}`).toBe("function");
    expect((await remoteOf().publicFile(PROMPT)).includes(LINE), msg).toBe(false);
    await page
      .getByRole("tab", { name: /files changed/i })
      .or(page.getByText("Files changed"))
      .first()
      .click();
    await expect(page.getByText(LINE.slice(0, 40)).first(), msg).toBeVisible();
    await page
      .getByRole("button", { name: /^merge/i })
      .first()
      .click();
    await expect(page.getByText("Merged", { exact: false }).first(), msg).toBeVisible();
    expect((await remoteOf().publicFile(PROMPT)).includes(LINE), msg).toBe(true);
  });
});
