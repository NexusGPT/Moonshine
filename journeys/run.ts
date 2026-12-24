#!/usr/bin/env node
/* The journey runner.

     node journeys/run.ts                              every journeys/specs/*.spec.ts and journeys/seams/*.spec.ts
     node journeys/run.ts J7                           one journey: journeys/specs/J7.spec.ts
     node journeys/run.ts journeys/lib/self-test       every *.spec.ts of a folder
     node journeys/run.ts path/to/one.spec.ts         one file
     node journeys/run.ts --passing                    exactly the journeys of journeys/passing.json (the public
                                                        check): it fails when one of them fails
     node journeys/run.ts --survey [J<number>...]      every step of every journey runs, a failed one too; at the
                                                        end one line per journey ("J19: 4 of 9 steps hold; fail #5,
                                                        #7; did not run #8, #9") and "steps that hold N of M", also
                                                        written to survey.json in the run's folder; exit 0 unless the
                                                        runner itself breaks (exit 2)
     (pnpm run journeys <the same arguments>)

   journeys/passing.json lists the journeys that pass whole. A run of other journeys prints, at its end, each journey
   outside that list that passed whole: "journeys: J7 passed whole and is not in journeys/passing.json: add it".

   What it does, in order:
     1. finds the spec files (the two folders above, or the paths given);
     2. takes a place in the browser queue when JOURNEYS_SLOT_SCRIPT names the queue script
        (it runs itself once more through "bash $JOURNEYS_SLOT_SCRIPT", SLOTS default 4);
     3. copies the repository to a temporary folder; then, for EACH journey file on its own (so no journey meets the
        records another planted): makes a scratch database, applies the app's own migrations to it and
        writes the sample agency into it (scripts/seed-sample.ts);
     4. unless JOURNEYS_MESSAGING=settings: starts a messaging stand-in on 127.0.0.1 (journeys/lib/stand-ins.ts) whose
        account a test can stop and start through the control address, and names the fixture messaging connector in
        the app copy's settings, which asks that stand-in (MOONSHINE_FIXTURE_MESSAGING_STATUS) whether the account is
        connected; then starts the app from the copy on that database, in the pages' sample mode (no test person), with
        MOONSHINE_TEST_HOOKS=1 (the server's test opening, when the server has it), and opens the control
        address the tests use to restart it (journeys/lib/control.ts; the parts a test gets:
        journeys/lib/parts.ts);
     5. runs the specs on the public Playwright test runner, one worker, and prints for a failing
        journey: FAIL <journey>#<step> <the step's words>, then its assertion;
     6. stops that app by its pid, prints the SQL errors by table and drops that scratch database; at the end, checks
        the record numbers handed out, shows that no scratch database of the run is left, and prints the total
        "journeys: all: <n> passed, <n> failed, <n> did not run" (the merged results.json in the run's folder).
   At its start the runner drops the scratch databases of its prefix left by a run that no longer runs on this host (their
   mark, journeys/lib/scratch-db.ts). Stopped by SIGINT, SIGTERM or an uncaught error, it stops the app and drops the
   databases it made before it exits (130, 143, 1).
   Exit code: Playwright's (0 all passed, 1 a test failed), 2 a runner problem, 75 no place in the queue.

   Settings (environment): JOURNEYS_ADMIN_URL or DATABASE_URL (a database on this machine, used only to
   create and drop scratch databases), JOURNEYS_DB_PREFIX (default ms_journeys_), JOURNEYS_PORT (default:
   a free port), JOURNEYS_OUT (folder of the runs; default the system temporary folder), JOURNEYS_KEEP=1
   (keep the temporary copies), JOURNEYS_CHROMIUM (path of the browser), JOURNEYS_SLOT_SCRIPT, JOURNEYS_MESSAGING=settings
   (the settings' own messaging connector instead of the one a test can stop, step 4), JOURNEYS_CPU_SLOW=<rate> (every
   page's CPU slowed <rate> times) and JOURNEYS_SAVE_DELAY_MS=<ms> (each page document write answered later): a journey
   as on a slow machine (journeys/lib/slow.ts; they reach the tests through the environment). */

import { spawn } from "node:child_process";
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeRepoCopy, REPO } from "./lib/repo-copy.ts";
import { createScratchDb, listScratch, dropScratch, atStop, stopOnCrash, reapOrphans } from "./lib/scratch-db.ts";
import { startApp } from "./lib/app-server.ts";
import { safePort } from "./lib/parts.ts";
import { serviceStandIn } from "./lib/stand-ins.ts";
import { readJourneySource } from "../scripts/journey-steps.ts";
import { startControl } from "./lib/control.ts";
import { slowLine } from "./lib/slow.ts";
import { summarizeSqlErrors, sqlErrorLines } from "./lib/sql-errors.ts";

type StepLine = { journey: string; step: number; hold?: boolean; message?: string };

const SELF = fileURLToPath(import.meta.url);
const say = line => console.log(line);

export const PASSING_FILE = path.join(REPO, "journeys", "passing.json");

/** The survey of a run: the step lines written by the journeys (journeys/lib/journey.ts) against the steps each
    journey has (the journey list, or journeys/steps.json). A step with no line did not run: it does not hold. */
export function surveyOf(lines: StepLine[], steps, journeys: string[]) {
  const byJourney = new Map(journeys.map(j => [j, new Map<number, StepLine>()]));
  for (const l of lines) if (byJourney.has(l.journey)) byJourney.get(l.journey)?.set(l.step, l);
  const rows: {
    journey: string;
    steps: number;
    hold: number;
    failed: number[];
    notRun: number[];
    messages: Record<string, string>;
  }[] = [];
  let hold = 0;
  let all = 0;
  for (const j of journeys) {
    const numbers = Object.keys(steps)
      .filter(k => k.startsWith(`${j}#`))
      .map(k => Number(k.split("#")[1]))
      .sort((a, b) => a - b);
    const seen = byJourney.get(j) ?? new Map<number, StepLine>();
    const holds = numbers.filter(n => seen.get(n)?.hold === true);
    const failed = numbers.filter(n => seen.get(n)?.hold === false);
    const notRun = numbers.filter(n => !seen.has(n));
    hold += holds.length;
    all += numbers.length;
    rows.push({
      journey: j,
      steps: numbers.length,
      hold: holds.length,
      failed,
      notRun,
      messages: Object.fromEntries(failed.map(n => [n, seen.get(n)?.message ?? ""]))
    });
  }
  return { rows, hold, all };
}

/** "J19: 4 of 9 steps hold; fail #5, #7; did not run #8" */
export function surveyLineOf(r) {
  const parts = [`${r.journey}: ${r.hold} of ${r.steps} steps hold`];
  if (r.failed.length) parts.push(`fail ${r.failed.map(n => `#${n}`).join(", ")}`);
  if (r.notRun.length) parts.push(`did not run ${r.notRun.map(n => `#${n}`).join(", ")}`);
  return parts.join("; ");
}

/** The journeys of journeys/passing.json ("J3", ...): the ones that pass whole. Throws on a wrong file. */
export function passingList(file = PASSING_FILE) {
  if (!existsSync(file)) throw new Error("no journeys/passing.json");
  const doc = JSON.parse(readFileSync(file, "utf8"));
  const list = doc.journeys;
  if (!Array.isArray(list) || !list.every(j => typeof j === "string" && /^J\d+$/.test(j)))
    throw new Error('journeys/passing.json: "journeys" is a list of journey names like "J3"');
  return list;
}

/** The journeys that passed whole in a run's results.json and are not in the passing list, sorted by number. */
export function passedOutsideList(results, list) {
  const inList = new Set(list);
  const byJourney = new Map();
  for (const t of results?.tests ?? []) {
    if (!/^J\d+$/.test(t.journey ?? "")) continue;
    const ok = t.status === "passed";
    byJourney.set(t.journey, (byJourney.get(t.journey) ?? true) && ok);
  }
  return [...byJourney]
    .filter(([j, ok]) => ok && !inList.has(j))
    .map(([j]) => j)
    .sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
}

/** The spec files for the arguments (absolute paths, sorted), or throws a message. */
export function findSpecs(args, repo = REPO) {
  const inDir = dir =>
    existsSync(dir) && statSync(dir).isDirectory()
      ? readdirSync(dir)
          .filter(f => f.endsWith(".spec.ts"))
          .sort()
          .map(f => path.join(dir, f))
      : [];
  if (!args.length)
    return [...inDir(path.join(repo, "journeys", "specs")), ...inDir(path.join(repo, "journeys", "seams"))];
  const out: string[] = [];
  for (const a of args) {
    const asJourney = /^J\d+$/.test(a) ? path.join(repo, "journeys", "specs", `${a}.spec.ts`) : null;
    const abs = asJourney ?? path.resolve(a);
    if (!existsSync(abs)) throw new Error(`no such journey, file or folder: ${a}`);
    if (statSync(abs).isDirectory()) {
      const found = inDir(abs);
      if (!found.length) throw new Error(`no *.spec.ts in ${a}`);
      out.push(...found);
    } else {
      if (!abs.endsWith(".spec.ts")) throw new Error(`${a} is not a *.spec.ts file`);
      out.push(abs);
    }
  }
  return [...new Set(out)];
}

function runChild(cmd, args, { env, cwd, logFile }) {
  return new Promise<number>(resolve => {
    const log = createWriteStream(logFile, { flags: "a" });
    const child = spawn(cmd, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
    const tee = chunk => {
      process.stdout.write(chunk);
      log.write(chunk);
    };
    child.stdout.on("data", tee);
    child.stderr.on("data", tee);
    child.once("exit", (code, signal) => {
      log.end();
      resolve(code ?? (signal ? 1 : 0));
    });
    process.once("SIGINT", () => child.kill("SIGINT"));
    process.once("SIGTERM", () => child.kill("SIGTERM"));
  });
}

/** One journey file on its own scratch database and its own app start (and its own messaging stand-in when asked):
    { code, results }. Everything it started is stopped and its database dropped before it answers. */
async function runOneJourney({ file, copy, port, prefix, runDir, withStandIn, survey }) {
  const name = path.basename(file).replace(/\.spec\.ts$/, "");
  const dir = path.join(runDir, name);
  mkdirSync(dir, { recursive: true });
  const serverLog = path.join(dir, "server.log");
  let db: Awaited<ReturnType<typeof createScratchDb>> | null = null;
  let app: Awaited<ReturnType<typeof startApp>> | null = null;
  let control: Awaited<ReturnType<typeof startControl>> | null = null;
  let messaging: Awaited<ReturnType<typeof serviceStandIn>> | null = null;
  let code = 2;
  let untie = () => {};
  try {
    const scratch = await createScratchDb({ repoRoot: copy.root, prefix, seed: true });
    db = scratch;
    // Stopped by a signal or an uncaught error: what this journey started stops, then its database is dropped.
    untie = atStop(async () => {
      if (control) await control.close();
      if (messaging) await messaging.stop();
      if (app) await app.stop();
    });
    say(`journeys: ${name}: scratch database ${db.name} made; ${db.applied.at(-1)}`);
    if (withStandIn) messaging = await serviceStandIn("messaging");
    const appEnv = {
      MOONSHINE_TEST_HOOKS: "1",
      ...(messaging ? { MOONSHINE_FIXTURE_MESSAGING_STATUS: messaging.url } : {}),
      ...(process.env.JOURNEYS_TWIN === "0" ? {} : { APP_TWIN: "1" })
    };
    app = await startApp({ root: copy.root, databaseUrl: db.url, port, logFile: serverLog, env: appEnv });
    say(
      `journeys: ${name}: app started on ${app.url} (pid ${app.pid}, version ${app.health.version}, sample mode)${messaging ? `; messaging stand-in on ${messaging.url}` : ""}`
    );
    if (slowLine()) say(`journeys: ${name}: as on a slow machine: ${slowLine()}`);
    // Runner part L1: the tests ask this address to restart the app on the same port and scratch database.
    control = await startControl({
      standIns: messaging ? { messaging } : {},
      restart: async () => {
        const old = app?.pid;
        await app?.stop();
        app = await startApp({ root: copy.root, databaseUrl: scratch.url, port, logFile: serverLog, env: appEnv });
        say(`journeys: ${name}: app restarted on ${app.url} (pid ${old} -> ${app.pid})`);
        return { url: app.url, pid: app.pid };
      }
    });
    const env = {
      ...process.env,
      JOURNEYS_CONTROL_URL: control.url,
      JOURNEYS_RUNNER_PID: String(process.pid),
      JOURNEYS_QUEUED: "1",
      JOURNEYS_FILES: JSON.stringify([file]),
      JOURNEYS_BASE_URL: app.url,
      JOURNEYS_DATABASE_URL: db.url,
      JOURNEYS_RUN_DIR: dir,
      JOURNEYS_IDS_STATE: path.join(runDir, "ids-state"),
      JOURNEYS_IDS_USED: path.join(runDir, "ids-used.jsonl"),
      ...(survey ? { JOURNEYS_SURVEY_FILE: survey } : {})
    };
    const cli = path.join(REPO, "node_modules", "@playwright", "test", "cli.js");
    code = await runChild(process.execPath, [cli, "test", "--config", path.join(REPO, "playwright.config.ts")], {
      env,
      cwd: REPO,
      logFile: path.join(dir, "playwright.log")
    });
  } catch (e) {
    say(`journeys: ${name}: runner problem: ${e.message}`);
    code = 2;
  } finally {
    untie();
    if (control) await control.close();
    if (messaging) await messaging.stop();
    if (app) await app.stop();
    if (existsSync(serverLog)) {
      const summary = summarizeSqlErrors(readFileSync(serverLog, "utf8"));
      writeFileSync(path.join(dir, "sql-errors.json"), `${JSON.stringify(summary, null, 2)}\n`);
      for (const l of sqlErrorLines(summary)) say(`journeys: ${name}: ${l}`);
    }
    if (db) {
      try {
        await db.drop();
      } catch (e) {
        say(`journeys: ${name}: DROP FAILED for ${db.name}: ${e.message}`);
      }
    }
  }
  const resultsFile = path.join(dir, "results.json");
  const results = existsSync(resultsFile) ? JSON.parse(readFileSync(resultsFile, "utf8")) : null;
  return { code, results };
}

/** `--part 2/3`: every third file from the second on, so the parts together run each file once. */
export function partOf(files: string[], args: string[]) {
  const at = args.indexOf("--part");
  if (at < 0) return files;
  const [, n, of] = /^(\d+)\/(\d+)$/.exec(args[at + 1] ?? "") ?? [];
  if (!n || +n < 1 || +n > +of) throw new Error("--part takes <n>/<of>, for example 1/3");
  return files.filter((_, i) => i % +of === +n - 1);
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    say(
      "usage: node journeys/run.ts [--passing [--part <n>/<of>] | --survey] [J<number> | <folder> | <file>.spec.ts]...   (see the head of journeys/run.ts)"
    );
    return 0;
  }
  let files;
  try {
    const named = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--part");
    if (args.includes("--passing")) {
      if (named.length) throw new Error("--passing runs the list of journeys/passing.json: name no journey beside it");
      const list = passingList();
      if (!list.length) throw new Error("journeys/passing.json lists no journey");
      files = partOf(findSpecs(list), args);
    } else files = findSpecs(named);
  } catch (e) {
    say(`journeys: ${e.message}`);
    return 2;
  }
  if (args.includes("--list")) {
    say(`journeys: ${files.length} spec file(s) found in journeys/specs and journeys/seams (or the paths given):`);
    for (const f of files) say(`  ${path.relative(REPO, f)}`);
    return 0;
  }
  if (!files.length) {
    say("journeys: 0 spec files in journeys/specs and journeys/seams: nothing to run");
    return 0;
  }

  // The browser queue: run this same command once more inside the queue's place.
  if (process.env.JOURNEYS_QUEUED !== "1") {
    const queue = process.env.JOURNEYS_SLOT_SCRIPT;
    if (queue) {
      if (!existsSync(queue)) {
        say(`journeys: JOURNEYS_SLOT_SCRIPT names a file that does not exist`);
        return 2;
      }
      say("journeys: taking a place in the browser queue");
      const code = await new Promise<number>(resolve => {
        const c = spawn("bash", [queue, process.execPath, SELF, ...args], {
          stdio: "inherit",
          env: { ...process.env, JOURNEYS_QUEUED: "1", SLOTS: process.env.SLOTS || "4" }
        });
        c.once("exit", code2 => resolve(code2 ?? 1));
        process.once("SIGINT", () => c.kill("SIGINT"));
        process.once("SIGTERM", () => c.kill("SIGTERM"));
      });
      return code;
    }
    say("journeys: no browser queue (JOURNEYS_SLOT_SCRIPT is not set): running at once");
  }

  const stamp = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
  const outRoot = process.env.JOURNEYS_OUT || path.join(os.tmpdir(), "moonshine-journeys");
  const runDir = path.join(outRoot, `run-${stamp}-${process.pid}`);
  mkdirSync(path.join(runDir, "ids-state"), { recursive: true });
  const prefix = process.env.JOURNEYS_DB_PREFIX || "ms_journeys_";
  stopOnCrash();
  try {
    const reaped = await reapOrphans({ prefix });
    for (const n of reaped) say(`journeys: scratch database ${n} of a stopped run: dropped`);
  } catch (e) {
    say(`journeys: could not look for scratch databases of stopped runs: ${e.message}`);
  }
  // Stopped: the databases a test made under this runner's process id are dropped too.
  atStop(async () => {
    for (const n of (await listScratch({ prefix })).filter(
      x => x.includes(`_${process.pid}_`) || x.endsWith(`_${process.pid}`)
    ))
      await dropScratch(n, { prefix });
  });
  say(`journeys: ${files.length} spec file(s); run folder ${runDir}`);

  let code = 2;
  const surveyFile = args.includes("--survey") ? path.join(runDir, "survey-steps.jsonl") : null;
  if (surveyFile) writeFileSync(surveyFile, "");
  const copyRoot = path.join(runDir, "app-copy");
  const merged: { counts: { [name: string]: number }; tests: { journey?: string; status?: string }[] } = {
    counts: { passed: 0, failed: 0, skipped: 0 },
    tests: []
  };
  try {
    const copy = makeRepoCopy(copyRoot);
    say(`journeys: temporary copy of the repository made (${copy.files} files)`);
    // MOONSHINE_TEST_HOOKS=1: the server's test opening (clock, jobs, journal), when the server has it; a normal start never sets it.
    // Runner part L3: the run's app signs people in through the local sign-in (the library's own addresses), so the
    // app copy's settings name it; APP_TWIN=1 adds the test identity for the cast persons the real sign-in cannot make
    // (journeys/lib/signin.ts).
    const settingsFile = path.join(copy.root, "moonshine.settings.yaml");
    const settingsText = readFileSync(settingsFile, "utf8");
    const localSignIn = settingsText.replace(/^(\s*sign-in:\s*)fixture\b/m, "$1local");
    if (localSignIn !== settingsText) {
      writeFileSync(settingsFile, localSignIn);
      say("journeys: the app copy's settings name the local sign-in (sign-in: local)");
    }
    // The messaging account a test can stop: every journey runs with the fixture messaging connector (its Connect window
    // needs no key), named in the app copy's settings; JOURNEYS_MESSAGING=settings keeps the settings' own connector.
    const withStandIn = process.env.JOURNEYS_MESSAGING !== "settings";
    if (withStandIn) {
      writeFileSync(
        settingsFile,
        readFileSync(settingsFile, "utf8").replace(/^(\s*messaging:\s*)[a-z0-9_-]+/m, "$1fixture")
      );
      say("journeys: the app copy's settings name the fixture messaging connector (messaging: fixture)");
    }
    const port = process.env.JOURNEYS_PORT ? Number(process.env.JOURNEYS_PORT) : await safePort();
    code = 0;
    // Each journey alone: its own scratch database and its own app start, so no journey meets another's records.
    for (const file of files) {
      const c = await runOneJourney({ file, copy, port, prefix, runDir, withStandIn, survey: surveyFile });
      code = Math.max(code, c.code);
      for (const k of Object.keys(merged.counts)) merged.counts[k] += c.results?.counts?.[k] ?? 0;
      merged.tests.push(...(c.results?.tests ?? []));
    }
  } catch (e) {
    say(`journeys: runner problem: ${e.message}`);
    code = 2;
  } finally {
    try {
      const mine = (await listScratch({ prefix })).filter(
        n => n.includes(`_${process.pid}_`) || n.endsWith(`_${process.pid}`)
      );
      for (const n of mine) {
        await dropScratch(n);
        say(`journeys: scratch database ${n} was left: dropped`);
      }
      const left = (await listScratch({ prefix })).filter(
        n => n.endsWith(`_${process.pid}`) || n.includes(`_${process.pid}_`)
      ).length;
      say(`journeys: scratch databases of this run left: ${left}`);
    } catch (e) {
      say(`journeys: could not list scratch databases: ${e.message}`);
    }
    if (process.env.JOURNEYS_KEEP !== "1") rmSync(copyRoot, { recursive: true, force: true });
    const used = path.join(runDir, "ids-used.jsonl");
    if (existsSync(used)) {
      const idsCheck = path.join(REPO, "journeys", "lib", "ids-check.ts");
      await runChild(process.execPath, [idsCheck, "--used", used], {
        env: process.env,
        cwd: REPO,
        logFile: path.join(runDir, "ids-check.log")
      });
    }
  }
  writeFileSync(path.join(runDir, "results.json"), `${JSON.stringify(merged, null, 2)}\n`);
  say(
    `journeys: all: ${merged.counts.passed} passed, ${merged.counts.failed} failed, ${merged.counts.skipped} did not run`
  );
  if (!args.includes("--passing")) {
    let list: string[] = [];
    try {
      list = passingList();
    } catch (e) {
      say(`journeys: ${e.message}`);
    }
    for (const j of passedOutsideList(merged, list))
      say(`journeys: ${j} passed whole and is not in journeys/passing.json: add it to journeys/passing.json`);
  }
  if (surveyFile) {
    const source = readJourneySource();
    const lines = readFileSync(surveyFile, "utf8")
      .split("\n")
      .filter(Boolean)
      .map(l => JSON.parse(l));
    const journeys = files.map(f => path.basename(f).replace(/\.spec\.ts$/, "")).filter(j => /^J\d+$/.test(j));
    const s = surveyOf(lines, source?.steps ?? {}, journeys);
    for (const r of s.rows) say(`journeys: survey: ${surveyLineOf(r)}`);
    say(`journeys: survey: steps that hold ${s.hold} of ${s.all}`);
    writeFileSync(
      path.join(runDir, "survey.json"),
      `${JSON.stringify({ hold: s.hold, of: s.all, journeys: s.rows }, null, 2)}\n`
    );
    say(`journeys: survey written to ${path.join(runDir, "survey.json")}`);
    const surveyCode = code === 2 ? 2 : 0;
    say(`journeys: exit code ${surveyCode}`);
    return surveyCode;
  }
  say(`journeys: exit code ${code}`);
  return code;
}

if (process.argv[1] && path.resolve(process.argv[1]) === SELF) {
  main().then(
    c => process.exit(c),
    e => {
      console.error(`journeys: ${e.stack}`);
      process.exit(2);
    }
  );
}
