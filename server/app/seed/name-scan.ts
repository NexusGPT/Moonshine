#!/usr/bin/env node
/* The name scan: reads the list named by APP_NAME_LIST (one name per line, UTF-8, kept outside the
   repo) and searches server/app/seed/**, journeys/** and src/app/** for each name, ignoring
   case and accents, on word boundaries. Prints the count of files read and of hits, and for a hit
   the file and line number, NEVER the name. Exit 1 on a hit, an unset variable, a missing or empty
   list, or when it read 0 files. `--root <dir>` scans another tree (tests); default: this repo. */

import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

export const SCAN_DIRS = ["server/app/seed", "journeys", "src/app"];
const SKIP = new Set(["node_modules", ".git"]);

/** Lower case, no accents, curly apostrophes made straight, spaces collapsed. */
export const fold = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").replace(/[‘’ʼ]/g, "'").toLowerCase().replace(/\s+/g, " ");
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function* files(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) yield* files(p);
    else if (st.isFile()) yield p;
  }
}

export function scan({ listPath, root }: { listPath: string | undefined; root: string }): {
  code: number;
  lines: string[];
} {
  const out = [];
  if (!listPath) return { code: 1, lines: ["APP_NAME_LIST is not set: the scan needs the list of names"] };
  if (!existsSync(listPath)) return { code: 1, lines: ["the list named by APP_NAME_LIST does not exist"] };
  const names = readFileSync(listPath, "utf8")
    .split(/\r?\n/)
    .map(l => fold(l.trim()))
    .filter(Boolean);
  if (names.length === 0) return { code: 1, lines: ["the list named by APP_NAME_LIST is empty"] };
  const patterns = names.map(n => new RegExp(`(^|[^\\p{L}\\p{N}])${escape(n)}($|[^\\p{L}\\p{N}])`, "u"));
  let read = 0;
  let hits = 0;
  for (const d of SCAN_DIRS) {
    const dir = join(root, d);
    if (!existsSync(dir)) continue;
    for (const f of files(dir)) {
      read += 1;
      const lines = readFileSync(f, "utf8").split("\n");
      lines.forEach((line, i) => {
        const folded = fold(line);
        for (const re of patterns) {
          if (re.test(folded)) {
            hits += 1;
            out.push(`hit: ${relative(root, f)}:${i + 1}`);
          }
        }
      });
    }
  }
  out.push(`names: ${names.length}, files read: ${read}, hits: ${hits}`);
  if (read === 0) return { code: 1, lines: [...out, "read 0 files: nothing was scanned"] };
  return { code: hits > 0 ? 1 : 0, lines: out };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const i = process.argv.indexOf("--root");
  const root = i > 0 ? process.argv[i + 1] : fileURLToPath(new URL("../../../", import.meta.url));
  const { code, lines } = scan({ listPath: process.env.APP_NAME_LIST, root });
  for (const l of lines) (code ? console.error : console.log)(l);
  process.exit(code);
}
