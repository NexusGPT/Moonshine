/* Self-test of the runner part L6, app.github.copy(): a local stand-in of the public repository's host (a bare
   repository on this Mac and a page server on 127.0.0.1), never a call to GitHub. Must PASS. */

import { test, expect, step } from "../journey.mjs";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import assert from "node:assert/strict";
import { REPO } from "../repo-copy.mjs";

const git = (cwd, args) =>
  spawnSync("git", ["-c", "user.name=Invented Contributor", "-c", "user.email=contributor@example.com", ...args], {
    cwd,
    encoding: "utf8"
  });

test("self-test L6: a local stand-in of the public repository's host", async ({ app, page }) => {
  let gh;
  let pushOut = "";
  assert.ok(app.runDir);
  const work = path.join(app.runDir, `github-self-test-${Date.now()}`);
  await step("SELF#1", "the runner offers app.github.copy, a repository on this Mac", async () => {
    expect(typeof app.github?.copy, "self-test L6: app.github.copy is a function").toBe("function");
    gh = await app.github.copy();
    expect(
      path.isAbsolute(gh.remoteUrl) && !/github\.com/i.test(gh.remoteUrl),
      "self-test L6: the remote is a folder on this Mac"
    ).toBe(true);
    expect(gh.publicFile("README.md"), "self-test L6: main holds the repository's README").toBe(
      readFileSync(path.join(REPO, "README.md"), "utf8")
    );
  });
  await step("SELF#2", "a push of a branch prints the address that opens a pull request", async () => {
    mkdirSync(work, { recursive: true });
    git(work, ["init", "-q", "-b", "invented-change"]);
    writeFileSync(path.join(work, "README.md"), "Invented change of the runner's self-test.\n");
    git(work, ["add", "README.md"]);
    git(work, ["commit", "-q", "-m", "invented change"]);
    expect(git(work, ["remote", "add", "origin", gh.remoteUrl]).status, "self-test L6: the remote is added").toBe(0);
    const r = git(work, ["push", "-u", "origin", "invented-change"]);
    pushOut = `${r.stdout}${r.stderr}`;
    expect(r.status, "self-test L6: the push succeeds").toBe(0);
    expect(pushOut, "self-test L6: the push prints the pull-request address").toMatch(
      /http:\/\/127\.0\.0\.1:\d+\/pull\/new\/invented-change/
    );
    expect(gh.pullRequest("invented-change").state, "self-test L6: no pull request before the form").toBe("not opened");
    expect(gh.pullRequest("invented-change").files, "self-test L6: the record lists the changed file").toContain(
      "README.md"
    );
  });
  await step("SELF#3", "the page opens the pull request, shows its checks and files, and merges it", async () => {
    const found = /http:\/\/127\.0\.0\.1:\d+\/pull\/new\/\S+/.exec(pushOut);
    assert.ok(found);
    const address = found[0];
    await page.goto(address);
    await expect(
      page.getByText(/public repository/i).first(),
      "self-test L6: the form names the public repository"
    ).toBeVisible();
    await page.getByLabel("Title").fill("Invented pull request");
    await page.getByLabel("Description").fill("Made by the runner's self-test.");
    await page.getByRole("button", { name: "Create pull request" }).click();
    await expect(
      page.getByRole("heading", { name: "Invented pull request" }),
      "self-test L6: the pull request page"
    ).toBeVisible();
    // exact: the diff of "Files changed" can hold this stand-in's own source, which contains the same words
    await expect(
      page.getByText("No check: the branch has no workflow in .github/workflows.", { exact: true }),
      "self-test L6: the checks it would run (none here), never shown as run"
    ).toBeVisible();
    await expect(
      page.getByText("Invented change of the runner's self-test.").first(),
      "self-test L6: the files changed"
    ).toBeVisible();
    expect(gh.pullRequest("invented-change").state, "self-test L6: the record says open").toBe("open");
    expect(
      gh.publicFile("README.md").includes("Invented change"),
      "self-test L6: main unchanged before the merge"
    ).toBe(false);
    await page.getByRole("button", { name: "Merge pull request" }).click();
    await expect(page.getByText("Merged into main"), "self-test L6: the page says merged").toBeVisible();
    expect(gh.publicFile("README.md"), "self-test L6: main holds the change after the merge").toBe(
      "Invented change of the runner's self-test.\n"
    );
  });
});
