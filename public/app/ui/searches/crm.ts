/* A search of the CRM by its words: a page of at most 50 people. A CRM that is read live gives each one in full behind the list, ten
   at a time (two CRM calls each); any other is searched in its copy. Nothing is written to the CRM. */
import type { App, CrmLine, Person, SearchRec } from "../../../../src/screen-types.ts";
import { O01COPY } from "../copy.ts";
import { closed } from "../search-asked.ts";
import { R, again, clock, data, shown } from "./base.ts";
import { put } from "./keep.ts";
import { best, runBest } from "./own.ts";
import { endState } from "./run.ts";

const PAGE = 50,
  reads = new Set<string | number>(),
  queue: { K: App; S: SearchRec; id: string | number }[] = [];
let going = 0,
  drawing: ReturnType<typeof setTimeout> | undefined;

/** the words sent: those written, else the titles and the first skills of the search */
export const wordsOf = (S: SearchRec) => {
  if (S.bq != null) return S.bq;
  const pick = (id: string) => S.crit.find(c => c.id === id)?.inc ?? [];
  return [...pick("titles"), ...pick("skills").slice(0, 3)].join(" ").replace(/\s+/g, " ").trim().slice(0, 200);
};
/** many answers in a row give one drawing */
const soon = (K: App) => {
  clearTimeout(drawing);
  drawing = setTimeout(() => shown() && again(K), 80);
};
export const peopleOf = (K: App, lines: CrmLine[]) =>
  lines.map(l => K.P.find(p => p?.bo && p.bo.id === l.id) || data(K).crm.toPerson(l));
/** the person is being read in full */
export const isReading = (p: Person) => !!p.bo?.id && reads.has(p.bo.id);
export const noContact = (K: App, p: Person) => data(K).canContact?.(p) === false;

export async function runWords(K: App, S: SearchRec, page = 1) {
  if (R.bAsk) return;
  R.bErr = "";
  R.bAsk = true;
  soon(K);
  const { crm } = data(K),
    q = wordsOf(S);
  const a: Awaited<ReturnType<typeof crm.people>> | null = await (crm.available
    ? crm.people({ kind: S.bkind || "candidates", q, page, withinDays: S.bdays || undefined })
    : O01COPY.people({ q, kind: "candidate", limit: PAGE, offset: (page - 1) * PAGE }, "search-words")
  ).catch(() => null);
  R.bAsk = false;
  if (!a || a.available === false || !Array.isArray(a.people)) {
    R.bErr = a?.reason || "The CRM did not answer";
    R.bRetry = page;
    return soon(K);
  }
  const had = page > 1 ? S.blines || [] : [],
    seen = new Set(had.map(l => l.id));
  S.blines = [...had, ...a.people.filter(l => l?.id && !seen.has(l.id)).slice(0, PAGE)];
  S.btotal = Number.isFinite(Number(a.total)) ? Number(a.total) : S.blines.length;
  S.bpage = page;
  S.last = clock();
  S.people = peopleOf(K, S.blines);
  S.found = S.people.length;
  S.pool = S.btotal;
  endState(S, "done");
  put(K, S, ["blines", "btotal", "bpage", "bq", "bkind", "last", "found", "state"]);
  readAll(K, S);
  soon(K);
}
/** the search of the CRM, by the way it goes by */
export function runCrm(K: App, S: SearchRec) {
  if (closed(S)) return;
  if (best(K, S)) runBest(K, S);
  else runWords(K, S);
}

export function readAll(K: App, S: SearchRec) {
  for (const { bo, bfull } of S.people)
    if (bo?.id && !bfull && !reads.has(bo.id)) {
      reads.add(bo.id);
      queue.push({ K, S, id: bo.id });
    }
  pump();
}
function pump() {
  while (going < 10) {
    const t = queue.shift();
    if (!t) return;
    const { crm } = data(t.K);
    going++;
    crm
      .person(t.id)
      .then(a => {
        const whole = a?.person && a.available !== false ? crm.add(a.person) : null;
        if (whole) whole.bfull = true;
        t.S.people = t.S.people.map(p => (whole && p?.bo?.id === t.id ? whole : p));
      })
      .catch(() => {})
      .finally(() => {
        reads.delete(t.id);
        going--;
        soon(t.K);
        pump();
      });
  }
}
