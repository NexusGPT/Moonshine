/* Self-test of the runner part L8, app.olderTab(versionRef): a tab whose page code is the code of an older
   commit while the app serves the newer one; its /api/ requests still reach the running app. Must PASS.
   The older commit: the parent of the last commit that changed public/, read from git; the file: one that
   commit changed. */

import { test, expect, step } from "../journey.ts";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { REPO } from "../repo-copy.ts";

const git = args => spawnSync("git", ["-C", REPO, ...args], { encoding: "utf8" });

test("self-test L8: a tab with older page code", async ({ app, page }) => {
  const last = git(["log", "-1", "--format=%H", "--", "public"]).stdout.trim();
  const older = `${last}^`;
  const changed = git(["diff", "--name-only", older, last, "--", "public"])
    .stdout.split("\n")
    .filter(f => /\.(js|css|html)$/.test(f))[0];
  const urlPath = `/${changed.replace(/^public\//, "")}`;
  const olderText = git(["show", `${older}:${changed}`]).stdout;
  const newerText = git(["show", `HEAD:${changed}`]).stdout;
  let tab;
  await step("SELF#1", "the runner offers app.olderTab", async () => {
    expect(olderText !== newerText, `self-test L8: ${changed} differs between ${older} and HEAD`).toBe(true);
    expect(typeof app.olderTab, "self-test L8: app.olderTab is a function").toBe("function");
  });
  await step("SELF#2", "the older tab gets the older page code; the app's own page gets the newer", async () => {
    assert.ok(app.olderTab);
    tab = await app.olderTab(older);
    const inOlder = await tab.page.goto(`${app.url}${urlPath}`);
    expect(await inOlder.text(), `self-test L8: the older tab reads ${changed} of the older commit`).toBe(olderText);
    const inNewer = await page.goto(`${app.url}${urlPath}`);
    assert.ok(inNewer);
    expect(await inNewer.text(), `self-test L8: the app's own page reads ${changed} of HEAD`).toBe(newerText);
  });
  await step(
    "SELF#3",
    "the older tab's requests to /api/ reach the running app, with the same session as the page",
    async () => {
      const status = await tab.page.evaluate(async () => (await fetch("/api/healthz")).status);
      expect(status, "self-test L8: the older tab reaches the running app").toBe(200);
      expect(
        tab.page.context(),
        "self-test L8: the older tab shares the page's browser context (the same signed-in person)"
      ).toBe(page.context());
    }
  );
  await step("SELF#4", "the word older names the parent of the repository's HEAD", async () => {
    assert.ok(app.olderTab);
    const t2 = await app.olderTab("older");
    expect(t2.ref, "self-test L8: older is HEAD^").toBe(git(["rev-parse", "HEAD^"]).stdout.trim());
  });
});
