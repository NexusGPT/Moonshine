/* What a search can say of a person, read from the person in the page: the words of its keywords found on them, how to reach them, what
   they speak and where they are now. No call. */
import type { Person, SearchLike } from "../../../../src/screen-types.ts";
import { low, pos, str } from "./base.ts";

/** everything the person wrote, to look for a word in */
const hay = (p: Person) =>
  [
    p.headline,
    p.current,
    p.summary,
    ...(p.skills || []).map((s: string | { name?: string }) => (typeof s === "string" ? s : s?.name)),
    ...pos(p).map(x => [x.title, x.company, x.description].join(" "))
  ]
    .map(low)
    .join(" \n ");
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const yearNow = () => new Date().getFullYear();
/** the keyword groups of a search: its own, else its keywords as one; a keyword in no group is a group of its own, last, as the server reads it */
export const groups = (S: SearchLike) => {
  const c = S && Array.isArray(S.crit) ? S.crit.find(x => x && x.id === "key") : null;
  if (S && Array.isArray(S.kg) && S.kg.some(g => Array.isArray(g) && g.length)) {
    const G = S.kg.filter(g => Array.isArray(g) && g.length).map(g => g.slice()),
      all = new Set(G.flat().map(low));
    (c ? c.inc : [])
      .map(str)
      .filter(w => w && !all.has(low(w)))
      .forEach(w => {
        all.add(low(w));
        G.push([w]);
      });
    return G.slice(0, 8);
  }
  return c?.inc.length
    ? [
        [
          ...new Set(
            c.inc
              .flatMap(v => str(v).split(/\s+OR\s+/i))
              .map(v => v.replace(/^[("\s]+|[)"\s]+$/g, ""))
              .filter(Boolean)
          )
        ]
      ]
    : [];
};
export const words = (S: SearchLike) => [...new Set(groups(S).flat().map(str).filter(Boolean))];
export const found = (p: Person, ws: string[]) => {
  const h = hay(p);
  return ws.filter(w => {
    const v = low(w).replace(/"/g, "");
    return v && new RegExp("(^|[^\\p{L}\\p{N}])" + esc(v) + "($|[^\\p{L}\\p{N}])", "u").test(h);
  });
};
export const mails = (p: Person) => {
  const c: Partial<NonNullable<Person["contact"]>> = p?.contact || {};
  return [
    c.workEmail,
    ...(c.personalEmails || []),
    c.recommendedPersonalEmail,
    ...(c.emails || []).map(e => e?.address),
    p?.email,
    ...(p?.emails || [])
  ]
    .map(v => (typeof v === "string" ? str(v) : str(v?.address)))
    .filter(Boolean);
};
export const tels = (p: Person) => {
  const c: Partial<NonNullable<Person["contact"]>> = p?.contact || {};
  return [c.mobilePhone, ...(c.phones || []), p?.phone, ...(p?.phones || [])].map(str).filter(Boolean);
};
/** available now or free within 60 days, as the People page counts it */
export const av = (p: Person) => {
  const a = p?.bo?.availability;
  if (!a) return false;
  const t = Date.parse(String(a).slice(0, 10));
  return !Number.isFinite(t) || t <= Date.now() + 60 * 864e5;
};
export const mail = (p: Person) => mails(p).length > 0 || !!(p?.lite && p.cm),
  tel = (p: Person) => tels(p).length > 0 || !!(p?.lite && p.ct),
  otw = (p: Person) => !!(p?.open_to_work === true);
/* the latest degree: an open end first, then the later end */
export const lastEdu = (p: Person) => {
  const L = (p?.education || []).filter(x => x && (x.school || x.degree));
  if (!L.length) return null;
  const yr = (v: unknown) => {
    const m = str(v).match(/\d{4}/);
    return m ? +m[0] : 0;
  };
  return L.slice().sort((a, b) => (yr(b.to) || yr(b.from)) - (yr(a.to) || yr(a.from)))[0];
};
export const LC: { [name: string]: string } = {
  french: "FR",
  dutch: "NL",
  english: "EN",
  german: "DE",
  spanish: "ES",
  italian: "IT",
  portuguese: "PT",
  arabic: "AR",
  polish: "PL",
  turkish: "TR",
  russian: "RU",
  chinese: "ZH",
  japanese: "JA",
  flemish: "NL",
  romanian: "RO",
  greek: "EL",
  anglais: "EN",
  "français": "FR",
  francais: "FR",
  "néerlandais": "NL",
  neerlandais: "NL",
  allemand: "DE",
  espagnol: "ES",
  italien: "IT",
  arabe: "AR",
  portugais: "PT",
  nederlands: "NL",
  engels: "EN",
  frans: "FR",
  duits: "DE"
};
export const code = (n: string) => LC[low(n).split(/[\s(-]/)[0]] || (n.length <= 3 ? n.toUpperCase() : n);
export const inRole = (p: Person) => {
  const f = pos(p)[0]?.from;
  if (!f) return "";
  const n = yearNow() - (Number(String(f).match(/\d{4}/)?.[0]) || +f);
  return !Number.isFinite(n) ? "" : n < 1 ? "new in the role" : n === 1 ? "1 year" : n + " years";
};
