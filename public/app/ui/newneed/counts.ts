/* How many people match the search of a new need, and the request it is asked with. A count is a number only and spends nothing. */
import type { NewNeedSearch } from "../../../../src/screen-types-answers.ts";
import { O01X } from "../data.ts";
import { nothingConnected, notReady } from "../not-connected.ts";
import { listVal, pdlBody } from "../searches/body.ts";
import { fieldsOf, required, wordsOf, type Fields } from "./search.ts";
import { S, draw, real } from "./state.ts";

/** no service to run a search on: what stands in the place of what would run or count it */
export const noSource = () => (real() && notReady("crm") ? nothingConnected("people-search") : null);

/** SAMPLE: the invented count of the invented search */
export const SAMPLE = { people: 1240, crm: 93 };

/** the fields as the people search takes them: a place or a language that is not one of its own is left out and named */
export function askedFields(s: NewNeedSearch) {
  const fields = fieldsOf(s),
    out: string[] = [];
  for (const id of ["loc", "lang"]) {
    if (!fields[id]) continue;
    const inc = fields[id].inc.flatMap(v => {
      const known = listVal(id, v);
      if (!known) out.push(v);
      return known ? [known] : [];
    });
    if (inc.length) fields[id] = { inc };
    else delete fields[id];
  }
  return { fields, out };
}
/** the one request of these fields, for a count and for a run: the Searches screen's own, so the need's place comes in the same way */
export const bodyOf = (fields: Fields, at: number | null, place: string) =>
  pdlBody({
    crit: Object.entries(fields).map(([id, v]) => ({
      id,
      l: id,
      ic: "",
      inc: v.inc,
      exc: v.exc ?? [],
      range: v.range ? [v.range.min, v.range.max] : null
    })),
    kg: null,
    ...(at == null ? {} : { at }),
    needPlace: place
  });
export async function countPeople(fields: Fields, place = S.place ?? ""): Promise<{ n: number | null; why: string }> {
  if (notReady("people-search")) return { n: null, why: "No people search is connected" };
  try {
    const r = await fetch("/api/v3/people-search/count", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ criteria: bodyOf(fields, null, place).criteria })
    });
    const a = r.ok ? await r.json() : null;
    if (a?.total != null && Number.isFinite(Number(a.total))) return { n: Number(a.total), why: "" };
    return { n: null, why: a?.why || "The people search gave no count" };
  } catch {
    return { n: null, why: "The people search did not answer" };
  }
}
/** the CRM's own total for the first words of the search; null when it gives none */
async function countCrm(words: string) {
  const { crm } = O01X;
  if (!words) return 0;
  if (typeof crm.people !== "function" || crm.available === false) return null;
  try {
    const a = await crm.people({ kind: "candidates", q: words, page: 1 });
    return a && a.available !== false && Number.isFinite(Number(a.total)) ? Number(a.total) : null;
  } catch {
    return null;
  }
}

type Counts = { people: number | null; crm: number | null; busy: boolean; why: string; out: string[] };
export const N: Counts = { people: 0, crm: 0, busy: false, why: "", out: [] };
let sig = "",
  timer: ReturnType<typeof setTimeout> | undefined;
/** counts again 0.4 s after the last change of the search; the answer for an older search is dropped */
export function recount() {
  const { fields, out } = S.srch ? askedFields(S.srch) : { fields: {}, out: [] };
  N.out = out;
  if (!real()) {
    const some = S.srch ? SAMPLE : { people: 0, crm: 0 };
    return void Object.assign(N, some);
  }
  const words = S.srch
      ? required(S.srch)
          .map(g => wordsOf(g)[0]?.word)
          .filter(Boolean)
          .slice(0, 3)
          .join(" ")
      : "",
    now = JSON.stringify([fields, words, notReady("people-search")]);
  if (now === sig) return;
  sig = now;
  clearTimeout(timer);
  if (!Object.keys(fields).length) return void Object.assign(N, { people: 0, crm: 0, busy: false, why: "" });
  N.busy = true;
  timer = setTimeout(async () => {
    const [people, crm] = await Promise.all([countPeople(fields), countCrm(words)]);
    if (sig !== now) return;
    Object.assign(N, { people: people.n, crm, busy: false, why: people.why });
    draw();
  }, 400);
}
