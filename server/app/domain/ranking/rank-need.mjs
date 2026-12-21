// The list of one need: who is set aside by a rule, the score, the warning marks, and the order.
import { setAside } from "../hard-rules/set-aside.mjs";
import { scorePerson } from "./score.mjs";
import { orderPeople, markCounts } from "./order.mjs";
import { thinProfile } from "./thin-profile.mjs";
import { colleagueMessageThisMonth } from "./warnings/colleague-message.mjs";
import { longNotice } from "./warnings/long-notice.mjs";

/**
 * @typedef {{
 *   id: string,
 *   experiences: import('../hard-rules/works-at-client.mjs').Experience[],
 *   notice: string | null,
 *   marks: import('../hard-rules/must-have-contradicted.mjs').Mark[],
 *   factorMarks: import('./score.mjs').FactorMark[],
 *   messages: { at: string, direction: 'in' | 'out', memberId: string | null }[],
 * }} PersonInput
 */

/**
 * In: the people of the need (facts, the evaluation's marks and factor marks, their messages), the need's
 * criteria and factor-level rows, the client list, the brought-back person ids, the viewing member, now, time zone.
 * Computation, per person: setAside (hard rules) → if set aside, a `ruledOut` row; else scorePerson, markCounts,
 * thinProfile and the two warning marks; then orderPeople over the kept rows.
 * Warning marks and the thin flag never change who is kept, the score or the order.
 * Out: `{ ranked: [{ personId, rank, score, factors, mustHavesMet, likely, thin, notStated, warnings, broughtBack }],
 *         ruledOut: [{ personId, rule, reason, hits }] }`; ruledOut sorted by person id.
 * @param {{
 *   people: PersonInput[],
 *   criteria: import('../hard-rules/must-have-contradicted.mjs').Criterion[],
 *   factorLevels: import('./score.mjs').FactorLevel[],
 *   clients: import('../hard-rules/works-at-client.mjs').Client[],
 *   broughtBack: string[],
 *   viewerMemberId: string,
 *   now: string,
 *   timeZone: string,
 * }} input
 */
export const rankNeed = ({ people, criteria, factorLevels, clients, broughtBack, viewerMemberId, now, timeZone }) => {
  const kept = [];
  const ruledOut = [];
  for (const person of people) {
    const verdict = setAside({ person, criteria, clients, broughtBack });
    if (verdict.setAside) {
      ruledOut.push({ personId: person.id, rule: verdict.rule, reason: verdict.reason, hits: verdict.hits });
      continue;
    }
    const { value, factors } = scorePerson({ factorMarks: person.factorMarks, factorLevels });
    const warnings = [
      colleagueMessageThisMonth({ messages: person.messages, viewerMemberId, now, timeZone }),
      longNotice({ notice: person.notice })
    ].filter(w => w !== null);
    kept.push({
      personId: person.id,
      score: value,
      factors,
      ...markCounts({ criteria, marks: person.marks }),
      ...thinProfile({ marks: person.marks }),
      warnings,
      broughtBack: verdict.broughtBack
    });
  }
  ruledOut.sort((a, b) => (a.personId < b.personId ? -1 : a.personId > b.personId ? 1 : 0));
  return { ranked: orderPeople(kept), ruledOut };
};
