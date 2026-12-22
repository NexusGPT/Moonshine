// The list of one need: who is set aside by a rule, the score, the warning marks, and the order.
import { setAside } from "../hard-rules/set-aside.ts";
import { scorePerson } from "./score.ts";
import { orderPeople, markCounts } from "./order.ts";
import { thinProfile } from "./thin-profile.ts";
import { colleagueMessageThisMonth } from "./warnings/colleague-message.ts";
import { longNotice } from "./warnings/long-notice.ts";

export type PersonInput = {
  id: string;
  experiences: import("../hard-rules/works-at-client.ts").Experience[];
  notice: string | null;
  marks: import("../hard-rules/must-have-contradicted.ts").Mark[];
  factorMarks: import("./score.ts").FactorMark[];
  messages: { at: string; direction: "in" | "out"; memberId: string | null }[];
};

/**
 * In: the people of the need (facts, the evaluation's marks and factor marks, their messages), the need's
 * criteria and factor-level rows, the client list, the brought-back person ids, the viewing member, now, time zone.
 * Computation, per person: setAside (hard rules) → if set aside, a `ruledOut` row; else scorePerson, markCounts,
 * thinProfile and the two warning marks; then orderPeople over the kept rows.
 * Warning marks and the thin flag never change who is kept, the score or the order.
 * Out: `{ ranked: [{ personId, rank, score, factors, mustHavesMet, likely, thin, notStated, warnings, broughtBack }],
 * ruledOut: [{ personId, rule, reason, hits }] }`; ruledOut sorted by person id.
 */
export const rankNeed = ({
  people,
  criteria,
  factorLevels,
  clients,
  broughtBack,
  viewerMemberId,
  now,
  timeZone
}: {
  people: PersonInput[];
  criteria: import("../hard-rules/must-have-contradicted.ts").Criterion[];
  factorLevels: import("./score.ts").FactorLevel[];
  clients: import("../hard-rules/works-at-client.ts").Client[];
  broughtBack: string[];
  viewerMemberId: string;
  now: string;
  timeZone: string;
}) => {
  const rowOf = (person: PersonInput, wasBroughtBack: boolean) => {
    const { value, factors } = scorePerson({ factorMarks: person.factorMarks, factorLevels });
    const warnings = [
      colleagueMessageThisMonth({ messages: person.messages, viewerMemberId, now, timeZone }),
      longNotice({ notice: person.notice })
    ].filter(w => w !== null);
    return {
      personId: person.id,
      score: value,
      factors,
      ...markCounts({ criteria, marks: person.marks }),
      ...thinProfile({ marks: person.marks }),
      warnings,
      broughtBack: wasBroughtBack
    };
  };
  const kept: ReturnType<typeof rowOf>[] = [];
  const ruledOut: ({ personId: string } & Pick<
    Extract<ReturnType<typeof setAside>, { setAside: true }>,
    "rule" | "reason" | "hits"
  >)[] = [];
  for (const person of people) {
    const verdict = setAside({ person, criteria, clients, broughtBack });
    if (verdict.setAside) {
      ruledOut.push({ personId: person.id, rule: verdict.rule, reason: verdict.reason, hits: verdict.hits });
      continue;
    }
    kept.push(rowOf(person, verdict.broughtBack));
  }
  ruledOut.sort((a, b) => (a.personId < b.personId ? -1 : a.personId > b.personId ? 1 : 0));
  return { ranked: orderPeople(kept), ruledOut };
};
