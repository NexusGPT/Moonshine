// Every address, account and person this runner and its scripts use is invented; the app is the sample of this copy, on this machine only.
// node journeys/seed-drives/run-sample.mjs [--only <name-part>] [--workers <n>] [--timeout <seconds>] [--from <name>] [--before <name>] [--resume] [--serve]
// Runs the carried click scripts of this folder (every .mjs that is not a .test.ts, a runner or in lib/) against the app of this
// copy. Each script gets an app of its own: a scratch database (ms_scratch_seed_drives_<suffix>, dropped after the script), the
// sample connectors and the sample seed, on a port from 6100 to 6119. The script finds the app by MOONSHINE_BASE.
// Prints one line per script: name, exit code, its last RESULT line; then "RESULT: <n> of <m> scripts exit 0".
// SEED_DRIVES_LOGS=<folder>: also writes each script's full output there. SEED_DRIVES_JSON=<file>: writes [{ name, code, result }].
// --workers: scripts run at once, 1 to 8 (default 4). --serve: starts one app, prints its address and waits, to try a script by hand.
// Needs DATABASE_URL or JOURNEYS_ADMIN_URL: an administrator address of a database on this machine (never printed).
import fs from "node:fs";
import path from "node:path";
import net from "node:net";
import os from "node:os";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createScratchDb, atStop, stopOnCrash, reapOrphans } from "../lib/scratch-db.ts";
import { startApp } from "../lib/app-server.ts";
import { REPO } from "../lib/repo-copy.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = n => {
  const i = process.argv.indexOf(n);
  return i < 0 ? null : process.argv[i + 1];
};
const only = arg("--only");
const from = arg("--from"),
  upTo =
    arg("--before"); /* a slice of the sorted list: names >= from and < before, so two runners can share the list */
const resume =
  process.argv.includes("--resume"); /* keep the script whose log in SEED_DRIVES_LOGS already ends in its exit line */
const limit = Number(arg("--timeout") || 240) * 1000;
const workers = Math.max(1, Math.min(8, Number(arg("--workers") || 4)));
const logs = process.env.SEED_DRIVES_LOGS || "";
const taken = new Set();
const PREFIX = "ms_scratch_seed_drives_";

/* One lock file per port, shared by every runner of this machine: <PORTS>/<port>.lock holds the pid of the runner that has the port.
   A runner holds it from the pick until its app is stopped; a lock whose pid is no longer alive is removed by the next pick. */
const PORTS = path.join(
  os.platform() === "win32" ? os.tmpdir() : "/tmp",
  "ms-seed-drives-ports"
); /* one folder for the whole machine, whatever TMPDIR says */
const alive = pid => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
};
function lockPort(p) {
  const f = path.join(PORTS, `${p}.lock`);
  for (let i = 0; i < 2; i++) {
    try {
      const fd = fs.openSync(f, "wx");
      fs.writeSync(fd, String(process.pid));
      fs.closeSync(fd);
      return true;
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
      const pid = Number(fs.readFileSync(f, "utf8").trim());
      if (pid && alive(pid)) return false;
      try {
        fs.unlinkSync(f);
      } catch {}
    }
  }
  return false;
}
function releasePort(p) {
  taken.delete(p);
  const f = path.join(PORTS, `${p}.lock`);
  try {
    if (Number(fs.readFileSync(f, "utf8").trim()) === process.pid) fs.unlinkSync(f);
  } catch {}
}

/** A port from 6100 to 6119 that no runner holds and that is free now; locked until the caller releases it with releasePort. */
async function takePort() {
  fs.mkdirSync(PORTS, { recursive: true });
  for (let p = 6100; p <= 6119; p++) {
    if (taken.has(p) || !lockPort(p)) continue;
    taken.add(p);
    const ok = await new Promise(res => {
      const s = net.createServer();
      s.once("error", () => res(false));
      s.listen(p, "127.0.0.1", () => s.close(() => res(true)));
    });
    if (ok) return p;
    releasePort(p);
  }
  throw new Error("no free port from 6100 to 6119");
}

/** The carried scripts: every .mjs of this folder's top level but the runner. The *.test.ts files run on stand-ins in a vm and need no app. */
export const carried = () =>
  fs
    .readdirSync(here)
    .filter(f => /\.mjs$/.test(f) && f !== "run-sample.mjs" && f !== "tests-md.test.ts")
    .sort();

/** Starts an app on a scratch database of its own. Answers { url, stop() }; stop() ends the app and drops the database. */
async function freshApp(tag) {
  const adminUrl = process.env.JOURNEYS_ADMIN_URL || process.env.DATABASE_URL;
  const db = await createScratchDb({ repoRoot: REPO, adminUrl, prefix: PREFIX, tag, seed: true });
  let app = null,
    port = null;
  /* Stopped by a signal or an uncaught error: the app stops, its port lock goes, then the database is dropped (scratch-db.ts). */
  const untie = atStop(async () => {
    if (app) await app.stop();
    if (port) releasePort(port);
  });
  const stop = async () => {
    untie();
    try {
      if (app) await app.stop();
    } finally {
      if (port) releasePort(port);
      await db.drop();
    }
  };
  /* The app may not get its port (a program that is no runner took it after the check): its log then says EADDRINUSE and has no
     line "on :<port>", and the address may answer for that other program. Such a start is stopped and the next port tried. */
  for (let attempt = 1; ; attempt++) {
    try {
      port = await takePort();
      const logFile = path.join(process.env.TMPDIR || "/tmp", `seed-drives-server-${process.pid}-${port}.log`);
      const from = fs.existsSync(logFile) ? fs.statSync(logFile).size : 0;
      app = await startApp({ root: REPO, databaseUrl: db.url, port, logFile, env: { MOONSHINE_TEST_HOOKS: "1" } });
      const said = fs.readFileSync(logFile, "utf8").slice(from);
      if (!said.includes(`port ${port}: EADDRINUSE`) && said.includes(` on :${port} `)) break;
      await app.stop();
      app = null;
      throw new Error(`app: port ${port} was taken by another program`);
    } catch (e) {
      if (app) {
        await app.stop();
        app = null;
      }
      if (port) {
        releasePort(port);
        port = null;
      }
      if (attempt >= 4) {
        await stop();
        throw e;
      }
    }
  }
  return { url: app.url, pid: app.pid, stop };
}

function runOne(script, url) {
  return new Promise(resolve => {
    const c = spawn(process.execPath, [path.join(here, script)], {
      env: { ...process.env, MOONSHINE_BASE: url, SKIP_R9: process.env.SKIP_R9 || "1" },
      stdio: ["ignore", "pipe", "pipe"]
    });
    let out = "",
      timedOut = false;
    c.stdout.on("data", d => {
      out += d;
    });
    c.stderr.on("data", d => {
      out += d;
    });
    const t = setTimeout(() => {
      timedOut = true;
      c.kill("SIGKILL");
    }, limit);
    c.on("close", (code, sig) => {
      clearTimeout(t);
      resolve({ out, code: timedOut ? "timeout" : code === null ? "signal " + sig : code });
    });
  });
}

async function main() {
  stopOnCrash();
  const reaped = await reapOrphans({
    adminUrl: process.env.JOURNEYS_ADMIN_URL || process.env.DATABASE_URL,
    prefix: PREFIX
  });
  for (const n of reaped) console.log(`scratch database ${n} of a stopped run: dropped`);
  if (process.argv.includes("--serve")) {
    const a = await freshApp("serve");
    console.log("app on " + a.url + " (pid " + a.pid + ")");
    const end = () => a.stop().then(() => process.exit(0));
    process.once("SIGTERM", end);
    process.once("SIGINT", end);
    await new Promise(() => {});
  }
  if (logs) fs.mkdirSync(logs, { recursive: true });
  const all = carried().filter(
    f =>
      (!only || f.includes(only)) &&
      (!from || f >= from) &&
      (!upTo || f < upTo) &&
      !(
        resume &&
        logs &&
        fs.existsSync(path.join(logs, f.replace(/\.mjs$/, ".log"))) &&
        /\nexit \S+\n$/.test(fs.readFileSync(path.join(logs, f.replace(/\.mjs$/, ".log")), "utf8"))
      )
  );
  const results = [];
  let next = 0,
    pass = 0;
  const work = async w => {
    while (next < all.length) {
      const t = all[next++];
      let r;
      try {
        if (/\.test\.ts$/.test(t)) {
          r = await runOne(t, "http://127.0.0.1:0");
          if (r.code === 0 && !/ 0 BAD\s*$/.test(r.out.trim().split("\n").pop())) r.code = 1;
          r.out += "\nRESULT: " + r.out.trim().split("\n").pop();
        } else {
          const a = await freshApp(`w${w}`);
          try {
            r = await runOne(t, a.url);
          } finally {
            await a.stop();
          }
        }
      } catch (e) {
        r = { out: "harness: " + String(e.message).slice(0, 200), code: "harness" };
      }
      const res = (
        r.out
          .split("\n")
          .filter(l => /^RESULT/.test(l))
          .pop() || "no RESULT line"
      ).trim();
      if (r.code === 0) pass++;
      if (logs) fs.writeFileSync(path.join(logs, t.replace(/\.mjs$/, ".log")), r.out + "\nexit " + r.code + "\n");
      results.push({ name: t, code: r.code, result: res.slice(0, 200) });
      console.log(`${t.padEnd(34)} exit ${String(r.code).padEnd(3)} ${res.slice(0, 160)}`);
    }
  };
  await Promise.all(Array.from({ length: workers }, (_, w) => work(w)));
  if (process.env.SEED_DRIVES_JSON)
    fs.writeFileSync(
      process.env.SEED_DRIVES_JSON,
      JSON.stringify(
        results.sort((a, b) => a.name.localeCompare(b.name)),
        null,
        1
      )
    );
  console.log(`RESULT: ${pass} of ${all.length} scripts exit 0`);
  process.exitCode = pass === all.length ? 0 : 1;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
