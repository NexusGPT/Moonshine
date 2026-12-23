#!/usr/bin/env node
/* node scripts/check-policies.ts [--rule <id>] [--root <folder>]
   Runs the check of each rule of docs/CONTRACT.md (the headings "## Rule: <id>"), in that order, then the rule "words"
   (functionality-words-from-settings: no role or stage word written as a literal in public/app outside
   public/app/ui/words.ts, the kept page file lists.ts and the named list WORDS_KEPT), on this repository or on the copy
   --root names; prints one line per rule, "PASS <id>" or "FAIL <id>: <why>", and exits 1 when one fails.
   --rule <id> runs one rule; it may also name the rule "core-nexus" (no Nexus code in the core: an expected red until
   the core lanes move their calls to server/ai/step.ts runStep), which the default run leaves out. */

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM, VirtualConsole } from "jsdom";
import { moduleAsScript } from "./lib/module-as-script.ts";

const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (n: string) => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1] : undefined;
};
const ROOT = path.resolve(opt("--root") || HERE);
const ONLY = opt("--rule");
const rel = (p: string) => path.relative(ROOT, p).split(path.sep).join("/");
const read = (p: string) => readFileSync(path.join(ROOT, p), "utf8");

function walk(dir: string, keep: (file: string) => boolean, out: string[] = []): string[] {
  const abs = path.join(ROOT, dir);
  if (!existsSync(abs)) return out;
  for (const n of readdirSync(abs)) {
    if (n === "node_modules" || n.startsWith(".")) continue;
    const p = path.join(abs, n);
    if (statSync(p).isDirectory()) walk(path.join(dir, n), keep, out);
    else if (keep(rel(p))) out.push(rel(p));
  }
  return out;
}

/* A jsdom render of the kit (the first scripts of index.html and app.ts) from ROOT's public/app. */
function renderKit({
  alt = "06",
  app = null,
  home = null
}: {
  alt?: string;
  app?: {
    brand: { name: string; logo: string | null; colour: string };
    words: { roles: { recruiter: string; lead: string }; stages: string[] };
  } | null;
  home?: { campaigns: { need: string; state: string; found: number }[] } | null;
} = {}) {
  const errors: string[] = [];
  const vc = new VirtualConsole();
  vc.on("jsdomError", (e: Error) => errors.push(String(e.message || e).split("\n")[0]));
  const dom = new JSDOM(
    `<!doctype html><html><head><title>x</title></head><body data-alt="${alt}" data-view="o01-home"><div id="app"></div></body></html>`,
    {
      url: "http://127.0.0.1/app/ui/index.html",
      runScripts: "outside-only",
      virtualConsole: vc,
      pretendToBeVisual: true
    }
  );
  const w = dom.window;
  if (app) w.APPBOOT = { app };
  w.lucide = { createIcons() {} };
  for (const f of [
    "public/app/_data/data.ts",
    "public/app/ui/words.ts",
    "public/app/_kit/alts.ts",
    "public/app/_kit/routes.ts",
    "public/app/_kit/tip.ts",
    "public/app/_kit/app.ts"
  ]) {
    if (f.endsWith("app.ts") && home) Object.assign(w.DATA.home || (w.DATA.home = {}), home);
    w.eval(moduleAsScript(read(f)));
  }
  return { w, doc: w.document, errors };
}

/* The files of public/, server/ and connectors/ that hold a text. */
const filesWith = (text: string) =>
  ["public", "server", "connectors"]
    .flatMap(d => walk(d, f => /\.(m?js|ts|json|html|md)$/.test(f)))
    .filter(f => read(f).includes(text));

/* The rule "words": the quoted role or stage words that stay as written, each with its reason. A place is a file and
   the exact part of a line; a quoted word elsewhere in that file, or on that line outside the part, still counts. */
export type Kept = { file: string; part: string; why: string };
const WORDS_KEPT: Kept[] = [
  {
    file: "public/app/ui/crm-write.ts",
    part: 'the state "Sourced"',
    why: "a comment naming the state value Moonshine sends to the CRM; no one reads it on a screen"
  },
  {
    file: "public/app/ui/crm-write.ts",
    part: 'const STATES = ["Sourced", "Selected", ',
    why: "the state values sent to the CRM (POST /api/v3/crm/write fields.state, server/app/routes/v3/crm-write.ts); a person reads them through APPWORDS.stageOf"
  },
  {
    file: "public/app/ui/crm-write.ts",
    part: 'fld("state", "State", "flag", "Sourced", { pick: STATES }) /* Moonshine\'s choice: a new candidate starts at "Sourced" */,',
    why: "the first state value sent to the CRM for a new candidate, and the comment naming it; drawn through APPWORDS.stageOf"
  },
  /* column heads over the people of a team (the lead among them): not quoted on their own, so the count above does not see
     them; named here so the kept places are listed in one place */
  {
    file: "public/app/ui/screen-team.ts",
    part: '<div class="o01tm-tr o01tm-th"><span>Member</span>',
    why: "a member of the team: the plain word, not a role"
  },
  {
    file: "public/app/ui/screen-dash.ts",
    part: '<div class="o01ds-mr th"><span>Member</span>',
    why: "a member of the team: the plain word, not a role"
  }
];
const NOTES: { [rule: string]: string } = {};

/* The rule "service-names": no proper name of an outside company or product written as a word a person reads in
   public/app (words.ts included: its window.APPSERVICE draws the connectors' labels and falls back to neutral words; outside the kept page file
   lists.ts and _vendor). The forbidden names come from two sources, so the list does not go stale:
     1. the connectors: each folder name under connectors/<kind>/ (and the parts of a name joined by "-"), less the
        plain words of SERVICE_PLAIN, and each label a connector's index.mjs declares (label: "...");
     2. SERVICE_WRITTEN: the names that have no connector (a mail service, its maker, a data provider, the seats).
   The CRM product's name is one of the connector folders: read at run time, never written here.
   A name counts outside a comment where it is written as a proper name (a capital letter, not all upper case), or
   in upper case when it is an acronym of SERVICE_WRITTEN, or in lower case inside a sentence (a space before it and a
   space or a sign after it); an all-lower-case name joined to code (a key, a field, an icon, an address) is not a word
   a person reads. SERVICE_KEPT: the places that stay, a file and the exact part of a line, each with its reason. */
/* "PDL" (People Data Labs) is left out: in these files it is only a code name (PDL.push, applyPDL, PDL_MS) */
const SERVICE_WRITTEN = [
  "LinkedIn",
  "Outlook",
  "Microsoft",
  "Sales Navigator",
  "People Data Labs",
  "Recruiter seat",
  "Recruiter filters",
  "Recruiter fields",
  "Nexus",
  "Unipile"
];
const SERVICE_PLAIN = new Set([
  "sample",
  "address",
  "timer",
  "local",
  "canned",
  "fixture",
  "fixtures",
  "similar",
  "client",
  "ai",
  "autocomplete",
  "lib",
  "_lib",
  "builtin",
  "site",
  "dry",
  "run",
  "tests",
  "people",
  "search",
  "lookup",
  "caller",
  "direct",
  "off"
]);
function serviceNames() {
  const names = new Set(SERVICE_WRITTEN);
  const base = path.join(HERE, "connectors");
  if (existsSync(base))
    for (const kind of readdirSync(base)) {
      const kd = path.join(base, kind);
      if (!statSync(kd).isDirectory() || kind.startsWith("_")) continue;
      for (const n of readdirSync(kd)) {
        if (!statSync(path.join(kd, n)).isDirectory()) continue;
        for (const part of [n, ...n.split("-")]) if (part.length > 2 && !SERVICE_PLAIN.has(part)) names.add(part);
        for (const idx of ["index.ts", "index.mjs"].map(f => path.join(kd, n, f)).filter(f => existsSync(f)))
          for (const m of readFileSync(idx, "utf8").matchAll(/\blabel:\s*"([^"]{3,})"/g)) names.add(m[1]);
      }
    }
  return [...names];
}
const SERVICE_ACRONYMS = new Set(["PDL"]);
const SRC_KEY =
  "the source key of a search (stored in the search, compared in code); a person reads it through APPSERVICE.search";
const ACC_KEY =
  "the key of a connected account (matched with the connections' accounts and icons); a person reads the channel's label (APPSERVICE.network or .email)";
const SEAT =
  "the paid seat of the people search and its InMail channel: the boot answer has no label for them; kept for the connector assignment";
const SERVICE_KEPT: Kept[] = [
  { file: "public/app/ui/screen.ts", part: 'src: new Set(["LinkedIn", "CRM"])', why: SRC_KEY },
  { file: "public/app/ui/screen.ts", part: 'M.src.has("LinkedIn")', why: SRC_KEY },
  {
    file: "public/app/ui/screen.ts",
    part: "by: { [key: string]: number } = { LinkedIn: tot - bo, CRM: bo }",
    why: SRC_KEY
  },
  { file: "public/app/ui/screen.ts", part: '[["LinkedIn", "linkedin"], ["CRM", "database"]]', why: SRC_KEY },
  { file: "public/app/ui/screen.ts", part: 'x === "LinkedIn" || x === "CRM"', why: SRC_KEY },
  { file: "public/app/ui/screen.ts", part: 's === "LinkedIn" ? APPSERVICE.search', why: SRC_KEY },
  { file: "public/app/ui/data.ts", part: 'src: "LinkedIn", ic: "linkedin"', why: SRC_KEY },
  { file: "public/app/ui/screen-dash.ts", part: '[["LinkedIn", "linkedin", li, "#0078d7"]', why: SRC_KEY },
  { file: "public/app/ui/screen-newneed.ts", part: 'src: new Set(["LinkedIn", "CRM"])', why: SRC_KEY },
  { file: "public/app/ui/screen-newneed.ts", part: '[...S.src].join(" and ") || "LinkedIn"', why: SRC_KEY },
  { file: "public/app/ui/screen-newneed.ts", part: 'S.src.has("LinkedIn")', why: SRC_KEY },
  { file: "public/app/ui/screen-newneed.ts", part: 'srcC("LinkedIn", "search", li,', why: SRC_KEY },
  { file: "public/app/ui/screen-people.ts", part: 'LinkedIn: ["linkedin"', why: SRC_KEY },
  { file: "public/app/ui/screen-people.ts", part: '"Application" : "LinkedIn" : inB0(K, p)', why: SRC_KEY },
  { file: "public/app/ui/screen-people.ts", part: '=== 5 ? "Application" : "LinkedIn";', why: SRC_KEY },
  { file: "public/app/ui/screen-people.ts", part: 'v === "LinkedIn" ?', why: SRC_KEY },
  { file: "public/app/ui/screen-people.ts", part: 's === "LinkedIn" ?', why: SRC_KEY },
  { file: "public/app/ui/screen-people.ts", part: '["LinkedIn", ao.filter(', why: SRC_KEY },
  {
    file: "public/app/ui/screen-people.ts",
    part: "const COLS: { [source: string]: string } = { LinkedIn:",
    why: SRC_KEY
  },
  { file: "public/app/ui/screen-searches.ts", part: 'src: "LinkedIn", ic: "search"', why: SRC_KEY },
  { file: "public/app/ui/screen-searches.ts", part: 'src: it.src || "LinkedIn"', why: SRC_KEY },
  { file: "public/app/ui/screen-searches.ts", part: '[["LinkedIn", APPSERVICE.searchHead]', why: SRC_KEY },
  {
    file: "public/app/ui/screen-searches.ts",
    part: "https(x.companyLinkedin)",
    why: "a field name of the people search's answer (companyLinkedin), not drawn"
  },
  {
    file: "public/app/ui/crm-write.ts",
    part: 'fld("source", "Source", "link", linkOf(p) ? "LinkedIn" : "Moonshine", { pick: ["LinkedIn", "Moonshine", "Referral", "Other"] })',
    why: "the source value sent to the CRM (POST /api/v3/crm/write fields.source); a person reads it through srcLab, the people search's label"
  },
  {
    file: "public/app/ui/crm-write.ts",
    part: 'v === "LinkedIn" && APPSERVICE',
    why: "the same source value, compared before its label is drawn"
  },
  { file: "public/app/ui/screen-sequences.ts", part: 'from: "LinkedIn", max: 300', why: ACC_KEY },
  { file: "public/app/ui/screen-sequences.ts", part: 'from: "LinkedIn", max: 1900 }', why: ACC_KEY },
  { file: "public/app/ui/screen-sequences.ts", part: 'from: "Outlook", subj: true', why: ACC_KEY },
  { file: "public/app/ui/screen-sequences.ts", part: 'from: "LinkedIn Recruiter"', why: SEAT },
  {
    file: "public/app/ui/screen-sequences.ts",
    part: 'const ACC: { [label: string]: string } = { "LinkedIn": "li", "LinkedIn Recruiter": "li", "Outlook": "ol" }',
    why: ACC_KEY
  },
  {
    file: "public/app/ui/screen-sequences.ts",
    part: 'f === "Outlook" ? APPSERVICE.emailName : f === "LinkedIn"',
    why: ACC_KEY
  },
  {
    file: "public/app/ui/screen-sequences.ts",
    part: '["LinkedIn", "LinkedIn Recruiter", "Outlook"].filter',
    why: ACC_KEY
  },
  { file: "public/app/ui/screen-sequences.ts", part: '${f === "Outlook" ?', why: ACC_KEY },
  {
    file: "public/app/_kit/app.ts",
    part: 'n === "LinkedIn" ? APPSERVICE.networkHead : n === "Outlook"',
    why: ACC_KEY
  },
  {
    file: "public/app/_kit/app.ts",
    part: 'LinkedIn: "linkedin",\n        "Sales Navigator": "compass",\n        "LinkedIn Recruiter": "briefcase",\n        Outlook: "mail"',
    why: ACC_KEY
  },
  {
    file: "public/app/_data/data.ts",
    part: '{"name":"LinkedIn","state":"connected","detail":"with Sales Navigator, last sync 4 min ago"}',
    why: `${ACC_KEY}; its detail names the paid seat: ${SEAT}`
  },
  { file: "public/app/_data/data.ts", part: '{"name":"LinkedIn Recruiter",', why: SEAT },
  { file: "public/app/_data/data.ts", part: '{"name":"Outlook",', why: ACC_KEY }
];
/* A screen this job stops on: it needs labels the boot answer does not have. */
const SERVICE_STOPPED = [
  {
    file: "public/app/ui/screen-welcome.js",
    why: "outside the files handed to this job: the first sign-in screen names the Nexus sign-in"
  },
  {
    file: "public/app/ui/screen-connections.ts",
    why: "the Connections screen names the paid seat (LinkedIn Recruiter, Sales Navigator), its InMail credits and the mail service's maker; the boot answer has no label for them; the screen is rebuilt by another assignment"
  }
];
/* The places of a kept list in one file's text, each part matched with any spaces or line breaks between its
   characters: the formatter may break a kept part over lines or change the spaces in it. Answers the text with each
   kept place blanked (its line breaks stay, so line numbers hold) and [index in the list, line, the place's text]. */
function blankKept(text: string, list: Kept[], file: string) {
  const found: [number, number, string][] = [];
  list.forEach((k, j) => {
    if (k.file !== file) return;
    const chars = [...k.part.replace(/\s+/g, "")].map(c => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const before = text;
    text = before.replace(new RegExp(chars.join("\\s*"), "g"), (m, at) => {
      found.push([j, before.slice(0, at).split("\n").length, m]);
      return m.replace(/[^\n]/g, " ");
    });
  });
  return { text, found };
}

async function serviceHits(root: string) {
  const names = serviceNames();
  const low = names.map(n => n.toLowerCase());
  const acr = names.map(n => SERVICE_ACRONYMS.has(n));
  const out: [string, number][] = [];
  const kept: string[] = [];
  const used: Set<number> = new Set();
  const stopped: string[] = [];
  for (const f of walk(
    "public/app",
    f => f.endsWith(".ts") && !f.endsWith(".test.ts") && !f.includes("/_vendor/") && !f.endsWith("/lists.ts")
  )) {
    if (SERVICE_STOPPED.some(s => s.file === f)) {
      stopped.push(f);
      continue;
    }
    const blanked = blankKept(readFileSync(path.join(root, f), "utf8"), SERVICE_KEPT, f);
    const text = blanked.text;
    for (const [j, line] of blanked.found) {
      used.add(j);
      kept.push(`${f}:${line}`);
    }
    const mask = new Uint8Array(text.length);
    for (const m of text.matchAll(/\/\*[\s\S]*?\*\//g)) mask.fill(1, m.index, m.index + m[0].length);
    for (const m of text.matchAll(/(^|[\s;{}])\/\/[^\n]*/g))
      if (!mask[m.index + m[1].length]) mask.fill(1, m.index + m[1].length, m.index + m[0].length);
    const lines = text.split("\n");
    let off = 0;
    lines.forEach((rest, i) => {
      const lo = rest.toLowerCase();
      for (let j = 0; j < low.length; j++) {
        let at = lo.indexOf(low[j]);
        while (at >= 0) {
          const w = rest.slice(at, at + low[j].length),
            before = rest[at - 1] || "",
            after = rest[at + w.length] || "";
          const wordEdge = !/[A-Za-z0-9]/.test(before) && !/[A-Za-z0-9]/.test(after);
          const proper = w !== w.toLowerCase() && (w !== w.toUpperCase() || acr[j]);
          const inSentence =
            w === w.toLowerCase() &&
            /[ `>]/.test(before) &&
            /^(?!\?:)([ ,;!?)<$…]|\.(\s|$|<)|$)/.test(rest.slice(at + w.length, at + w.length + 2));
          if (!mask[off + at] && wordEdge && (proper || inSentence)) out.push([f, i + 1]);
          at = lo.indexOf(low[j], at + low[j].length);
        }
      }
      off += rest.length + 1;
    });
  }
  const stale = SERVICE_KEPT.filter((k, j) => !used.has(j) && existsSync(path.join(root, k.file))).map(
    k => `${k.file} no longer holds ${JSON.stringify(k.part)}`
  );
  return { out, kept, stopped, stale };
}
/* The texts of lists.ts a screen draws (screen.ts prep): "gap" of a list (the tip of a field searched live, and of the
   location foot), "examples" (the field's suggestions) and "d" of a value (the line under a spotlight). lists.ts ships
   unchanged from its seed, so a text that names a service is
   drawn through screen.ts instead: GSAY for a "gap" (the list's id as the key), DSAY for a "d" (the value as the key).
   The source records ("source", "page", "saved", "quote") and "note" are not drawn. "Recruiter" counts here: in these
   texts it is the product, never the role. */
function listsDrawnHits(root: string) {
  const file = path.join(root, "public/app/ui/lists.ts");
  if (!existsSync(file)) return [];
  const ctx: {
    window: {
      O01LISTS?: { [id: string]: { gap?: string; examples?: string[]; values?: { v: string; d?: string }[] } };
    };
  } = { window: {} };
  vm.runInNewContext(readFileSync(file, "utf8"), ctx);
  const names = [...serviceNames(), "Recruiter"];
  const screen = readFileSync(path.join(root, "public/app/ui/screen.ts"), "utf8");
  const said: Set<string> = new Set();
  const saidGap: Set<string> = new Set();
  const dsay = /const DSAY\b.*? = \{([\s\S]*?)\};/.exec(screen),
    gsay = /const GSAY\b.*? = \{([\s\S]*?)\};/.exec(screen);
  if (dsay) for (const m of dsay[1].matchAll(/"([^"]+)": \(\) =>/g)) said.add(m[1]);
  if (gsay) for (const m of gsay[1].matchAll(/(?:^|,)\s*(\w+): (?:GLIVE|\(\) =>)/g)) saidGap.add(m[1]);
  const names_in = (s: unknown) =>
    names.filter(n =>
      new RegExp(`(^|[^A-Za-z0-9])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^A-Za-z0-9])`).test(String(s))
    );
  const out: string[] = [];
  for (const [id, L] of Object.entries(ctx.window.O01LISTS || {})) {
    if (names_in(L.gap).length && !saidGap.has(id)) out.push(`${id}.gap (${names_in(L.gap).join(", ")})`);
    (L.examples || []).forEach((x, i) => {
      if (names_in(x).length) out.push(`${id}.examples[${i}]`);
    });
    (L.values || []).forEach(x => {
      if (x && names_in(x.d).length && !said.has(x.v)) out.push(`${id} "${x.v}".d (${names_in(x.d).join(", ")})`);
    });
  }
  return out;
}

const CHECKS: { [rule: string]: () => string | Promise<string> } = {
  encoding() {
    const NAME = "<script>x</script>";
    const base = renderKit().w.DATA.home || {};
    const { doc } = renderKit({
      alt: "01",
      home: { campaigns: [{ ...(base.campaigns || [])[0], need: NAME, state: "running", found: 1 }] }
    });
    const shown = [...doc.querySelectorAll(".nneed .t")].map(n => n.textContent);
    if (!shown.includes(NAME))
      return `the open need named ${NAME} is not shown as text in the side menu (shown: ${JSON.stringify(shown)})`;
    if (doc.querySelectorAll("#app script").length) return `a script element was made from the need's name`;
    return "";
  },
  "shared-numbers"() {
    const NUMS = ["open needs", "people to review", "replies waiting"];
    const contract = read("docs/CONTRACT.md");
    const bad = NUMS.filter(n => contract.split("\n").filter(l => l.startsWith(`- ${n}:`)).length !== 1).map(
      n => `docs/CONTRACT.md defines "${n}" ${contract.split("\n").filter(l => l.startsWith(`- ${n}:`)).length} times`
    );
    for (const f of walk("docs", f => f.endsWith(".md") && f !== "docs/CONTRACT.md")) {
      read(f)
        .split("\n")
        .forEach((l, i) => {
          for (const n of NUMS) if (l.startsWith(`- ${n}:`)) bad.push(`${f}:${i + 1} defines "${n}" again`);
        });
    }
    return bad.join("; ");
  },
  async "word-crm"() {
    /* the scan of scripts/scan-markers.ts, with --list: the files that hit the class, outside the documents the scan
       itself leaves out of a repository (its PRIVATE_DOCS and scan/fixtures/, its own planted markers) */
    const r = spawnSync(
      process.execPath,
      [path.join(HERE, "scripts/scan-markers.ts"), "--classes", "all", "--list", ROOT],
      {
        cwd: HERE,
        encoding: "utf8",
        env: { ...process.env, MS_FIRM_PATTERNS: path.join(HERE, "scan/fixtures/test-firm-patterns.json") }
      }
    );
    const lines = (r.stdout || "").split("\n");
    const at = lines.findIndex(l => l.startsWith("CRM product word outside"));
    if (at < 0)
      return `the scan printed no CRM row (exit ${r.status}): ${(r.stdout + r.stderr).trim().split("\n").slice(-2).join(" | ")}`;
    const files: string[] = [];
    for (let i = at + 1; i < lines.length && /^\s{2,}\S/.test(lines[i]); i++) files.push(lines[i].trim());
    const { PRIVATE_DOCS } = await import(pathToFileURL(path.join(HERE, "scripts/scan-markers.ts")).href);
    const out = files.filter(
      f =>
        !f.startsWith("scan/fixtures/") &&
        !PRIVATE_DOCS.some((p: string) => (p.endsWith("/") ? f.startsWith(p) : f === p))
    );
    return out.length ? `the CRM product word is outside its connector folder in ${out.join(", ")}` : "";
  },
  "sample-line"() {
    const m = /const SAMPLE_LINE = "([^"]+)"/.exec(read("public/app/ui/ai-badge.ts"));
    if (!m) return "public/app/ui/ai-badge.ts has no SAMPLE_LINE";
    const files = filesWith(m[1]);
    return files.length === 1 ? "" : `the sample-answer line is in ${files.length} files: ${files.join(", ")}`;
  },
  "dry-run"() {
    const m = /export const DRY_RUN_TEXT =\s*"([^"]+)"/.exec(read("server/connectors/contracts/messaging.ts"));
    if (!m) return "server/connectors/contracts/messaging.ts has no DRY_RUN_TEXT";
    const files = filesWith(m[1]);
    return files.length === 1 ? "" : `the dry-run text is in ${files.length} files: ${files.join(", ")}`;
  },
  "error-words"() {
    const LIST = new Set([
      "invalid",
      "unauthenticated",
      "forbidden",
      "not-found",
      "conflict",
      "refused",
      "unavailable",
      "internal",
      "upgrade-required"
    ]);
    const bad: string[] = [];
    for (const f of walk(
      "server/app/routes",
      f => /\.(ts|mjs)$/.test(f) && !f.endsWith(".test.ts") && !f.includes("/tests/")
    )) {
      read(f)
        .split("\n")
        .forEach((l, i) => {
          for (const m of l.matchAll(/ctx\.fail\("([a-z-]+)"|code: "([a-z-]+)"/g)) {
            const c = m[1] || m[2];
            if (!LIST.has(c)) bad.push(`${f}:${i + 1} ${c}`);
          }
        });
    }
    return bad.length ? `error codes outside the contract's list: ${bad.join(", ")}` : "";
  },
  ids() {
    const bad: string[] = [];
    for (const f of walk(
      "public/app",
      f => f.endsWith(".ts") && !f.endsWith(".test.ts") && !f.includes("/_vendor/") && !f.endsWith("/lists.ts")
    )) {
      read(f)
        .split("\n")
        .forEach((l, i) => {
          for (const m of l.matchAll(/\bdata-([A-Za-z0-9_]+[A-Za-z0-9_-]*)(?=[=\s>"'\]`])/g))
            if (!/^[a-z][a-z0-9-]*$/.test(m[1])) bad.push(`${f}:${i + 1} data-${m[1]}`);
        });
    }
    const table: Map<string, string[]> = new Map();
    for (const l of read("docs/CONTRACT.md").split("\n")) {
      const m = /^\| (tests-[a-z-]+) \| ([J0-9, ]+) \|$/.exec(l);
      if (m)
        table.set(
          m[1],
          m[2].split(",").map(s => s.trim())
        );
    }
    /* The build plan (docs/lane-dag.json) is not part of a public copy: there the ranges of docs/CONTRACT.md stand alone. */
    let dag: { lanes: { id: string; owns?: string[] }[] } | null = null;
    try {
      dag = JSON.parse(read("docs/lane-dag.json"));
    } catch (e) {
      if (!(e instanceof Error && "code" in e && e.code === "ENOENT")) throw e;
    }
    const seen = new Map();
    const ranges: { id: string; lane: { id: string; owns?: string[] } | null }[] = dag
      ? dag.lanes.filter(l => l.id.startsWith("tests-")).map(lane => ({ id: lane.id, lane }))
      : [...table.keys()].map(id => ({ id, lane: null }));
    for (const { id, lane } of ranges) {
      const mine = table.get(id) || [];
      if (lane) {
        const own = (lane.owns || [])
          .map(o => /^journeys\/specs\/(J\d+)\.spec\.ts$/.exec(o))
          .filter(m => m !== null)
          .map(m => m[1]);
        if (own.join(",") !== mine.join(","))
          bad.push(`${id}: docs/CONTRACT.md says ${mine.join(",") || "nothing"}, docs/lane-dag.json ${own.join(",")}`);
      }
      for (const j of mine) {
        if (seen.has(j)) bad.push(`${j} is in ${seen.get(j)} and ${id}`);
        seen.set(j, id);
      }
    }
    for (const f of walk("journeys/specs", f => /\/J\d+\.spec\.ts$/.test(f))) {
      const j = /(J\d+)\.spec/.exec(f)?.[1] ?? "";
      if (!seen.has(j)) bad.push(`${f} is in no journey range`);
    }
    return bad.slice(0, 12).join("; ") + (bad.length > 12 ? ` (and ${bad.length - 12} more)` : "");
  },
  async signatures() {
    const bad: string[] = [];
    const timer = (
      await import(pathToFileURL(path.join(ROOT, "server/connectors/fixtures/scheduled-jobs/index.mjs")).href)
    ).default;
    const ran: string[] = [];
    const started = await timer.start({
      jobs: [{ name: "policy-check", everyMinutes: 60 }],
      run: async (name: string) => {
        ran.push(name);
        return { ok: true };
      }
    });
    const r = await timer.tick("policy-check");
    await timer.stop();
    if (
      JSON.stringify(started) !== JSON.stringify({ running: ["policy-check"] }) ||
      JSON.stringify(ran) !== JSON.stringify(["policy-check"]) ||
      r?.ok !== true
    )
      bad.push(
        `the job function did not run as run(name) -> { ok } (started ${JSON.stringify(started)}, ran ${JSON.stringify(ran)}, answer ${JSON.stringify(r)})`
      );
    const cr = path.join(ROOT, "server/app/rules/contact-rules.ts");
    if (!existsSync(cr))
      bad.push("server/app/rules/contact-rules.ts is missing: the contact-rules reader has no first version");
    else {
      const m = await import(pathToFileURL(cr).href);
      if (typeof m.contactRules !== "function" || m.contactRules.length !== 1)
        bad.push("contactRules is not a function of one argument ({ db, settings })");
    }
    const { keyFor } = await import(pathToFileURL(path.join(ROOT, "server/connectors/keys.ts")).href);
    const a = keyFor({ typed: "typed-key", env: "env-key" }),
      b = keyFor({ env: "env-key" });
    if (a.source !== "connections" || a.key !== "typed-key" || b.source !== "environment")
      bad.push(`keyFor does not put the typed key first (${JSON.stringify(a)}, ${JSON.stringify(b)})`);
    return bad.join("; ");
  },
  brand() {
    const app = {
      brand: { name: "Test Agency", logo: null, colour: "#336699" },
      words: {
        roles: { recruiter: "Invented recruiter word", lead: "Invented lead word" },
        stages: ["A", "B", "C", "D", "E", "F"]
      }
    };
    const bad: string[] = [];
    for (const [alt, where] of [
      ["06", ".side"],
      ["07", ".tnav"]
    ]) {
      const { doc, errors } = renderKit({ alt, app });
      if (errors.length) bad.push(`layout ${alt}: ${errors[0]}`);
      const names = [...doc.querySelectorAll(`${where} [data-brand-name]`)].map(n => n.textContent);
      if (names.join() !== "Test Agency")
        bad.push(
          `layout ${alt}: the product name in ${where} is ${JSON.stringify(names)}, not the boot answer's "Test Agency"`
        );
    }
    return bad.join("; ");
  },
  /* --rule core-nexus: no Nexus code in the core. Every line of server/, src/ and public/ that names the Nexus client
     (connectors/_lib/nexus-client) is a place a core lane moves to server/ai/step.ts runStep. Red until they have. */
  "core-nexus"() {
    const hits: string[] = [];
    for (const d of ["server", "src", "public"]) {
      for (const f of walk(d, f => /\.(m?js|ts|html|json)$/.test(f)))
        read(f)
          .split("\n")
          .forEach((l, i) => {
            if (l.includes("nexus-client")) hits.push(`${f}:${i + 1}`);
          });
    }
    return hits.length ? `${hits.length} places in the core name the Nexus client: ${hits.join(", ")}` : "";
  },
  async "service-names"() {
    const { out: hits, kept, stopped, stale } = await serviceHits(ROOT);
    NOTES["service-names"] =
      `${kept.length} kept places on lines of the named list (${SERVICE_KEPT.length} entries); screens stopped: ${stopped.join(", ") || "none"}`;
    if (stale.length) return `the named list names places that are gone: ${stale.join("; ")}`;
    const drawn = listsDrawnHits(ROOT);
    if (drawn.length)
      return `${drawn.length} texts of lists.ts a screen draws name an outside service: ${drawn.join(", ")}`;
    if (!hits.length) return "";
    const byFile = new Map();
    for (const [f] of hits) byFile.set(f, (byFile.get(f) || 0) + 1);
    return `${hits.length} outside-service names written as a word a person reads: ${[...byFile].map(([f, n]) => `${f} ${n}`).join(", ")} (lines: ${hits
      .slice(0, 80)
      .map(([f, l]) => `${f.split("/").pop()}:${l}`)
      .join(" ")})`;
  },
  words() {
    /* the role words (two roles, recruiter and lead; "Member" and "Senior member" are the old names of the first) and the
       funnel's six stage names. The review marks of a search result ("To review", "Kept", "Skipped") and the seniority
       level "Director" of the people search are not role or stage names. */
    const ROLE = /["'`](Team lead|Senior member|Member|Recruiter)["'`]/g;
    const STAGE = /["'`](Sourced|Selected|Contacted|Replied|Interviewed|Submitted)["'`]/g;
    const count = (s: string) => [...s.matchAll(ROLE)].length + [...s.matchAll(STAGE)].length;
    const hits: [string, number, number][] = [];
    const kept: string[] = [];
    const used: Set<number> = new Set();
    for (const f of walk(
      "public/app",
      f =>
        f.endsWith(".ts") &&
        !f.endsWith(".test.ts") &&
        !f.includes("/_vendor/") &&
        !f.endsWith("/lists.ts") &&
        !f.endsWith("/ui/words.ts")
    )) {
      const { text, found } = blankKept(read(f), WORDS_KEPT, f);
      for (const [j, line, part] of found) {
        kept.push(`${f}:${line} ${count(part)}`);
        used.add(j);
      }
      text.split("\n").forEach((rest, i) => {
        const n = count(rest);
        if (n) hits.push([f, i + 1, n]);
      });
    }
    const stale = WORDS_KEPT.filter((k, j) => !used.has(j) && existsSync(path.join(ROOT, k.file))).map(
      k => `${k.file} no longer holds ${JSON.stringify(k.part)}`
    );
    NOTES.words = `${kept.reduce((s, k) => s + Number(k.split(" ").pop()), 0)} kept values allowed in ${kept.length} kept places${kept.length ? ": " + kept.join(", ") : ""}`;
    if (stale.length) return `the allow list names places that are gone: ${stale.join("; ")}`;
    if (!hits.length) return "";
    const byFile = new Map();
    for (const [f, , n] of hits) byFile.set(f, (byFile.get(f) || 0) + n);
    return `${hits.reduce((s, h) => s + h[2], 0)} role or stage literals left: ${[...byFile].map(([f, n]) => `${f} ${n}`).join(", ")}`;
  }
};

/* --test words: the rule "words" can fail. Two scratch copies (docs/CONTRACT.md and one planted file each, in a folder
   of the system's temporary place, removed after): one holds one quoted role word and one quoted stage word, and the
   rule must print FAIL with that file; the other holds only the review marks of a search result and the seniority
   level "Director", and the rule must print PASS (they are not role or stage names). */
if (opt("--test") === "words") {
  const { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, rmSync } = await import("node:fs");
  const os = await import("node:os");
  const plant = (body: string, name = "planted.ts") => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "words-rule-"));
    mkdirSync(path.join(dir, "docs"), { recursive: true });
    mkdirSync(path.join(dir, "public/app/ui"), { recursive: true });
    copyFileSync(path.join(ROOT, "docs/CONTRACT.md"), path.join(dir, "docs/CONTRACT.md"));
    writeFileSync(path.join(dir, "public/app/ui", name), body);
    return dir;
  };
  const runOn = (dir: string) => {
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), "--rule", "words", "--root", dir], {
      encoding: "utf8"
    });
    return { out: (r.stdout + r.stderr).trim(), status: r.status };
  };
  const bad = [];
  const one = plant('const who = "Recruiter";\nconst step = "Sourced";\n');
  const a = runOn(one);
  if (!(a.status === 1 && a.out.startsWith("FAIL words:") && a.out.includes("public/app/ui/planted.ts 2")))
    bad.push(`a quoted role word and a quoted stage word were not caught: ${JSON.stringify(a.out)} (exit ${a.status})`);
  const two = plant('const marks = ["To review", "Kept", "Skipped"];\nconst level = "Director";\n');
  const b = runOn(two);
  if (!(b.status === 0 && b.out.startsWith("PASS words")))
    bad.push(`the review marks or "Director" were counted: ${JSON.stringify(b.out)} (exit ${b.status})`);
  /* an allowed file: its kept line passes and is counted as kept; a new quoted stage word on another line still fails */
  const keptLine = WORDS_KEPT.filter(k => k.file === "public/app/ui/crm-write.ts")
    .map(k => `  ${k.part}\n`)
    .join("");
  const three = plant(keptLine, "crm-write.ts");
  const c = runOn(three);
  if (
    !(
      c.status === 0 &&
      c.out ===
        "PASS words (5 kept values allowed in 3 kept places: public/app/ui/crm-write.ts:1 1, public/app/ui/crm-write.ts:2 2, public/app/ui/crm-write.ts:3 2)"
    )
  )
    bad.push(
      `the kept lines of the allow list did not pass as 5 kept values: ${JSON.stringify(c.out)} (exit ${c.status})`
    );
  const four = plant(keptLine + 'const extra = "Replied";\n', "crm-write.ts");
  const d = runOn(four);
  if (!(d.status === 1 && d.out.startsWith("FAIL words:") && d.out.includes("public/app/ui/crm-write.ts 1")))
    bad.push(`a new quoted stage word in an allowed file was not caught: ${JSON.stringify(d.out)} (exit ${d.status})`);
  for (const x of [one, two, three, four]) rmSync(x, { recursive: true, force: true });
  console.log(bad.length ? `FAIL test words: ${bad.join("; ")}` : "PASS test words");
  process.exit(bad.length ? 1 : 0);
}

const rules = [...read("docs/CONTRACT.md").matchAll(/^## Rule: ([a-z-]+)$/gm)].map(m => m[1]);
const run = ONLY
  ? [ONLY]
  : [
      ...rules,
      "words",
      "service-names"
    ]; /* "words" and "service-names" by default too; "core-nexus" only on request (an expected red) */
let failed = 0;
for (const id of run) {
  let why;
  if (!CHECKS[id]) why = `no check for the rule ${id}`;
  else {
    try {
      why = await CHECKS[id]();
    } catch (e) {
      why = `the check stopped: ${String(e instanceof Error ? e.message : String(e)).split("\n")[0]}`;
    }
  }
  if (why) {
    failed++;
    console.log(`FAIL ${id}: ${why}`);
  } else console.log(`PASS ${id}${NOTES[id] ? ` (${NOTES[id]})` : ""}`);
}
if (!run.length) {
  console.log("FAIL: docs/CONTRACT.md names no rule");
  process.exit(1);
}
process.exit(failed ? 1 : 0);
