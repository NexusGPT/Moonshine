/* A raw record of the provider (a search row or a full record) -> the contract's person (rawPerson of
   server/connectors/contracts/people-search.mjs). An allow-list: only the fields named here are read, so the private part
   of a record (a gender, a birth date, an age, or any field the provider adds later) and every picture address are dropped
   here, before anything is kept or stored. Pure: no network, no log. */

import { protectedPaths } from "../../../../../server/connectors/protected.mjs";

const str = v => (typeof v === "string" && v.trim() ? v.trim() : null);
const objs = v => (Array.isArray(v) ? v.filter(x => x && typeof x === "object" && !Array.isArray(x)) : []);
const int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null);

/** A provider date { year, month } -> the contract's day "YYYY-MM-01" (no month: "YYYY-01-01"); null with no year. */
export function dateOf(d) {
  const y = d && typeof d === "object" ? int(d.year, 1900, 2100) : null;
  if (y == null) return null;
  return `${y}-${String(int(d.month, 1, 12) ?? 1).padStart(2, "0")}-01`;
}
const linkOf = r => {
  const u = str(r.url);
  if (u && /^https?:\/\//i.test(u)) return u.replace(/^http:/i, "https:");
  return null;
};
const placeOf = r => {
  const g = r.geo && typeof r.geo === "object" ? r.geo : {};
  return (
    str(g.full) ??
    str(r.geo_full) ??
    ([str(g.city) ?? str(r.geo_city), str(g.country) ?? str(r.geo_country)].filter(Boolean).join(", ") || null)
  );
};

export function toPerson(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const id = str(r.id) ?? str(r.handle);
  const name = [str(r.first_name), str(r.last_name)].filter(Boolean).join(" ") || str(r.full_name);
  const p = {
    id,
    name: name || "(no name)",
    headline: str(r.headline),
    location: placeOf(r),
    url: linkOf(r),
    positions: objs(r.full_positions)
      .filter(e => str(e.title))
      .map(e => ({ title: str(e.title), company: str(e.organization_name), from: dateOf(e.start), to: dateOf(e.end) })),
    education: objs(r.education)
      .filter(e => str(e.school_name))
      .map(e => ({ school: str(e.school_name), degree: str(e.degree), field: str(e.field_of_study) })),
    skills: objs(r.skills)
      .map(s => str(s.name))
      .filter(Boolean),
    languages: objs(r.languages)
      .filter(l => str(l.name))
      .map(l => ({ name: str(l.name), level: str(l.proficiency) }))
  };
  /* the allow-list above reads no protected field; this line keeps it so if a later edit adds one */
  if (protectedPaths(p).length) throw new Error("toPerson kept a protected field");
  return p;
}
