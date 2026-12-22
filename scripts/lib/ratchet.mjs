/* The baseline that only shrinks, shared by the checks of the code rules: scripts/check-code-rules.mjs,
   scripts/check-types.mjs and scripts/check-lint.mjs.
   counts and the baseline file have one shape: { group: { file: n } }, a group being a rule. A file may hold no more
   findings than its allowance, 0 when the baseline does not name it. A count under its allowance fails too, until
   --update writes it lower, so the baseline always says what is left. --update refuses to write when a count grew. */
import { readFileSync, writeFileSync } from "node:fs";

/** @typedef {{ [group: string]: { [file: string]: number } }} Counts */
/**
 * { grew: [[group, file, n, allowed]], shrank: [[group, file, n, allowed]] }
 * @param {Counts} counts
 * @param {Counts} baseline
 */
export function compare(counts, baseline) {
  /** @type {[string, string, number, number][]} */
  const grew = [];
  /** @type {[string, string, number, number][]} */
  const shrank = [];
  for (const group of new Set([...Object.keys(counts), ...Object.keys(baseline)])) {
    const now = counts[group] ?? {};
    const allowed = baseline[group] ?? {};
    for (const file of new Set([...Object.keys(now), ...Object.keys(allowed)])) {
      const n = now[file] ?? 0;
      const a = allowed[file] ?? 0;
      if (n > a) grew.push([group, file, n, a]);
      else if (n < a) shrank.push([group, file, n, a]);
    }
  }
  return { grew, shrank };
}

const sorted = (/** @type {Counts} */ counts) =>
  Object.fromEntries(
    Object.keys(counts)
      .sort()
      .filter(g => Object.keys(counts[g]).length)
      .map(g => [g, Object.fromEntries(Object.entries(counts[g]).sort())])
  );

/**
 * Checks counts against the baseline file, or writes it with update. Returns the exit code.
 * @param {{ counts: Counts, file: string, command: string, update: boolean, says?: { [group: string]: string } }} run
 */
export function ratchet({ counts, file, command, update, says = {} }) {
  /** @type {Counts} */
  let baseline = {};
  let fresh = false;
  try {
    baseline = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    if (!update) {
      // No baseline yet: print the one this run would write, so a run in the checks can hand it over.
      console.log(`FAIL no baseline at ${file}; the counts of this run, as --update would write them:`);
      console.log(`BASELINE ${JSON.stringify(sorted(counts))}`);
      console.log(String(error));
      return 1;
    }
    fresh = true;
  }
  const { grew, shrank } = compare(counts, baseline);
  if (update) {
    if (grew.length && !fresh) {
      for (const [g, f, n, a] of grew) console.log(`${g}: ${f} has ${n}, the baseline allows ${a}`);
      console.log("Not written: a count grew. Fix the new findings; the baseline only shrinks.");
      return 1;
    }
    writeFileSync(file, `${JSON.stringify(sorted(counts), null, 2)}\n`);
    console.log(`Written: ${file}`);
    return 0;
  }
  let failed = false;
  for (const group of new Set([...Object.keys(says), ...Object.keys(counts), ...Object.keys(baseline)])) {
    const g = grew.filter(([id]) => id === group);
    const s = shrank.filter(([id]) => id === group);
    for (const [, f, n, a] of g) console.log(`  ${f}: ${n} (allowed ${a})`);
    for (const [, f, n, a] of s) console.log(`  ${f}: ${n}, under its allowance of ${a}: run ${command} --update`);
    const left = Object.values(counts[group] ?? {}).reduce((x, y) => x + y, 0);
    console.log(
      `${g.length || s.length ? "FAIL" : "PASS"} ${group}${says[group] ? `: ${says[group]}` : ""} (${left} left)`
    );
    if (g.length || s.length) failed = true;
  }
  return failed ? 1 : 0;
}
