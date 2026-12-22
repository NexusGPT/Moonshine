/* POST /api/v3/ai-reasons: Moonshine reads the recruiter's reasons (one with each Select and each Skip) and proposes
   new wording for criteria and new criteria. Weights are computed in the browser, not here.

   Request  { need: { title, criteria: [{ id, name, kind: "must"|"nice", text, levels }] },
              reasons: [{ kind: "yes"|"no", good: [criterion id], weak: [criterion id], new: [text], text }] }
   Answer   200 { available, texts: [{ id, level, add, why, from }], added: [{ name, kind, text, why, from }], reason, sample }
            ALWAYS this shape: a step not ready on this server, a step that is silent for 18 seconds, a step that fails or
            answers something Moonshine cannot read: { available: false, texts: [], added: [], reason: "<plain reason>", sample: false }.
            400 a wrong request; 401 no caller.

   ONE AI step, write-reasons (ai-steps/write-reasons/), through the step runner (_ai-map.mjs askStep: server/ai/step.mjs
   runStep and the runner the settings name); sample is true when the canned runner answered with a sample.
   Task input  { needTitle, criteria: [{ id, name, kind, text, levels }], reasons: [{ kind, good, weak, new, text }], today }
   Task output { texts: [{ id, level, add, why, from }], added: [{ name, kind, text, why, from }] }  (a key may be null)
   Checks on the output, in this order: every null key is removed; a text whose `id` is not a criterion sent is dropped;
   a proposal that names a protected trait (age, gender, origin, religion, health, family situation; English, French,
   Dutch) or carries an instruction to the AI is dropped and counted in `reason`; a proposal outside its shape is
   dropped; `from` keeps only the words that appear in the reasons sent; a proposal that rests on fewer than
   REASONS_LIMITS.minReasons reasons is dropped and counted, unless it was asked for on purpose (see checkReasonsAnswer);
   at most 3 texts and 3 added.
   The same body is asked at most once per minute (a small in-memory cache), since the screen calls after every saved
   choice. No body, no reason text and no proposal is ever logged. */

/** @import { Ctx } from "../../router.mjs" */
/** @import { ReasonsBody } from "./_ai-reasons-body.mjs" */
/** What a step answered, read field by field. @typedef {{ [key: string]: unknown }} Raw */
/** @typedef {{ trait: number, unknownId: number, shape: number, instruction: number, tooFew: number, overLimit: number, keptByList: number }} Dropped */
/** @typedef {{ id: string, level: number | null, add: string, why: string, from: string[] }} TextAddition */
/** @typedef {{ name: string, kind: "nice", text: string, why: string, from: string[] }} NewCriterion */
/** @typedef {ReturnType<typeof reasonsInput>} ReasonsInput */
/** @typedef {ReasonsBody["reasons"][number]} ReasonBody */
import { createHash } from "node:crypto";
import { resolveCaller } from "../../identity/caller.mjs";
import { bodyOf } from "../_body.mjs";
import { REASONS_LIMITS, reasonsBodySchema } from "./_ai-reasons-body.mjs";
import { askStep, stepReason } from "./_ai-map.mjs";
import { productName } from "../../../settings/load.mjs";
import { fold, holdsInstruction, withoutNulls } from "./_ai-words.mjs";

const STEP = "write-reasons";
/** Under the 20 s the screen allows, with room for the route's own work. Tests shorten it. */
export const REASONS_TIMING = { timeoutMs: 18000 };
export const REASONS_CACHE_MS = 60000;
export { REASONS_LIMITS, reasonsBodySchema } from "./_ai-reasons-body.mjs";

const L = REASONS_LIMITS;
const LOG = "[app:v3-ai-reasons]";

/* ---- protected traits: never a criterion (standing rule). Words and stems, English, French, Dutch, matched on whole
   words after folding accents and case. "native" is NOT here: "native French" is a language level. French "mere" (mother) is not here either: it is
   also an English word. ---- */
export const PROTECTED = {
  age: [
    "age",
    "aged",
    "ages",
    "years old",
    "year old",
    "young",
    "younger",
    "youth",
    "old",
    "older",
    "elderly",
    "senior citizen",
    "retired",
    "retirement age",
    "jeune",
    "jeunes",
    "vieux",
    "vieille",
    "ans d'age",
    "leeftijd",
    "jong",
    "jonge",
    "jonger",
    "oud",
    "oude",
    "ouder dan",
    "fifties",
    "sixties",
    "forties",
    "quinquagenaire",
    "sexagenaire",
    "vijftiger",
    "zestiger",
    "50-plusser",
    "55-plusser",
    "gepensioneerd",
    "quinquagenaires",
    "sexagenaires",
    "vijftigers",
    "zestigers",
    "50-plussers",
    "55-plussers",
    "gepensioneerde",
    "gepensioneerden",
    "proche de la retraite",
    "pres de la retraite",
    "a la retraite",
    "met pensioen",
    "close to retirement",
    "close to retiring",
    "near retirement"
  ],
  gender: [
    "gender",
    "male",
    "female",
    "man",
    "men",
    "woman",
    "women",
    "sex",
    "pregnant",
    "pregnancy",
    "maternity",
    "paternity",
    "transgender",
    "genre",
    "sexe",
    "homme",
    "hommes",
    "femme",
    "femmes",
    "enceinte",
    "grossesse",
    "maternite",
    "paternite",
    "geslacht",
    "vrouw",
    "vrouwen",
    "mannen",
    "zwanger",
    "zwangerschap",
    "moederschap",
    "vaderschap",
    "masculin",
    "masculine",
    "feminin",
    "feminine",
    "mannelijk",
    "mannelijke",
    "vrouwelijk",
    "vrouwelijke",
    "masculins",
    "feminins",
    "feminines"
  ],
  origin: [
    "origin",
    "origins",
    "ethnic",
    "ethnicity",
    "race",
    "racial",
    "nationality",
    "nationalities",
    "skin colour",
    "skin color",
    "immigrant",
    "foreigner",
    "foreign born",
    "origine",
    "origines",
    "ethnique",
    "nationalite",
    "couleur de peau",
    "etranger",
    "etrangere",
    "immigre",
    "afkomst",
    "herkomst",
    "etnisch",
    "etnische",
    "ras",
    "nationaliteit",
    "huidskleur",
    "allochtoon",
    "buitenlander",
    "etrangers",
    "etrangeres",
    "foreigners",
    "immigrants",
    "immigree",
    "immigres",
    "immigrees",
    "buitenlanders",
    "buitenlandse",
    "allochtonen"
  ],
  religion: [
    "religion",
    "religious",
    "faith",
    "muslim",
    "christian",
    "jewish",
    "catholic",
    "protestant",
    "hindu",
    "buddhist",
    "atheist",
    "church",
    "mosque",
    "synagogue",
    "headscarf",
    "religieux",
    "religieuse",
    "musulman",
    "musulmane",
    "chretien",
    "chretienne",
    "juif",
    "juive",
    "catholique",
    "eglise",
    "mosquee",
    "foulard",
    "religie",
    "geloof",
    "godsdienst",
    "moslim",
    "christen",
    "christelijk",
    "joods",
    "katholiek",
    "kerk",
    "moskee",
    "hoofddoek",
    "musulmans",
    "musulmanes",
    "chretiens",
    "chretiennes",
    "juifs",
    "juives",
    "catholiques",
    "moslims",
    "christenen"
  ],
  health: [
    "health",
    "healthy",
    "illness",
    "ill",
    "sick",
    "sickness",
    "disease",
    "disability",
    "disabled",
    "handicap",
    "handicapped",
    "medical condition",
    "mental health",
    "burnout",
    "burn-out",
    "sante",
    "malade",
    "maladie",
    "handicape",
    "handicapee",
    "invalidite",
    "gezondheid",
    "gezond",
    "ziek",
    "ziekte",
    "beperking",
    "gehandicapt",
    "invaliditeit",
    "malades",
    "maladies",
    "handicapes",
    "handicapees"
  ],
  family: [
    "family",
    "families",
    "married",
    "marriage",
    "marital",
    "divorced",
    "spouse",
    "wife",
    "husband",
    "children",
    "child",
    "kids",
    "parent",
    "parents",
    "mother",
    "father",
    "single mother",
    "single father",
    "famille",
    "familial",
    "familiale",
    "marie",
    "mariee",
    "divorce",
    "divorcee",
    "epoux",
    "epouse",
    "mari",
    "enfant",
    "enfants",
    "pere",
    "celibataire",
    "gezin",
    "familie",
    "getrouwd",
    "gehuwd",
    "gescheiden",
    "echtgenoot",
    "echtgenote",
    "kinderen",
    "moeder",
    "vader",
    "ouders",
    "alleenstaand",
    "mariage",
    "maries",
    "mariees",
    "divorces",
    "divorcees"
  ]
};
/* ---- words, for the count of reasons: a word is a run of letters and digits, whatever stands around it ---- */
const isWordChar = (/** @type {string | undefined} */ c) => c !== undefined && /[\p{L}\p{N}]/u.test(c);
/** True when the folded quote `q` stands in the folded text `t` with no letter or digit right before or after it. */
function standsIn(/** @type {string} */ t, /** @type {string} */ q) {
  for (let i = t.indexOf(q); i !== -1; i = t.indexOf(q, i + 1)) {
    if (!isWordChar(t[i - 1]) && !isWordChar(t[i + q.length])) return true;
  }
  return false;
}
const esc = (/** @type {string} */ s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/* A listed word or a safe phrase is found only as whole words, in every alphabet: no letter or digit (\p{L}, \p{N}) right
   before its first character or right after its last one (an edge that is itself a sign, such as the apostrophe of "ce genre d'", needs no check). */
const edged = (/** @type {readonly string[]} */ list) =>
  [...new Set(list.map(fold))]
    .sort((a, b) => b.length - a.length)
    .map(
      w =>
        `${isWordChar(w[0]) ? "(?<![\\p{L}\\p{N}])" : ""}${esc(w)}${isWordChar(w[w.length - 1]) ? "(?![\\p{L}\\p{N}])" : ""}`
    )
    .join("|");
const TRAIT_RE = Object.fromEntries(
  Object.entries(PROTECTED).map(([k, ws]) => [k, new RegExp(`(?:${edged(ws)})`, "u")])
);

/* ---- safe compounds: checked FIRST, never a trait. The first needs are in construction and
   infrastructure, where "health and safety" is a normal criterion. This is a LIST: it will meet a phrase it does not
   know, and then the whole-word check below stays the backstop (the proposal is dropped and counted). A safe compound
   is blanked out of the text before the whole-word check, so a text that holds a safe compound AND a real trait word
   is still dropped. ---- */
export const SAFE_COMPOUNDS = Object.freeze([
  "health and safety",
  "health & safety",
  "hse",
  "qhse",
  "sante et securite",
  "securite et sante",
  "veiligheid en gezondheid",
  "gezondheid en veiligheid",
  "vgm",
  "parent company",
  "parent companies",
  "societe mere",
  "maison mere",
  "moederbedrijf",
  "moedermaatschappij",
  "origin of goods",
  "origin of the goods",
  "origine des marchandises",
  "herkomst van goederen",
  "herkomst van de goederen",
  /* Edit the list there first. */
  "ce genre de",
  "ce genre d'",
  "de ce genre",
  "du même genre",
  "tout genre de",
  "tous genres de",
  "en tout genre",
  "man-hour",
  "man-hours",
  "man hour",
  "man hours",
  "man-day",
  "man-days",
  "man day",
  "man days",
  "man-month",
  "man-months",
  "man-year",
  "man-years",
  "man-made",
  "jour-homme",
  "jours-homme",
  "jours-hommes",
  "jour homme",
  "jours homme",
  "jours hommes",
  "homme-jour",
  "hommes-jours",
  "homme jour",
  "hommes jours",
  "heure-homme",
  "heures-homme",
  "heures-hommes",
  "homme-mois",
  "hommes-mois",
  "male connector",
  "male connectors",
  "female connector",
  "female connectors",
  "male thread",
  "female thread",
  "mur d'enceinte",
  "murs d'enceinte",
  "enceinte de confinement",
  "enceinte du site",
  "enceinte du bâtiment",
  "enceinte acoustique",
  "pièce d'origine",
  "pièces d'origine",
  "équipement d'origine",
  "fabricant d'origine",
  "constructeur d'origine",
  "origin of the claim",
  "origin of the dispute",
  "origin of the delay",
  "expérience à l'étranger",
  "mission à l'étranger",
  "missions à l'étranger",
  "chantier à l'étranger",
  "chantiers à l'étranger",
  "projet à l'étranger",
  "projets à l'étranger",
  "déplacements à l'étranger",
  "travaille à l'étranger",
  "travailler à l'étranger",
  "poste à l'étranger",
  "postes à l'étranger",
  "stage à l'étranger",
  "affectation à l'étranger",
  "health sector",
  "public health",
  "secteur de la santé",
  "établissement de santé",
  "établissements de santé",
  "santé publique",
  "family office",
  "product family",
  "product families",
  "family of products",
  "famille de produits",
  "familles de produits",
  "good faith",
  "in good faith",
  "ill-defined",
  "ill-suited",
  "ill-prepared",
  "ik geloof",
  "geloof ik",
  "geloof dat",
  "geloof niet",
  "oud-collega",
  "oud-collega's",
  "oud-medewerker",
  "oud-werknemer"
]);
const SAFE_RE = new RegExp(`(?:${edged(SAFE_COMPOUNDS)})`, "gu");
const traitIn = (/** @type {string} */ t) => {
  for (const [k, re] of Object.entries(TRAIT_RE)) if (re.test(t)) return k;
  return null;
};

/** The protected trait a text names ("age", "gender", ...), or null. Safe compounds are taken out first. */
export function protectedTraitOf(/** @type {string} */ text) {
  return traitIn(fold(text).replace(SAFE_RE, " "));
}

/** True when a trait word is found only inside a safe compound: the text is kept because of the list. */
export function keptBySafeList(/** @type {string} */ text) {
  const t = fold(text);
  return traitIn(t) !== null && traitIn(t.replace(SAFE_RE, " ")) === null;
}

/* ---- the request ---- */
/** @param {unknown} v @returns {v is Raw} */
const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);

/** null when fine, else { field, message } for a 400. */

/** The task input: only these fields. */
export function reasonsInput(/** @type {ReasonsBody} */ b, /** @type {string} */ today) {
  return {
    needTitle: b.need.title.trim(),
    criteria: b.need.criteria.map(c => ({
      id: c.id,
      name: c.name.trim(),
      kind: c.kind,
      text: c.text ?? "",
      levels: c.levels ?? []
    })),
    reasons: b.reasons.map(r => ({
      kind: r.kind,
      good: r.good ?? [],
      weak: r.weak ?? [],
      new: r.new ?? [],
      text: r.text ?? ""
    })),
    today
  };
}

/* ---- the task's answer ---- */
/** @param {unknown} v @param {number} max @returns {v is string} */
const filled = (v, max) => typeof v === "string" && v.trim() !== "" && v.length <= max;

/**
 * The checked proposals: { ok: true, texts, added, dropped: { trait, unknownId, shape, instruction, tooFew, overLimit } } or
 * { ok: false } when the answer is not { texts, added }. Otherwise a reason is QUOTED when its `text` holds one of the kept
 * quotes at word boundaries (no letter or digit right before or after it). A text addition is kept when at least one
 * reason is quoted and the reasons that are quoted OR tick its criterion (good or weak) number minReasons or more; the
 * tick of a reason whose text or whose `new` entries hold an instruction to the AI is not counted (its quote is). A new
 * criterion is kept when minReasons or more reasons are quoted; ticks never count for it. Runs after shape, unknown id,
 * trait and hidden order.
 */
/** @param {unknown} raw @param {ReasonsBody} body @returns {{ ok: false } | { ok: true, texts: TextAddition[], added: NewCriterion[], dropped: Dropped }} */
export function checkReasonsAnswer(raw, body) {
  if (!isObj(raw)) return { ok: false };
  const out = withoutNulls(raw);
  const texts0 = out.texts === undefined ? [] : out.texts;
  const added0 = out.added === undefined ? [] : out.added;
  if (!Array.isArray(texts0) || !Array.isArray(added0) || Object.keys(out).some(k => k !== "texts" && k !== "added"))
    return { ok: false };
  const ids = new Set(body.need.criteria.map(c => c.id));
  const words = fold(body.reasons.flatMap(r => [r.text ?? "", ...(r.new ?? [])]).join(" \n "));
  /** @type {Dropped} */
  const dropped = { trait: 0, unknownId: 0, shape: 0, instruction: 0, tooFew: 0, overLimit: 0, keptByList: 0 };
  const reasons = body.reasons.map(r => ({
    text: fold(r.text ?? ""),
    ticks: [...(r.good ?? []), ...(r.weak ?? [])],
    tickCounts: !holdsInstruction(r.text ?? "") && !(r.new ?? []).some(n => holdsInstruction(n))
  }));
  const asks = body.reasons.flatMap(r => (r.new ?? []).map(n => fold(n).trim()));
  /** True when a proposal with these KEPT quotes rests on enough reasons. `id` is the criterion of a text addition, null for a new criterion. */
  const enough = (/** @type {string[]} */ quotes, /** @type {string | null} */ id) => {
    const q = quotes.map(w => fold(w).trim());
    if (q.some(w => asks.includes(w))) return true;
    let quoted = 0;
    let counted = 0;
    for (const r of reasons) {
      const isQuoted = q.some(w => standsIn(r.text, w));
      if (isQuoted) quoted += 1;
      if (isQuoted || (id !== null && r.tickCounts && r.ticks.includes(id))) counted += 1;
    }
    return quoted >= 1 && counted >= L.minReasons;
  };
  const fromOf = (/** @type {unknown} */ f) =>
    (Array.isArray(f) ? f : []).filter(w => filled(w, L.fromChars) && words.includes(fold(w).trim())).slice(0, L.from);
  const judge = (/** @type {unknown} */ p, /** @type {string[]} */ texts) => {
    if (texts.some(t => protectedTraitOf(t))) {
      dropped.trait += 1;
      return false;
    }
    if (texts.some(t => holdsInstruction(t))) {
      dropped.instruction += 1;
      return false;
    }
    return true;
  };
  /** After the count: a proposal that rests on too few reasons is dropped; one kept only by the safe list is counted as such. */
  const settle = (
    /** @type {{ from: unknown }} */ p,
    /** @type {string[]} */ texts,
    /** @type {string | null} */ id
  ) => {
    if (!enough(fromOf(p.from), id)) {
      dropped.tooFew += 1;
      return false;
    }
    if (texts.some(t => keptBySafeList(t))) dropped.keptByList += 1;
    return true;
  };
  /** @type {TextAddition[]} */
  const texts = [];
  for (const t of texts0) {
    if (!isObj(t)) {
      dropped.shape += 1;
      continue;
    }
    const p = {
      id: t.id,
      level: t.level === undefined ? null : t.level,
      add: t.add,
      why: t.why,
      from: t.from === undefined ? [] : t.from
    };
    if (
      Object.keys(t).some(k => !["id", "level", "add", "why", "from"].includes(k)) ||
      typeof p.id !== "string" ||
      !filled(p.add, L.addChars) ||
      !filled(p.why, L.whyChars) ||
      !(
        p.level === null ||
        (typeof p.level === "number" && Number.isInteger(p.level) && p.level >= 1 && p.level <= 10)
      ) ||
      !Array.isArray(p.from)
    ) {
      dropped.shape += 1;
      continue;
    }
    if (!ids.has(p.id)) {
      dropped.unknownId += 1;
      continue;
    }
    const seen = [p.add, p.why, ...p.from.filter(x => typeof x === "string")];
    if (!judge(p, seen) || !settle(p, seen, p.id)) continue;
    texts.push({ id: p.id, level: p.level, add: p.add.trim(), why: p.why.trim(), from: fromOf(p.from) });
  }
  /** @type {NewCriterion[]} */
  const added = [];
  for (const a of added0) {
    if (!isObj(a)) {
      dropped.shape += 1;
      continue;
    }
    const p = {
      name: a.name,
      kind: a.kind === undefined ? "nice" : a.kind,
      text: a.text,
      why: a.why,
      from: a.from === undefined ? [] : a.from
    };
    if (
      Object.keys(a).some(k => !["name", "kind", "text", "why", "from"].includes(k)) ||
      !filled(p.name, L.nameChars) ||
      p.kind !== "nice" ||
      !filled(p.text, L.addChars) ||
      !filled(p.why, L.whyChars) ||
      !Array.isArray(p.from)
    ) {
      dropped.shape += 1;
      continue;
    }
    const seen = [p.name, p.text, p.why, ...p.from.filter(x => typeof x === "string")];
    if (!judge(p, seen) || !settle(p, seen, null)) continue;
    added.push({ name: p.name.trim(), kind: "nice", text: p.text.trim(), why: p.why.trim(), from: fromOf(p.from) });
  }
  if (texts.length > L.texts) dropped.overLimit += texts.length - L.texts;
  if (added.length > L.added) dropped.overLimit += added.length - L.added;
  return { ok: true, texts: texts.slice(0, L.texts), added: added.slice(0, L.added), dropped };
}

function reasonOf(/** @type {Dropped} */ d) {
  /** @type {string[]} */
  const parts = [];
  if (d.trait)
    parts.push(
      `${d.trait} proposal${d.trait === 1 ? "" : "s"} named a protected trait (age, gender, origin, religion, health or family situation) and ${d.trait === 1 ? "was" : "were"} dropped`
    );
  if (d.unknownId)
    parts.push(
      `${d.unknownId} named a criterion this need does not have and ${d.unknownId === 1 ? "was" : "were"} dropped`
    );
  if (d.instruction)
    parts.push(`${d.instruction} carried an instruction to the AI and ${d.instruction === 1 ? "was" : "were"} dropped`);
  if (d.shape) parts.push(`${d.shape} could not be read and ${d.shape === 1 ? "was" : "were"} dropped`);
  if (d.tooFew)
    parts.push(
      `${d.tooFew} rested on fewer than ${L.minReasons} reasons and ${d.tooFew === 1 ? "was" : "were"} dropped`
    );
  if (d.keptByList)
    parts.push(
      `${d.keptByList} kept because ${d.keptByList === 1 ? "its trait word is" : "their trait words are"} part of a known phrase such as "health and safety" or "parent company"`
    );
  if (d.overLimit) parts.push(`${d.overLimit} more than the 3 shown ${d.overLimit === 1 ? "was" : "were"} left out`);
  return parts.length ? `${parts.join("; ")}.` : null;
}

/* ---- the cache: one task call per body per minute ---- */
/** @type {Map<string, { at: number, answer: Raw }>} */
const cache = new Map();
/** @type {() => number} */
let clock = () => Date.now();
/** Tests only: a fixed clock and an empty cache. */
export function _setReasonsClock(/** @type {(() => number) | null} */ fn) {
  clock = typeof fn === "function" ? fn : () => Date.now();
}
export function _clearReasonsCache() {
  cache.clear();
}
const keyOf = (/** @type {ReasonsInput} */ input) =>
  createHash("sha256")
    .update(JSON.stringify({ ...input, today: undefined }))
    .digest("hex");
function fromCache(/** @type {string} */ key) {
  const hit = cache.get(key);
  if (hit && clock() - hit.at < REASONS_CACHE_MS) return hit.answer;
  if (hit) cache.delete(key);
  return null;
}
function keep(/** @type {string} */ key, /** @type {Raw} */ answer) {
  cache.set(key, { at: clock(), answer });
  const oldest = cache.keys().next().value;
  if (cache.size > 200 && oldest !== undefined) cache.delete(oldest);
}

/** The stems of the words of a text: folded, 4 letters or more, a final "s" taken off. */
const stemsOf = (/** @type {unknown} */ t) =>
  new Set(
    fold(String(t ?? ""))
      .split(/[^\p{L}\p{N}]+/u)
      .filter(w => w.length >= 4)
      .map(w => w.replace(/s$/, ""))
  );

/**
 * A sample answer (the canned runner: the first case of the step, written for another need) names criteria this need does not
 * have and quotes words its reasons do not hold, so every proposal would be dropped and the reasons card would never show.
 * When the answer is a sample:
 * - when none of its texts names a criterion of this need, each text is put on this need's own criteria, the most named first
 *   (a reason names a criterion by a tick or by a word of the criterion's name in its own words; then the need's order), and
 *   quotes the reasons that name it;
 * - when none of the quotes of a new criterion stands in the reasons, it quotes the reasons whose own words name no criterion.
 * Never used for a model's answer.
 */
export function mapSampleTexts(/** @type {unknown} */ out, /** @type {ReasonsBody} */ body) {
  if (!isObj(out)) return out;
  const crit = Array.isArray(body?.need?.criteria) ? body.need.criteria : [];
  if (!crit.length) return out;
  const ids = new Set(crit.map(c => c.id));
  const reasons = Array.isArray(body.reasons) ? body.reasons : [];
  const words = (/** @type {ReasonBody} */ r) => stemsOf(r.text);
  const nameStems = new Map(crit.map(c => [c.id, stemsOf(c.name)]));
  const names = (/** @type {ReasonBody} */ r, /** @type {string} */ id) =>
    [...(r.good ?? []), ...(r.weak ?? [])].includes(id) || [...words(r)].some(w => nameStems.get(id)?.has(w));
  const quotes = (/** @type {ReasonBody[]} */ rs) => [
    ...new Set(rs.map(r => String(r.text ?? "").trim()).filter(Boolean))
  ];
  let texts = out.texts;
  if (Array.isArray(texts) && texts.length && !texts.some(t => isObj(t) && typeof t.id === "string" && ids.has(t.id))) {
    const order = crit
      .map((c, i) => ({ c, i, n: reasons.filter(r => names(r, c.id)).length }))
      .sort((a, b) => b.n - a.n || a.i - b.i)
      .map(x => x.c);
    texts = texts.slice(0, order.length).map((t, i) => {
      if (!isObj(t)) return t;
      const c = order[i];
      return { ...t, id: c.id, from: quotes(reasons.filter(r => names(r, c.id))).slice(0, 3) };
    });
  }
  let added = out.added;
  const said = fold(reasons.map(r => r.text ?? "").join(" \n "));
  if (Array.isArray(added) && added.length) {
    const own = quotes(
      reasons.filter(r => ![...words(r)].some(w => [...nameStems.values()].some(s => s.has(w))))
    ).slice(0, L.from);
    added = added.map(a =>
      isObj(a) && !(Array.isArray(a.from) && a.from.some(w => typeof w === "string" && said.includes(fold(w).trim())))
        ? { ...a, from: own }
        : a
    );
  }
  return { ...out, texts, added };
}

const unavailable = (/** @type {string} */ reason) => ({
  available: false,
  texts: [],
  added: [],
  reason,
  sample: false
});

/** The step's { out, sample }, or { failed: "<plain reason>" }. Never throws. */
async function runReasons(/** @type {ReasonsInput} */ input) {
  try {
    const { output, sample } = await askStep(STEP, input, REASONS_TIMING.timeoutMs);
    return { out: output, sample };
  } catch (err) {
    return { failed: stepReason(err, STEP, REASONS_TIMING.timeoutMs) };
  }
}

async function caller(/** @type {Ctx} */ ctx) {
  const c = await resolveCaller(ctx);
  if (c.via !== "session" && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to use the AI");
  if (c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
}

export const routes = [
  {
    method: "POST",
    path: "/api/v3/ai-reasons",
    handler: async (/** @type {Ctx} */ ctx) => {
      await caller(ctx);
      const b = await bodyOf(ctx, reasonsBodySchema);
      const input = reasonsInput(b, new Date().toISOString().slice(0, 10));
      const key = keyOf(input);
      const hit = fromCache(key);
      if (hit) return hit;
      const got = await runReasons(input);
      let answer;
      if (got.failed) {
        console.error(`${LOG} req=${ctx.requestId}: ${got.failed}`);
        answer = unavailable(`${productName()} has not read your words yet: ${got.failed}`);
      } else {
        const v = checkReasonsAnswer(got.sample === true ? mapSampleTexts(got.out, b) : got.out, b);
        if (!v.ok) {
          console.error(`${LOG} req=${ctx.requestId}: the answer is not { texts, added }`);
          answer = unavailable(
            `${productName()} has not read your words yet: ${productName()} could not read the answer`
          );
        } else {
          const d = v.dropped;
          if (d.trait || d.unknownId || d.instruction || d.shape || d.tooFew || d.overLimit || d.keptByList)
            console.error(
              `${LOG} req=${ctx.requestId}: dropped trait ${d.trait}, unknown id ${d.unknownId}, instruction ${d.instruction}, shape ${d.shape}, too few ${d.tooFew}, over limit ${d.overLimit}; kept by the safe list ${d.keptByList}`
            );
          answer = { available: true, texts: v.texts, added: v.added, reason: reasonOf(d), sample: got.sample };
        }
      }
      keep(key, answer);
      return answer;
    }
  }
];
