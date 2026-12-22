/* Pure step of every People read: the raw people of a need (one jsonb row each, from PEOPLE_JSON) become
   the rows a screen shows, in the domain's order.

   In: need (head or null), people (raw), crm (raw CRM rows of the need's unit).
   Order: the domain's `orderPeople` (score desc, null last; must-haves met; likely; person id), on the
   main list and, separately, on the ruled-out list (its own ranks).
   Out: { rows, ruledOut, crm, counts }. */

/** @import { PeopleArgs, ListRaw, RecordRaw, RawPerson } from "./read-statement.mjs" */
/** @import { ListData } from "./read-statement.mjs" */
import { markCounts, orderPeople } from "../../domain/ranking/order.mjs";
import { thinProfile } from "../../domain/ranking/thin-profile.mjs";
import { RULE_REASONS, RULES } from "../../domain/ranking/constants.mjs";

/** The seed writes the client rule as "works at a client"; the domain as "works-at-client". Both read the same. */
const AT_CLIENT_RULES = new Set([RULES.atClient, "works at a client"]);
const MUST_HAVE_RULES = new Set([RULES.mustHave, "must-have contradicted"]);

/** @param {string} rule @param {string} reason */
export function ruleText(rule, reason) {
  if (AT_CLIENT_RULES.has(rule)) return RULE_REASONS.atClient;
  if (MUST_HAVE_RULES.has(rule)) return RULE_REASONS.mustHave;
  return reason;
}

export const statusOf = (/** @type {string | null} */ decision) =>
  decision === "keep" ? "Kept" : decision === "skip" ? "Skipped" : "To review";

/** @param {RawPerson} raw @param {NonNullable<ListData["need"]>} need */
function shapeOne(raw, need) {
  const criteria = need ? need.criteria : [];
  const { mustHavesMet, likely } = markCounts({ criteria, marks: raw.marks });
  const { thin, notStated } = thinProfile({ marks: raw.marks });
  const sources = [...raw.sources];
  if (raw.crm && !sources.includes("CRM")) sources.push("CRM");
  const ruledOut = raw.ruledOut
    ? { ...raw.ruledOut, ruleText: ruleText(raw.ruledOut.rule, raw.ruledOut.reason) }
    : null;
  return {
    personId: raw.person.id,
    score: raw.score,
    mustHavesMet,
    likely,
    row: {
      person: raw.person,
      needId: need.id,
      reasonLine: raw.reasonLine,
      score: raw.score,
      marks: raw.marks,
      sources,
      decision: raw.decision,
      stage: raw.stage,
      lastContactAt: raw.lastContactAt,
      lastContactBy: raw.lastContactBy ?? null,
      ruledOutReason: ruledOut && !ruledOut.broughtBack ? ruledOut.ruleText : null,
      sample: raw.sample,
      status: statusOf(raw.decision),
      decisionReason: raw.decisionReason,
      decisionBy: raw.decisionBy,
      decisionAt: raw.decisionAt,
      ruledOut,
      crm: raw.crm,
      mustHavesMet,
      likely,
      notStated,
      thin,
      traits: raw.traits,
      factorMarks: raw.factorMarks
    }
  };
}

/** @param {ReturnType<typeof shapeOne>[]} items */
const ranked = items => orderPeople(items).map(it => ({ ...it.row, rank: it.rank }));

/** @param {{ need: ListData["need"], people: RawPerson[], crm: ListData["crm"] }} args */
export function shapeList({ need, people, crm }) {
  if (!need)
    return {
      rows: [],
      ruledOut: [],
      crm: [],
      counts: { all: 0, toReview: 0, kept: 0, skipped: 0, ruledOut: 0, crm: 0 },
      extras: new Map()
    };
  const all = people.map(raw => shapeOne(raw, need));
  const main = all.filter(it => !it.row.ruledOut || it.row.ruledOut.broughtBack);
  const out = all.filter(it => it.row.ruledOut);
  const rows = ranked(main);
  const extras = new Map(
    people.map(raw => [raw.person.id, { stageDates: raw.stageDates, interviewAt: raw.interviewAt }])
  );
  return {
    rows,
    ruledOut: ranked(out),
    crm,
    counts: {
      all: rows.length,
      toReview: rows.filter(r => r.status === "To review").length,
      kept: rows.filter(r => r.status === "Kept").length,
      skipped: rows.filter(r => r.status === "Skipped").length,
      ruledOut: out.filter(it => !it.row.ruledOut?.broughtBack).length,
      crm: crm.length
    },
    extras
  };
}
