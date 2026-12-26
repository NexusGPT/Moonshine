/* The one-command start (scripts/up.ts): run with `node --test scripts/up.test.ts`. Nothing here starts a container
   or leaves this machine: the tool check runs the script with a PATH that has no container tool, or a stand-in `docker`
   written into a scratch folder; the secrets are made in a scratch folder and never printed. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, existsSync, chmodSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";
import { parseArgs, ensureEnv, envWith, signInOf, openLine, setupCodeIn, SECRET_NAMES } from "./up.ts";
import { invitationCheck } from "../server/app/identity/invitations.ts";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const UP = path.join(ROOT, "scripts", "up.ts");
const scratch = () => mkdtempSync(path.join(tmpdir(), "ms-start-test-"));

/* Runs up.ts with PATH = one scratch folder (only what the test put there), from a scratch working folder. */
function runUp(binDir, args = []) {
  return spawnSync(process.execPath, [UP, ...args], {
    cwd: scratch(),
    env: { PATH: binDir, HOME: binDir },
    encoding: "utf8",
    timeout: 20_000
  });
}

test("with no container runtime it names the tool it needs and exits 1, and writes no .env", () => {
  const bin = scratch();
  const hadEnv = existsSync(path.join(ROOT, ".env"));
  const r = runUp(bin);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /container runtime/i);
  assert.match(r.stdout, /Docker/);
  assert.equal(existsSync(path.join(ROOT, ".env")), hadEnv, "the tool is checked before any file is written");
});

test("with a container tool that does not answer it says to start it and exits 1", () => {
  const bin = scratch();
  // A stand-in docker: answers its version, fails every other command (a stopped daemon).
  writeFileSync(
    path.join(bin, "docker"),
    '#!/bin/sh\nif [ "$1" = "--version" ]; then echo \'Docker version 0.0.0-stand-in\'; exit 0; fi\nexit 1\n'
  );
  chmodSync(path.join(bin, "docker"), 0o755);
  const r = runUp(bin);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /Docker is installed but does not answer/);
});

test("the secrets are made once into the env file, in the right shape, and kept on the next start", () => {
  const dir = scratch();
  const file = path.join(dir, ".env");
  const first = ensureEnv(file);
  assert.equal(first.created, true);
  assert.deepEqual([...first.added].sort(), [...SECRET_NAMES].sort());
  const vars = Object.fromEntries(
    readFileSync(file, "utf8")
      .split("\n")
      .filter(l => /^[A-Z_]+=/.test(l))
      .map(l => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)])
  );
  assert.ok(vars.BETTER_AUTH_SECRET.length >= 32, "the app secret: at least 32 characters");
  assert.equal(Buffer.from(vars.APP_KEYS_SECRET, "base64").length, 32, "the keys secret: 32 bytes in base64");
  assert.match(vars.POSTGRES_PASSWORD, /^[0-9a-f]{32,}$/, "the database password: url-safe");
  assert.ok(vars.DATABASE_URL.startsWith("postgres://moonshine:") && vars.DATABASE_URL.endsWith("@db:5432/moonshine"));
  // The report names what it wrote, never a value.
  assert.equal(JSON.stringify(first).includes(vars.BETTER_AUTH_SECRET), false);
  const second = ensureEnv(file);
  assert.equal(second.created, false);
  assert.deepEqual(second.added, []);
  assert.equal(readFileSync(file, "utf8").includes(vars.APP_KEYS_SECRET), true, "kept, not remade");
  rmSync(dir, { recursive: true, force: true });
});

test("an env file with some names already set keeps them and adds only the missing ones", () => {
  const dir = scratch();
  const file = path.join(dir, ".env");
  writeFileSync(file, "BETTER_AUTH_SECRET=invented-kept-secret-" + "k".repeat(20) + "\n");
  const r = ensureEnv(file);
  assert.deepEqual([...r.added].sort(), SECRET_NAMES.filter(n => n !== "BETTER_AUTH_SECRET").sort());
  assert.match(readFileSync(file, "utf8"), /^BETTER_AUTH_SECRET=invented-kept-secret-k+$/m);
  rmSync(dir, { recursive: true, force: true });
});

test("the arguments: --settings, --port, --name, --down; defaults otherwise", () => {
  assert.deepEqual(parseArgs([]), { settings: "moonshine.settings.yaml", port: 4000, name: "moonshine", down: false });
  assert.deepEqual(
    parseArgs(["--settings", "server/connectors/fixtures/settings.yaml", "--port", "6981", "--name", "ms-start-t1"]),
    { settings: "server/connectors/fixtures/settings.yaml", port: 6981, name: "ms-start-t1", down: false }
  );
  assert.equal(parseArgs(["--down"]).down, true);
  assert.throws(() => parseArgs(["--port", "x"]), /port/);
});

test("MOONSHINE_SETTINGS and MOONSHINE_PORT count from the shell and from .env; the shell wins, an option wins over both", () => {
  const dir = scratch(),
    file = path.join(dir, ".env");
  assert.deepEqual(envWith(file, { MOONSHINE_PORT: "4100" }), { MOONSHINE_PORT: "4100" }, "no .env yet");
  writeFileSync(file, "MOONSHINE_PORT=4200\nMOONSHINE_SETTINGS=mine.yaml\n");
  const picked = (argv: string[], shell: NodeJS.ProcessEnv) => {
    const { settings, port } = parseArgs(argv, envWith(file, shell));
    return [settings, port];
  };
  assert.deepEqual(picked([], {}), ["mine.yaml", 4200]);
  assert.deepEqual(picked([], { MOONSHINE_SETTINGS: "shell.yaml" }), ["shell.yaml", 4200]);
  assert.deepEqual(picked(["--settings", "typed.yaml", "--port", "4300"], { MOONSHINE_PORT: "4100" }), [
    "typed.yaml",
    4300
  ]);
  rmSync(dir, { recursive: true, force: true });
});

test("the sign-in of a settings file is read without a package (a fresh machine has none)", () => {
  assert.equal(signInOf(readFileSync(path.join(ROOT, "server/connectors/fixtures/settings.yaml"), "utf8")), "fixture");
  assert.equal(signInOf(readFileSync(path.join(ROOT, "moonshine.settings.yaml"), "utf8")), "local");
  assert.equal(signInOf('connectors:\n  sign-in: "local"   # a comment\n'), "local");
  const src = readFileSync(UP, "utf8");
  assert.equal(/from\s+["'](?!node:)/.test(src), false, "up.ts imports Node's own modules only");
});

test("the last line names the address on localhost", () => {
  assert.equal(openLine(6981), "Moonshine is open at http://localhost:6981");
});

test("the setup code is read from the line the app prints, the last start's when the log holds two", async () => {
  const start = () =>
    new Promise<string>(print => {
      const query = async () => ({ rows: [{ taken: false }], rowCount: 1 });
      invitationCheck(Object.assign(Object.create(null), { query }), { env: { MOONSHINE_LISTEN: "all" }, print });
    });
  const [before, now] = [await start(), await start()];
  const code = setupCodeIn(`app-1  | ${before}\napp-1  | ${now}\napp-1  | [server] on :4000\n`);
  assert.match(code ?? "", /^\S{4}-\S{4}-\S{4}$/);
  assert.ok(now.endsWith(`: ${code}`), "the last one");
  assert.equal(setupCodeIn("app-1  | [server] on :4000\n"), null);
});

test("docker-compose.yml: the app and a Postgres, the app on this machine only, no secret value in the file", () => {
  const text = readFileSync(path.join(ROOT, "docker-compose.yml"), "utf8");
  const c = YAML.parse(text);
  assert.deepEqual(Object.keys(c.services).sort(), ["app", "db"]);
  assert.match(c.services.db.image, /^postgres:\d+/);
  assert.ok(c.services.app.build);
  assert.ok([c.services.app.env_file].flat().includes(".env"));
  for (const p of c.services.app.ports) assert.match(String(p), /^127\.0\.0\.1:/);
  assert.equal(/(SECRET|PASSWORD)\s*[:=]\s*["']?[A-Za-z0-9+/]{8,}/.test(text), false);
});

test("the env file is ignored by git and by the image; .env.example names the secrets with no value", () => {
  const r = spawnSync("git", ["-C", ROOT, "check-ignore", "-q", ".env"]);
  assert.equal(r.status, 0, ".env is git-ignored");
  const ignore = readFileSync(path.join(ROOT, ".dockerignore"), "utf8")
    .split("\n")
    .map(l => l.trim());
  assert.ok(ignore.includes(".env") && ignore.includes(".git"));
  const example = readFileSync(path.join(ROOT, ".env.example"), "utf8");
  for (const n of SECRET_NAMES) assert.match(example, new RegExp(`^${n}=$`, "m"));
});

test("Dockerfile: the screens are served from dist and the root opens them", () => {
  const d = readFileSync(path.join(ROOT, "Dockerfile"), "utf8");
  assert.match(d, /^FROM node:\S+/m);
  assert.match(d, /dist/);
  assert.match(d, /\/app\/ui\/index\.html/);
  assert.match(d, /server\/server\.ts/);
});
