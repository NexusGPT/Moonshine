/* A real start of node server/server.mjs for a test, on a port no other process holds (hardening round 3).
   The start takes its port from PORT (server/env.mjs accepts a positive number only, and the local sign-in trusts the
   address http://localhost:<PORT> it reads before listening), so the server cannot be asked for port 0. Instead: the
   system gives a free port, the server is started on it, and when the server says the port was taken in between
   ("[server] port <n>: EADDRINUSE"), it is stopped and started again on a new free port, up to 5 times. A test can
   therefore not fail because another process holds a port.

   startServer({ serverFile, root, env, ready? }) -> { child, port, base, output() }
     env: the environment of the start (PORT is set here); ready(text, port): true once the start is up (default: its
     start line " on :<port>"). Throws with the start's last output when it never comes up. */

import net from "node:net";
import { spawn } from "node:child_process";
import { portOf } from "../../../port-of.mjs";
/** @returns {Promise<number>} */
export const freePort = () =>
  new Promise((ok, no) => {
    const s = net.createServer();
    s.on("error", no);
    s.listen(0, "127.0.0.1", () => {
      const p = portOf(s);
      s.close(() => ok(p));
    });
  });

/** @param {import("node:child_process").ChildProcess} child */
const stop = child =>
  new Promise(r => {
    if (child.exitCode !== null) return r(undefined);
    child.once("exit", r);
    child.kill("SIGTERM");
    setTimeout(r, 5000);
  });

/** @param {{ serverFile: string, root: string, env: NodeJS.ProcessEnv, ready?: (text: string, port: number) => boolean,
    tries?: number, waitMs?: number, pickPort?: (attempt: number) => number | Promise<number> }} options */
export async function startServer({
  serverFile,
  root,
  env,
  ready = (text, port) => text.includes(` on :${port}`),
  tries = 5,
  waitMs = 60_000,
  pickPort = freePort
}) {
  let last = "";
  for (let i = 0; i < tries; i++) {
    const port = await pickPort(i);
    let out = "";
    const child = spawn(process.execPath, [serverFile], { cwd: root, env: { ...env, PORT: String(port) } });
    child.stdout.on("data", d => {
      out += d;
    });
    child.stderr.on("data", d => {
      out += d;
    });
    const taken = `[server] port ${port}: EADDRINUSE`;
    const t0 = Date.now();
    while (!ready(out, port) && !out.includes(taken) && Date.now() - t0 < waitMs && child.exitCode === null)
      await new Promise(r => setTimeout(r, 100));
    if (ready(out, port) && !out.includes(taken))
      return { child, port, base: `http://127.0.0.1:${port}`, output: () => out, tries: i + 1 };
    last = out;
    await stop(child);
    if (!out.includes(taken)) break;
  }
  throw new Error(`the server did not start: ${last.slice(-2000)}`);
}

export const stopServer = stop;
