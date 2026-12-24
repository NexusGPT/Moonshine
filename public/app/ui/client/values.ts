/* What each team of a client values, read from the newest need made for it here, and why it says no. */
import type { Need } from "../../../../src/screen-types.ts";
import { O01REASON } from "../reason.ts";
import { O01NEED } from "../screen-need.ts";
import { NOTEAM, flat, same, teamSaid } from "./record.ts";
import type { Tally } from "./answers.ts";
import type { Visit } from "./types.ts";

export const teamOf = (team: string | null | undefined) => teamSaid(team) || NOTEAM;
/** the newest need of a team: the last one made */
export const newestOf = (v: Visit, team: string): Need | undefined =>
  v.needs
    .filter(n => flat(teamOf(v.rec.needs.find(r => same(n, r))?.team ?? n.clientTeam)) === flat(team))
    .sort((a, b) => v.X.needs.indexOf(b) - v.X.needs.indexOf(a))[0];

type Crit = { name: string; must: boolean; w: number };
/** the criteria of a need: the live ones when it is the open need, else those kept with its last choice */
function criteriaOf(v: Visit, n: Need): Crit[] {
  const m = v.X.model;
  if (v.X.open === n && m?.crit?.length)
    return m.crit.map(x => ({ name: x.name, must: !!x.must, w: x.must ? 0 : Number(m.S.w[x.id] ?? 0) }));
  const last = O01REASON.choices(O01NEED.key(n)).findLast(c => c.was?.crit?.length);
  return (last?.was.crit ?? []).map(x => ({ name: x.name, must: x.kind === "must", w: Number(x.w) || 0 }));
}
/** the weights as shares of 100, the largest first, and the must-haves */
export function valuesOf(v: Visit, n: Need): { must: string[]; shares: Tally } {
  const all = criteriaOf(v, n),
    scored = all.filter(x => !x.must && x.w > 0).sort((a, b) => b.w - a.w || a.name.localeCompare(b.name)),
    sum = scored.reduce((a, x) => a + x.w, 0);
  let left = 100;
  return {
    must: all.filter(x => x.must).map(x => x.name),
    shares: scored.map((x, i) => {
      const share = i === scored.length - 1 ? left : Math.round((100 * x.w) / sum);
      left -= share;
      return [x.name, share];
    })
  };
}
