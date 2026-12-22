/* scripts/scan-markers.mjs in an exported public copy, which has no scripts/cut/ (and no plan): the scan still runs the
   checks it can do, finds the CRM product word from the folder names of connectors/crm/ other than sample, and says
   in its last line what it could not check. In this repository it still counts the cut's mapped files.
   The copy is a temporary git folder of invented files (the CRM folder name "tellvane" is made up). */

import { test, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, rmSync, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FIRM = path.join(ROOT, "scan/fixtures/test-firm-patterns.json");
const TMP = mkdtempSync(path.join(os.tmpdir(), "scan-public-"));
after(() => rmSync(TMP, { recursive: true, force: true }));

const put = (rel, text) => {
  mkdirSync(path.dirname(path.join(TMP, rel)), { recursive: true });
  writeFileSync(path.join(TMP, rel), text);
};
const keep = rel => {
  mkdirSync(path.dirname(path.join(TMP, rel)), { recursive: true });
  copyFileSync(path.join(ROOT, rel), path.join(TMP, rel));
};
const git = (...args) => spawnSync("git", ["-C", TMP, ...args], { encoding: "utf8" });
const scan = (cwd, ...args) => {
  const r = spawnSync(process.execPath, ["scripts/scan-markers.mjs", ...args], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, MS_FIRM_PATTERNS: FIRM }
  });
  return { code: r.status, lines: (r.stdout + r.stderr).trim().split("\n") };
};

for (const f of [
  "scripts/scan-markers.mjs",
  "scan/public-patterns.json",
  "scan/allow-ids.json",
  "scan/allow-pictures.json",
  "scan/allow-files.json",
  "scan/invented-names-used.json",
  "sample/invented-names.json"
])
  keep(f);
put("README.md", "Invented public copy for the scan's test.\n");
put("connectors/crm/sample/index.mjs", "// Invented: the sample CRM connector.\n");
put(
  "connectors/crm/tellvane/index.mjs",
  "// Invented: the Tellvane connector, its word is allowed in its own folder.\n"
);
put("docs/guide.md", "Invented guide: choose Tellvane in the settings.\n");
git("init", "-q");
git("add", "-A");

test("in a public copy with no scripts/cut/, the scan runs, finds the CRM word by its folder, and names what it did not check", () => {
  const r = scan(TMP, "--classes", "all", "--list");
  assert.equal(r.code, 1, r.lines.join("\n"));
  const crm = r.lines.findIndex(l => l.startsWith("CRM product word outside connectors/crm/<crm>"));
  assert.match(r.lines[crm], /\s1\s+zero at rename$/);
  assert.equal(r.lines[crm + 1].trim(), "docs/guide.md");
  assert.match(
    r.lines.at(-1) ?? "",
    /^files read \d+; not checked: the cut's mapped files \(no scripts\/cut\/ in this copy\)$/
  );
});

test("in a public copy with nothing to find, the scan exits 0 and its last line still names what it did not check", () => {
  git("rm", "-q", "--cached", "docs/guide.md");
  const r = scan(TMP, "--classes", "all");
  assert.equal(r.code, 0, r.lines.join("\n"));
  assert.ok(
    r.lines.slice(1, -1).every(l => /\s0\s+zero at (cut|rename)$/.test(l)),
    r.lines.join("\n")
  );
  assert.match(
    r.lines.at(-1) ?? "",
    /^files read \d+; not checked: the cut's mapped files \(no scripts\/cut\/ in this copy\)$/
  );
});

/* a public copy holds no scripts/cut/: nothing to count there */
test("in this repository the scan still counts the cut's mapped files", {
  skip: !existsSync(path.join(ROOT, "scripts/cut"))
}, () => {
  const r = scan(ROOT, "--classes", "cut");
  assert.match(r.lines.at(-1) ?? "", /^files read \d+; mapped files read \d+ of \d+$/);
});
