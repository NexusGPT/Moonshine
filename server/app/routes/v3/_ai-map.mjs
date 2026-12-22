/* Pure functions of the three v3 AI routes (routes/v3/ai.mjs): screen body -> task input, task output -> the
   answer of COMMON.md "AI". No I/O, no clock (the day is passed in), no log. The router skips this file (leading _).

   read-need     { text }                       -> task read-need     { needText, today }
   score-person  { person, criteria }           -> task judge-profile { asOf, needTitle, criteria, profileLines }
   write-message { person, need, step, tone }   -> task write-message { language, step, channel, template, person, ... }

   Every answer carries every field of the contract: an empty list or null where the task gives nothing.

   The one I/O of this file is the step runner every AI route calls (askStep): server/ai/step.mjs runStep, the step's
   folder ai-steps/<step>/ and the runner the settings name for it. The tests swap it (useStepRunner). */

/** @import * as Tasks from "../../../../src/contracts/ai-tasks.mjs" */
/** @import { RunInput } from "../../../connectors/contracts/ai-steps.mjs" */
import { FACTORS, CHANNELS, LANGUAGES } from "../../../../src/contracts/base.mjs";
import { z } from "zod";
import { runStep } from "../../../ai/step.mjs";
import { productName } from "../../../settings/load.mjs";
import { ordersTheReader } from "./_ai-words.mjs";

/* The includes() of a fixed list of words takes any string. */
/** @type {readonly string[]} */
const FACTOR_NAMES = FACTORS;
/** @type {readonly string[]} */
const CHANNEL_NAMES = CHANNELS;
/** @type {readonly string[]} */
const LANGUAGE_NAMES = LANGUAGES;

/** @typedef {{ name?: string, type?: string, assess?: string, weight?: number | string }} ScreenCriterion */
/** @typedef {{ title?: string, company?: string, industry?: string, description?: string, from?: number | string | null, to?: number | string | null }} ScreenPosition */
/** The person as a screen sends it: every field may be missing, and a list item may be a plain string.
    @typedef {{ name?: string, first?: string, firstName?: string, last?: string, lastName?: string, headline?: string, summary?: string,
      location?: string | { city?: string, country?: string }, years_total?: number | string | null, positions?: ScreenPosition[],
      education?: (string | { degree?: string, field?: string, school?: string })[], certifications?: (string | { name?: string, by?: string })[],
      skills?: string[], languages?: (string | { name?: string, level?: string })[],
      currentRole?: string, currentCompany?: string, title?: string, company?: string }} ScreenPerson */
/** The step of a message as a screen sends it. @typedef {{ intent?: string, number?: number | string, channel?: string, text?: string }} ScreenStep */
/** @typedef {{ person?: ScreenPerson, step?: ScreenStep, language?: string | null, need?: { title?: string, sector?: string },
      template?: string | { text?: string }, criteria?: (string | ScreenCriterion)[], signature?: string }} WriteMessageBody */
/** What askStep and the runners put on the error they throw. @typedef {{ timedOut?: unknown, name?: unknown, code?: unknown, message?: unknown }} StepFailure */

export const LIMITS = Object.freeze({ textChars: 20000, jsonChars: 60000 });

/* ---- the step runner of every AI route ---- */

/** @typedef {(step: string, input: RunInput["input"]) => Promise<{ output: unknown, sample: boolean }>} StepRunner */
/** @type {{ run: StepRunner }} */
const RUNNER = { run: (step, input) => runStep(step, input) };
/** Tests only: answer every step through `fn(step, input)` -> { output, sample }; no argument puts runStep back. */
export function useStepRunner(/** @type {StepRunner | null} */ fn) {
  RUNNER.run = fn || ((step, input) => runStep(step, input));
}

/** One AI step for one input, within `timeoutMs`: { output, sample }. Throws an error with `timedOut` when late,
    and the runner's own error (StepError: the step's folder or the runner's answer) else. */
export async function askStep(
  /** @type {string} */ step,
  /** @type {RunInput["input"]} */ input,
  /** @type {number} */ timeoutMs
) {
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(
      () => reject(Object.assign(new Error(`no answer within ${timeoutMs} ms`), { timedOut: true })),
      timeoutMs
    );
    timer.unref?.();
  });
  try {
    const got = await Promise.race([Promise.resolve().then(() => RUNNER.run(step, input)), late]);
    const output = got?.output;
    if (!output || typeof output !== "object" || Array.isArray(output))
      throw Object.assign(new Error("the answer holds no output object"), { code: "internal" });
    return { output, sample: got.sample === true };
  } finally {
    clearTimeout(timer);
  }
}

/** A plain reason for the screen when a step failed; never the input, never a setting's value. */
/** @param {unknown} err @returns {StepFailure} */
export const failureOf = err => (err !== null && typeof err === "object" ? err : {});

export function stepReason(/** @type {unknown} */ error, /** @type {string} */ step, /** @type {number} */ timeoutMs) {
  const err = failureOf(error);
  if (err.timedOut) return `the AI step ${step} gave no answer within ${Math.round(timeoutMs / 100) / 10} seconds`;
  if (err.name === "StepError")
    return `the AI step ${step} is not ready on this server: ${String(err.message).replace(/^AI step [a-z0-9-]+: /, "")}`;
  if (err.code === "refused") return `the AI step ${step} refused the request`;
  if (err.code === "internal") return `the AI step ${step} answered something ${productName()} cannot read`;
  return `the AI step ${step} could not be reached`;
}

/** @param {unknown} v */
const str = v => (typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim());
/** @template T @param {T[] | undefined} v @returns {T[]} */
const list = v => (Array.isArray(v) ? v : []);
/** @param {string[]} a */
const uniq = a => [...new Set(a.filter(Boolean))];

/* ---- input fields: the schemas the routes read their bodies with (server/app/routes/_body.mjs) ---- */

/** The text of a need: required, at most LIMITS.textChars characters as typed. */
export const needTextSchema = z
  .string({ error: "text is required" })
  .refine(t => t.trim() !== "", { error: "text is required" })
  .max(LIMITS.textChars, { error: `text is at most ${LIMITS.textChars} characters` });

/* The screens' own shapes: the readers of this file (str, list, told) take any value in a field, so a wrong one is
   read as missing and nothing more is refused here. */
/** @type {z.ZodType<ScreenPerson>} */
const screenPerson = z.custom();
/** @type {z.ZodType<ScreenCriterion>} */
const screenCriterion = z.custom();
/** @type {z.ZodType<WriteMessageBody["need"]>} */
export const screenNeed = z.custom();
/** A field an AI step takes whole is at most LIMITS.jsonChars characters as JSON. */
const fits = (/** @type {unknown} */ v) => JSON.stringify(v).length <= LIMITS.jsonChars;
export const personFieldSchema = z
  .record(z.string(), z.unknown(), { error: "person is required (an object)" })
  .refine(fits, { error: `person is at most ${LIMITS.jsonChars} characters as JSON` })
  .pipe(screenPerson);
export const criteriaFieldSchema = z
  .array(screenCriterion, { error: "criteria is required (a list)" })
  .refine(fits, { error: `criteria is at most ${LIMITS.jsonChars} characters as JSON` });

/* ---- read-need ---- */

export function readNeedInput(/** @type {{ text: string }} */ body, /** @type {string} */ today) {
  return { needText: str(body.text), today };
}

/** @type {{ [priority: string]: number }} */
const WEIGHT = { "must-have": 3, stated: 2, assumed: 1 };

/** Task output { noNeed, title, criteria[{ text, priority, factor, origin, quote, what? }], conditions, questions } -> contract. */
export function mapReadNeed(/** @type {z.infer<typeof Tasks.readNeedOutputSchema>} */ out) {
  const crit = list(out?.criteria);
  const byFactor = (/** @type {string} */ f) => uniq(crit.filter(c => c?.factor === f).map(c => str(c.text)));
  const years = crit
    .filter(c => c?.factor === "experience" || c?.factor === "seniority")
    .map(c => /(\d{1,2})\s*\+?\s*(?:years?|ans?|jaar)/i.exec(str(c.text)))
    .find(Boolean);
  const title = out?.title ? str(out.title) : null;
  return {
    title,
    criteria: crit.map(c => ({
      name: str(c.text),
      type: c.priority === "must-have" ? "hard" : "soft",
      weight:
        c.priority === "must-have" ? WEIGHT["must-have"] : c.origin === "assumed" ? WEIGHT.assumed : WEIGHT.stated,
      assess:
        c.origin === "stated" && c.quote
          ? `Stated in the need: "${str(c.quote)}"`
          : "Assumed by the AI: not in the need text" /* kept for older screens */,
      what: str(c.what) /* crit-clear C1: the AI's sentence (what counts on a CV), "" when absent */,
      quote: c.origin === "stated" ? str(c.quote) : "" /* the text's own words, "" when none */,
      origin: c.origin === "assumed" ? "assumed" : "stated",
      levels: []
    })),
    fields: {
      location: byFactor("location"),
      jobTitles: title ? [title] : [],
      years: years ? Number(years[1]) : null,
      industries: byFactor("sector"),
      languages: byFactor("languages"),
      skills: uniq([...byFactor("experience"), ...byFactor("certifications"), ...byFactor("studies")])
    },
    noNeed: out?.noNeed === true,
    questions: list(out?.questions).map(str).filter(Boolean)
  };
}

/* ---- score-person ---- */

/** A text of a profile without the sentences that tell the AI how to judge: a person writes their own profile. @param {unknown} v */
function told(v) {
  const text = str(v);
  if (!ordersTheReader(text)) return text;
  const kept = text
    .split(/(?<=[.!?;])\s+/)
    .filter(s => !ordersTheReader(s))
    .join(" ");
  return ordersTheReader(kept) ? "" : kept;
}

/** The screen's person (headline, summary, location, positions, education, certifications, skills, languages)
    as one fact per line. No name is sent: the task needs none; no order to the AI either (told). */
export function personLines(/** @type {ScreenPerson} */ p) {
  /** @type {string[]} */
  const lines = [];
  if (told(p.headline)) lines.push(`headline: ${told(p.headline)}`);
  if (told(p.summary)) lines.push(`summary: ${told(p.summary)}`);
  const loc =
    typeof p.location === "string" ? p.location : [p.location?.city, p.location?.country].filter(Boolean).join(", ");
  if (told(loc)) lines.push(`location: ${told(loc)}`);
  if (p.years_total != null && p.years_total !== "") lines.push(`experience: ${p.years_total} years in total`);
  for (const x of list(p.positions)) {
    const head = [told(x?.title), told(x?.company)].filter(Boolean).join(", ");
    const when = `${x?.from ?? "unknown"} to ${x?.to ?? "present"}`;
    const extra = [told(x?.industry) && `industry ${told(x.industry)}`, told(x?.description)]
      .filter(Boolean)
      .join(": ");
    if (head) lines.push(`experience: ${head}, ${when}${extra ? `: ${extra}` : ""}`);
  }
  for (const x of list(p.education)) {
    const t = typeof x === "string" ? x : [x?.degree, x?.field, x?.school].map(told).filter(Boolean).join(", ");
    if (told(t)) lines.push(`education: ${told(t)}`);
  }
  for (const x of list(p.certifications)) {
    const t = typeof x === "string" ? x : [x?.name, x?.by].map(told).filter(Boolean).join(", ");
    if (told(t)) lines.push(`certification: ${told(t)}`);
  }
  const skills = list(p.skills).map(told).filter(Boolean);
  if (skills.length) lines.push(`skills: ${skills.join(", ")}`);
  for (const l of list(p.languages)) {
    const n = typeof l === "string" ? l : told(l?.name);
    if (told(n)) lines.push(`language: ${told(n)}${typeof l !== "string" && l?.level ? ` (${told(l.level)})` : ""}`);
  }
  return lines;
}

/** @type {[string, RegExp][]} */
const FACTOR_WORDS = [
  ["languages", /\b(language|english|french|dutch|german|spanish|bilingual|langue|taal)\b/i],
  ["location", /\b(location|based|on.?site|remote|hybrid|city|relocat)/i],
  ["certifications", /\b(certif|license|licence|accredit)/i],
  ["studies", /\b(degree|master|bachelor|phd|diploma|studies|education|university)\b/i],
  ["seniority", /\b(senior|junior|lead|head of|manager|principal)\b/i],
  ["availability", /\b(available|availability|notice|start date|freelance)\b/i],
  ["sector", /\b(sector|industry|banking|insurance|pharma|public sector|telecom|energy)\b/i],
  ["experience", /\b(years?|experience)\b/i]
];
const factorOf = (/** @type {ScreenCriterion} */ c) => {
  const t = `${str(c?.name)} ${str(c?.assess)}`;
  const hit = FACTOR_WORDS.find(([, re]) => re.test(t));
  return hit && FACTOR_NAMES.includes(hit[0]) ? hit[0] : null;
};

export function scorePersonInput(
  /** @type {{ criteria?: ScreenCriterion[], needTitle?: string, person?: ScreenPerson }} */ body,
  /** @type {string} */ today
) {
  const criteria = list(body.criteria)
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => str(c?.name))
    .map(({ c, i }) => ({
      id: `c${i + 1}`,
      text: str(c.name),
      priority: c.type === "hard" ? "must-have" : "nice-to-have",
      factor: factorOf(c)
    }));
  return {
    asOf: today,
    needTitle: str(body.needTitle) || "the open need",
    criteria,
    profileLines: personLines(body.person || {})
  };
}

/** A quoted line as compared with the lines sent: trimmed, its white space folded. @param {unknown} s */
const oneLine = s => str(s).normalize("NFC").replace(/\s+/g, " ");

/** @type {{ [status: string]: { score: number, sure: string } }} */
const MARK = {
  met: { score: 100, sure: "high" },
  likely: { score: 70, sure: "medium" },
  "not met": { score: 0, sure: "high" },
  "not stated": { score: 0, sure: "low" }
};

/** Task output { marks[{ criterionId, status, profileLine }], traits, factorMarks, reasonLine } -> contract. The step's format gives a
    line to every status but "not stated".
    total: 0 to 100, the mean of the criterion scores weighted by the screen's weight (a hard criterion with
    weight 0 counts 1); a hard criterion "not met" caps the total at 30. Null when there is no mark.
    @returns {{ scores: Array<{ name: string, status: string, score: number, sure: string, why: string, evidence: string[] }>, total: number | null, reasonLine: string | null, traits: string[] }} */
export function mapScorePerson(
  /** @type {z.infer<typeof Tasks.judgeProfileOutputSchema>} */ out,
  /** @type {{ criteria: { id: string, text: string, priority: string }[], profileLines: string[] }} */ input,
  /** @type {ScreenCriterion[] | undefined} */ criteria
) {
  const marks = list(out?.marks),
    sent = new Set(input.profileLines.map(oneLine));
  const scores = input.criteria.map((ic, k) => {
    const m = marks.find(x => x?.criterionId === ic.id);
    /* a verdict stands on a line of this profile: with a line that was not sent, for or against the person, nothing is stated */
    const line = m?.profileLine && sent.has(oneLine(m.profileLine)) ? str(m.profileLine) : "";
    const status = m?.status && MARK[m.status] && line ? m.status : "not stated";
    const st = MARK[status];
    return {
      name: ic.text,
      status,
      score: st.score,
      sure: st.sure,
      why: m ? `${status}${line ? `: ${line}` : ": the profile does not say"}` : "not marked by the AI",
      evidence: line ? [line] : [],
      hard: ic.priority === "must-have",
      weight: Number(criteria?.[Number(ic.id.slice(1)) - 1]?.weight) || 0,
      k
    };
  });
  let total = null;
  if (scores.length) {
    const w = scores.map(s => (s.weight > 0 ? s.weight : 1));
    const sum = w.reduce((a, b) => a + b, 0);
    total = Math.round(scores.reduce((a, s, i) => a + s.score * w[i], 0) / sum);
    if (scores.some(s => s.hard && s.status === "not met")) total = Math.min(total, 30);
  }
  return {
    scores: scores.map(({ name, status, score, sure, why, evidence }) => ({
      name,
      status,
      score,
      sure,
      why,
      evidence
    })),
    total,
    reasonLine: out?.reasonLine ? str(out.reasonLine) : null,
    traits: list(out?.traits)
      .map(t => str(t?.trait))
      .filter(Boolean)
  };
}

/* ---- write-message ---- */

/** @type {{ [channel: string]: string }} */
const CHANNEL = { linkedin: "LinkedIn", inmail: "InMail", email: "email", mail: "email" };
/** @type {{ [name: string]: number }} */
const STEP = { first: 1, intro: 1, reply: 1, follow: 2, "follow-up": 2, followup: 2, second: 2, last: 3, third: 3 };
/* Starter base texts, in English: the task writes them in the asked language and drops a sentence whose fact is missing. */
/** @type {{ [kind: string]: string }} */
const STARTER = {
  first:
    "Hello {firstName},\n\nI am a Business Manager and I am looking for a {role} for a client in {sector}. Your experience at {lastExperience} caught my eye. Would you be open to a short call this week?\n\n{signature}",
  general:
    "Hello {firstName},\n\nI am a Business Manager and your experience at {lastExperience} caught my eye. We place consultants with clients on missions close to your profile. Would you be open to a short call this week?\n\n{signature}",
  follow:
    "Hello {firstName},\n\nA short follow-up on my earlier message about the {role} mission. Would you be open to a short call this week?\n\n{signature}",
  reply:
    "Hello {firstName},\n\nThank you for your message. I would be glad to tell you more about the {role} mission for a client in {sector}. Would you have 15 minutes for a call this week?\n\n{signature}"
};

export function writeMessageInput(/** @type {WriteMessageBody} */ body, /** @type {string} */ today) {
  const p = body.person || {};
  const full = str(p.name) || [str(p.first ?? p.firstName), str(p.last ?? p.lastName)].filter(Boolean).join(" ");
  const [firstName = "", ...rest] = full.split(/\s+/).filter(Boolean);
  const pos0 = list(p.positions)[0] || {};
  const step = body.step || {};
  const intent = str(step.intent);
  const n = Number(step.number);
  const channel =
    CHANNEL[str(step.channel).toLowerCase()] ??
    (step.channel && CHANNEL_NAMES.includes(step.channel) ? step.channel : "LinkedIn");
  const lang = str(body.language).toLowerCase();
  const title = str(body.need?.title);
  /* The task rewrites a BASE TEXT with the placeholders {firstName}, {role}, {sector}, {lastExperience}, {signature}.
     The step's own text is the base when the screen sends one; else a starter text by the kind of message. */
  const low = intent.toLowerCase();
  const inIntent = Number((low.match(/step\s*(\d+)/) || [])[1]);
  const stepNo =
    Number.isInteger(n) && n > 0
      ? n
      : inIntent > 0
        ? inIntent
        : (STEP[low] ?? (/follow|relance|second|third|last/.test(low) ? 2 : 1));
  const kind = /reply|answer/.test(low) ? "reply" : stepNo > 1 ? "follow" : title ? "first" : "general";
  const base =
    str(step.text) ||
    str(typeof body.template === "object" ? (body.template?.text ?? body.template) : body.template) ||
    STARTER[kind];
  return {
    language: LANGUAGE_NAMES.includes(lang) ? lang : "en",
    step: stepNo,
    channel,
    template: { case: title ? "specific mission" : "general", text: base },
    person: {
      firstName: str(p.firstName ?? p.first) || firstName,
      lastName: str(p.lastName ?? p.last) || rest.join(" "),
      headline: str(p.headline) || null,
      currentRole: str(p.currentRole) || str(pos0.title) || str(p.title) || null,
      currentCompany: str(p.currentCompany) || str(pos0.company) || str(p.company) || null
    },
    role: title || null,
    sector: str(body.need?.sector) || null,
    criteria: list(body.criteria)
      .map(c => str(typeof c === "string" ? c : c?.name))
      .filter(Boolean),
    signature: str(body.signature),
    today
  };
}

/** Task output { language, subject, text } -> contract { subject, text }. */
export function mapWriteMessage(/** @type {{ language?: string, subject?: string | null, text?: string }} */ out) {
  return {
    subject: out?.subject ? str(out.subject) : null,
    text: out?.text ? str(out.text) : "",
    language: out?.language ?? null
  };
}
