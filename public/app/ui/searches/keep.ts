import type {
  App,
  Needs,
  Person,
  Search,
  SearchCrit,
  SearchFieldState,
  SearchRec
} from "../../../../src/screen-types.ts";
import { lastEdu, mail, tel } from "./facts.ts";
import { ST, data, itemOf, privOf, str } from "./base.ts";
import { pdlBody } from "./body.ts";

export const decideAll = (K: App, list: Person[]) =>
  list.forEach(p => {
    if (p.lite) return;
    delete p.scored;
    delete p.reasons;
    p.reason = "";
    try {
      data(K).model.decide(p);
      p.computed = Number.isFinite(p.score);
    } catch {
      p.computed = false;
    }
  });
/*
 people: the full people of the search (what the scoring and the full profile read); priv: by person id, { raw, gender, birthYear,
 birthDate }. The shared document of searches keeps, per search, only the list lines (listLine) and the key of its own document.
 The store loads every document when the page starts (store.ts); PRIV is filled from the search's own document when a full profile
 opens (privOf). A search stored before this change (pdlRaw inside the shared document) is read as before and, with the store on,
 moved to its own document once (moveOut). */
export const RAWV = 1;
const newRawKey = () => "x.people-raw." + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
/* A short signature of the assessment criteria and weights: a list line keeps its saved score only while it is unchanged. */
export const critSig = (X: Needs) => {
  const M2 = X?.model;
  if (!M2) return "";
  const t = JSON.stringify([(M2.crit || []).map(c => [c.id, c.name, c.def, !!c.must]), M2.S?.w || {}, M2.S?.neutral]);
  let h = 5381;
  for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36) + "." + t.length;
};
/* what the list of a search needs of a person when its own document is missing: name, role, company and its site, place, years, languages */
const listLine = (p: Person) => {
  const p0 = (p.positions || [])[0] || {},
    edu = lastEdu(p);
  return {
    id: p.id,
    pdl: true,
    name: p.name,
    short: p.short,
    initials: p.initials,
    headline: p.headline,
    current: p.current,
    location: p.location,
    linkedin: p.linkedin,
    picture: p.picture || null,
    years_total: p.years_total,
    positions: [
      {
        title: p0.title || "",
        company: p0.company || "",
        website: p0.website || "",
        from: p0.from == null ? null : p0.from,
        to: p0.to == null ? null : p0.to
      }
    ],
    languages: (p.languages || []).map(l => ({ name: l?.name })).filter(l => l.name),
    rawKey: p.rawKey || null,
    open_to_work: p.open_to_work === true ? true : null,
    skills: (p.skills || []).slice(0, 12),
    education: edu ? [edu] : [],
    summary: str(p.summary).slice(0, 400),
    cm: mail(p) ? 1 : 0,
    ct: tel(p) ? 1 : 0,
    score: Number.isFinite(p.score) ? p.score : null,
    gate: p.gate,
    verdicts: p.verdicts,
    computed: !!p.computed,
    sig: SIG0
  };
};
let SIG0 = "";
/* writes the search's own document (full people and records) and its list lines in the shared document */
export function savePdl(K: App, S: SearchRec) {
  const st = ST(),
    list = (S.people || []).filter(x => x?.pdl);
  if (!st || typeof st.set !== "function") return;
  if (list.some(p => p.lite)) return; /* the full people are not loaded: the search's own document stays as it is */
  SIG0 = critSig(data(K));
  S.pdlRawKey = S.pdlRawKey || newRawKey();
  list.forEach(p => {
    p.rawKey = S.pdlRawKey;
  });
  st.set(
    S.pdlRawKey,
    {
      people: JSON.parse(JSON.stringify(list)),
      priv: Object.fromEntries(list.map(p => [p.id, privOf(p)]).filter(([, v]) => v)),
      wd: S.wd ? JSON.parse(JSON.stringify(S.wd)) : null
    },
    RAWV
  );
  S.pdlPeople = list.map(listLine);
  S.pdlRaw = null;
  put(K, S, ["pdlPeople", "pdlRawKey", "pdlRaw"]);
}
export function moveOut(X: Needs, it: Partial<Search>, s: SearchRec, list: Person[]) {
  const st = ST();
  s.pdlRawKey = newRawKey();
  list.forEach(p => {
    p.rawKey = s.pdlRawKey;
  });
  st.set(
    s.pdlRawKey,
    {
      people: JSON.parse(
        JSON.stringify(
          list.map(p => {
            const q = { ...p };
            delete q.rawKey;
            return { ...q, rawKey: s.pdlRawKey };
          })
        )
      ),
      priv: it.pdlRaw
    },
    RAWV
  );
  it.pdlPeople = list.map(listLine);
  it.pdlRawKey = s.pdlRawKey;
  it.pdlRaw = null;
  s.pdlRaw = null;
  X.save("searches");
}
/* The fields kept in a search: { <field id>: { inc: [], exc: [], range: [lo, hi] } }. Criteria of the drawing that are no field of the people search (for example "In the CRM") stay. */
export function critFrom(X: Needs, fields: { [fieldId: string]: SearchFieldState }, old: SearchCrit[] | undefined) {
  const ids = new Set(X.groups.map(g => g.id));
  return [
    ...X.groups
      .filter(g => fields[g.id] && (fields[g.id].inc.length || fields[g.id].exc.length))
      .map(g => ({
        id: g.id,
        l: g.l,
        ic: g.ic,
        inc: [...fields[g.id].inc],
        exc: [...fields[g.id].exc],
        range: fields[g.id].range || null
      })),
    ...(old || []).filter(c => !ids.has(c.id))
  ];
}
export function fieldsOf(X: Needs, crit: SearchCrit[]) {
  const o: { [fieldId: string]: { inc: string[]; exc: string[]; range: (number | null)[] | null } } = {};
  crit.forEach(c => {
    if (X.groups.some(g => g.id === c.id)) o[c.id] = { inc: [...c.inc], exc: [...c.exc], range: c.range || null };
  });
  return o;
}
/* Write the changed keys of a search into its item of X.searches. Plain JSON only. */
export function put(K: App, S: SearchRec, keys: (keyof SearchRec)[]) {
  const X = data(K),
    it = itemOf(K, S);
  if (!it) return;
  Object.assign(it, Object.fromEntries(keys.map(k => [k, S[k] == null ? S[k] : JSON.parse(JSON.stringify(S[k]))])));
  if (it.f && X.real) it.ask = pdlBody(S).criteria; /* what its scheduled runs ask */
  X.save("searches");
}
