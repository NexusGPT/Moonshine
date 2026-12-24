/* The people of a search in the order the page lists them. */
import type { App, Person, SearchRec } from "../../../../src/screen-types.ts";
import { R, data, sc } from "./base.ts";
import { noContact } from "./crm.ts";
import { best, rankOf } from "./own.ts";
import { nm } from "./person.ts";
import { RD, RDH } from "./reads.ts";

/** the order before the score: 0 every must-have is met, 1 one is to check, 2 one is failed */
export const mustRankOf = (K: App, p: Person) => {
  /* a person whose record is not read yet, or was read in a round still going, stays in place until the end */
  if ((p.lite && p.vendor === "renidly") || RDH.has(p)) return 0;
  const X = data(K);
  return X.critOK() ? X.model.mustRank(p) : 0;
};
export const isOut = (K: App, p: Person) => mustRankOf(K, p) === 2;
/** people of the search who are not out of its list */
export const inList = (K: App, S: SearchRec) => S.people.filter(p => !isOut(K, p)).length;

/** the criteria of the open search; in the sample, with the change of the chat when it is applied */
export const critOf = (S: SearchRec) =>
  S.k === "a" && R.chg === 1 ? S.crit.map(g => (g.id === "loc" ? { ...g, inc: ["Brussels", "Antwerp"] } : g)) : S.crit;
const nearBelgium = (K: App, p: Person) => /brussel|antwerp|anvers|bruxelles/i.test(`${K.city(p)} ${p.location || ""}`);

export function rowsOf(K: App, S: SearchRec) {
  const rows = S.k === "a" && R.chg === 1 ? S.people.filter(p => nearBelgium(K, p)) : S.people.slice(),
    ord = RD.get(S)?.end === false ? RD.get(S)?.ord : null;
  /* the order holds while the full records are read */
  if (ord) return rows.sort((x, y) => (ord.get(x) ?? ord.size) - (ord.get(y) ?? ord.size));
  if (best(K, S)) return rows.sort((x, y) => rankOf(S, x) - rankOf(S, y));
  const first = (p: Person) => [
    Number(noContact(K, p)),
    Number(nm(p)),
    mustRankOf(K, p),
    -Number(!!p.bo?.overdue),
    -(sc(K, p) || 0)
  ];
  const at = new Map(rows.map(p => [p, first(p)] as const)),
    of = (p: Person) => at.get(p) ?? [];
  return rows.sort((x, y) => {
    const b = of(y);
    return of(x).reduce((d, v, i) => d || v - b[i], 0);
  });
}
