#!/usr/bin/env node
// crm-door: points every core import of the CRM connector folder at src/contracts/crm-connector.mjs, so that no
// file outside connectors/crm/<crm>/ names the CRM product (RENAME-MAP part D, the owner: only "CRM" in the app).
//
//   node scripts/codemod/crm-door.mjs [--dry-run]
//
// The CRM word is found as scripts/cut/words.mjs finds it (CRM_WORD or the connector folder); it is not written here.
//   import { a } from "<rel>/<crm>/lib/x.mjs"             -> import { a } from "<rel>/src/contracts/crm-connector.mjs"
//   import { a } from "<rel>/<crm>/lib/.../tests/x.mjs"   -> const { a } = await import(crmConnectorUrl("lib/.../tests/x.mjs"))
//   await import("<rel>/<crm>/lib/...")  and  await import(new URL("<rel>/<crm>/lib/...", import.meta.url).href)
//                                                         -> await import(crmConnectorUrl("lib/..."))
// Files left alone: the connector folder itself, docs/**, server/app/migrations/**, public/app/_vendor/**.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, posix, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { crmWord } from "../cut/words.mjs";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const DOOR = "src/contracts/crm-connector.mjs";
const dry = process.argv.includes("--dry-run");
const crm = crmWord(REPO);
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const mask = s => s.replace(new RegExp(esc(crm), "gi"), "<crm>");

const files = execFileSync("git", ["-C", REPO, "ls-files", "--", "*.mjs", "*.js"], { encoding: "utf8" })
  .split("\n")
  .filter(Boolean)
  .filter(
    f =>
      !f.startsWith(`connectors/crm/${crm}/`) &&
      !f.startsWith("docs/") &&
      !f.startsWith("server/app/migrations/") &&
      !f.startsWith("public/app/_vendor/") &&
      f !== DOOR
  );

// a path string that reaches the connector folder: (../)+ [connectors/]crm/<crm>/<sub>
const P = `((?:\\.\\./)+(?:connectors/)?crm/${esc(crm)}/)([^"'\`]+)`;
const reStatic = new RegExp(`^(\\s*)import\\s*\\{([^}]*)\\}\\s*from\\s*(["'])${P}\\3;?`, "gm");
const reDynUrl = new RegExp(
  `import\\(\\s*new URL\\(\\s*(["'])${P}\\1\\s*,\\s*import\\.meta\\.url\\s*\\)\\.href\\s*\\)`,
  "g"
);
const reDyn = new RegExp(`import\\(\\s*(["'])${P}\\1\\s*\\)`, "g");

let changedFiles = 0,
  edits = 0;
const report = [];
for (const f of files) {
  const abs = join(REPO, f);
  const src = readFileSync(abs, "utf8");
  if (!new RegExp(`crm/${esc(crm)}/`, "i").test(src)) continue;
  let rel = posix.relative(posix.dirname(f), DOOR);
  if (!rel.startsWith(".")) rel = "./" + rel;
  let needUrl = false,
    n = 0;
  let out = src.replace(reStatic, (m, ind, names, q, pre, sub) => {
    n++;
    if (/(^|\/)tests\//.test(sub)) {
      needUrl = true;
      return `${ind}const {${names.replace(/\s+as\s+/g, ": ")}} = await import(crmConnectorUrl("${sub}"));`;
    }
    return `${ind}import {${names}} from "${rel}";`;
  });
  out = out.replace(reDynUrl, (m, q, pre, sub) => {
    n++;
    needUrl = true;
    return `import(crmConnectorUrl("${sub}"))`;
  });
  out = out.replace(reDyn, (m, q, pre, sub) => {
    n++;
    needUrl = true;
    return `import(crmConnectorUrl("${sub}"))`;
  });
  if (needUrl && !/\bcrmConnectorUrl\b[^\n]*from/.test(out)) {
    // after the last top-level static import line
    const lines = out.split("\n");
    let at = -1;
    for (let i = 0; i < lines.length; i++)
      if (/^import\s/.test(lines[i]) && /from\s*["'][^"']+["'];?\s*$/.test(lines[i])) at = i;
    lines.splice(at + 1, 0, `import { crmConnectorUrl } from "${rel}";`);
    out = lines.join("\n");
  }
  if (out !== src) {
    changedFiles++;
    edits += n;
    report.push(`  ${f}: ${n}`);
    if (!dry) writeFileSync(abs, out);
  }
  const left = out.split("\n").filter(l => new RegExp(esc(crm), "i").test(l)).length;
  if (left) report.push(`  LEFT ${f}: ${left} line(s) still name the CRM word`);
}
console.log(mask(report.join("\n")));
console.log(`crm-door${dry ? " (dry run)" : ""}: files changed ${changedFiles}; imports pointed at the door ${edits}`);
