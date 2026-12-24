import type { NotSearchedField, SearchCrit, SearchField, SearchLike } from "../../../../src/screen-types.ts";
import { APP } from "../../_kit/app.ts";
import { O01X } from "../data.ts";
import { O01PK } from "../place-pick.ts";
import { groups } from "./facts.ts";
import { shared } from "../shared.ts";
import { APPSEARCH } from "../words.ts";
import { str } from "./base.ts";
import { needOfS } from "./need-add.ts";

/* A place or a language goes to the people search as a value of its own list (lists.ts): "Antwerp" is "Antwerp Area, Belgium"; a place
 the picker offers ("Leuven, Flemish Region", place-pick.ts nameOf) goes as the picker writes it, whatever the list holds; a value
 neither holds is left out of the search (listOut names it). With no list loaded the value goes as it is. */
export const LISTED = ["loc", "lang"];
export const listVal = (id: string, v: unknown) => {
  const L = window.O01LISTS?.[id],
    l = str(v).toLowerCase();
  if (!L || !Array.isArray(L.values)) return str(v);
  const pk = id === "loc" && O01PK && O01PK.nameOf ? O01PK.nameOf(v) : null;
  if (pk) return pk;
  const x =
    L.values.find(o => str(o.v).toLowerCase() === l) ||
    L.values.find(o =>
      str(o.v)
        .toLowerCase()
        .startsWith(l + " area,")
    );
  return x ? x.v : (id === "loc" && O01PK?.townOf?.(v)) || null; /* a town the list has not: the picker's name for it */
};
const listIn = (id: string, inc: string[]) =>
  LISTED.includes(id) ? [...new Set(inc.map(v => listVal(id, v)).filter((v: string | null): v is string => !!v))] : inc;
export const listOut = (crit: SearchCrit[]) =>
  (Array.isArray(crit) ? crit : [])
    .filter(c => c && LISTED.includes(c.id))
    .flatMap(c => [...(c.inc || []), ...(c.exc || [])].map(str).filter(v => v && !listVal(c.id, v)));
/* The ONE decision on the default place, read by the search's list of places and its field (pdlBody, fieldsBody) and by the criteria
 line's "default" chip: a search that names no place to look in (no location and no
 postal code included, as the recruiter wrote them; a place left out is not one) looks in its need's own place, else the settings'
 search.defaultPlace (APPSEARCH, words.ts), else everywhere; none once the recruiter chose "Search everywhere".
 The default goes to the people search as a typed place does, as a value of its own list (listIn: "Lyon" is "Lyon Area, France"); one
 the list does not hold is sent nowhere and named as not used (unlisted), as a typed one is. { place, why } or { place: null,
 unlisted, why } or null. */
const namesPlace = (S: SearchLike) =>
  (S.crit || []).some(c => c && (c.id === "loc" || c.id === "zip") && (c.inc || []).some(v => str(v)));
export const dfltPlace = (S: SearchLike) => {
  if (!S || S.noPlace || namesPlace(S)) return null;
  const n = S.at != null && shared.O01 ? needOfS(APP, S) : null,
    np = typeof S.needPlace === "string" ? S.needPlace.trim() : n && typeof n.place === "string" ? n.place.trim() : "",
    dp = str(APPSEARCH?.defaultPlace);
  const raw = np || dp;
  if (!raw) return null;
  const place = listIn("loc", [raw])[0] || null,
    why = np ? "the need's place" : "the default place of this installation";
  return place ? { place, why } : { place: null, unlisted: raw, why };
};
export function pdlBody(S: SearchLike) {
  const v = (id: string) => {
    const c = S.crit.find(x => x.id === id);
    return c ? listIn(id, c.inc.map(str).filter(Boolean)) : [];
  };
  const y = S.crit.find(x => x.id === "years"),
    ym = y ? (y.range?.length ? Number(y.range[0]) : Number((String(y.inc[0] || "").match(/\d+/) || [])[0])) : NaN;
  const dflt = dfltPlace(S);
  return {
    criteria: {
      titles: v("titles"),
      skills: v("skills"),
      locations: dflt?.place ? [dflt.place] : [...v("loc"), ...v("zip")],
      companies: v("comp"),
      languages: v("lang"),
      industries: v("ind"),
      keywords: v("key"),
      yearsMin: Number.isFinite(ym) && ym > 0 ? ym : null,
      fields: fieldsBody(S)
    }
  }; /* no size here: the run route takes every match */
}
/* The rules of contact are not a search field: Moonshine applies them itself. */
function fieldsBody(S: SearchLike) {
  const G = O01X?.groups || [];
  const out: {
    [id: string]: {
      inc: string[];
      exc: string[];
      range: (number | null)[] | null;
      when?: string;
      groups?: string[][];
      employer?: { concept: string };
    };
  } = {};
  (S.crit || []).forEach(c => {
    if (!c?.id || c.id === "rules") return;
    const g: Partial<SearchField> = G.find(x => x.id === c.id) || {},
      inc = listIn(c.id, (c.inc || []).map(str).filter(Boolean)),
      exc = listIn(c.id, (c.exc || []).map(str).filter(Boolean));
    let range: (number | null)[] | null = null;
    if (Array.isArray(c.range) && c.range.length === 2 && Number.isFinite(Number(c.range[0]))) {
      const hi = Number.isFinite(Number(c.range[1])) && c.range[1] !== null ? Number(c.range[1]) : null;
      range = [Number(c.range[0]), hi != null && g.max != null && hi >= g.max ? null : hi];
    }
    if (inc.length || exc.length || range) out[c.id] = { inc, exc, range };
  });
  {
    const d = dfltPlace(S);
    if (d?.place) out.loc = { inc: [d.place], exc: out.loc ? out.loc.exc : [], range: out.loc ? out.loc.range : null };
  }
  ["titles", "comp"].forEach(id => {
    const w = whenOf(S, id);
    if (out[id] && w !== "current") out[id].when = w;
  }); /* nothing sent for current */
  {
    const kg = groups(S);
    if (out.key && kg.length) out.key.groups = kg.map(g => g.slice(0, 40)).slice(0, 8);
  }
  if (out.titles && S.employer?.titles) out.titles.employer = { concept: S.employer.titles.concept };
  return out;
}
/* The fields the paid search could not use (the answer's notSearched): one quiet line above the people, at rest too. Nothing when it named none. */
/* an answer's notSearched in words: the fields not used (loose false), or those asked only loosely (loose true: approximate) */
export const nsWords = (list: NotSearchedField[] | undefined, loose: boolean) =>
  (Array.isArray(list) ? list : [])
    .filter(x => x && (x.approximate === true) === loose)
    .map(x => {
      const l = str(x.label || x.id),
        vs = Array.isArray(x.values) ? x.values.map(str).filter(Boolean) : [];
      return l && vs.length ? `${l} (${vs.join(", ")})` : l;
    })
    .filter(Boolean);
export const WHEN = [
  ["current", "Current"],
  ["past", "Past"],
  ["any", "Current or past"]
];
export const whenOf = (S: SearchLike, id: string) => {
  const v = S?.when?.[id] || S?.aiRead?.when?.[id] || "current";
  return WHEN.some(w => w[0] === v) ? v : "current";
};
