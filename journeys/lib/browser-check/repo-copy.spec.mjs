/* Check of the runner: a terminal step gets a temporary copy of the repository of its own, and what
   the step changes there never reaches the working tree. */

import { test, expect, step } from "../journey.mjs";
import { existsSync, readFileSync, writeFileSync, lstatSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { REPO } from "../repo-copy.mjs";

test("browser check: a terminal step works on its own copy of the repository", async ({ repoCopy }) => {
  let copy;
  await step("SELF#1", "makes a copy of the repository for the step", async () => {
    copy = repoCopy();
    expect(existsSync(path.join(copy, "server", "server.mjs")), "repo copy: the server file is there").toBe(true);
    expect(existsSync(path.join(copy, ".git")), "repo copy: no .git folder").toBe(false);
    expect(lstatSync(path.join(copy, "node_modules")).isSymbolicLink(), "repo copy: node_modules is a link").toBe(true);
  });
  await step("SELF#2", "changes a file in the copy and runs a command there", async () => {
    const file = path.join(copy, "VERSION");
    const before = readFileSync(path.join(REPO, "VERSION"), "utf8");
    writeFileSync(file, "0.0.0-journey\n");
    const run = spawnSync(
      process.execPath,
      ["-e", "process.stdout.write(require('fs').readFileSync('VERSION','utf8'))"],
      { cwd: copy, encoding: "utf8" }
    );
    expect(run.stdout, "repo copy: the command sees the changed file").toBe("0.0.0-journey\n");
    expect(readFileSync(path.join(REPO, "VERSION"), "utf8"), "repo copy: the working tree is unchanged").toBe(before);
  });
});
