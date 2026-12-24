/* The runner's parts that hang off the fixture `app` (docs/TEST-PLAN.md, "What the runner lacks" and
   "The names a test calls"). A test asks whether a part exists with `typeof app.restart === "function"`;
   a part that is not there stays absent, never a function that pretends.

     L1 app.restart()                         the run's app stopped and started again on the same address and
                                               scratch database; returns { url, pid } when it answers again
                                               (through the runner's control address, JOURNEYS_CONTROL_URL)
     L2 app.startCopy(copyDir, { settings, databaseUrl?, seed? })   the copy's .env reaches the app, as with pnpm run up
                                               a second app from a copy, with that settings file (MOONSHINE_SETTINGS),
                                               on its own new scratch database with the app's database steps applied
                                               (or on `databaseUrl` when given); the new database is empty, and
                                               holds the sample agency with seed: true; { url, databaseUrl, pid, logFile, stop() }.
                                               A copy that does not start rejects with the server's own last lines.
     L4 app.standIn.ai(options)               journeys/lib/stand-ins.ts
     L5 app.standIn.service(kind, options)    journeys/lib/stand-ins.ts; the same kind twice in a test is the
                                               same stand-in (one is stopped in one step and started in the next)
     L7 app.clock.set(isoTime | null), app.clock.runJob(name)
     L9 app.journal.calls(kind)               the calls since the test began (app.journal.since) that reach an
                                               outside service; ONLY when the running server offers its test opening: the server
                                               answers GET /api/test-hooks with { clock: true } and/or { journal: true }.
                                               The runner starts every app it starts with MOONSHINE_TEST_HOOKS=1; a
                                               normal start never sets it, so a normal app answers 404 there and the
                                               parts stay absent. The server side: server/app/test-hooks/hooks.ts.
     L6 app.github.copy()                     journeys/lib/github.ts: a bare repository on this Mac and a page
                                               server on 127.0.0.1; { remoteUrl, url, pullRequest(branch),
                                               publicFile(path), stop() }; never a call to GitHub
     L8 app.olderTab(versionRef)              a new tab in the page's own browser context whose page code (every
                                               path outside /api/) is the screens of `versionRef`, built, from the
                                               repository's git, while /api/ reaches the running app; "older" names
                                               HEAD^. { page, ref }.
   Everything a part started is stopped at the end of the test, also when the test failed: the apps of
   startCopy (then their scratch databases are dropped), the stand-ins, the older tabs; the clock is put back. */

import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { parseEnv } from "node:util";
import os from "node:os";
import path from "node:path";
/** One call the app made to an outside service, as server/app/test-hooks/hooks.ts lists it. */
export type JournalCall = { seq: number; kind: string; name: string; [field: string]: unknown };

import { startApp } from "./app-server.ts";
import { createScratchDb, assertLocal } from "./scratch-db.ts";
import { aiStandIn, serviceStandIn, listenLocal } from "./stand-ins.ts";
import { REPO } from "./repo-copy.ts";
import { githubCopy } from "./github.ts";
import { signInPart } from "./signin.ts";
import { slowContext } from "./slow.ts";
import { createServer } from "node:net";
import { ensureEnv } from "../../scripts/up.ts";

/** A free port on 127.0.0.1 that no browser refuses. */
export async function safePort() {
  const srv = createServer();
  const port = await listenLocal(srv);
  await new Promise(r => srv.close(r));
  return port;
}

const MIME = {
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".html": "text/html",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2"
};

/** The screens of `ref` in the repository's git, built into `dest`/dist. Returns the full commit id. */
export function buildScreensOf(ref, dest, repo = REPO) {
  const name = ref === "older" ? "HEAD^" : ref;
  let full = spawnSync("git", ["-C", repo, "rev-parse", "--verify", `${name}^{commit}`], { encoding: "utf8" });
  /* a copy that holds one commit only (a fresh copy, a shallow checkout) has no older commit: the older tab then runs the page code of
     that commit itself; it is still a tab opened before the change */
  if (full.status !== 0 && ref === "older")
    full = spawnSync("git", ["-C", repo, "rev-parse", "--verify", "HEAD^{commit}"], { encoding: "utf8" });
  if (full.status !== 0)
    throw new Error(`olderTab: ${ref} is not a commit of the repository (${(full.stderr || "").trim()})`);
  const commit = full.stdout.trim();
  const tar = spawnSync(
    "git",
    ["-C", repo, "archive", "--format=tar", commit, "public", "package.json", "vite.config.ts"],
    { maxBuffer: 1 << 30 }
  );
  if (tar.status !== 0)
    throw new Error(`olderTab: git archive of the screens at ${ref} failed: ${String(tar.stderr).trim()}`);
  mkdirSync(dest, { recursive: true });
  const x = spawnSync("tar", ["-x", "-C", dest], { input: tar.stdout });
  if (x.status !== 0) throw new Error(`olderTab: tar failed: ${String(x.stderr).trim()}`);
  symlinkSync(realpathSync(path.join(repo, "node_modules")), path.join(dest, "node_modules"), "dir");
  const built = spawnSync(process.execPath, [path.join(dest, "node_modules/vite/bin/vite.js"), "build"], {
    cwd: dest,
    encoding: "utf8"
  });
  if (built.status !== 0) throw new Error(`olderTab: the build at ${ref} failed: ${built.stderr.trim()}`);
  return commit;
}

async function offers(url) {
  try {
    const r = await fetch(`${url}/api/test-hooks`, { signal: AbortSignal.timeout(3000) });
    if (!r.ok) return {};
    return await r.json();
  } catch {
    return {};
  }
}

async function callJson(url, init, what) {
  const r = await fetch(url, { ...init, headers: { "content-type": "application/json", ...(init?.headers ?? {}) } });
  const text = await r.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = { text };
  }
  if (!r.ok)
    throw new Error(`${what}: the server answered ${r.status}: ${body?.error?.message ?? body?.error ?? text}`);
  return body;
}

/** Builds the fixture `app` for one test. */
export async function buildApp({
  env = process.env,
  context = null,
  browser = null,
  testInfo
}: {
  env?: NodeJS.ProcessEnv;
  context?: import("@playwright/test").BrowserContext | null;
  browser?: import("@playwright/test").Browser | null;
  testInfo?: import("@playwright/test").TestInfo;
}) {
  const url = env.JOURNEYS_BASE_URL;
  if (!url) throw new Error("no running app: start the tests with node journeys/run.ts (JOURNEYS_BASE_URL is not set)");
  const runDir = env.JOURNEYS_RUN_DIR ?? null;
  const databaseUrl = env.JOURNEYS_DATABASE_URL ?? null;
  const cleanups: (() => Promise<string>)[] = [];
  const problems: string[] = [];
  const tag = `t${testInfo?.workerIndex ?? 0}${String(testInfo?.testId ?? "x").slice(0, 6)}`;

  // L1
  const restart = env.JOURNEYS_CONTROL_URL
    ? async () => callJson(`${env.JOURNEYS_CONTROL_URL}/restart`, { method: "POST", body: "{}" }, "app.restart")
    : undefined;

  // L2
  let copies = 0;
  const startCopy = async (
    copyDir: string,
    {
      settings,
      databaseUrl = null,
      env: extraEnv = {},
      seed = false
    }: { settings?: string; databaseUrl?: string | null; env?: NodeJS.ProcessEnv; seed?: boolean } = {}
  ) => {
    const root = path.resolve(copyDir);
    if (!existsSync(path.join(root, "server", "server.ts")))
      throw new Error(`app.startCopy: ${copyDir} holds no server/server.ts`);
    copies += 1;
    const n = copies;
    let dbUrl: string;
    if (databaseUrl) {
      assertLocal(databaseUrl);
      dbUrl = databaseUrl;
    } else {
      const db = await createScratchDb({
        repoRoot: root,
        prefix: env.JOURNEYS_DB_PREFIX || "ms_journeys_",
        tag: `c${n}${tag}`.slice(0, 12),
        seed
      });
      dbUrl = db.url;
      cleanups.push(async () => {
        await db.drop();
        return `scratch database ${db.name} dropped`;
      });
    }
    const logDir = path.join(runDir ?? os.tmpdir(), "copies-logs");
    mkdirSync(logDir, { recursive: true });
    const logFile = path.join(logDir, `${tag}-${n}.log`);
    const port = await safePort();
    // The copy's .env, as pnpm run up hands it to the app it starts (scripts/up.ts: the secret that seals a key typed on
    // Connections, a connector's key or address): the start's own database and port win, the caller's env wins over it.
    // As pnpm run up on a first start, the secrets missing from it are made into it first (scripts/up.ts ensureEnv).
    const dotEnvFile = path.join(root, ".env");
    ensureEnv(dotEnvFile);
    const dotEnv = parseEnv(readFileSync(dotEnvFile, "utf8"));
    for (const k of ["DATABASE_URL", "PORT", "MOONSHINE_LISTEN"]) delete dotEnv[k];
    const childEnv: { [name: string]: string } = { ...dotEnv, ...extraEnv, MOONSHINE_TEST_HOOKS: "1" };
    if (settings) childEnv.MOONSHINE_SETTINGS = path.resolve(settings);
    let started;
    try {
      started = await startApp({ root, databaseUrl: dbUrl, port, logFile, env: childEnv });
    } catch (e) {
      const tail = existsSync(logFile) ? readFileSync(logFile, "utf8").trim().split("\n").slice(-15).join("\n") : "";
      throw new Error(`${e.message}\n${tail}`);
    }
    let stopped = false;
    const stop = async () => {
      if (stopped) return null;
      stopped = true;
      return started.stop();
    };
    cleanups.unshift(async () => {
      const c = await stop();
      return `copy app ${started.url} stopped (exit ${c})`;
    });
    return { url: started.url, databaseUrl: dbUrl, pid: started.pid, logFile, stop };
  };

  // L4, L5
  const services = new Map();
  const standIn = {
    ai: async (options = {}) => {
      const s = await aiStandIn(options);
      cleanups.unshift(async () => {
        await s.stop();
        return `AI stand-in ${s.url} stopped`;
      });
      return s;
    },
    service: async (kind, options = {}) => {
      if (services.has(kind)) return services.get(kind);
      // The runner's own messaging stand-in (journeys/run.ts, JOURNEYS_MESSAGING=fixture), which the app asks from its
      // start: a handle that stops and starts it through the control address. Started again at the test's end, so the
      // next test finds it connected. Without it, a stand-in of this test, which the app does not ask.
      const runners =
        kind === "messaging" && env.JOURNEYS_CONTROL_URL && !Object.keys(options).length
          ? await fetch(`${env.JOURNEYS_CONTROL_URL}/stand-ins/messaging`).then(
              r => (r.ok ? r.json() : null),
              () => null
            )
          : null;
      if (runners) {
        const at = `${env.JOURNEYS_CONTROL_URL}/stand-ins/messaging`;
        const first = runners;
        let running = first.running;
        const h = {
          url: first.url,
          running: () => running,
          calls: async () => (await callJson(at, { method: "GET" }, "messaging stand-in calls")).calls,
          stop: async () => {
            running = (await callJson(`${at}/stop`, { method: "POST", body: "{}" }, "messaging stand-in stop")).running;
          },
          start: async () => {
            running = (await callJson(`${at}/start`, { method: "POST", body: "{}" }, "messaging stand-in start"))
              .running;
          }
        };
        services.set(kind, h);
        cleanups.unshift(async () => {
          await h.start();
          return "messaging stand-in of the run started again";
        });
        return h;
      }
      const s = await serviceStandIn(kind, options);
      services.set(kind, s);
      cleanups.unshift(async () => {
        await s.stop();
        return `${kind} stand-in ${s.url} stopped`;
      });
      return s;
    }
  };

  // L7, L9: only when the server offers its test opening
  const offered = await offers(url);
  /* L7. app.clock.set(isoTime) sets the clock of the test's pages (Playwright's clock, on the page's browser context
     and on every context of app.secondPerson) and, when the server offers its opening, the server's clock;
     app.clock.set(null) puts both back. app.clock.runJob exists only when the server offers its opening. */
  const pageContexts = context ? [context] : [];
  await slowContext(context, env);
  const installed = new WeakSet();
  let pageClockAt: Date | null = null;
  const setPageClock = async (ctx, at) => {
    if (!installed.has(ctx)) {
      await ctx.clock.install({ time: at ?? new Date() });
      installed.add(ctx);
    }
    await ctx.clock.setSystemTime(at ?? new Date());
  };
  type Clock = {
    set: (isoTime: string | null) => Promise<{ now: string; server?: boolean }>;
    runJob?: (name: string) => ReturnType<typeof callJson>;
  };
  let clock: Clock | undefined;
  if (offered.clock === true || pageContexts.length) {
    let moved = false;
    clock = {
      set: async isoTime => {
        moved = isoTime != null;
        const at = isoTime == null ? null : new Date(isoTime);
        if (at && Number.isNaN(at.getTime())) throw new Error(`app.clock.set: ${isoTime} is not a time`);
        pageClockAt = at;
        for (const ctx of pageContexts) await setPageClock(ctx, at);
        if (offered.clock === true)
          return callJson(
            `${url}/api/test-hooks/clock`,
            { method: "POST", body: JSON.stringify({ now: isoTime ?? null }) },
            "app.clock.set"
          );
        return { now: (at ?? new Date()).toISOString(), server: false };
      }
    };
    if (offered.clock === true) {
      clock.runJob = async name =>
        callJson(
          `${url}/api/test-hooks/jobs/${encodeURIComponent(name)}/run`,
          { method: "POST", body: "{}" },
          `app.clock.runJob(${name})`
        );
    }
    cleanups.push(async () => {
      if (!moved) return "clock not moved";
      if (offered.clock === true)
        await callJson(
          `${url}/api/test-hooks/clock`,
          { method: "POST", body: JSON.stringify({ now: null }) },
          "clock reset"
        );
      return "clock put back";
    });
  }
  let journal: { since: number; calls: (kind: string) => Promise<JournalCall[]> } | undefined;
  if (offered.journal === true) {
    const first = await callJson(`${url}/api/test-hooks/journal`, {}, "app.journal");
    const since = Number(first.seq ?? 0);
    journal = {
      since,
      // only the calls that reach an outside service (a send, a search); the describing ones (channels, views, cost) are left out
      calls: async kind =>
        (
          await callJson(
            `${url}/api/test-hooks/journal?kind=${encodeURIComponent(kind)}&since=${since}&outside=1`,
            {},
            "app.journal.calls"
          )
        ).calls
    };
  }

  // L6: a local stand-in only (journeys/lib/github.ts), never a call to GitHub
  let githubs = 0;
  const github = {
    copy: async () => {
      githubs += 1;
      const dir = path.join(runDir ?? os.tmpdir(), `github-${tag}-${githubs}`);
      cleanups.push(async () => {
        rmSync(dir, { recursive: true, force: true });
        return `github stand-in folder ${path.basename(dir)} removed`;
      });
      const g = await githubCopy({ dir });
      cleanups.unshift(async () => {
        await g.stop();
        return `github stand-in ${g.url} stopped`;
      });
      return g;
    }
  };

  // L3: the real sign-in by default, the fixture way only for the cast persons listed in journeys/lib/signin.ts
  const { signIn, signOut } = signInPart({ appUrl: url, databaseUrl });
  const secondPerson =
    browser &&
    (async (account: string, options: Parameters<typeof signIn>[2] = {}) => {
      const ctx = await browser.newContext({ baseURL: url });
      await slowContext(ctx, env);
      pageContexts.push(ctx);
      if (pageClockAt !== null) await setPageClock(ctx, pageClockAt);
      cleanups.unshift(async () => {
        await ctx.close().catch(() => {});
        return `second person's context (${account}) closed`;
      });
      const page = await ctx.newPage();
      const who = await signIn(page, account, options);
      return { page, ...who };
    });

  // L8
  const olderTab =
    context &&
    (async (versionRef: string) => {
      const dir = mkdtempSync(path.join(runDir ?? os.tmpdir(), "older-tab-"));
      cleanups.push(async () => {
        rmSync(dir, { recursive: true, force: true });
        return `older page code ${path.basename(dir)} removed`;
      });
      const ref = buildScreensOf(versionRef, dir);
      const pub = path.join(dir, "dist");
      const page = await context.newPage();
      cleanups.unshift(async () => {
        await page.close().catch(() => {});
        return "older tab closed";
      });
      const origin = new URL(url).origin;
      await page.route(
        u => u.origin === origin && !u.pathname.startsWith("/api/"),
        async route => {
          const p = decodeURIComponent(new URL(route.request().url()).pathname);
          const file = path.join(pub, p);
          if (file.startsWith(pub + path.sep) && existsSync(file) && statSync(file).isFile()) {
            return route.fulfill({
              status: 200,
              body: readFileSync(file),
              headers: {
                "content-type": MIME[path.extname(file)] ?? "application/octet-stream",
                "cache-control": "no-store"
              }
            });
          }
          return route.continue();
        }
      );
      return { page, ref };
    });

  const teardown = async () => {
    const done: string[] = [];
    for (const c of cleanups) {
      try {
        done.push(await c());
      } catch (e) {
        problems.push(String(e?.message ?? e));
      }
    }
    if (problems.length) throw new Error(`runner parts: cleanup problems: ${problems.join("; ")}`);
    return done;
  };
  const app = {
    url,
    databaseUrl,
    runDir,
    restart,
    startCopy,
    standIn,
    clock,
    journal,
    github,
    signIn,
    signOut,
    secondPerson,
    olderTab
  };
  return { app, teardown };
}
