/* Starts the app (server/server.ts of a repository copy) on a scratch database, in the pages' sample
   mode: no test person, APP_TWIN off. Waits until /api/healthz answers, stops by the pid it started. */

import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { openSync, closeSync } from "node:fs";
import path from "node:path";

/** A free port on 127.0.0.1 (the asked one when it is free). */
export function freePort(wanted = 0) {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.once("error", reject);
    srv.listen(wanted, "127.0.0.1", () => {
      const a = srv.address();
      const port = typeof a === "object" && a ? a.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

async function health(url) {
  try {
    const res = await fetch(`${url}/api/healthz`, { signal: AbortSignal.timeout(1500) });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

export async function startApp({
  root,
  databaseUrl,
  port,
  logFile,
  env = {}
}: {
  root: string;
  databaseUrl: string;
  port: number;
  logFile: string;
  env?: Record<string, string>;
}): Promise<{
  url: string;
  pid: number | undefined;
  stop: () => Promise<number | null>;
  health: NonNullable<Awaited<ReturnType<typeof health>>>;
}> {
  const fd = openSync(logFile, "a");
  // MOONSHINE_SQL_LOG: the runner counts the statements of the server's log (sql-errors.ts).
  const childEnv: NodeJS.ProcessEnv = {
    ...process.env,
    MOONSHINE_SQL_LOG: "1",
    ...env,
    PORT: String(port),
    DATABASE_URL: databaseUrl
  };
  if (env.APP_TWIN !== "1") delete childEnv.APP_TWIN; // no test identity unless the caller asks for it (runner part L3, the fixture way)
  delete childEnv.NODE_ENV;
  const child = spawn(process.execPath, [path.join(root, "server/server.ts")], {
    cwd: root,
    env: childEnv,
    stdio: ["ignore", fd, fd]
  });
  closeSync(fd);
  const ended: { exited: { code: number | null; signal: NodeJS.Signals | null } | null } = { exited: null };
  child.once("exit", (code, signal) => {
    ended.exited = { code, signal };
  });
  const url = `http://127.0.0.1:${port}`;
  const stop = () =>
    new Promise<number | null>(resolve => {
      if (ended.exited) return resolve(ended.exited.code);
      child.once("exit", code => resolve(code));
      child.kill("SIGTERM");
      setTimeout(() => {
        if (!ended.exited) child.kill("SIGKILL");
      }, 7000).unref();
    });
  const deadline = Date.now() + 45_000;
  for (;;) {
    if (ended.exited)
      throw new Error(
        `app: the server stopped at start (exit ${ended.exited.code ?? ended.exited.signal}); see ${logFile}`
      );
    const h = await health(url);
    if (h) return { url, pid: child.pid, stop, health: h };
    if (Date.now() > deadline) {
      await stop();
      throw new Error(`app: no answer from ${url}/api/healthz after 45 s; see ${logFile}`);
    }
    await new Promise(r => setTimeout(r, 250));
  }
}
