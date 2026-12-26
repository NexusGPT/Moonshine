/* Who can join a sequence, who is ticked at first, and what is said once they are in. */
import type { Seq } from "./types.ts";

const RANK = ["active", "paused", "draft"];
/** the sequences these people can still join: not archived, for a need that is open, not holding all of them; the running ones first */
export const joinable = <S extends Pick<Seq, "id" | "state">>(
  list: S[],
  enrolled: { [sequenceId: string]: string[] },
  personIds: (string | number)[],
  closed: (s: S) => boolean
) =>
  list
    .filter(s => RANK.includes(s.state) && !closed(s) && !personIds.every(id => enrolled[s.id]?.includes(String(id))))
    .sort((a, b) => RANK.indexOf(a.state) - RANK.indexOf(b.state));

/** what happens next to `n` people who just joined; `first` says when step 1 goes */
export function joinedSaid(n: number, s: Pick<Seq, "name" | "state">, first: string) {
  if (!n) return `Already in ${s.name}`;
  const who = `${n} ${n === 1 ? "person" : "people"} added to ${s.name}.`;
  return s.state === "active"
    ? `${who} ${first}`
    : `${who} Nothing goes until you start it: it is ${s.state === "draft" ? "a draft" : "paused"}`;
}

/** the people a sequence offers: those of its need first, the selected ones before the others, then the highest score;
 *  never one marked Do not contact. `step` is the step of a person on the need, undefined when they are not in it */
export function offeredOf<P extends { score?: number | null }, N>(
  people: P[],
  need: N | null,
  step: (n: N, p: P) => number | undefined,
  canContact: (p: P) => boolean
) {
  const at = (p: P) => (need ? step(need, p) : undefined),
    rank = (s: number | undefined) => (s === 1 ? 0 : s === undefined ? 2 : 1);
  return people
    .filter(canContact)
    .map(p => ({ p, s: at(p) }))
    .sort((a, b) => rank(a.s) - rank(b.s) || (b.p.score ?? 0) - (a.p.score ?? 0))
    .map(({ p, s }) => ({ p, step: s }));
}
