#!/usr/bin/env node
// scan-markers: counts private markers per class (plan lane_dag.scan_classes, R-013).
//
//   node scripts/scan-markers.mjs [--classes cut|firm|all] [--list] [<tree path>]
//
// Scope (plan lane_dag.scan_scope): with no tree path, the staged and git-tracked files of this
// repository (`git ls-files --cached`) minus the private documents and minus scan/fixtures/** (the
// scan's own planted markers). With a tree path: `git ls-files --cached` of that tree when it is the
// top of a git work tree, else every file under it (no .git, no node_modules, links not followed).
// Firm classes read their patterns from the file named by the environment name MS_FIRM_PATTERNS
// (JSON: class name -> { caseSensitive, patterns }; the key "_format" is skipped).
// Company names allowed: sample/invented-names.json and scan/invented-names-used.json (the cut's made-up names).
// The allow list of whole files is scan/allow-files.json (the environment name MS_ALLOW_FILES
// names another one, for the check that the scan fails without an entry).
// Prints one row per class and the number of files read. Exit 1 when a printed class is above 0,
// when a firm class is asked for and MS_FIRM_PATTERNS is unset or unreadable, or (repository mode)
// when it read fewer of the cut's mapped files (scripts/cut/mapped.mjs) than that list holds.
// --list prints, under each row, the files that hit it (paths only, never the matched text).
// The CRM product word comes from scripts/cut/words.mjs; it is never written here.
// An exported public copy has no scripts/cut/: there the CRM words are the folder names of connectors/crm/ other
// than the connectors of invented CRMs (INVENTED_CRMS), the mapped files are not counted, and the last line says so.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, lstatSync } from "node:fs";
import { join, dirname, basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/* The two modules of the cut, read by a name held in a constant so that a copy without the folder has nothing to resolve. */
/** @typedef {{ crmWord: (repo: string) => string }} CutWords */
/** @typedef {{ effectiveMapped: (repo: string) => string[] }} CutMapped */
const WORDS = "./cut/words.mjs";
const MAPPED = "./cut/mapped.mjs";
/** @type {CutWords | null} */
const cutWords = await import(WORDS).catch(() => null);
/** @type {CutMapped | null} */
const cutMapped = await import(MAPPED).catch(() => null);
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const NO_CUT = "not checked: the cut's mapped files (no scripts/cut/ in this copy)";

/* The CRM connectors whose names the guides and the tests may say: the two invented ones (the sample and the small
   example written from the guide) and the public products this repository names on purpose in its README. */
const INVENTED_CRMS = ["sample", "folio", "hubspot", "salesforce"];
/* The CRM connector names: the cut's word, else the folders of connectors/crm/ other than the invented ones (read, never written). */
function crmNames() {
  if (cutWords) {
    try {
      return [cutWords.crmWord(REPO)];
    } catch {
      /* no plan: read the folders */
    }
  }
  const dir = join(REPO, "connectors/crm");
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter(
    n => !INVENTED_CRMS.includes(n) && !n.startsWith(".") && lstatSync(join(dir, n)).isDirectory()
  );
}
export const PRIVATE_DOCS = [
  "docs/PRD.md",
  "docs/SPEC.md",
  "docs/JOURNEYS.md",
  "docs/DATA-MAP.md",
  "docs/DESIGN.md",
  "docs/BUILD-MODE.md",
  "docs/plans/",
  "docs/lane-dag.json",
  "docs/PROCESS-LOG.jsonl",
  "docs/verify/",
  "docs/surfaces/",
  "docs/CUT.md",
  "docs/RENAME-MAP.md",
  "docs/RENAME-LOG.md",
  "docs/DIGEST.md",
  "design/"
];
const SCAN_OWN = ["scan/fixtures/"];
// class name in this scan -> key in the firm file
/** @type {{ [cls: string]: string }} */
const FIRM_KEYS = {
  "brand word": "brand word",
  "real person names": "real person names",
  "hosting names": "hosting names",
  "owner and lead quotes": "owner and lead quotes",
  "outside company names (legal-suffix shapes; firm's real company names)": "outside company names",
  "personal e-mail domains": "personal e-mail domains",
  "firm role words": "firm role words",
  "judge name": "judge name"
};
// [class, zero at, sources]
/** @type {[string, string, string[]][]} */
export const CLASSES = [
  ["brand word", "cut", ["firm"]],
  ["real person names", "cut", ["firm"]],
  ["hosting names", "cut", ["firm", "public"]],
  ["owner and lead quotes", "cut", ["firm"]],
  ["e-mail addresses (non-reserved domains)", "cut", ["public"]],
  ["personal e-mail domains", "cut", ["firm"]],
  ["phone numbers (outside reserved ranges)", "cut", ["public"]],
  ["keys and key-shaped strings", "cut", ["public"]],
  ["home-folder and secret-folder paths", "cut", ["public"]],
  ["ids: UUID, task-id and wave-id shapes", "cut", ["public"]],
  ["outside company names (legal-suffix shapes; firm's real company names)", "cut", ["firm", "public"]],
  ["pictures not on the allow-list", "cut", ["files"]],
  ["test data not stating invented data", "cut", ["files"]],
  ["build records", "cut", ["files"]],
  ["vendored files without a licence file", "rename", ["files"]],
  ["firm role words", "rename", ["firm"]],
  ["judge name", "rename", ["firm"]],
  ["CRM product word outside connectors/crm/<crm>", "rename", ["crm"]]
];
const PICTURE = /\.(png|jpe?g|gif|svg|webp|ico|bmp|tiff?|heic|avif)$/i;
const TESTDATA_NAME = /(fixture|seed|mock|sample|golden)/i;
const BUILD_RECORD = [
  /^boards\//,
  /(^|\/)_review\//,
  /(^|\/)_captures\//,
  /^docs\/lanes\//,
  /^docs\/surfaces\//,
  /^docs\/plans\//,
  /(^|\/)AGENTS\.md$/,
  /(^|\/)CONTRIBUTING-AGENTS\.md$/,
  /(^|\/)PROVENANCE\.md$/,
  /(^|\/)llms\.txt$/,
  /PROCESS-LOG/,
  /(^|\/)dossier[^/]*\.md$/i,
  /(^|\/)tracker[^/]*$/i,
  /\.(handoff|brief|dispatch)\.md$/
];
const LICENCE = /(^|\/)(LICEN[CS]E|COPYING|NOTICE)[^/]*$|-LICEN[CS]E[^/]*$|(^|\/)OFL[^/]*$/i;

function parseArgs(/** @type {string[]} */ argv) {
  /** @type {{ classes: string, list: boolean, tree: string | null }} */
  const a = { classes: "all", list: false, tree: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--classes") a.classes = argv[++i];
    else if (argv[i] === "--list") a.list = true;
    else if (argv[i].startsWith("--")) throw new Error(`unknown flag ${argv[i]}`);
    else a.tree = argv[i];
  }
  if (!["cut", "firm", "all"].includes(a.classes)) throw new Error("--classes takes cut, firm or all");
  return a;
}
function isGitTop(/** @type {string} */ dir) {
  try {
    const top = execFileSync("git", ["-C", dir, "rev-parse", "--show-toplevel"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    }).trim();
    return resolve(top) === resolve(dir);
  } catch {
    return false;
  }
}
function gitFiles(/** @type {string} */ dir) {
  return execFileSync("git", ["-C", dir, "ls-files", "--cached", "-z"], { encoding: "utf8", maxBuffer: 1 << 28 })
    .split("\0")
    .filter(Boolean);
}
/**
 * @param {string} dir
 * @param {string} base
 * @param {string[]} out
 * @returns {string[]}
 */
function walk(dir, base = dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === ".git" || name === "node_modules") continue;
    const p = join(dir, name);
    const st = lstatSync(p);
    if (st.isSymbolicLink()) continue;
    if (st.isDirectory()) walk(p, base, out);
    else if (st.isFile()) out.push(p.slice(base.length + 1));
  }
  return out;
}
const under = (/** @type {string} */ f, /** @type {string[]} */ list) =>
  list.some(p => (p.endsWith("/") ? f.startsWith(p) : f === p));
const globRe = (/** @type {string} */ g) =>
  new RegExp(
    "^" +
      g
        .replace(/[.+^${}()|[\]\\]/g, "\\$&")
        .replace(/\*\*/g, "\u0000")
        .replace(/\*/g, "[^/]*")
        .replace(/\u0000/g, ".*") +
      "$"
  );
/**
 * @template T
 * @param {string} p
 * @param {NoInfer<T>} fallback
 * @returns {T}
 */
const loadJson = (p, fallback) => (existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : fallback);

/** @typedef {{ patterns: string[], caseSensitive?: boolean, caseSensitiveIndexes?: number[], reservedDomains?: string[], reservedSuffixes?: string[], reservedPatterns?: string[] }} PatternSet */
/** @param {{ classes?: string, tree?: string | null, env?: NodeJS.ProcessEnv }} [options] */
export function scan({ classes = "all", tree = null, env = process.env } = {}) {
  const repoMode = !tree;
  const root = repoMode ? REPO : resolve(tree);
  let files = repoMode || isGitTop(root) ? gitFiles(root) : walk(root);
  if (repoMode) files = files.filter(f => !under(f, PRIVATE_DOCS) && !under(f, SCAN_OWN));
  files = files.filter(f => existsSync(join(root, f)) && !lstatSync(join(root, f)).isSymbolicLink());

  /** @type {{ [cls: string]: PatternSet }} */
  const pub = loadJson(join(REPO, "scan/public-patterns.json"), {});
  /** @type {{ ids: string[] }} */
  const idsFile = loadJson(join(REPO, "scan/allow-ids.json"), { ids: [] });
  const allowIds = new Set(idsFile.ids);
  /** @type {{ pictures: string[] }} */
  const picsFile = loadJson(join(REPO, "scan/allow-pictures.json"), { pictures: [] });
  const allowPics = picsFile.pictures.map(globRe);
  /** @type {{ files: { file: string, classes: string[] }[] }} */
  const allowFile = loadJson(env.MS_ALLOW_FILES || join(REPO, "scan/allow-files.json"), { files: [] });
  const allowFiles = allowFile.files;
  /* the one picture the settings name as the product's logo (product.logo, a file under brand/) is the copy's own picture: allowed */
  const settingsLogo = (() => {
    try {
      const m = /^\s+logo:\s*["']?(brand\/[^\s"'#]+)/m.exec(
        readFileSync(join(REPO, "moonshine.settings.yaml"), "utf8")
      );
      return m ? m[1] : null;
    } catch {
      return null;
    }
  })();
  /** @type {string[] | { names?: string[] } | null} */
  const invented = loadJson(join(REPO, "sample/invented-names.json"), null);
  /** @type {Set<string>} */
  const inventedNames = new Set(invented ? (Array.isArray(invented) ? invented : invented.names || []) : []);
  /** @type {{ names: string[] }} */
  const usedFile = loadJson(join(REPO, "scan/invented-names-used.json"), { names: [] });
  for (const n of usedFile.names) inventedNames.add(n);

  const want = CLASSES.filter(([, zero, kinds]) =>
    classes === "all" ? true : classes === "cut" ? zero === "cut" : kinds.includes("firm")
  );
  /** @type {{ [key: string]: PatternSet } | null} */
  let firm = null;
  /** @type {string | null} */
  let firmProblem = null;
  if (want.some(([, , k]) => k.includes("firm"))) {
    const fp = env.MS_FIRM_PATTERNS;
    if (!fp) firmProblem = "MS_FIRM_PATTERNS is not set";
    else {
      try {
        firm = JSON.parse(readFileSync(fp, "utf8"));
      } catch (e) {
        firmProblem = `MS_FIRM_PATTERNS file unreadable (${Reflect.get(Object(e), "code") || Reflect.get(Object(e), "name")})`;
      }
    }
  }
  const firmRes = (/** @type {string} */ cls) => {
    const v = firm && firm[FIRM_KEYS[cls]];
    return v ? v.patterns.map(p => new RegExp(p, v.caseSensitive ? "g" : "gi")) : [];
  };
  const pubRes = (/** @type {string} */ cls) => {
    const v = pub[cls];
    if (!v) return [];
    const cs = new Set(v.caseSensitiveIndexes || []);
    return v.patterns.map((p, i) => new RegExp(p, v.caseSensitive || cs.has(i) ? "g" : "gi"));
  };
  const allowedIn = (/** @type {string} */ f, /** @type {string} */ cls) =>
    allowFiles.some(e => e.file === f && e.classes.includes(cls));
  const CRM = crmNames();

  const counts = new Map(want.map(([c]) => [c, 0]));
  /** @type {Map<string, Set<string>>} */
  const hitFiles = new Map(want.map(([c]) => [c, new Set()]));
  const add = (/** @type {string} */ cls, /** @type {string} */ f, n = 1) => {
    counts.set(cls, (counts.get(cls) ?? 0) + n);
    hitFiles.get(cls)?.add(f);
  };

  // classes counted by file
  /** @type {Map<string, boolean>} */
  const vendorTops = new Map();
  for (const f of files) {
    const b = basename(f);
    if (
      counts.has("pictures not on the allow-list") &&
      PICTURE.test(f) &&
      !allowPics.some(r => r.test(f)) &&
      !allowedIn(f, "pictures not on the allow-list") &&
      f !== settingsLogo
    )
      add("pictures not on the allow-list", f);
    if (counts.has("build records") && BUILD_RECORD.some(r => r.test(f)) && !allowedIn(f, "build records"))
      add("build records", f);
    if (
      counts.has("test data not stating invented data") &&
      TESTDATA_NAME.test(b) &&
      !allowedIn(f, "test data not stating invented data")
    ) {
      let head = "";
      try {
        head = readFileSync(join(root, f), "utf8").split("\n").slice(0, 15).join("\n");
      } catch {
        head = "";
      }
      if (!/invented/i.test(head)) add("test data not stating invented data", f);
    }
    const vm = /^(.*?(?:^|\/)_vendor\/)(.+)$/.exec(f);
    if (vm) {
      const top = vm[1] + vm[2].split("/")[0];
      if (!vendorTops.has(top)) vendorTops.set(top, false);
      if (vm[2].includes("/") && LICENCE.test(vm[2].split("/").slice(1).join("/"))) vendorTops.set(top, true);
    }
  }
  if (counts.has("vendored files without a licence file")) {
    for (const [top, hasLicence] of vendorTops) {
      if (LICENCE.test(basename(top))) continue; // a licence file at the top of _vendor is not vendored code
      const stem = basename(top).split(".")[0].toLowerCase();
      const sidecar = files.some(
        g => g !== top && dirname(g) === dirname(top) && LICENCE.test(g) && basename(g).toLowerCase().startsWith(stem)
      );
      if (!hasLicence && !sidecar && !allowedIn(top, "vendored files without a licence file"))
        add("vendored files without a licence file", top);
    }
  }

  // classes counted by line
  const contentClasses = want
    .filter(([, , k]) => k.some(x => x === "public" || x === "firm" || x === "crm"))
    .map(([c]) => c);
  /** @type {Map<string, { r: RegExp, kind: string, folder?: string }[]>} */
  const regexes = new Map();
  for (const c of contentClasses) {
    const kinds = CLASSES.find(([n]) => n === c)?.[2] ?? [];
    /** @type {{ r: RegExp, kind: string, folder?: string }[]} */
    const list = [];
    if (kinds.includes("public")) for (const r of pubRes(c)) list.push({ r, kind: "public" });
    if (kinds.includes("firm")) for (const r of firmRes(c)) list.push({ r, kind: "firm" });
    if (kinds.includes("crm"))
      for (const w of CRM)
        list.push({
          r: new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"),
          kind: "crm",
          folder: `connectors/crm/${w}/`
        });
    regexes.set(c, list);
  }
  const emailCfg = pub["e-mail addresses (non-reserved domains)"] || {};
  const reservedDomain = (/** @type {string} */ d) =>
    (emailCfg.reservedDomains || []).includes(d) ||
    (emailCfg.reservedSuffixes || []).some((/** @type {string} */ s) => d.endsWith(s));
  const phoneCfg = pub["phone numbers (outside reserved ranges)"] || {};
  const phoneOk = (/** @type {string} */ p) =>
    (phoneCfg.reservedPatterns || []).some((/** @type {string} */ r) => new RegExp(r).test(p.trim()));

  for (const f of files) {
    let text;
    try {
      const buf = readFileSync(join(root, f));
      if (buf.subarray(0, 8000).includes(0)) continue; // a binary file: only the file classes apply
      text = buf.toString("utf8");
    } catch {
      continue;
    }
    const lines = text.split("\n");
    for (const c of contentClasses) {
      if (allowedIn(f, c)) continue;
      const crmHome = (/** @type {string | undefined} */ folder) =>
        folder && f.startsWith(folder); /* a CRM connector's own folder may name it */
      let n = 0;
      for (const line of lines) {
        let hit = false;
        for (const { r, kind, folder } of regexes.get(c) ?? []) {
          if (crmHome(folder)) continue;
          r.lastIndex = 0;
          let m;
          while ((m = r.exec(line))) {
            if (m[0] === "") {
              r.lastIndex++;
              continue;
            }
            if (kind === "public" && c.startsWith("e-mail") && reservedDomain(m[0].split("@")[1].toLowerCase()))
              continue;
            if (kind === "public" && c.startsWith("phone") && phoneOk(m[0])) continue;
            if (
              kind === "public" &&
              c.startsWith("ids") &&
              allowIds.has(m[0].replace(/^[^A-Za-z0-9]|[^A-Za-z0-9]$/g, ""))
            )
              continue;
            if (
              kind === "public" &&
              c.startsWith("outside company") &&
              inventedNames.has(m[0].replace(/[^A-Za-z0-9&]+$/, ""))
            )
              continue;
            hit = true;
            break;
          }
          if (hit) break;
        }
        if (hit) n++;
      }
      if (n) add(c, f, n);
    }
  }

  /** @type {number | null} */
  let mappedRead = null;
  /** @type {number | null} */
  let mappedTotal = null;
  /** @type {string[]} */
  const notChecked = [];
  if (counts.has("CRM product word outside connectors/crm/<crm>") && !CRM.length)
    notChecked.push("not checked: the CRM product word (no CRM connector folder)");
  if (repoMode && !cutMapped) notChecked.push(NO_CUT);
  else if (repoMode && cutMapped) {
    const set = new Set(files);
    const mapped = cutMapped.effectiveMapped(REPO);
    mappedTotal = mapped.length;
    mappedRead = mapped.filter((/** @type {string} */ m) => set.has(m)).length;
  }
  return {
    repoMode,
    root,
    want,
    counts,
    hitFiles,
    firmProblem,
    files: files.length,
    mappedRead,
    mappedTotal,
    notChecked
  };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const r = scan({ classes: args.classes, tree: args.tree });
  const w = Math.max(...r.want.map(([c]) => c.length));
  console.log(
    `scan-markers: tree ${r.repoMode ? "(this repository: staged and tracked files)" : r.root}; classes ${args.classes}`
  );
  let bad = false;
  for (const [c, zero, kinds] of r.want) {
    /** @type {number | string | undefined} */
    let v = r.counts.get(c);
    let note = "";
    if (kinds.includes("firm") && r.firmProblem) {
      note = ` (firm patterns not read: ${r.firmProblem})`;
      bad = true;
      if (kinds.length === 1) v = "n/a";
    }
    if (typeof v === "number" && v > 0) bad = true;
    console.log(`${c.padEnd(w)}  ${String(v).padStart(5)}  zero at ${zero}${note}`);
    if (args.list) for (const f of [...(r.hitFiles.get(c) ?? [])].sort()) console.log(`    ${f}`);
  }
  /** @type {string[]} */
  const last = [`files read ${r.files}`];
  if (r.mappedTotal !== null) {
    last.push(`mapped files read ${r.mappedRead} of ${r.mappedTotal}`);
    if ((r.mappedRead ?? 0) < r.mappedTotal) bad = true;
  }
  console.log([...last, ...r.notChecked].join("; "));
  process.exitCode = bad ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (e) {
    console.error(`scan-markers: ${e instanceof Error ? e.message : String(e)}`);
    process.exitCode = 2;
  }
}
