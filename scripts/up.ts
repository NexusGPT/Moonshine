#!/usr/bin/env node
/* The one-command start: `pnpm run up` (or `node scripts/up.ts`).
     1. checks the container tool (Docker, else Podman): none, or one that does not answer, is one line and exit 1;
     2. on the first start, makes the secrets into .env (git-ignored, never printed): the app's session secret
        (BETTER_AUTH_SECRET), the keys secret (APP_KEYS_SECRET), the database password and the app's DATABASE_URL;
     3. starts the two services of docker-compose.yml, the app (Dockerfile) and a Postgres: through `<tool> compose`
        when the tool has it, else with plain `<tool>` commands that make the same two containers;
     4. runs the database steps in the app; the installation starts empty, and the first administrator may choose a sample
        agency on the page that names the team;
     5. while no account exists, prints the setup code the first screen asks for, read from the app's log;
     6. prints "Moonshine is open at http://localhost:<port>" once that address answers 200.
   Options: --settings <file of this copy> (default MOONSHINE_SETTINGS, else moonshine.settings.yaml), --port <n>
   (default MOONSHINE_PORT, else 4000; both from the shell or .env), --name <project> (default moonshine: the containers' names start with it), --down (stop them; the
   data stays in its volume).
   Node's own modules only: a fresh machine has Node and a container tool, and no node_modules. */

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const ENV_FILE = path.join(ROOT, ".env");
const COMPOSE_FILE = path.join(ROOT, "docker-compose.yml");
const DB_USER = "moonshine";
const DB_NAME = "moonshine";

/** The names the first start writes into .env (their values are never printed). */
export const SECRET_NAMES = ["BETTER_AUTH_SECRET", "APP_KEYS_SECRET", "POSTGRES_PASSWORD", "DATABASE_URL"];

export const openLine = (port: number) => `Moonshine is open at http://localhost:${port}`;

/** The setup code of the last start in the app's log (server/app/identity/invitations.ts prints it), or null. */
export const setupCodeIn = (log: string) =>
  log
    .split("\n")
    .findLast(l => l.includes("SETUP CODE"))
    ?.split(": ")
    .at(-1)
    ?.trim() ?? null;

export type Tool = { tool: string; label: string; answers: boolean; compose?: boolean };
export type Options = { settings: string; port: number; name: string; down: boolean };
export type RunOptions = { timeout?: number; env?: NodeJS.ProcessEnv };
export function parseArgs(argv: string[], env: { MOONSHINE_PORT?: string; MOONSHINE_SETTINGS?: string } = {}) {
  const o = {
    settings: env.MOONSHINE_SETTINGS || "moonshine.settings.yaml",
    port: Number(env.MOONSHINE_PORT || 4000),
    name: "moonshine",
    down: false
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--down") o.down = true;
    else if (a === "--settings") o.settings = argv[++i];
    else if (a === "--port") o.port = Number(argv[++i]);
    else if (a === "--name") o.name = argv[++i];
    else throw new Error(`unknown option ${a}: use --settings <file>, --port <n>, --name <project> or --down`);
  }
  if (!Number.isInteger(o.port) || o.port < 1 || o.port > 65535)
    throw new Error("--port: a port number from 1 to 65535");
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(o.name ?? "")) throw new Error("--name: lowercase letters, digits, - and _");
  if (!o.settings) throw new Error("--settings: the settings file of this copy");
  return o;
}

/** The environment as docker compose reads it: the .env file, and the shell's own values over it. */
export const envWith = (file: string, shell: NodeJS.ProcessEnv): NodeJS.ProcessEnv => ({
  ...(existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : {}),
  ...shell
});

/** The sign-in connector a settings file names (its `sign-in:` line), read without a YAML package. */
export function signInOf(text: string) {
  const m = String(text).match(/^[ \t]+sign-in:[ \t]*["']?([a-z0-9_-]+)["']?/m);
  return m ? m[1] : null;
}

/** Makes the missing secrets into the env file; keeps every value already there. Answers names, never values. */
export function ensureEnv(file: string) {
  const created = !existsSync(file);
  const have: NodeJS.Dict<string> = created ? {} : parseEnv(readFileSync(file, "utf8"));
  const made: { [name: string]: string } = {};
  if (!have.BETTER_AUTH_SECRET) made.BETTER_AUTH_SECRET = randomBytes(36).toString("base64url");
  if (!have.APP_KEYS_SECRET) made.APP_KEYS_SECRET = randomBytes(32).toString("base64");
  if (!have.POSTGRES_PASSWORD) made.POSTGRES_PASSWORD = randomBytes(24).toString("hex");
  if (!have.DATABASE_URL)
    made.DATABASE_URL = `postgres://${DB_USER}:${have.POSTGRES_PASSWORD || made.POSTGRES_PASSWORD}@db:5432/${DB_NAME}`;
  const lines = Object.entries(made).map(([k, v]) => `${k}=${v}`);
  if (created) {
    writeFileSync(
      file,
      [
        "# Made by pnpm run up on the first start. Never commit this file (git ignores it); never share it.",
        ...lines,
        ""
      ].join("\n"),
      { mode: 0o600 }
    );
  } else if (lines.length) {
    const text = readFileSync(file, "utf8");
    appendFileSync(file, (text.endsWith("\n") || text === "" ? "" : "\n") + lines.join("\n") + "\n");
  }
  return { created, added: Object.keys(made) };
}

const say = (line: string) => console.log(line);
const quiet = (tool: string, args: string[], opts: RunOptions = {}) =>
  spawnSync(tool, args, { encoding: "utf8", timeout: 30_000, ...opts });

/** The container tool: { tool, compose } ; null when none is installed; { tool, answers: false } when it does not answer. */
function containerTool() {
  for (const [tool, label] of [
    ["docker", "Docker"],
    ["podman", "Podman"]
  ]) {
    const v = quiet(tool, ["--version"]);
    if (v.error || v.status !== 0) continue;
    if (quiet(tool, ["info"]).status !== 0) return { tool, label, answers: false };
    return { tool, label, answers: true, compose: quiet(tool, ["compose", "version"]).status === 0 };
  }
  return null;
}

/* The two services, with plain commands, as docker-compose.yml names them (the db image is read from that file). */
function plainServices(t: Tool, o: Options, env: { [name: string]: string }) {
  const names = {
    net: `${o.name}-net`,
    vol: `${o.name}-db-data`,
    db: `${o.name}-db`,
    app: `${o.name}-app`,
    image: `${o.name}-app:local`
  };
  const dbImage = (readFileSync(COMPOSE_FILE, "utf8").match(/^\s+image:\s*["']?([^\s"']+)/m) ?? [])[1];
  const run = (args: string[], what: string) => {
    const r = quiet(t.tool, args, { timeout: 900_000 });
    if (r.status !== 0) {
      say(`${what} did not work: ${(r.stderr || r.stdout || "").trim().split("\n").slice(-5).join(" / ")}`);
      process.exit(1);
    }
    return r;
  };
  return {
    names,
    async start() {
      if (quiet(t.tool, ["network", "inspect", names.net]).status !== 0)
        run(["network", "create", names.net], "making the network");
      run(["volume", "create", names.vol], "making the database volume");
      const state = quiet(t.tool, ["inspect", "-f", "{{.State.Running}}", names.db]);
      if (state.status !== 0) {
        run(
          [
            "run",
            "-d",
            "--name",
            names.db,
            "--network",
            names.net,
            "--network-alias",
            "db",
            "--env-file",
            ENV_FILE,
            "-e",
            `POSTGRES_USER=${DB_USER}`,
            "-e",
            `POSTGRES_DB=${DB_NAME}`,
            "-v",
            `${names.vol}:/var/lib/postgresql/data`,
            dbImage
          ],
          "starting the database"
        );
      } else if (state.stdout.trim() !== "true") run(["start", names.db], "starting the database");
      say("database: waiting for it to answer");
      const until = Date.now() + 90_000;
      while (
        quiet(t.tool, ["exec", names.db, "pg_isready", "-q", "-h", "127.0.0.1", "-U", DB_USER, "-d", DB_NAME])
          .status !== 0
      ) {
        if (Date.now() > until) {
          say("database: no answer after 90 s; see: " + `${t.tool} logs ${names.db}`);
          process.exit(1);
        }
        await new Promise(r => setTimeout(r, 1000));
      }
      say("app: building its image (the first time takes a few minutes)");
      let b = quiet(t.tool, ["build", "-t", names.image, ROOT], { timeout: 900_000 });
      // A Docker without its build plugin refuses BuildKit: the classic builder makes the same image.
      if (b.status !== 0 && /buildx|BuildKit/i.test(b.stderr))
        b = quiet(t.tool, ["build", "-t", names.image, ROOT], {
          timeout: 900_000,
          env: { ...process.env, DOCKER_BUILDKIT: "0" }
        });
      if (b.status !== 0) {
        say(`app: the image did not build: ${(b.stderr || b.stdout).trim().split("\n").slice(-5).join(" / ")}`);
        process.exit(1);
      }
      quiet(t.tool, ["rm", "-f", names.app]);
      run(
        [
          "run",
          "-d",
          "--name",
          names.app,
          "--network",
          names.net,
          "--env-file",
          ENV_FILE,
          ...Object.entries(env).flatMap(([k, v]) => ["-e", `${k}=${v}`]),
          "-p",
          `127.0.0.1:${o.port}:${o.port}`,
          names.image
        ],
        "starting the app"
      );
    },
    exec: (args: string[]) => quiet(t.tool, ["exec", names.app, ...args], { timeout: 600_000 }),
    logs: () => quiet(t.tool, ["logs", "--tail", "30", names.app]),
    running: () => quiet(t.tool, ["inspect", "-f", "{{.State.Running}}", names.app]).stdout.trim() === "true",
    down() {
      quiet(t.tool, ["rm", "-f", names.app, names.db]);
      quiet(t.tool, ["network", "rm", names.net]);
      say(`stopped ${names.app} and ${names.db}; the data stays in the volume ${names.vol}`);
    }
  };
}

/* The same two services through `<tool> compose` and docker-compose.yml. */
function composeServices(t: Tool, o: Options, env: { [name: string]: string }) {
  const c = (args: string[], opts: RunOptions = {}) =>
    quiet(t.tool, ["compose", "-p", o.name, "-f", COMPOSE_FILE, ...args], {
      timeout: 900_000,
      env: { ...process.env, ...env },
      ...opts
    });
  return {
    async start() {
      say("app and database: building and starting (the first time takes a few minutes)");
      const r = c(["up", "-d", "--build", "--wait", "db"]);
      const a = r.status === 0 ? c(["up", "-d", "--build", "app"]) : r;
      if (a.status !== 0) {
        say(`the start did not work: ${(a.stderr || a.stdout).trim().split("\n").slice(-5).join(" / ")}`);
        process.exit(1);
      }
    },
    exec: (args: string[]) => c(["exec", "-T", "app", ...args]),
    logs: () => c(["logs", "--tail", "30", "app"]),
    running: () => c(["ps", "--status", "running", "-q", "app"]).stdout.trim() !== "",
    down() {
      c(["down"]);
      say(`stopped the project ${o.name}; the data stays in its volume`);
    }
  };
}

async function answers(url: string) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(3000) });
    return r.status;
  } catch {
    return 0;
  }
}

/** Whether the first account of this app still waits for its setup code (GET /api/welcome). */
async function asksSetupCode(base: string) {
  try {
    const r = await fetch(`${base}/api/welcome`, { signal: AbortSignal.timeout(3000) });
    const welcome: { signUpCode?: string | null } = JSON.parse(await r.text());
    return welcome.signUpCode === "setup";
  } catch {
    return false;
  }
}

async function main(argv: string[]) {
  let o: Options;
  try {
    o = parseArgs(argv, envWith(ENV_FILE, process.env));
  } catch (e) {
    say(e instanceof Error ? e.message : String(e));
    process.exit(2);
  }

  const t = containerTool();
  if (!t) {
    say(
      "Moonshine needs a container runtime: Docker (https://docs.docker.com/get-docker/) or Podman. Install one, start it, and run pnpm run up again."
    );
    process.exit(1);
  }
  if (!t.answers) {
    say(`${t.label} is installed but does not answer: start ${t.label} and run pnpm run up again.`);
    process.exit(1);
  }

  const settingsPath = path.resolve(ROOT, o.settings);
  const settingsRel = path.relative(ROOT, settingsPath).split(path.sep).join("/");
  const env = {
    PORT: String(o.port),
    MOONSHINE_LISTEN: "all",
    APP_MIGRATE_ALLOW_REMOTE: "1",
    MOONSHINE_SETTINGS: settingsRel,
    MOONSHINE_TEST_HOOKS: "0",
    NODE_ENV: "production"
  };
  const servicesOf = () =>
    t.compose ? composeServices(t, o, { ...env, MOONSHINE_PORT: env.PORT }) : plainServices(t, o, env);
  if (o.down) {
    servicesOf().down();
    return;
  }

  if (settingsRel.startsWith("..") || path.isAbsolute(settingsRel) || !existsSync(settingsPath)) {
    say(`settings: ${o.settings} is not a file of this copy; the start uses a settings file inside ${ROOT}`);
    process.exit(1);
  }
  const signIn = signInOf(readFileSync(settingsPath, "utf8"));
  if (signIn === "fixture" || String(signIn).startsWith("fixture-")) {
    // The fixture sign-in is a test part: the server takes it only under the test opening (server/app/identity/test-opening.ts).
    env.MOONSHINE_TEST_HOOKS = "1";
    env.NODE_ENV = "development";
    say(
      `settings: ${settingsRel} names the test sign-in (${signIn}): started with the test opening (MOONSHINE_TEST_HOOKS=1), for tests only, never on a real installation`
    );
  }
  const services = servicesOf();

  const made = ensureEnv(ENV_FILE);
  if (made.added.length)
    say(`secrets: made ${made.added.join(", ")} into .env (git ignores it; the values are never printed)`);
  else say("secrets: kept from .env");

  say(`container runtime: ${t.label}${t.compose ? " compose" : ""}`);
  await services.start();

  const base = `http://127.0.0.1:${o.port}`;
  const until = Date.now() + 120_000;
  while ((await answers(`${base}/api/healthz`)) !== 200) {
    // An app that stopped (a setting or a connector that does not load says why in one line): its last lines, now.
    const stopped = !services.running();
    if (stopped || Date.now() > until) {
      say(stopped ? "app: it stopped at start; its last lines:" : "app: no answer after 120 s; its last lines:");
      const l = services.logs();
      say(
        (l.stdout + l.stderr)
          .trim()
          .split("\n")
          .filter(x => !x.startsWith("[server] database steps"))
          .join("\n")
      );
      process.exit(1);
    }
    await new Promise(r => setTimeout(r, 1000));
  }

  const steps = services.exec(["node", "server/app/migrations/run.ts", "up"]);
  for (const l of (steps.stdout + steps.stderr).trim().split("\n").filter(Boolean)) say(`database steps: ${l}`);
  if (steps.status !== 0) process.exit(1);

  const first = await answers(`${base}/`);
  if (first !== 200) {
    say(`app: its first page answers ${first || "nothing"}, not 200`);
    process.exit(1);
  }
  const stopName = o.name === "moonshine" ? "" : ` --name ${o.name}`;
  if (signIn === "local" && (await asksSetupCode(base))) {
    const l = services.logs();
    const code = setupCodeIn(l.stdout + l.stderr);
    say(
      code
        ? `Setup code of the first account, asked on the first screen: ${code}`
        : `The first account needs a setup code, and the app's last lines no longer show it. For a new one: pnpm run up --down${stopName}, then start again.`
    );
  }
  say(`To stop it: pnpm run up --down${stopName}`);
  say(openLine(o.port));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  await main(process.argv.slice(2));
