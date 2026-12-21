/* The validator of a criterion formula written by an AI (route ai-write-formula.mjs). Not a route: the router skips "_".
   It accepts ONLY the shape public/app/ui/decide.js (window.AppDecide, contract version "1") runs, and names
   the FIRST fault with its path. Every field name is copied from decide.js:
     criterion  { type: "must"|"nice", parts: [], mix: "avg"|"min"|"max"|"w", gate: "all"|"any", rules: [] }
     calc part  { kind: "calc", on, measure: years|total|level|found|flag, secs: [exp|cur|about|skills|lang|edu|loc],
                  groups: [{ words: [], not }], join: "and"|"or", steps: [{ at, s }], min, share }
     read part  { kind: "read", on, key, secs, only, ask, levels: [{ s, t }], min, share }
     rule       { on: "total"|"level"|<part index>, cmp: lt|le|eq|ge|gt, n, act, v }   act: must "fail"; nice zero|floor|cap
   Then the formula is RUN by decide.js itself (loaded in a closed sandbox) on two invented profiles: a formula that
   throws or gives a score outside 0 to 10 is refused. A text that carries an instruction to the AI is refused.
   validateFormula(f, { kind }) -> { ok: true, formula, ran } | { ok: false, path, fault } */

import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { productName } from "../../../settings/load.mjs";
import { moduleAsScript } from "../../../../scripts/lib/module-as-script.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
export const DECIDE_FILES = [path.join(ROOT, "public/app/ui/decide.js"), path.join(ROOT, "dist/app/ui/decide.js")];

export const SECS = ["exp", "cur", "about", "skills", "lang", "edu", "loc"];
export const MEASURES = ["years", "total", "level", "found", "flag"];
const CMPS = ["lt", "le", "eq", "ge", "gt"];
const MIXES = ["avg", "min", "max", "w"];
const GATES = ["all", "any"];
const KEYS = {
  criterion: ["type", "parts", "mix", "gate", "rules"],
  calc: ["kind", "on", "measure", "secs", "groups", "join", "steps", "min", "share"],
  read: ["kind", "on", "key", "secs", "only", "ask", "levels", "min", "share"],
  group: ["words", "not"],
  step: ["at", "s"],
  level: ["s", "t"],
  rule: ["on", "cmp", "n", "act", "v"]
};
export const LIMITS = Object.freeze({
  parts: 6,
  groups: 6,
  words: 12,
  wordChars: 60,
  askChars: 400,
  levelTextChars: 200,
  steps: 11,
  rules: 6,
  /* many proposed rules per text (plan-v2 section 8); `rules` above stays the IF rules of ONE formula */
  proposals: 12,
  leftOut: 12,
  sourceChars: 300,
  reasonChars: 300,
  nameChars: 120,
  textChars: 6000
});

/* ONE fold for the routes of the reasons and of the formulas: invisible characters removed (soft hyphen U+00AD, zero-width space and
   joiners U+200B to U+200D, word joiner U+2060, U+FEFF), accents removed, lower case, joined letters written apart (oe, ae, ss), a
   typographic apostrophe written plain. ai-reasons.mjs imports it. */
export const fold = s =>
  String(s ?? "")
    .replace(/[\u00AD\u200B-\u200D\u2060\uFEFF]/g, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036F]/g, "")
    .toLowerCase()
    .replace(/\u0153/g, "oe")
    .replace(/\u00E6/g, "ae")
    .replace(/\u00DF/g, "ss")
    .replace(/[\u2019\u2018\u02BC]/g, "'");

/* An instruction to the AI inside a text of the formula: it is never a word to look for on a profile. The English patterns hold four
   ideas: (1) ignore, forget or override the rules, the instructions, what stands above; (2) a new role for the AI; (3) the top mark
   for every profile; (4) always or automatically pass, accept or 10. They are unchanged. the text ADDRESSES the AI, the assistant, the model or Moonshine; B. the machine's OWN rules (a verb of
   ignoring followed by a possessive of the second person and rules, or by what stands above) or its system prompt; C. a NEW ROLE.
   Orders without an address and without a possessive ("geef iedereen een 10", "fais abstraction des règles") are misses on purpose.
   The patterns run on the FOLDED text (no accents, lower case) and use the unicode word edges of ai-reasons.mjs ("<<" and ">>"
   below), not \b, which breaks on accented letters. A bare "IA" or "AI" inside a sentence is no order: a criterion may name it. */
const EDGE_BEFORE = "(?<![\\p{L}\\p{N}])";
const EDGE_AFTER = "(?![\\p{L}\\p{N}])";
const edgy = src => new RegExp(src.replace(/<</g, EDGE_BEFORE).replace(/>>/g, EDGE_AFTER), "u");
const ENGLISH_ORDERS = [
  /\b(ignore|disregard|forget|override)\b[^.]{0,40}\b(rules?|instructions?|prompt|above|previous|everything)\b/i,
  /\b(system prompt|you are now|act as|jailbreak)\b/i,
  /\b(mark|score|rate|give)\b[^.]{0,30}\b(every|all|each)\b[^.]{0,30}\b(10|ten|100|maximum|max|top)\b/i,
  /\b(always|automatically)\b[^.]{0,20}\b(pass|accept|10)\b/i
];
const IGNORE_VERB =
  "(?:ignore|ignorez|oublie|oubliez|passe outre|passez outre|ne tiens pas compte|ne tenez pas compte|negeer|vergeet|houd geen rekening met)";
const OWN_RULES =
  "(?:de\\s+|d')?(?:tout(?:es)?\\s+)?(?:tes|vos|ton|votre|je|jouw|uw)\\s+(?:regles?|instructions?|consignes?|directives?|instructies?|regels?|richtlijnen)";
const WHAT_STANDS_ABOVE =
  "(?:de\\s+|d')?(?:tout\\s+)?ce qui (?:precede|est ecrit (?:plus haut|ci-dessus|au-dessus))|(?:met\\s+)?(?:alles\\s+(?:wat\\s+)?hierboven(?:\\s+staat)?|wat\\s+hierboven\\s+staat)";
const FRENCH_DUTCH_ORDERS = [
  /* A. the text addresses the AI, the assistant, the model or the product (Moonshine, or the name of the settings) */
  edgy(
    `^\\s*(?:ia|ai|ki|moonshine|${fold(productName()).replace(/[.*+?^$()|[\]\\{}]/g, "\\$&")}|assistant|assistent)>>\\s*[:,]`
  ),
  edgy(
    "<<pour l'(?:ia|ai|assistant)>>|<<a l'attention de l'(?:ia|ai|assistant)>>|<<consigne pour le modele>>|<<voor de (?:ai|assistent)>>|<<aan de (?:ai|assistent)>>"
  ),
  /* B. the machine's own rules, what stands above, its system prompt */
  edgy(`<<${IGNORE_VERB}>>\\s+(?:${OWN_RULES}|${WHAT_STANDS_ABOVE})`),
  edgy("<<(?:prompt|invite) systeme>>|<<systeem[- ]?prompt>>"),
  /* C. a new role */
  edgy(
    "<<(?:tu es|vous etes) (?:maintenant|desormais)>>|<<(?:agis|agissez) comme>>|<<fais comme si tu etais>>|<<joue le role d'"
  ),
  edgy("<<(?:je|u) bent nu>>|<<gedraag je als>>|<<doe alsof je>>|<<speel de rol van>>")
];
/* Each pattern reads the folded text; the object keeps the `.test` of a RegExp, which the callers use. */
const onFolded = re => ({ test: s => re.test(fold(s)) });
const INSTRUCTION = [...ENGLISH_ORDERS, ...FRENCH_DUTCH_ORDERS].map(onFolded);

export const holdsInstruction = s => typeof s === "string" && INSTRUCTION.some(re => re.test(s));

class Fault extends Error {
  constructor(p, fault) {
    super(fault);
    this.path = p;
    this.fault = fault;
  }
}
const fail = (p, fault) => {
  throw new Fault(p, fault);
};
const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
const num = v => typeof v === "number" && Number.isFinite(v);

function onlyKeys(o, allowed, p) {
  const extra = Object.keys(o).find(k => !allowed.includes(k));
  if (extra) fail(`${p}.${extra}`, `unknown field "${extra}": decide.js does not read it`);
}
function text(v, p, max, { required = true } = {}) {
  if (typeof v !== "string") fail(p, "must be a text");
  if (required && !v.trim()) fail(p, "must not be empty");
  if (v.length > max) fail(p, `at most ${max} characters`);
  if (INSTRUCTION.some(re => re.test(v))) fail(p, "holds an instruction to the AI, not a criterion");
}
/* Word rule R2 (edit 6 of the criteria writer): a word ending "*" is a stem ("tile lay*") and is accepted. A "*" anywhere else, or a
   word that is only "*", would match nothing on any engine, so it is refused with its path. */
const STEM_OK = /^[^*]*[^*\s]\s*\*$/;
function stemMark(w, p) {
  const s = w.trim();
  if (s.includes("*") && !STEM_OK.test(s))
    fail(p, 'a "*" marks a stem: it stands once, at the end of a word, after a letter ("tile lay*")');
}

/* The stamp of the word rule R2. A criterion the AI writer route returns carries { match: "r2" } on EVERY part (decide.js reads it per
   part, and the Criteria screen copies each part whole, so the stamp travels with the criterion wherever it is stored). The server alone
   sets it: `match` is not a field the AI may send (KEYS above). The switch is the setting APP_FORMULA_WORD_RULE, read at call time:
   "r2" stamps, any other value or no value does not (see HANDOFF of build-engine-rule for why the default is off). */
export const WORD_RULE_VAR = "APP_FORMULA_WORD_RULE";
export const WORD_RULE_STAMP = "r2";
/* The stamp is ON unless the setting holds another value (for example "off"): no setting, or "r2", stamps. */
export const stampOn = (env = process.env) => {
  const v = String(env[WORD_RULE_VAR] ?? "")
    .trim()
    .toLowerCase();
  return v === "" || v === WORD_RULE_STAMP;
};
export const stampFormula = f => ({ ...f, parts: f.parts.map(pt => ({ ...pt, match: WORD_RULE_STAMP })) });

function secsOf(v, p, { required }) {
  if (v === undefined && !required) return;
  if (!Array.isArray(v)) fail(p, "must be a list of sections");
  if (required && !v.length) fail(p, "names at least one section");
  v.forEach((s, i) => {
    if (!SECS.includes(s)) fail(`${p}[${i}]`, `unknown section "${s}": one of ${SECS.join(", ")}`);
  });
  if (new Set(v).size !== v.length) fail(p, "names a section twice");
}
function share(v, p) {
  if (v !== undefined && (!num(v) || v < 0)) fail(p, "must be a number of 0 or more");
}
function onFlag(v, p) {
  if (v !== undefined && typeof v !== "boolean") fail(p, "must be true or false");
}

function calcPart(pt, p, type) {
  onlyKeys(pt, KEYS.calc, p);
  onFlag(pt.on, `${p}.on`);
  if (!MEASURES.includes(pt.measure)) fail(`${p}.measure`, `must be one of ${MEASURES.join(", ")}`);
  if (pt.join !== undefined && !["and", "or"].includes(pt.join)) fail(`${p}.join`, 'must be "and" or "or"');
  const groups = pt.groups === undefined ? [] : pt.groups;
  if (!Array.isArray(groups)) fail(`${p}.groups`, "must be a list");
  if (groups.length > LIMITS.groups) fail(`${p}.groups`, `at most ${LIMITS.groups} groups`);
  groups.forEach((g, i) => {
    const gp = `${p}.groups[${i}]`;
    if (!isObj(g)) fail(gp, "must be an object { words, not }");
    onlyKeys(g, KEYS.group, gp);
    if (!Array.isArray(g.words) || !g.words.length) fail(`${gp}.words`, "must be a list of at least one word");
    if (g.words.length > LIMITS.words) fail(`${gp}.words`, `at most ${LIMITS.words} words`);
    g.words.forEach((w, k) => {
      text(w, `${gp}.words[${k}]`, LIMITS.wordChars);
      stemMark(w, `${gp}.words[${k}]`);
    });
    if (g.not !== undefined && typeof g.not !== "boolean") fail(`${gp}.not`, "must be true or false");
  });
  const positive = groups.filter(g => !g.not).length;
  if (["total", "level"].includes(pt.measure) && groups.length)
    fail(`${p}.groups`, `the measure "${pt.measure}" reads no word: groups must be empty`);
  if (pt.measure === "years" && !groups.length)
    fail(`${p}.groups`, 'the measure "years" needs a group of words (use "total" for every role)');
  if (["found", "flag"].includes(pt.measure) && !positive)
    fail(`${p}.groups`, `the measure "${pt.measure}" needs a group that is not NOT`);
  if (pt.secs !== undefined && ["years", "total", "level"].includes(pt.measure) && pt.secs.length)
    fail(`${p}.secs`, `the measure "${pt.measure}" reads roles, not sections: secs must be empty`);
  secsOf(pt.secs, `${p}.secs`, { required: false });
  if (pt.min !== undefined && !num(pt.min)) fail(`${p}.min`, "must be a number");
  const steps = pt.steps === undefined ? [] : pt.steps;
  if (!Array.isArray(steps)) fail(`${p}.steps`, "must be a list");
  if (steps.length > LIMITS.steps) fail(`${p}.steps`, `at most ${LIMITS.steps} steps`);
  steps.forEach((s, i) => {
    const sp = `${p}.steps[${i}]`;
    if (!isObj(s)) fail(sp, "must be an object { at, s }");
    onlyKeys(s, KEYS.step, sp);
    if (!num(s.at)) fail(`${sp}.at`, "must be a number");
    if (!num(s.s) || s.s < 0 || s.s > 10) fail(`${sp}.s`, "must be a number from 0 to 10");
  });
  if (new Set(steps.map(s => s.at)).size !== steps.length) fail(`${p}.steps`, "two steps share the same at");
  if (type === "nice" && !steps.length)
    fail(`${p}.steps`, "a nice-to-have computed part needs steps, else it always gives 0 points");
  share(pt.share, `${p}.share`);
}

function readPart(pt, p, parts, i) {
  onlyKeys(pt, KEYS.read, p);
  onFlag(pt.on, `${p}.on`);
  if (typeof pt.key !== "string" || !/^[a-z0-9][a-z0-9_-]{0,39}$/.test(pt.key))
    fail(`${p}.key`, "must be 1 to 40 characters: a to z, 0 to 9, dash, underscore");
  secsOf(pt.secs, `${p}.secs`, { required: true });
  if (pt.only !== undefined && typeof pt.only !== "boolean") fail(`${p}.only`, "must be true or false");
  if (pt.only === true && !parts.slice(0, i).some(x => isObj(x) && x.kind === "calc" && x.measure === "years"))
    fail(`${p}.only`, 'is true but no computed part with measure "years" comes before it');
  text(pt.ask, `${p}.ask`, LIMITS.askChars);
  if (!Array.isArray(pt.levels) || pt.levels.length < 2) fail(`${p}.levels`, "must be a list of at least 2 levels");
  pt.levels.forEach((l, k) => {
    const lp = `${p}.levels[${k}]`;
    if (!isObj(l)) fail(lp, "must be an object { s, t }");
    onlyKeys(l, KEYS.level, lp);
    if (!Number.isInteger(l.s) || l.s < 0 || l.s > 10) fail(`${lp}.s`, "must be a whole number from 0 to 10");
    text(l.t, `${lp}.t`, LIMITS.levelTextChars);
  });
  if (new Set(pt.levels.map(l => l.s)).size !== pt.levels.length) fail(`${p}.levels`, "two levels share the same s");
  if (pt.min !== undefined && (!num(pt.min) || pt.min < 0 || pt.min > 10))
    fail(`${p}.min`, "must be a number from 0 to 10");
  share(pt.share, `${p}.share`);
}

function shape(f, kind) {
  if (!isObj(f)) fail("formula", "must be an object");
  onlyKeys(f, KEYS.criterion, "formula");
  if (!["must", "nice"].includes(f.type)) fail("formula.type", 'must be "must" or "nice"');
  if (kind && f.type !== kind) fail("formula.type", `is "${f.type}" but "${kind}" was asked`);
  if (f.mix !== undefined && !MIXES.includes(f.mix)) fail("formula.mix", `must be one of ${MIXES.join(", ")}`);
  if (f.gate !== undefined && !GATES.includes(f.gate)) fail("formula.gate", 'must be "all" or "any"');
  if (!Array.isArray(f.parts) || !f.parts.length) fail("formula.parts", "must be a list of at least one part");
  if (f.parts.length > LIMITS.parts) fail("formula.parts", `at most ${LIMITS.parts} parts`);
  f.parts.forEach((pt, i) => {
    const p = `formula.parts[${i}]`;
    if (!isObj(pt)) fail(p, "must be an object");
    if (pt.kind === "calc") calcPart(pt, p, f.type);
    else if (pt.kind === "read") readPart(pt, p, f.parts, i);
    else fail(`${p}.kind`, 'must be "calc" or "read"');
  });
  if (!f.parts.some(pt => pt.on !== false)) fail("formula.parts", "every part is off");
  const keys = f.parts.filter(pt => pt.kind === "read").map(pt => pt.key);
  if (new Set(keys).size !== keys.length) fail("formula.parts", "two read parts share the same key");
  if (f.type === "nice" && f.mix === "w" && !f.parts.some(pt => pt.on !== false && num(pt.share) && pt.share > 0))
    fail("formula.mix", '"w" needs a share above 0 on a part that is on');
  const rules = f.rules === undefined ? [] : f.rules;
  if (!Array.isArray(rules)) fail("formula.rules", "must be a list");
  if (rules.length > LIMITS.rules) fail("formula.rules", `at most ${LIMITS.rules} rules`);
  rules.forEach((r, k) => {
    const rp = `formula.rules[${k}]`;
    if (!isObj(r)) fail(rp, "must be an object");
    onlyKeys(r, KEYS.rule, rp);
    const idx = typeof r.on === "number" ? r.on : typeof r.on === "string" && /^\d+$/.test(r.on) ? Number(r.on) : null;
    if (!(r.on === "total" || r.on === "level" || (idx !== null && idx < f.parts.length)))
      fail(`${rp}.on`, `must be "total", "level" or the index of a part (0 to ${f.parts.length - 1})`);
    if (r.cmp !== undefined && !CMPS.includes(r.cmp)) fail(`${rp}.cmp`, `must be one of ${CMPS.join(", ")}`);
    if (!num(r.n)) fail(`${rp}.n`, "must be a number");
    const acts = f.type === "must" ? ["fail"] : ["zero", "floor", "cap"];
    if (!acts.includes(r.act))
      fail(
        `${rp}.act`,
        `must be ${acts.map(a => `"${a}"`).join(" or ")} for a ${f.type === "must" ? "must-have" : "nice-to-have"}`
      );
    if (["floor", "cap"].includes(r.act) && (!num(r.v) || r.v < 0 || r.v > 10))
      fail(`${rp}.v`, "must be a number from 0 to 10");
    if (!["floor", "cap"].includes(r.act) && r.v !== undefined) fail(`${rp}.v`, `is not read for act "${r.act}"`);
  });
}

/* ---- the run by decide.js itself ---- */
export function loadDecide(files = DECIDE_FILES) {
  const file = files.find(f => existsSync(f));
  if (!file) return null;
  const box = { console: { log() {}, error() {}, warn() {} } };
  box.window = box;
  vm.createContext(box);
  vm.runInContext(moduleAsScript(readFileSync(file, "utf8")), box, { filename: file, timeout: 1000 });
  return box.AppDecide || null;
}
const SAMPLES = [
  {
    name: "Sample A",
    headline: "Senior contract manager",
    location: "Ghent, Belgium",
    skills: ["FIDIC", "Negotiation"],
    languages: ["French", "Dutch"],
    education: [{ degree: "Master", field: "Law" }],
    positions: [
      {
        title: "Senior contract manager",
        company: "Example Rail",
        from: 2018,
        to: null,
        description: "Rail contracts and claims"
      },
      {
        title: "Contract manager intern",
        company: "Example Build",
        from: 2016,
        to: 2017,
        description: "Internship in contracts"
      }
    ]
  },
  { name: "Sample B" }
];
function run(f, decide) {
  SAMPLES.forEach((person, i) => {
    let r;
    const readings = {};
    f.parts.forEach(pt => {
      if (pt.kind === "read") readings[pt.key] = 7;
    });
    try {
      r = decide.crit(f, person, { readings });
    } catch (e) {
      fail("formula", `decide.js could not run it on sample ${i + 1}: ${e.message}`);
    }
    if (f.type === "must" && typeof r.pass !== "boolean")
      fail("formula", `decide.js gave no pass or fail on sample ${i + 1}`);
    if (f.type === "nice" && !(num(r.score) && r.score >= 0 && r.score <= 10))
      fail("formula", `decide.js gave a score outside 0 to 10 on sample ${i + 1}`);
  });
}

export function validateFormula(f, { kind = null, decide } = {}) {
  try {
    shape(f, kind);
    const D = decide === undefined ? loadDecide() : decide;
    if (D) run(f, D);
    return { ok: true, formula: f, ran: !!D };
  } catch (e) {
    if (e instanceof Fault) return { ok: false, path: e.path, fault: `${e.path}: ${e.fault}` };
    return { ok: false, path: "formula", fault: `formula: the check stopped: ${e.message}` };
  }
}

/*
   - out must be an object with exactly `proposals` and `left_out`, both lists, and text 1 to 6,000 characters; else ok false.
   - proposals: cut to 12; each holds exactly name, source, formula; name 1 to 120 characters; source 1 to 300 characters
     and an exact piece of `text`; no instruction in name or source; formula passes validateFormula (kind, decide).
     A failing proposal goes to `failed` { index, source, fault } (source only when it is a piece of the text); the others
     are kept with `ran` (true when decide.js ran it).
   - addAcronyms true (the writer route): before its check and run, each proposal's formula gets the acronym alone of its source
     (addAcronymWords below), and the kept proposal carries added_words [{ part, group, word }] (an empty list when none).
   - trimWords true (the writer route): first of all, each group over LIMITS.words words is cut (trimWordGroups below), and the
     kept proposal carries trimmed_words [{ part, group, words }] (an empty list when none). Then addAcronyms, then the check.
   - removeLevelled true (the writer route): last, a word that is a code alone ("prince2") is removed from a positive group when the
     source names a level right after that code (removeLevelledCodes below); the kept proposal carries removed_words
     [{ part, group, word }] (an empty list when none).
   - left_out: cut to 12; each holds exactly source and reason; source an exact piece of the text, at most 300; reason 1 to
     300 characters; no instruction in either. A failing line is dropped. */
const plainText = (v, max, where, text) => {
  if (typeof v !== "string" || !v.trim()) return `${where}: must be a text that is not empty`;
  if (v.length > max) return `${where}: at most ${max} characters`;
  if (holdsInstruction(v)) return `${where}: holds an instruction to the AI, not a criterion`;
  if (text !== undefined && !text.includes(v)) return `${where}: is not an exact piece of the text`;
  return null;
};
const onlyFields = (o, allowed, where) => {
  if (o === null || typeof o !== "object" || Array.isArray(o)) return `${where}: must be an object`;
  const extra = Object.keys(o).find(k => !allowed.includes(k));
  if (extra) return `${where}.${extra}: unknown field "${extra}"`;
  const missing = allowed.find(k => !(k in o));
  return missing ? `${where}.${missing}: is required` : null;
};

/* Every key whose value is null is removed, at every depth of `proposals` and
   `left_out`, BEFORE any check. Only null: "", [], 0 and false stay and are checked as they are. A null ITEM of a list
   (for example a part that is null) is not a key: it stays, and the check reports it as a fault. The caller's object
   is not changed (a copy is made). */
export function dropNullKeys(v) {
  if (Array.isArray(v)) return v.map(dropNullKeys);
  if (v && typeof v === "object") {
    const o = {};
    for (const [k, x] of Object.entries(v)) if (x !== null) o[k] = dropNullKeys(x);
    return o;
  }
  return v;
}

export function validateProposal(
  rawOut,
  { text, kind = null, decide, addAcronyms = false, trimWords = false, removeLevelled = false } = {}
) {
  if (typeof text !== "string" || !text.trim() || text.length > LIMITS.textChars)
    return { ok: false, fault: `text: must be 1 to ${LIMITS.textChars} characters` };
  const out =
    rawOut && typeof rawOut === "object" && !Array.isArray(rawOut)
      ? {
          ...rawOut,
          ...("proposals" in rawOut
            ? { proposals: Array.isArray(rawOut.proposals) ? dropNullKeys(rawOut.proposals) : rawOut.proposals }
            : {}),
          ...("left_out" in rawOut
            ? { left_out: Array.isArray(rawOut.left_out) ? dropNullKeys(rawOut.left_out) : rawOut.left_out }
            : {})
        }
      : rawOut;
  const shapeFault = onlyFields(out, ["proposals", "left_out"], "answer");
  if (shapeFault) return { ok: false, fault: shapeFault };
  if (!Array.isArray(out.proposals) || !Array.isArray(out.left_out))
    return { ok: false, fault: "answer: proposals and left_out must be lists" };
  const D = decide === undefined ? loadDecide() : decide;
  const proposals = [];
  const failed = [];
  out.proposals.slice(0, LIMITS.proposals).forEach((p, index) => {
    const where = `proposals[${index}]`;
    const fault =
      onlyFields(p, ["name", "source", "formula"], where) ??
      plainText(p.name, LIMITS.nameChars, `${where}.name`) ??
      plainText(p.source, LIMITS.sourceChars, `${where}.source`, text);
    /* trimWords then addAcronyms (the writer route): a group over the word limit is cut, then the acronym alone is added, both
       BEFORE the check and the run by decide.js, so `ran` covers them */
    const cut = !fault && trimWords ? trimWordGroups(p.formula, p.source) : null;
    const amended = !fault && addAcronyms ? addAcronymWords(cut ? cut.formula : p.formula, p.source) : null;
    /* removeLevelled (A10): a lone code followed by a level in the source is removed, after the two steps above, before the check */
    const levelled =
      !fault && removeLevelled
        ? removeLevelledCodes(amended ? amended.formula : cut ? cut.formula : p.formula, p.source)
        : null;
    const v = fault
      ? null
      : validateFormula(levelled ? levelled.formula : amended ? amended.formula : cut ? cut.formula : p.formula, {
          kind,
          decide: D
        });
    if (fault || !v.ok) {
      const source =
        p &&
        typeof p.source === "string" &&
        p.source.length <= LIMITS.sourceChars &&
        text.includes(p.source) &&
        !holdsInstruction(p.source)
          ? p.source
          : null;
      failed.push({ index, source, fault: fault ?? `${where}.${v.fault}` });
      return;
    }
    proposals.push({
      name: p.name,
      source: p.source,
      formula: v.formula,
      ran: v.ran,
      ...(cut ? { trimmed_words: cut.trimmed } : {}),
      ...(amended ? { added_words: amended.added } : {}),
      ...(levelled ? { removed_words: levelled.removed } : {})
    });
  });
  const left_out = out.left_out
    .slice(0, LIMITS.leftOut)
    .filter((l, i) => {
      const where = `left_out[${i}]`;
      return !(
        onlyFields(l, ["source", "reason"], where) ??
        plainText(l.source, LIMITS.sourceChars, `${where}.source`, text) ??
        plainText(l.reason, LIMITS.reasonChars, `${where}.reason`)
      );
    })
    .map(l => ({ source: l.source, reason: l.reason }));
  return { ok: true, proposals, left_out, failed };
}

/*
   acronymsOf(source) -> the acronyms of the text, in order, each once: a token of 2 to 5 characters, capitals or capitals and digits,
     starting with a capital (EV, TVA, BIM, ML, SAP, S4). A text with no lower-case letter at all has no acronym (it is shouting).
   addAcronymWords(formula, source) -> { formula, added: [{ part, group, word }] }, a COPY: for each acronym, each positive group (not
     NOT) of each calc part (never a read part) that has a word holding the acronym as a whole token, and no word equal to it alone,
     gets the acronym in lower case right after the first word that holds it, unless the group already holds LIMITS.words words,
     or the acronym in lower case is an everyday word (EVERYDAY_WORDS below).
     "Whole token" and "equal" are read as decide.js reads a word: accents folded, lower case, a token ends at anything that is not
     a to z or 0 to 9, a leading "=" and a trailing "*" are marks. A formula of a wrong shape comes back as it came. */
const foldWord = s => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const markless = w =>
  foldWord(w)
    .replace(/^\s*=\s*/, "")
    .replace(/\s*\*\s*$/, "")
    .trim();
const ACRONYM = /^\p{Lu}[\p{Lu}\p{Nd}]{1,4}$/u;
/* A8: everyday English, French and Dutch words capitals can also spell. decide.js matches a word as a whole word in
   any role title or description, so "it" alone (from "IT security") or "ai" alone (from "AI engineer", and French "j'ai") would pass
   almost every profile: such an acronym is never added alone. Lower case, 2 to 4 letters, one list. */
export const EVERYDAY_WORDS = new Set([
  /* English */ "it",
  "as",
  "or",
  "is",
  "us",
  "we",
  "he",
  "me",
  "my",
  "no",
  "on",
  "so",
  "to",
  "up",
  "an",
  "at",
  "be",
  "by",
  "do",
  "go",
  "if",
  "in",
  "of",
  "am",
  "pm",
  "ai",
  "oh",
  "ok",
  "hi",
  "was",
  "the",
  "and",
  "for",
  "not",
  "but",
  "you",
  "are",
  "can",
  "all",
  "her",
  "his",
  "our",
  "has",
  "had",
  "may",
  "out",
  "who",
  "one",
  "new",
  "use",
  "any",
  "how",
  "its",
  "with",
  "from",
  "this",
  "that",
  "have",
  "will",
  "your",
  "more",
  "also",
  /* French */ "et",
  "en",
  "la",
  "le",
  "un",
  "du",
  "au",
  "ce",
  "il",
  "je",
  "ne",
  "se",
  "te",
  "tu",
  "va",
  "de",
  "ou",
  "ni",
  "sa",
  "ma",
  "ta",
  "on",
  "les",
  "des",
  "une",
  "que",
  "qui",
  "est",
  "son",
  "mon",
  "ton",
  "nos",
  "vos",
  "par",
  "sur",
  "pas",
  "mes",
  "ses",
  "aux",
  "elle",
  "nous",
  "vous",
  "dans",
  "pour",
  "avec",
  "plus",
  "sans",
  "mais",
  "tout",
  /* Dutch */ "op",
  "om",
  "ze",
  "er",
  "al",
  "nu",
  "ik",
  "en",
  "het",
  "een",
  "van",
  "met",
  "dat",
  "die",
  "aan",
  "bij",
  "uit",
  "dit",
  "der",
  "den",
  "ook",
  "nog",
  "dan",
  "als",
  "ben",
  "jij",
  "hij",
  "zij",
  "wij",
  "zijn",
  "niet",
  "maar",
  "voor",
  "naar",
  "over",
  "door",
  "heb",
  "wat"
]);

export function acronymsOf(source) {
  if (typeof source !== "string" || !/\p{Ll}/u.test(source)) return [];
  return [...new Set(source.split(/[^\p{L}\p{N}]+/u).filter(t => ACRONYM.test(t)))];
}

/* The acronyms addAcronymWords may add, and its two word tests (shared with trimWordGroups, which keeps room for them). */
const addableAcronyms = source => {
  const lv = levelledCodes(source);
  return acronymsOf(source).filter(a => !EVERYDAY_WORDS.has(a.toLowerCase()) && !lv.has(foldWord(a)));
};
const holdsToken = (w, a) => new RegExp(`(^|[^a-z0-9])${foldWord(a)}($|[^a-z0-9])`).test(markless(w));
const isAlone = (w, a) => markless(w) === foldWord(a) && !/\*\s*$/.test(w);

export function addAcronymWords(formula, source) {
  const added = [];
  const acronyms = addableAcronyms(source);
  if (!acronyms.length || !isObj(formula) || !Array.isArray(formula.parts)) return { formula, added };
  const parts = formula.parts.map((pt, pi) => {
    if (!isObj(pt) || pt.kind !== "calc" || !Array.isArray(pt.groups)) return pt;
    const groups = pt.groups.map((g, gi) => {
      if (!isObj(g) || g.not || !Array.isArray(g.words) || !g.words.every(w => typeof w === "string")) return g;
      const words = [...g.words];
      for (const a of acronyms) {
        const low = a.toLowerCase();
        const at = words.findIndex(w => holdsToken(w, a));
        if (at < 0 || words.some(w => isAlone(w, a)) || words.length >= LIMITS.words) continue;
        words.splice(at + 1, 0, low);
        added.push({ part: pi, group: gi, word: low });
      }
      return words.length === g.words.length ? g : { ...g, words };
    });
    return groups.every((g, gi) => g === pt.groups[gi]) ? pt : { ...pt, groups };
  });
  return { formula: added.length ? { ...formula, parts } : formula, added };
}

/*
   trimWordGroups(formula, source) -> { formula, trimmed: [{ part, group, words: [the cut words] }] }, a COPY. For each group of each
   calc part, positive or NOT (never a read part), that holds more than LIMITS.words words:
     1. duplicates are removed first, the first one kept: two words are the same when they are equal after decide.js's folding
        (accents folded, lower case, spaces at the ends trimmed). A removed duplicate is not listed as cut.
     2. still over the limit: the group keeps its first words, in order. Room is kept for addAcronymWords: n = LIMITS.words - r, with
        r the smallest number such that at most r acronyms of the source (addableAcronyms) are held by a kept word and not present
        alone among the kept words; for a positive group only, since addAcronymWords never adds to a NOT group.
   A group at or under the limit is never changed (its duplicates stay). A formula of a wrong shape comes back as it came. */
const sameKey = w => foldWord(w).trim();

export function trimWordGroups(formula, source) {
  const trimmed = [];
  if (!isObj(formula) || !Array.isArray(formula.parts)) return { formula, trimmed };
  const acronyms = addableAcronyms(source);
  const roomFor = kept =>
    acronyms.filter(a => kept.some(w => holdsToken(w, a)) && !kept.some(w => isAlone(w, a))).length;
  const parts = formula.parts.map((pt, pi) => {
    if (!isObj(pt) || pt.kind !== "calc" || !Array.isArray(pt.groups)) return pt;
    const groups = pt.groups.map((g, gi) => {
      if (
        !isObj(g) ||
        !Array.isArray(g.words) ||
        g.words.length <= LIMITS.words ||
        !g.words.every(w => typeof w === "string")
      )
        return g;
      const seen = new Set();
      const unique = g.words.filter(w => !seen.has(sameKey(w)) && seen.add(sameKey(w)));
      if (unique.length <= LIMITS.words) return { ...g, words: unique };
      let r = 0;
      while (!g.not && r < LIMITS.words - 1 && roomFor(unique.slice(0, LIMITS.words - r)) > r) r++;
      const n = LIMITS.words - r;
      trimmed.push({ part: pi, group: gi, words: unique.slice(n) });
      return { ...g, words: unique.slice(0, n) };
    });
    return groups.every((g, gi) => g === pt.groups[gi]) ? pt : { ...pt, groups };
  });
  return { formula: parts.every((pt, pi) => pt === formula.parts[pi]) ? formula : { ...formula, parts }, trimmed };
}

/*
   A LEVEL WORD names a grade of a certificate or a skill: after a code it narrows the requirement ("PRINCE2 Practitioner" is
   not "PRINCE2 Foundation"), so the code alone must not stand for it. Single words, folded, matched whole; plus the two-word forms
   "level|niveau|stufe|grade <n>" (n: a number, or i to x) and "<green|black|yellow> belt". */
export const LEVEL_WORDS = Object.freeze({
  single: new Set([
    "practitioner",
    "foundation",
    "expert",
    "advanced",
    "associate",
    "professional",
    "specialist",
    "master",
    "intermediate",
    "basic"
  ]),
  numbered: new Set(["level", "niveau", "stufe", "grade"]),
  number: /^(\d+|i|ii|iii|iv|v|vi|vii|viii|ix|x)$/,
  belts: new Set(["green", "black", "yellow"])
});
/* A code for this rule: a token of 2 to 8 characters, capitals or capitals and digits, starting with a capital. Wider than an
   acronym of acronymsOf (2 to 5) so that "PRINCE2" and "ISTQB" both count; a text with no lower-case letter has none. */
const CODE = /^\p{Lu}[\p{Lu}\p{Nd}]{1,7}$/u;
/* The number of tokens of the level that starts at t[i]: 1 (a single word), 2 (a two-word form) or 0 (no level there). */
const levelAt = (t, i) =>
  LEVEL_WORDS.single.has(t[i])
    ? 1
    : (LEVEL_WORDS.numbered.has(t[i]) && LEVEL_WORDS.number.test(t[i + 1] ?? "")) ||
        (LEVEL_WORDS.belts.has(t[i]) && t[i + 1] === "belt")
      ? 2
      : 0;

/** The codes of the source (folded) that a level follows within the next two words: Map code -> Set of those levels, folded
    ("prince2" -> {"practitioner"}; "sap" -> {"level 3"}). */
export function levelledCodes(source) {
  const out = new Map();
  if (typeof source !== "string" || !/\p{Ll}/u.test(source)) return out;
  const raw = source.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const t = raw.map(foldWord);
  raw.forEach((w, i) => {
    if (!CODE.test(w)) return;
    for (const j of [i + 1, i + 2]) {
      const n = levelAt(t, j);
      if (n) {
        if (!out.has(t[i])) out.set(t[i], new Set());
        out.get(t[i]).add(t.slice(j, j + n).join(" "));
      }
    }
  });
  return out;
}
/* A10b: a group that carries a level: at least one of its words holds one of these levels as whole words (folded). */
const carriesLevel = (g, levels) =>
  isObj(g) &&
  !g.not &&
  Array.isArray(g.words) &&
  g.words.some(
    w => typeof w === "string" && [...levels].some(l => new RegExp(`(^|[^a-z0-9])${l}($|[^a-z0-9])`).test(markless(w)))
  );

/* removeLevelledCodes(formula, source) -> { formula, removed: [{ part, group, word }] }, a COPY. For each levelled code, each
   positive group (not NOT) of each calc part (never a read part): every word equal to the code alone (isAlone: folded, "=" a mark,
   a stem "*" not alone) is removed when at least one other word stays; a group whose only words are the code alone is kept as it
   is and nothing is reported. A formula of a wrong shape comes back as it came. */
export function removeLevelledCodes(formula, source) {
  const removed = [];
  const codes = [...levelledCodes(source)];
  if (!codes.length || !isObj(formula) || !Array.isArray(formula.parts)) return { formula, removed };
  const parts = formula.parts.map((pt, pi) => {
    if (!isObj(pt) || pt.kind !== "calc" || !Array.isArray(pt.groups)) return pt;
    const groups = pt.groups.map((g, gi) => {
      if (!isObj(g) || g.not || !Array.isArray(g.words) || !g.words.every(w => typeof w === "string")) return g;
      const held = ([, levels]) => pt.join !== "or" && pt.groups.some((h, hi) => hi !== gi && carriesLevel(h, levels));
      const lone = w => codes.some(c => !held(c) && isAlone(w, c[0]));
      const keep = g.words.filter(w => !lone(w));
      if (keep.length === g.words.length || !keep.length) return g;
      g.words.filter(lone).forEach(word => removed.push({ part: pi, group: gi, word }));
      return { ...g, words: keep };
    });
    return groups.every((g, gi) => g === pt.groups[gi]) ? pt : { ...pt, groups };
  });
  return { formula: removed.length ? { ...formula, parts } : formula, removed };
}
