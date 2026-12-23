/* Record numbers for journey tests.
   journeys/ids.json gives each test file one range. `allocator("J7")` hands out numbers of that
   range, once each, in order; it throws when the range is used up, never reaching into another
   range. Two files never share a number because their ranges do not overlap (ids-check.ts).
   The counter of a range lives in memory and, when JOURNEYS_IDS_STATE names a folder, in a file of
   the run: a test worker that restarts after a failed test goes on where the last one stopped.
   When JOURNEYS_IDS_USED names a file, every number handed out is appended to it as one JSON line,
   which `node journeys/lib/ids-check.ts --used <file>` checks for duplicates. */

import { readFileSync, appendFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const IDS_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "ids.json");

const memory = new Map();

/** Every range as { key, from, to }: the journeys' and the seams'. */
type Range = { key: string; from: number; to: number };

export function loadRanges(file = IDS_FILE) {
  const doc = JSON.parse(readFileSync(file, "utf8"));
  const out: Range[] = [];
  for (const [key, r] of Object.entries<{ from: number; to: number }>(doc.ranges ?? {}))
    out.push({ key, from: r.from, to: r.to });
  for (const [name, r] of Object.entries<{ from: number; to: number }>(doc.seams ?? {}))
    out.push({ key: `seam:${name}`, from: r.from, to: r.to });
  return out;
}

/** The range key of a spec file: J7.spec.ts -> "J7"; seams/<name>.spec.ts -> "seam:<name>"; self-test/* -> "SELF". */
export function keyOfSpec(file) {
  const norm = file.split(path.sep).join("/");
  const base = path.basename(norm).replace(/\.spec\.ts$/, "");
  if (norm.includes("/journeys/lib/")) return "SELF"; // the runner's own specs: self-test, browser-check, example
  if (norm.includes("/journeys/seams/")) return `seam:${base}`;
  return base;
}

/** @param key a key of ids.json (see keyOfSpec) */
export function allocator(
  key: string,
  {
    file = IDS_FILE,
    usedLog = process.env.JOURNEYS_IDS_USED,
    stateDir = process.env.JOURNEYS_IDS_STATE
  }: { file?: string; usedLog?: string | null; stateDir?: string | null } = {}
): {
  key: string;
  from: number;
  to: number;
  used: number;
  next: () => number;
  take: (n: number) => number[];
  text: (prefix: string) => string;
} {
  const range = loadRanges(file).find(r => r.key === key);
  if (!range)
    throw new Error(
      `ids: no range for "${key}" in journeys/ids.json (a seam spec adds its own entry; a journey spec is named J<number>.spec.ts)`
    );
  const stateFile = stateDir ? path.join(stateDir, `ids-${key.replace(/[^A-Za-z0-9_-]/g, "_")}.json`) : null;
  const memKey = `${file}|${key}`;
  const readAt = () => {
    if (stateFile) return existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, "utf8")).at : range.from;
    return memory.get(memKey) ?? range.from;
  };
  const next = () => {
    const at = readAt();
    if (at > range.to) throw new Error(`ids: the range of "${key}" (${range.from}..${range.to}) is used up`);
    if (stateFile) writeFileSync(stateFile, JSON.stringify({ at: at + 1 }));
    else memory.set(memKey, at + 1);
    if (usedLog) appendFileSync(usedLog, `${JSON.stringify({ key, n: at })}\n`);
    return at;
  };
  return {
    key,
    from: range.from,
    to: range.to,
    get used() {
      return readAt() - range.from;
    },
    next,
    take: count => Array.from({ length: count }, next),
    text: prefix => `${prefix}-${next()}`
  };
}
