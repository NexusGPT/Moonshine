#!/usr/bin/env node
// rename: the codemod of docs/RENAME-MAP.md parts B, C and D (and the part B additions B36 to B45).
//
//   CRM_WORD=<word> ROLE_WORD=<word> node scripts/codemod/rename.mjs --seed <seed tree> --ref <commit> [--dry-run] [--list]
//
// The CRM product word and the firm's role word come from the environment (CRM_WORD, ROLE_WORD); when
// unset they are found as scripts/cut/words.mjs finds them. Neither word is written in this file.
// Scope: the cut's mapped files with the lead's rulings (scripts/cut/mapped.mjs), less
// server/app/migrations/** (already neutral), less public/app/_vendor/** (vendored, byte for byte), and
// in public/app/ui/lists.js only the head before the line `window.O01LISTS = {`.
// Steps, in order: 1. relative imports that no longer resolve are pointed at the file part A moved
// (the seed is read to know what each one named); 2. the text rules below, in their order.
// --dry-run writes nothing and prints the same counts (rules, files, changed lines).
// The folder name connectors/crm/<crm> is kept: the CRM's name may appear only as that folder name.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, dirname, resolve, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { tokenize, kindOf } from "../cut/tokenize.mjs";
import { effectiveMapped } from "../cut/mapped.mjs";
import { crmWord, roleWord } from "../cut/words.mjs";
import { readMoves, makeMapper } from "../cut/map.mjs";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const LISTS = "public/app/ui/lists.js";
const LISTS_MARK = "window.O01LISTS = {";

export function inScope(f) {
  if (f.startsWith("server/app/migrations/")) return false;
  if (f.startsWith("public/app/_vendor/")) return false;
  return true;
}

const isAlnum = c => c !== undefined && /[A-Za-z0-9]/.test(c);
const isLower = c => c !== undefined && /[a-z]/.test(c);
const isTitle = m =>
  m[0] === m[0].toUpperCase() && m.slice(1) === m.slice(1).toLowerCase() && m[0] !== m[0].toLowerCase();

// The text rules. Each: [name, regex, replacement (string or function)]. Order matters.
export function makeRules(crm, role) {
  const CU = crm.toUpperCase();
  const CT = crm[0].toUpperCase() + crm.slice(1);
  const RU = role.toUpperCase();
  const scratchHost =
    'new URL(process.env.DATABASE_URL || "postgres://app@127.0.0.1:54329/app_test").href.replace(/^postgres:\\/\\/|\\/[^/]*$/g, "")';
  const adminUrl =
    '(process.env.DATABASE_URL || "postgres://app@127.0.0.1:54329/app_test").replace(/\\/[^/]*$/, "/postgres")';
  return [
    // the local scratch databases: read the role and host from DATABASE_URL, never a fixed role name
    [
      "db: scratch host default",
      /process\.env\.ATLAS_SCRATCH_PG \|\| "atlas@127\.0\.0\.1:54329"/g,
      "process.env.APP_SCRATCH_PG || " + scratchHost
    ],
    ["db: admin url default", /"postgres:\/\/atlas@127\.0\.0\.1:54329\/postgres"/g, adminUrl],
    // C1 to C6 and C9: routes and paths
    ["C6 route providers -> connections", /\/api\/atlas\/v3\/providers\b/g, "/api/v3/connections"],
    ["C1 route /api/atlas/ -> /api/", /\/api\/atlas\//g, "/api/"],
    ["C1 route /api/atlas end", /\/api\/atlas\b/g, "/api"],
    ["A path public/atlas/app/", /public\/atlas\/app\//g, "public/app/"],
    ["A path /atlas/app/ (served)", /\/atlas\/app\//g, "/app/"],
    ["A path atlas/app/ui", /\batlas\/app\/ui\b/g, "app/ui"],
    ["A path src/atlas/contracts", /src\/atlas\/contracts\b/g, "src/contracts"],
    // C10, C11, C16, C17: environment names
    ["C11 env ATLAS_<CRM>_ -> CRM_", new RegExp(`\\bATLAS_${CU}_`, "g"), "CRM_"],
    ["C10 env ATLAS_<CRM> -> CRM_MODE", new RegExp(`\\bATLAS_${CU}\\b`, "g"), "CRM_MODE"],
    ["C16 env ATLAS_FIRM_NEXUS_ -> CRM_RELAY_", /\bATLAS_FIRM_NEXUS_/g, "CRM_RELAY_"],
    ["C17 env ATLAS_ -> APP_", /\bATLAS_/g, "APP_"],
    // B22 and B42: the stage value
    ["B22 stage 'In <crm>' -> 'In the CRM'", new RegExp(`(['"\`])In ${CT}(['"\`])`, "g"), "$1In the CRM$2"],
    // B20, B21, B41: messaging ids
    [
      "B41 index message_connection_<vendor>_key",
      /\bmessage_connection_unipile_key\b/g,
      "message_connection_provider_message_id_key"
    ],
    ["B21 column connection.provider_account_id", /\bunipile_account_id\b/g, "provider_account_id"],
    ["B20 column message.provider_message_id", /\bunipile_id\b/g, "provider_message_id"],
    // B45: the raw people documents
    ["B45 key prefix x.people-raw.", /x\.pdlraw\./g, "x.people-raw."],
    ["B45 key prefix x.people-raw. (escaped)", /x\\\\\.pdlraw\\\\\./g, "x\\\\.people-raw\\\\."],
    // D4: the role labels a person reads
    [`D4 'Senior <ROLE>' -> 'Senior member'`, new RegExp(`\\bSenior ${RU}\\b`, "g"), "Senior member"],
    // B13 to B18, B23 to B25, D3, D4: the role word
    [
      "D3 role word",
      new RegExp(role, "gi"),
      (m, off, s) => {
        const p = s[off - 1],
          n = s[off + m.length],
          n2 = s[off + m.length + 1];
        const plural = n === "s" && !isAlnum(n2);
        const upper = m === m.toUpperCase();
        if (m === m.toLowerCase() && isLower(p)) return m; // inside another lower-case word
        if (isLower(n) && !plural) return m; // the word goes on in lower case
        if (m === m.toLowerCase()) return "member";
        if (upper) {
          if (plural) return isAlnum(p) ? "MEMBER" : "member";
          if (/[A-Za-z0-9_$]/.test(p || "") || /[A-Za-z0-9_$]/.test(n || "")) return "MEMBER";
          const before = s.slice(Math.max(0, off - 2), off);
          return /(^|["'`>(]\s?)$/.test(before) || off === 0 ? "Member" : "member";
        }
        return "Member";
      }
    ],
    // B14: the identity column (after the role word: <role>_nexus_identity_key -> member_identity_key)
    ["B14 column nexus_identity -> identity", /\bnexus_identity\b/g, "identity"],
    ["B14 index member_nexus_identity_key", /\bmember_nexus_identity_key\b/g, "member_identity_key"],
    // B2 to B12, B26, B37, C2 to C5, D1, D2: the CRM word, case kept by position
    [
      "D1 CRM word",
      new RegExp(crm, "gi"),
      (m, off, s) => {
        if (m === m.toLowerCase()) return "crm";
        if (m === m.toUpperCase()) return "CRM";
        if (isTitle(m)) return isAlnum(s[off - 1]) || isAlnum(s[off + m.length]) ? "Crm" : "CRM";
        return "crm";
      }
    ],
    // B1, B36, D5: the seed app's name
    [
      "D5 app name",
      /atlas/gi,
      (m, off, s) => {
        if (m === "atlas") return "app";
        if (m === "ATLAS") return "APP";
        if (m === "Atlas") return isAlnum(s[off - 1]) || isAlnum(s[off + m.length]) ? "App" : "Moonshine";
        return "app";
      }
    ]
  ];
}

// the connector folder keeps its name: protect it while the rules run
function protectFolder(text, crm) {
  const re = new RegExp(`(connectors\\/crm\\/|\\bcrm\\/|\\.\\.\\/)(${crm})(?=\\/)`, "g");
  const kept = [];
  const out = text.replace(re, (m, a, w, off) => {
    // a ../<crm>/ step is a folder step only when it names the connector folder from inside connectors/crm
    if (a === "../" && !/connectors\/crm\/|crm\/$/.test(text.slice(Math.max(0, off - 40), off + 3))) return m;
    kept.push(w);
    return a + "\u0000K" + (kept.length - 1) + "\u0000";
  });
  return { out, back: t => t.replace(/\u0000K(\d+)\u0000/g, (m, i) => kept[+i]) };
}

export function applyRules(text, rules, crm, counts) {
  const { out, back } = protectFolder(text, crm);
  let t = out;
  for (const [name, re, rep] of rules) {
    let n = 0;
    t = t.replace(re, (...a) => {
      const m = a[0];
      const r =
        typeof rep === "function"
          ? rep(m, a[a.length - 2], a[a.length - 1])
          : m.replace(new RegExp(re.source, re.flags.replace("g", "")), rep);
      if (r !== m) n++;
      return r;
    });
    if (counts && n) counts.set(name, (counts.get(name) || 0) + n);
  }
  return back(t);
}

// ---- step 1: relative imports moved by part A
function specifiers(path, src) {
  const out = [];
  const kind = kindOf(path);
  if (kind === "html") {
    for (const m of src.matchAll(/\b(?:src|href)\s*=\s*"([^"#?]+)/g))
      if (!/^(https?:|data:|mailto:|\/|#)/.test(m[1])) out.push(m[1]);
    return out;
  }
  if (kind !== "js") return out;
  const segs = tokenize(src, "js");
  for (let i = 1; i < segs.length; i++) {
    const s = segs[i];
    if (s.t !== "string" || !/^["'`]/.test(s.s) || s.s.includes("${")) continue;
    let j = i - 1;
    while (j >= 0 && segs[j].t === "comment") j--;
    if (j < 0 || segs[j].t !== "code") continue;
    const before = segs[j].s.replace(/\s+$/, "");
    if (
      /(\bfrom|\bimport|\bimport\s*\(|\brequire\s*\(|\bimport\.meta\.resolve\s*\()$/.test(before) ||
      /\bnew URL\s*\($/.test(before)
    ) {
      const spec = s.s.slice(1, -1);
      if (spec.startsWith("./") || spec.startsWith("../")) out.push(spec);
    }
  }
  return out;
}
function exists(p) {
  if (existsSync(p) && statSync(p).isFile()) return true;
  for (const ext of [".mjs", ".js", ".ts", ".json", "/index.mjs", "/index.js"])
    if (existsSync(p + ext) && statSync(p + ext).isFile()) return true;
  return existsSync(p) && statSync(p).isDirectory();
}
const EXTS = ["", ".mjs", ".js", ".ts", ".json", "/index.mjs", "/index.js"];

export function importFixer(repo, seed, ref, crm, role) {
  const files = execFileSync("git", ["-C", seed, "ls-tree", "-r", "--name-only", ref], {
    encoding: "utf8",
    maxBuffer: 1 << 28
  })
    .split("\n")
    .filter(Boolean);
  const map = makeMapper(readMoves(repo, crm, role), crm, role);
  const want = new Set(effectiveMapped(repo));
  const srcOf = new Map(),
    copied = new Map();
  for (const f of files) {
    const t = map(f)?.target;
    if (t && want.has(t)) {
      srcOf.set(t, f);
      copied.set(f, t);
    }
  }
  const seedSet = new Set(files);
  return function fix(target, text, log) {
    const s = srcOf.get(target);
    if (!s) return text;
    let out = text;
    const done = new Set();
    for (const spec of specifiers(target, text)) {
      if (done.has(spec)) continue;
      done.add(spec);
      if (exists(join(repo, dirname(target), spec))) continue;
      const named = posix.normalize(posix.join(posix.dirname(s), spec));
      let newSpec = null;
      if (spec.endsWith("/")) {
        const inside = files.find(f => f.startsWith(named) && copied.has(f));
        if (inside) {
          const t = copied.get(inside);
          const restLen = inside.length - named.length;
          const dirT = t.slice(0, t.length - restLen);
          newSpec = posix.relative(posix.dirname(target), dirT) + "/";
        }
      } else {
        for (const ext of EXTS) {
          if (copied.has(named + ext)) {
            const t = copied.get(named + ext);
            let rel = posix.relative(posix.dirname(target), ext ? t.slice(0, t.length - ext.length) : t);
            if (!rel.startsWith(".")) rel = "./" + rel;
            newSpec = rel;
            break;
          }
        }
      }
      if (newSpec && newSpec !== spec) {
        const q = x => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        out = out.replace(new RegExp(`(["'\`])${q(spec)}(["'\`])`, "g"), `$1${newSpec}$2`);
        log.push(["moved", target, spec, newSpec]);
      } else {
        const inSeed =
          EXTS.some(e => seedSet.has(named + e)) || (spec.endsWith("/") && files.some(f => f.startsWith(named)));
        log.push([inSeed ? "not copied" : "missing in the seed too", target, spec, null]);
      }
    }
    return out;
  };
}

// identifiers whose new name already exists in the same file with the old name still there
export function collisions(before, after) {
  const ids = t => new Set(t.match(/[A-Za-z_$][A-Za-z0-9_$]*/g) || []);
  const b = ids(before),
    a = ids(after);
  const out = [];
  // a name present before and after that is ALSO the product of a rename: count its new uses
  const count = (t, id) =>
    (t.match(new RegExp(`(?<![A-Za-z0-9_$])${id.replace(/\$/g, "\\$")}(?![A-Za-z0-9_$])`, "g")) || []).length;
  for (const id of a) {
    if (!b.has(id)) continue;
    const nb = count(before, id),
      na = count(after, id);
    if (na > nb) out.push([id, nb, na]);
  }
  return out;
}

function main() {
  const argv = process.argv.slice(2);
  const dry = argv.includes("--dry-run");
  const list = argv.includes("--list");
  const seed = argv.includes("--seed") ? resolve(argv[argv.indexOf("--seed") + 1]) : null;
  const ref = argv.includes("--ref") ? argv[argv.indexOf("--ref") + 1] : null;
  if (!seed || !ref) throw new Error("--seed <tree> --ref <commit> are needed (the imports step reads the seed)");
  const seedFiles = execFileSync("git", ["-C", seed, "ls-tree", "-r", "--name-only", ref], {
    encoding: "utf8",
    maxBuffer: 1 << 28
  })
    .split("\n")
    .filter(Boolean);
  const crm = crmWord(REPO);
  const role = roleWord(seedFiles);
  const mask = x => x.replace(new RegExp(crm, "gi"), "<crm>").replace(new RegExp(role, "gi"), "<role>");
  const rules = makeRules(crm, role);
  const fix = importFixer(REPO, seed, ref, crm, role);
  const files = effectiveMapped(REPO)
    .filter(inScope)
    .filter(f => existsSync(join(REPO, f)));
  const counts = new Map();
  const log = [];
  let changed = 0,
    lines = 0;
  const coll = [];
  for (const f of files) {
    const abs = join(REPO, f);
    const buf = readFileSync(abs);
    if (buf.subarray(0, 8000).includes(0)) continue;
    const text = buf.toString("utf8");
    let head = text,
      tail = "";
    if (f === LISTS) {
      const i = text.indexOf("\n" + LISTS_MARK);
      if (i < 0) throw new Error(`${LISTS}: line ${LISTS_MARK} not found`);
      head = text.slice(0, i + 1);
      tail = text.slice(i + 1);
    }
    let next = fix(f, head, log);
    next = applyRules(next, rules, crm, counts) + tail;
    if (next !== text) {
      changed++;
      const a = text.split("\n"),
        b = next.split("\n");
      for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) lines++;
      for (const c of collisions(text, next)) coll.push([f, ...c]);
      if (!dry) writeFileSync(abs, next);
      if (list) console.log(`  changed ${mask(f)}`);
    }
  }
  console.log(
    `rename${dry ? " (dry run)" : ""}: files in scope ${files.length}; files changed ${changed}; lines changed ${lines}`
  );
  for (const [name, n] of counts) console.log(`  rule ${mask(name)}: ${n}`);
  const byKind = {};
  for (const [k] of log) byKind[k] = (byKind[k] || 0) + 1;
  console.log(`imports: ${JSON.stringify(byKind)}`);
  for (const [k, t, s, n] of log)
    if (k !== "moved" || list) console.log(mask(`  import ${k}: ${t}: ${s}${n ? " -> " + n : ""}`));
  console.log(`names that gain uses in a file where they already existed: ${coll.length}`);
  for (const [f, id, nb, na] of coll) console.log(mask(`  collision? ${f}: ${id} ${nb} -> ${na}`));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (e) {
    console.error(`rename: ${e.message}`);
    process.exitCode = 2;
  }
}
