/* Playwright's configuration for the journey tests. Read by journeys/run.mjs, which sets:
     JOURNEYS_FILES     JSON list of the absolute spec files to run
     JOURNEYS_BASE_URL  the running app
     JOURNEYS_RUN_DIR   the folder of this run (results, traces, screenshots)
   One worker, tests in file order: the journeys share one app and one scratch database. */

import { defineConfig } from "@playwright/test";
import { existsSync, readdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const runDir = process.env.JOURNEYS_RUN_DIR || path.join(os.tmpdir(), "moonshine-journeys-config-only");
const files = JSON.parse(process.env.JOURNEYS_FILES || "[]");

/* The installed browser of this machine: JOURNEYS_CHROMIUM names it, else the newest headless
   shell under the Playwright cache is used when Playwright's own pinned build is not installed. */
function installedBrowser() {
  if (process.env.JOURNEYS_CHROMIUM) return process.env.JOURNEYS_CHROMIUM;
  const cache = process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(os.homedir(), "Library", "Caches", "ms-playwright");
  if (!existsSync(cache)) return undefined;
  const shells = readdirSync(cache)
    .filter(d => d.startsWith("chromium_headless_shell-"))
    .sort();
  for (const d of shells.reverse()) {
    for (const arch of [
      "chrome-headless-shell-mac-arm64",
      "chrome-headless-shell-mac-x64",
      "chrome-headless-shell-linux"
    ]) {
      const exe = path.join(cache, d, arch, "chrome-headless-shell");
      if (existsSync(exe)) return exe;
    }
  }
  return undefined;
}
const executablePath = installedBrowser();

export default defineConfig({
  testDir: path.join(here, "journeys"),
  testMatch: files.length ? files : "**/*.spec.mjs",
  outputDir: path.join(runDir, "artifacts"),
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [[path.join(here, "journeys", "lib", "reporter.mjs")]],
  use: {
    baseURL: process.env.JOURNEYS_BASE_URL,
    headless: true,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    launchOptions: executablePath ? { executablePath } : {}
  }
});
