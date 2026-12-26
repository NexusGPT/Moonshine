/* Who is in a need, by the identities it stores: "bo:" + the CRM's id of a person, else "id:" + their own id. A place in the list of people counts in the sample only, where that list never changes. */
import type { Need, Person } from "../../../src/screen-types.ts";

type Known = Pick<Person, "id" | "bo">;
type Stored = string | number;
const has = (v: unknown) => v != null && v !== "";

export const whoOf = (p: Known) => (!p ? null : has(p.bo?.id) ? `bo:${p.bo?.id}` : has(p.id) ? `id:${p.id}` : null);
export const isWho = (v: Stored) => typeof v === "string" && /^(bo|id):./.test(v);
export const isPlace = (v: Stored) =>
  (typeof v === "number" && Number.isInteger(v) && v >= 0) || (typeof v === "string" && /^\d+$/.test(v));

/** What a need may have stored for a person: one linked to the CRM after they were added still stands there under their own id. */
const storedAs = (p: Known): Stored[] => [whoOf(p), has(p.id) ? `id:${p.id}` : null].filter(v => v !== null);
const nameIn = (a: NonNullable<Need["added"]>[number]) => (a && typeof a === "object" ? a.who || a.id : a);

/** the added entry of a person on a need (any stored shape), or null */
export function addedOf(n: Pick<Need, "added">, p: Known) {
  if (!p || !Array.isArray(n?.added)) return null;
  const as = new Set([...storedAs(p), String(p.id ?? "")]);
  return n.added.find(a => has(nameIn(a)) && as.has(String(nameIn(a)))) ?? null;
}

/** The places in `all` of the people of a need, the ones taken out of it left out, and those removed from the app (`removed`: by their own id).
    In the sample, its first need with no list holds everyone. */
export function memberPlaces(
  all: Known[],
  n: Pick<Need, "people" | "added" | "gone" | "i">,
  real: boolean,
  removed: object = {}
): number[] {
  const list = Array.isArray(n.people) ? n.people : !real && n.i === 0 ? null : [],
    gone = Array.isArray(n.gone) ? n.gone : [],
    placed = (l: Stored[]) => new Set(real ? [] : l.filter(isPlace).map(Number)),
    at = placed(list ?? []),
    goneAt = placed(gone),
    who = new Set<Stored>((list ?? []).filter(isWho)),
    goneWho = new Set(gone.filter(isWho));
  for (const a of Array.isArray(n.added) ? n.added : []) {
    const v = nameIn(a);
    if (v != null && v !== "") who.add(isWho(v) ? v : `id:${v}`);
  }
  return all.flatMap((p, i) => {
    if (!p || Object.hasOwn(removed, String(p.id)) || goneAt.has(i)) return [];
    const as = storedAs(p);
    return (!list || at.has(i) || as.some(v => who.has(v))) && !as.some(v => goneWho.has(v)) ? [i] : [];
  });
}
