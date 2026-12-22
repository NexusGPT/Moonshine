// The hard rules applied to one person for one need. Only these two rules set a person aside;
// a warning mark never does (ranking/warnings/*).
import { worksAtClient } from "./works-at-client.ts";
import { mustHaveContradicted } from "./must-have-contradicted.ts";

export type Hit = NonNullable<ReturnType<typeof worksAtClient>> | NonNullable<ReturnType<typeof mustHaveContradicted>>;
/**
 * In: the person (id, experiences, marks), the need's criteria, the client list, and the ids of the
 * people a member brought back for this need (`ruled-out.broughtBack` not null).
 * Computation: rule (a) works-at-client, then rule (b) must-have-contradicted; every hit is listed in that order.
 * A brought-back person is never set aside: the member's return holds on the next search ("Leave out, allow return").
 * Out: `{ setAside: false, broughtBack, hits }` or `{ setAside: true, rule, reason, hits }`, where rule and
 * reason are the first hit's (the row written to `ruled-out`).
 */
export const setAside = ({
  person,
  criteria,
  clients,
  broughtBack
}: {
  person: {
    id: string;
    experiences: import("./works-at-client.ts").Experience[];
    marks: import("./must-have-contradicted.ts").Mark[];
  };
  criteria: import("./must-have-contradicted.ts").Criterion[];
  clients: import("./works-at-client.ts").Client[];
  broughtBack: Iterable<string>;
}):
  | { setAside: false; broughtBack: boolean; hits: Hit[]; rule?: undefined; reason?: undefined }
  | { setAside: true; rule: string; reason: string; hits: Hit[] } => {
  const hits = [
    worksAtClient({ experiences: person.experiences, clients }),
    mustHaveContradicted({ criteria, marks: person.marks })
  ].filter(h => h !== null);
  const returned = new Set(broughtBack).has(person.id);
  if (hits.length === 0 || returned) return { setAside: false, broughtBack: returned, hits };
  return { setAside: true, rule: hits[0].rule, reason: hits[0].reason, hits };
};
