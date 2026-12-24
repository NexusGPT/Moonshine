/* Who no search brings back, in words: the team's rules of contact. */
import type { Needs } from "../../../../src/screen-types.ts";
import { answerOf } from "../read-ahead.ts";
import { O01TEAM } from "../screen-team.ts";

/** what the settings start with (GET /api/v3/rules/contact), until the Team screen changes it */
function start() {
  const { status, responseText } = answerOf("/api/v3/rules/contact"),
    a = status === 200 ? JSON.parse(responseText || "{}") : {};
  return {
    days: Number.isInteger(a.daysBetweenContacts) ? a.daysBetweenContacts : 30,
    own: a.contactOwnClientsPeople === true
  };
}
export function leftOut(X: Needs): string[] {
  if (!X.real) return X.groups.find(g => g.id === "rules")?.exc ?? [];
  const { wait, cliEdited, clients } = O01TEAM.rules(),
    first = start(),
    own = cliEdited ? !clients?.length : first.own;
  return [
    ...(own ? [] : ["A person at a client we have ruled out"]),
    `A person a colleague contacted in the last ${wait ?? first.days} days`
  ];
}
