/* What to loosen in a search that found nobody: a place widened to its country, a required skill made an assessment criterion, the
   minimum years lowered, a language left out, a job title, keyword, industry or company left out. */
import type { Needs, SearchCrit, SearchField, SearchRec } from "../../../src/screen-types.ts";
import type { LzChange } from "../../../src/screen-types-search.ts";

const str = (v: unknown) => (v == null ? "" : String(v).trim());
const LZ_SAY: { [id: string]: string } = {
  titles: "Any job title",
  key: "No keyword",
  ind: "Any industry",
  comp: "Any company",
  lang: "Any language"
};
/** The changes to offer, from the criteria of the search itself. */
export function lzChanges(X: Needs, S: SearchRec) {
  const out: LzChange[] = [];
  const G = (id: string): Partial<SearchField> & { l: string; ic: string } =>
    X.groups.find(g => g.id === id) || { l: id, ic: "list-checks" };
  const txt = (a: unknown[]) => a.map(str).filter(Boolean).join(", ");
  S.crit.forEach(c => {
    if (!c?.id || c.id === "rules" || !(c.inc || []).length) return;
    const g = G(c.id),
      base = { id: c.id, ic: g.ic, l: g.l, from: txt(c.inc) };
    if (c.id === "loc") {
      const to = [...new Set(c.inc.map(v => str(String(v).split(",").pop())).filter(Boolean))];
      if (to.join("|").toLowerCase() !== c.inc.map(str).join("|").toLowerCase())
        out.push({ ...base, to: txt(to), inc: to });
    } else if (c.id === "skills")
      out.push({
        ...base,
        from: base.from + ", required",
        to: base.from + ", as an assessment criterion",
        inc: null
      });
    else if (c.id === "years") {
      const lo =
        Array.isArray(c.range) && Number.isFinite(Number(c.range[0]))
          ? Number(c.range[0])
          : Number((String(c.inc[0]).match(/\d+/) || [])[0]);
      if (!(lo > 0)) return;
      const n = Math.max(0, Math.floor((lo * 2) / 3)),
        hi = Array.isArray(c.range) && c.range[1] != null ? +c.range[1] : null;
      out.push({
        ...base,
        to: hi != null && hi < (g.max || 30) ? `${n} to ${hi} years` : `${n} years or more`,
        inc: [hi != null && hi < (g.max || 30) ? `${n} to ${hi} years` : `${n} years or more`],
        range: [n, hi]
      });
    } else if (c.id === "lang" && c.inc.length > 1)
      out.push({ ...base, to: txt(c.inc.slice(0, -1)), inc: c.inc.slice(0, -1) });
    else if (LZ_SAY[c.id]) out.push({ ...base, to: LZ_SAY[c.id], inc: null });
  });
  return out;
}
/** The criteria with these changes made. */
export const lzApply = (crit: SearchCrit[], chs: LzChange[]): SearchCrit[] =>
  chs.reduce((cr, ch) => {
    const inc = ch.inc;
    return inc == null
      ? cr.filter(c => c.id !== ch.id)
      : cr.map(c => (c.id === ch.id ? { ...c, inc: [...inc], ...(ch.range ? { range: [...ch.range] } : {}) } : c));
  }, crit);
