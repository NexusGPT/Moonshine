/* Tests of the name scan with lists of INVENTED names written to a temp folder and removed after.
   The real list (APP_NAME_LIST) is never read here. */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const SCAN = join(dirname(fileURLToPath(import.meta.url)), "name-scan.ts");
let tmp;
let tree;

const list = (name, lines) => {
  const p = join(tmp, name);
  writeFileSync(p, lines.join("\n"), "utf8");
  return p;
};
const run = (listPath, args: string[] = []) => {
  const env = { ...process.env };
  delete env.APP_NAME_LIST;
  if (listPath !== undefined) env.APP_NAME_LIST = listPath;
  const r = spawnSync(process.execPath, [SCAN, ...args], { env, encoding: "utf8" });
  return { code: r.status, text: `${r.stdout}${r.stderr}` };
};

describe("name scan", () => {
  before(() => {
    tmp = mkdtempSync(join(tmpdir(), "app-name-scan-"));
    tree = join(tmp, "tree");
    for (const d of ["server/app/seed", "journeys", "src/app", "elsewhere"])
      mkdirSync(join(tree, d), { recursive: true });
    writeFileSync(
      join(tree, "server/app/seed/a.mjs"),
      "const x = 1;\n// planted: Zéphyrine Qollowbeek-Dartmund here\n"
    );
    writeFileSync(join(tree, "journeys/b.ts"), "nothing\n");
    writeFileSync(join(tree, "src/app/c.tsx"), "line one\nline two QUENTIN VARLAMOUX-TESSE\n");
    writeFileSync(join(tree, "elsewhere/d.txt"), "Orvald Pennymarck\n");
  });
  after(() => rmSync(tmp, { recursive: true, force: true }));

  it("fails with the variable unset, a missing list and an empty list", () => {
    const unset = run(undefined, ["--root", tree]);
    assert.equal(unset.code, 1);
    assert.match(unset.text, /APP_NAME_LIST is not set/);
    assert.equal(run(join(tmp, "absent.txt"), ["--root", tree]).code, 1);
    const empty = run(list("empty.txt", ["", "  "]), ["--root", tree]);
    assert.equal(empty.code, 1);
    assert.match(empty.text, /is empty/);
  });

  it("finds a planted name ignoring case and accents, prints file and line, never the name", () => {
    const r = run(list("planted.txt", ["zephyrine qollowbeek-dartmund", "Quentin Varlamoux-Tessé"]), ["--root", tree]);
    assert.equal(r.code, 1);
    assert.match(r.text, /hit: server\/app\/seed\/a\.mjs:2/);
    assert.match(r.text, /hit: src\/app\/c\.tsx:2/);
    assert.match(r.text, /files read: 3, hits: 2/);
    for (const w of ["zephyrine", "Zéphyrine", "Varlamoux", "VARLAMOUX", "qollowbeek"])
      assert.ok(!r.text.includes(w), `printed ${w}`);
  });

  it("passes on a clean tree, ignores folders outside the three, and a part of a word is no hit", () => {
    const r = run(list("clean.txt", ["Orvald Pennymarck", "Zéphyrine Qollow"]), ["--root", tree]);
    assert.equal(r.code, 0, r.text);
    assert.match(r.text, /files read: 3, hits: 0/);
  });

  it("fails when it read 0 files", () => {
    const empty = join(tmp, "empty-tree");
    mkdirSync(empty);
    const r = run(list("one.txt", ["Orvald Pennymarck"]), ["--root", empty]);
    assert.equal(r.code, 1);
    assert.match(r.text, /read 0 files/);
  });

  it("on this repo: reads files under the three folders, and finds a test identity with its accents folded", () => {
    const clean = run(list("invented.txt", [["Wilmotte", "Xandervaal-Quorn"].join(" ")]));
    assert.equal(clean.code, 0, clean.text);
    const read = Number(/files read: (\d+)/.exec(clean.text)?.[1]);
    assert.ok(read > 50, `files read: ${read}`);
    const hit = run(list("identity.txt", ["Helene Ter Borcht"]));
    assert.equal(hit.code, 1);
    assert.match(hit.text, /hit: journeys\/fixtures\/app\/identities\.json:\d+/);
    assert.ok(!/helene/i.test(hit.text.replace(/hit: [^\n]+/g, "")), "the name is not printed");
  });
});
