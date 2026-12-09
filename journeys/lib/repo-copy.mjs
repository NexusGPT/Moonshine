/* A temporary copy of the repository.
   The app runs from one such copy (so a journey never changes the working tree) and a step that
   edits files, as the terminal steps of a partner's builder do, gets one of its own.
   What is copied: the folders and files a running app or a terminal step needs. What is not:
   .git, journeys/.runs, any folder named node_modules (linked instead, never copied), any .env file. */

import { cpSync, existsSync, mkdirSync, realpathSync, symlinkSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

const SKIP_NAMES = new Set([".git", "node_modules", ".runs", ".DS_Store", "dist"]);

function keep(src) {
  const base = path.basename(src);
  if (SKIP_NAMES.has(base)) return false;
  if (base === ".env" || (base.startsWith(".env.") && base !== ".env.example")) return false;
  return true;
}

/**
 * Copies the repository to `dest` (made when missing; must be empty when it exists).
 * `node_modules` is linked to the real one. When the repository has no built `dist/`, a link
 * `dist` -> `public` makes the server serve the screens straight from public/app (the plan's
 * "no build step"): that link is the only thing the copy adds.
 * @returns {{ root: string, files: number }}
 */
export function makeRepoCopy(dest, { source = REPO } = {}) {
  mkdirSync(dest, { recursive: true });
  if (readdirSync(dest).length) throw new Error(`repo copy: ${dest} is not empty`);
  let files = 0;
  for (const name of readdirSync(source)) {
    const from = path.join(source, name);
    if (!keep(from)) continue;
    cpSync(from, path.join(dest, name), {
      recursive: true,
      filter: (s) => {
        if (!keep(s)) return false;
        if (statSync(s).isFile()) files += 1;
        return true;
      },
    });
  }
  const modules = path.join(source, "node_modules");
  if (existsSync(modules)) symlinkSync(realpathSync(modules), path.join(dest, "node_modules"), "dir");
  const builtDist = path.join(source, "dist");
  if (existsSync(builtDist)) cpSync(builtDist, path.join(dest, "dist"), { recursive: true });
  else if (existsSync(path.join(dest, "public"))) symlinkSync("public", path.join(dest, "dist"), "dir");
  return { root: dest, files };
}
