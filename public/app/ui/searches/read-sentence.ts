import type { Needs, SearchField } from "../../../../src/screen-types.ts";
import { DET } from "../search/marks.ts";
import { str } from "./base.ts";

/* The sentence of a new search, read by rules (no AI). Only what the sentence says: a place, "N years" as the minimum,
 the languages named, the job title words before "in" or "with", every other part as a skill (when the skills list knows it) or a keyword. */
export function readSentence(X: Needs, text: unknown) {
  const LS = window.O01LISTS || {};
  const G = (id: string): Partial<SearchField> & { id: string; l: string; ic: string } =>
    X.groups.find(g => g.id === id) || { id, l: id, ic: "list-checks" };
  const t = str(text).replace(/\s+/g, " "),
    lo = t.toLowerCase(),
    wd = (w: string) =>
      new RegExp("(^|[^\\p{L}])" + w.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "($|[^\\p{L}])", "iu");
  const out: { [id: string]: string[] } = {},
    add = (id: string, raw: unknown) => {
      const v = str(raw);
      if (!v) return;
      out[id] = out[id] || [];
      if (!out[id].some(x => x.toLowerCase() === v.toLowerCase())) out[id].push(v);
    };
  let rest = t;
  const cut = (re: RegExp) => {
    rest = rest.replace(re, " , ");
  };
  /* the place: a name of the location list, else the capitalised word after "in" */
  const places = [
    ...new Set(
      (LS.loc?.values || [])
        .map(x =>
          str(x.v)
            .split(",")[0]
            .replace(/ Area$/, "")
        )
        .filter(x => x.length > 2)
    )
  ].sort((a, b) => b.length - a.length);
  let place = places.find(n => wd(n).test(lo));
  if (!place) {
    const m = t.match(/\bin ([A-Z][\p{L}-]+(?: [A-Z][\p{L}-]+)?)/u);
    if (m) place = m[1];
  }
  if (place) {
    add("loc", t.match(new RegExp(place.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"))?.[0]);
    cut(new RegExp("\\b(in|around|near|from|at)?\\s*" + place.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "i"));
  }
  /* years */
  /* years: a range ("8 to 12 years", "8-12 years", "between 5 and 10 years", "from 5 to 10 years") or a minimum ("5+ years", "at least 5 years", "5 years") */
  const YU = "(?:years?|yrs?|ans|jaar)",
    lead = "(?:\\b(?:with|of|and|avec|met|de)\\s+)?";
  const yr2 = t.match(
    new RegExp(
      lead +
        "(?:\\b(?:between|from)\\s+)?(\\d{1,2})\\s*(?:to|-|–|and|à|a)\\s*(\\d{1,2})\\s*\\+?\\s*" +
        YU +
        "(?:\\s+of experience|\\s+experience)?",
      "i"
    )
  );
  const yr0 = yr2
    ? null
    : t.match(
        new RegExp(
          lead +
            "\\b(?:up to|at most|max(?:imum)?\\.?|no more than)\\s+(\\d{1,2})\\s*" +
            YU +
            "(?:\\s+of experience|\\s+experience)?",
          "i"
        )
      );
  const yr1 =
    yr2 || yr0
      ? null
      : t.match(
          new RegExp(
            lead +
              "(?:\\b(?:at least|minimum|min\\.?|over|more than)\\s+)?(\\d{1,2})\\s*\\+?\\s*(?:or more\\s+)?" +
              YU +
              "(?:\\s+or more)?(?:\\s+of experience|\\s+experience)?",
            "i"
          )
        );
  let yrs = null,
    yrsTo = null;
  const ysaid = (yr2 || yr0 || yr1 || [""])[0]
    .replace(/^\s*(?:with|of|and|avec|met|de)\s+/i, "")
    .trim(); /* the phrase read, for the marks of New search */
  if (yr2) {
    const a = +yr2[1],
      c = +yr2[2];
    yrs = Math.min(a, c);
    yrsTo = Math.max(a, c);
    rest = rest.replace(yr2[0], " , ");
  } else if (yr0) {
    yrs = 0;
    yrsTo = +yr0[1];
    rest = rest.replace(yr0[0], " , ");
  } else if (yr1) {
    yrs = +yr1[1];
    rest = rest.replace(yr1[0], " , ");
  }
  /* languages: the words that say it ("speaks", "speaking", "fluent in") go with the language */
  (LS.lang?.values || [])
    .map(x => str(x.v))
    .filter(Boolean)
    .forEach(n => {
      const short = n.split(" - ")[0];
      if (wd(short).test(lo)) {
        add("lang", short);
        cut(new RegExp("\\b(?:(?:speaks|speaking|speak|fluent in|fluent)\\s+)?" + short + "\\b", "i"));
      }
    });
  /* industries and skills: the patterns of the sentence detector of New search (search/marks.ts: field 3 Industry, field 5 Skills). One vocabulary. */
  const DETS: [number, string][] = [
    [3, "ind"],
    [5, "skills"]
  ];
  DETS.forEach(([fi, id]) => {
    const d = DET[fi];
    if (!d || !(d[2] instanceof RegExp)) return;
    const re = new RegExp(d[2].source, d[2].flags.includes("g") ? d[2].flags : d[2].flags + "g");
    for (const m of t.matchAll(re)) {
      if (!m[0]) continue;
      const v = m[0].trim();
      add(id, v);
      cut(new RegExp("\\b" + v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "i"));
    }
  });
  /* job title: the words before " in " or " with " (or before the first comma) */
  const head = rest.split(",")[0],
    tm = head.match(/^\s*(.+?)\s+(in|with|who|having|for)\b/i),
    title = str(tm ? tm[1] : head).replace(/^(an?|the)\s+/i, "");
  if (title && !/^\d/.test(title)) {
    add("titles", title);
    rest = rest.replace(title, " , ");
  }
  /* every other part: a skill when the skills list or the seed knows it, else a keyword */
  const known = new Set([
    ...(LS.skills?.values || []).map(x => str(x.v || x).toLowerCase()),
    ...[...(G("skills").sug || []), ...(G("skills").inc || [])].map(x => x.toLowerCase())
  ]);
  rest
    .split(/,|\band\b|\bor\b|;/i)
    .map(x =>
      str(x)
        .replace(/^(in|with|of|on|at|for|who|has|have|having|experience|skills?)\b\s*/i, "")
        .replace(/^(in|with|of|on|at)\b\s*/i, "")
        .replace(/\s*(experience)$/i, "")
    )
    .filter(x => x.length > 1 && !/^(and|or|with|in|years?)$/i.test(x))
    .forEach(x => {
      add(known.has(x.toLowerCase()) ? "skills" : "key", x);
    });
  const crit = ["titles", "loc", "years", "ind", "lang", "skills", "key"]
    .filter(id => (id === "years" ? yrs != null : out[id]))
    .map(id => {
      const g = G(id);
      return id === "years"
        ? yrsTo != null
          ? {
              id,
              l: g.l,
              ic: g.ic,
              inc: [yrs === 0 ? `up to ${yrsTo} years` : `${yrs} to ${yrsTo} years`],
              exc: [],
              range: [yrs, yrsTo],
              said: ysaid
            }
          : {
              id,
              l: g.l,
              ic: g.ic,
              inc: [`${yrs} years or more`],
              exc: [],
              range: [yrs, Math.max(Number(yrs), g.max || 30)],
              said: ysaid
            }
        : { id, l: g.l, ic: g.ic, inc: out[id], exc: [] };
    });
  return crit;
}
