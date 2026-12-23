// Test inputs: the invented people and clients of journeys/fixtures/app (read only), plus small builders.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { FACTORS } from "../../../../../src/contracts/index.ts";

const root = fileURLToPath(new URL("../../../../../", import.meta.url));
const readJson = (rel: string) => JSON.parse(readFileSync(`${root}${rel}`, "utf8"));

/** The 12 invented people of the LinkedIn data sample (C2). */
export const fixturePeople = () => readJson("journeys/fixtures/app/people-search-contract-manager.json").people;
/** The 3 invented clients (C3). */
export const fixtureClients = () => readJson("journeys/fixtures/app/clients.json").clients;

/** Eight factor marks in the order of FACTORS. `given` maps a factor to its mark; a factor not given is null (no fact). */
export const factorMarks = (given: Partial<Record<string, number | null>>) =>
  FACTORS.map(factor => {
    const mark = given[factor] ?? null;
    return mark === null
      ? { factor, mark: null, basisLine: null }
      : { factor, mark, basisLine: `${factor}: invented line` };
  });

/** One factor-level row per factor of `levels`; `setBy` defaults to 'member' (the level's default weight counts). */
export const factorLevels = (
  levels: Record<string, string>,
  setBy: "model" | "member" = "member",
  weights: Record<string, number> = {}
) =>
  Object.entries(levels).map(([factor, importance]) => ({
    id: `fl-${factor}`,
    needId: "need-test",
    factor,
    importance,
    weight: weights[factor] ?? 0,
    setBy,
    sample: true
  }));

/** A mark with an invented profile line (null for `not stated`). */
export const mark = (criterionId: string, status: import("../must-have-contradicted.ts").Mark["status"]) => ({
  criterionId,
  status,
  profileLine: status === "not stated" ? null : `experience: invented line for ${criterionId}`
});

/** A plain person for rankNeed: no client job, no notice, no message. */
export const plainPerson = (id: string, over: Partial<import("../../ranking/rank-need.ts").PersonInput> = {}) => ({
  id,
  experiences: [{ title: "Contract Manager", company: "Invented Fennimoor BV", endDate: null }],
  notice: null,
  marks: [],
  factorMarks: factorMarks({ experience: 3 }),
  messages: [],
  ...over
});
