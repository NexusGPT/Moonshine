// Every address, account and person this runner and its scripts use is invented; the app is the sample of this copy, on this machine only.
// node journeys/seed-drives/run-sample.mjs [--only <name-part>] [--workers <n>] [--timeout <seconds>] [--from <name>] [--before <name>] [--resume] [--serve]
// Runs the carried click scripts of this folder (every .mjs that is not a .test.mjs, a runner or in lib/) against the app of this
// copy. Each script gets an app of its own: a scratch database (ms_scratch_seed_drives_<suffix>, dropped after the script), the
// sample connectors and the sample seed, on a port from 6100 to 6119. The script finds the app by MOONSHINE_BASE.
// Prints one line per script: name, exit code, its last RESULT line; then "RESULT: <n> of <m> scripts exit 0".
// SEED_DRIVES_LOGS=<folder>: also writes each script's full output there. SEED_DRIVES_JSON=<file>: writes [{ name, code, result }].
// --workers: scripts run at once, 1 to 8 (default 4). --serve: starts one app, prints its address and waits, to try a script by hand.
// Needs DATABASE_URL or JOURNEYS_ADMIN_URL: an administrator address of a database on this machine (never printed).
import fs from "node:fs";
import path from "node:path";
import net from "node:net";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createScratchDb, atStop, stopOnCrash, reapOrphans } from "../lib/scratch-db.mjs";
import { startApp } from "../lib/app-server.mjs";
import { REPO } from "../lib/repo-copy.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (n) => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };
const only = arg("--only");
const from = arg("--from"), upTo = arg("--before"); /* a slice of the sorted list: names >= from and < before, so two runners can share the list */
const resume = process.argv.includes("--resume"); /* keep the script whose log in SEED_DRIVES_LOGS already ends in its exit line */
const limit = Number(arg("--timeout") || 240) * 1000;
const workers = Math.max(1, Math.min(8, Number(arg("--workers") || 4)));
const logs = process.env.SEED_DRIVES_LOGS || "";
const taken = new Set();
const PREFIX = "ms_scratch_seed_drives_";

/** A port from 6100 to 6119 that nobody of this run holds and that is free now; the caller releases it with taken.delete. */
async function takePort() {
  for (let p = 6100; p <= 6119; p++) {
    if (taken.has(p)) continue;
    const ok = await new Promise((res) => { const s = net.createServer(); s.once("error", () => res(false)); s.listen(p, "127.0.0.1", () => s.close(() => res(true))); });
    if (ok) { taken.add(p); return p; }
  }
  throw new Error("no free port from 6100 to 6119");
}

/** The carried scripts: every .mjs of this folder's top level but the runner. The *.test.mjs files run on stand-ins in a vm and need no app. */
export const carried = () => fs.readdirSync(here).filter((f) => /\.mjs$/.test(f) && f !== "run-sample.mjs" && f !== "tests-md.test.mjs").sort();

/** Starts an app on a scratch database of its own. Answers { url, stop() }; stop() ends the app and drops the database. */
async function freshApp(tag) {
  const adminUrl = process.env.JOURNEYS_ADMIN_URL || process.env.DATABASE_URL;
  const db = await createScratchDb({ repoRoot: REPO, adminUrl, prefix: PREFIX, tag });
  const port = await takePort();
  let app = null;
  /* Stopped by a signal or an uncaught error: the app stops, then the database is dropped (scratch-db.mjs). */
  const untie = atStop(async () => { if (app) await app.stop(); });
  const stop = async () => { untie(); try { if (app) await app.stop(); } finally { taken.delete(port); await db.drop(); } };
  try {
    app = await startApp({ root: REPO, databaseUrl: db.url, port, logFile: path.join(process.env.TMPDIR || "/tmp", `seed-drives-server-${process.pid}-${port}.log`), env: { MOONSHINE_TEST_HOOKS: "1" } });
  } catch (e) { await stop(); throw e; }
  return { url: app.url, pid: app.pid, stop };
}

function runOne(script, url) {
  return new Promise((resolve) => {
    const c = spawn(process.execPath, [path.join(here, script)], { env: { ...process.env, MOONSHINE_BASE: url, SKIP_R9: process.env.SKIP_R9 || "1" }, stdio: ["ignore", "pipe", "pipe"] });
    let out = "", timedOut = false;
    c.stdout.on("data", (d) => { out += d; });
    c.stderr.on("data", (d) => { out += d; });
    const t = setTimeout(() => { timedOut = true; c.kill("SIGKILL"); }, limit);
    c.on("close", (code, sig) => { clearTimeout(t); resolve({ out, code: timedOut ? "timeout" : code === null ? "signal " + sig : code }); });
  });
}

async function main() {
  stopOnCrash();
  const reaped = await reapOrphans({ adminUrl: process.env.JOURNEYS_ADMIN_URL || process.env.DATABASE_URL, prefix: PREFIX });
  for (const n of reaped) console.log(`scratch database ${n} of a stopped run: dropped`);
  if (process.argv.includes("--serve")) {
    const a = await freshApp("serve");
    console.log("app on " + a.url + " (pid " + a.pid + ")");
    const end = () => a.stop().then(() => process.exit(0));
    process.once("SIGTERM", end); process.once("SIGINT", end);
    await new Promise(() => {});
  }
  if (logs) fs.mkdirSync(logs, { recursive: true });
  const all = carried().filter((f) => (!only || f.includes(only)) && (!from || f >= from) && (!upTo || f < upTo) && !(resume && logs && fs.existsSync(path.join(logs, f.replace(/\.mjs$/, ".log"))) && /\nexit \S+\n$/.test(fs.readFileSync(path.join(logs, f.replace(/\.mjs$/, ".log")), "utf8"))));
  const results = [];
  let next = 0, pass = 0;
  const work = async (w) => {
    while (next < all.length) {
      const t = all[next++];
      let r;
      try {
        if (/\.test\.mjs$/.test(t)) { r = await runOne(t, "http://127.0.0.1:0"); if (r.code === 0 && !/ 0 BAD\s*$/.test(r.out.trim().split("\n").pop())) r.code = 1; r.out += "\nRESULT: " + r.out.trim().split("\n").pop(); }
        else { const a = await freshApp(`w${w}`);
          try { r = await runOne(t, a.url); } finally { await a.stop(); } }
      } catch (e) { r = { out: "harness: " + String(e.message).slice(0, 200), code: "harness" }; }
      const res = (r.out.split("\n").filter((l) => /^RESULT/.test(l)).pop() || "no RESULT line").trim();
      if (r.code === 0) pass++;
      if (logs) fs.writeFileSync(path.join(logs, t.replace(/\.mjs$/, ".log")), r.out + "\nexit " + r.code + "\n");
      results.push({ name: t, code: r.code, result: res.slice(0, 200) });
      console.log(`${t.padEnd(34)} exit ${String(r.code).padEnd(3)} ${res.slice(0, 160)}`);
    }
  };
  await Promise.all(Array.from({ length: workers }, (_, w) => work(w)));
  if (process.env.SEED_DRIVES_JSON) fs.writeFileSync(process.env.SEED_DRIVES_JSON, JSON.stringify(results.sort((a, b) => a.name.localeCompare(b.name)), null, 1));
  console.log(`RESULT: ${pass} of ${all.length} scripts exit 0`);
  process.exitCode = pass === all.length ? 0 : 1;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
