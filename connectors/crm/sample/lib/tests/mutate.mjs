/* Deliberate breaks: each changes ONE place of the adapter, runs tests/contract.test.mjs, checks
   that the named case turns red, and puts the text back (in a `finally`, from the text held in
   memory).
   Run: DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" node server/app/adapters/crm-sample/tests/mutate.mjs */

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ADAPTER = path.resolve(HERE, "..");
const REPO = path.resolve(ADAPTER, "../../../..");
const TEST = path.join(HERE, "contract.test.mjs");
const OUT = path.join(REPO, "_captures/adapter-crm-sample/breaks.txt");

const M = [
  {
    id: "B1 bench-takes-past",
    file: "list-bench.mjs",
    find: "kind = 'consultant'",
    replace: "kind <> 'zz'",
    red: "listBench returns the consultants of each unit"
  },
  {
    id: "B2 unit-case",
    file: "list-bench.mjs",
    find: "lower(btrim(unit)) = lower($1)",
    replace: "unit = $1",
    red: "listBench compares the unit without case"
  },
  {
    id: "B3 accents-kept",
    file: "fold.mjs",
    find: '.replace(/\\p{M}/gu, "")',
    replace: "",
    red: "listPastCandidates finds by name words"
  },
  {
    id: "B4 unknown-not-null",
    file: "get-record.mjs",
    find: "toRecord(rows[0]) : null",
    replace: "toRecord(rows[0]) : undefined",
    red: "getRecord returns the record of a known id"
  },
  {
    id: "B5 name-last-only",
    file: "write-interview-record.mjs",
    find: "`${String(p.firstName).trim()} ${String(p.lastName).trim()}`",
    replace: "`${String(p.lastName).trim()}`",
    red: "writeInterviewRecord on a person new to CRM"
  },
  {
    id: "B6 update-keeps-notes",
    file: "write-interview-record.mjs",
    find: 'set interview_notes = $2, recorded_at = $3, last_interview = $4 where id = $1", [personId',
    replace:
      'set interview_notes = interview_notes, recorded_at = $3, last_interview = $4 where id = $1 and $2::text is not null", [personId',
    red: "writeInterviewRecord on a person already in CRM"
  },
  {
    id: "B7 need-unchecked",
    file: "write-interview-record.mjs",
    find: "if (!need.rows.length) throw",
    replace: "if (false) throw",
    red: "writeInterviewRecord refuses blank notes"
  },
  {
    id: "B8 undo-keeps-new-row",
    file: "undo-record.mjs",
    find: '"delete from crm_record where id = $1"',
    replace: '"select 1 from crm_record where id = $1"',
    red: "undoRecord at exactly 5 minutes"
  },
  {
    id: "B9 window-strict",
    file: "undo-record.mjs",
    find: "if (!crmUndoAllowed(parts.at, at)) {",
    replace: "if (Date.parse(at) - Date.parse(parts.at) >= CRM_UNDO_MINUTES * 60_000) {",
    red: "undoRecord at exactly 5 minutes"
  },
  {
    id: "B10 undo-loses-date",
    file: "undo-record.mjs",
    find: "p.interviewNotes, p.recordedAt, p.lastInterview]",
    replace: "p.interviewNotes, p.recordedAt, null]",
    red: "undoRecord of a re-record puts back"
  },
  {
    id: "B11 window-off",
    file: "undo-record.mjs",
    find: "if (!crmUndoAllowed(parts.at, at)) {",
    replace: "if (false) {",
    red: "undoRecord after 5 minutes is refused"
  },
  {
    id: "B12 stale-id-accepted",
    file: "undo-record.mjs",
    find: "!stored || Date.parse(stored) !== Date.parse(parts.at)",
    replace: "!stored",
    red: "undoRecord twice, of an unknown id"
  },
  {
    id: "B13 sample-flag-lost",
    file: "rows.mjs",
    find: 'lastInterview: row.lastInterview ?? null, sample: row.sample }, "person"',
    replace: 'lastInterview: row.lastInterview ?? null, sample: false }, "person"',
    red: "listBench returns the consultants of each unit"
  },
  {
    id: "B14 write-result-not-sample",
    file: "write-interview-record.mjs",
    find: "recordedAt, sample: true })",
    replace: "recordedAt, sample: false })",
    red: "writeInterviewRecord on a person new to CRM"
  }
];

const lines = [`Breaks of the CRM contract test, ${new Date().toISOString()}`];
let allRed = true;
for (const m of M) {
  const file = path.join(ADAPTER, m.file);
  const original = readFileSync(file, "utf8");
  if (!original.includes(m.find)) {
    lines.push(`${m.id}: FIND TEXT MISSING in ${m.file}`);
    allRed = false;
    continue;
  }
  try {
    writeFileSync(file, original.replace(m.find, m.replace));
    const r = spawnSync(process.execPath, ["--test", TEST], { env: process.env, encoding: "utf8" });
    const text = `${r.stdout}${r.stderr}`;
    const failed = text
      .split("\n")
      .filter(l => /^\s*✖ /.test(l) && !/CRM adapter contract/.test(l))
      .map(l => l.trim().replace(/ \([\d.]+ms\)$/, ""));
    const red = failed.some(l => l.includes(m.red));
    if (!red) allRed = false;
    lines.push(
      `${m.id} (${m.file}): exit ${r.status}; named case "${m.red}" red: ${red ? "yes" : "NO"}; red cases: ${[...new Set(failed)].join(" | ") || "none"}`
    );
  } finally {
    writeFileSync(file, original);
  }
}
const after = spawnSync(process.execPath, ["--test", TEST], { env: process.env, encoding: "utf8" });
const pass = /ℹ pass (\d+)/.exec(after.stdout)?.[1];
const fail = /ℹ fail (\d+)/.exec(after.stdout)?.[1];
lines.push(`after restore: exit ${after.status}, pass ${pass}, fail ${fail}`);
lines.push(`every break red on its named case: ${allRed && after.status === 0 ? "yes" : "NO"}`);
mkdirSync(path.dirname(OUT), { recursive: true });
writeFileSync(OUT, `${lines.join("\n")}\n`);
console.log(lines.join("\n"));
process.exit(allRed && after.status === 0 ? 0 : 1);
