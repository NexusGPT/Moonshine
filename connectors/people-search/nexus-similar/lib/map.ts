/* The tool's records, in the people-search contract's shape (server/connectors/contracts/people-search.ts rawPerson).
   Only the fields the contract names are read: no picture, no gender, no birth date, no age ever leaves here.

   personOfLight(p)   a person of the search or the similar answer ({ urn | entityId, publicIdentifier | handle,
                      firstName, lastName, headline, location? }) -> rawPerson, or null with no id or no name
   personOfFull(rec)  the full profile (lib/index.ts enrich: { entityId, handle, firstName, lastName, headline, geo,
                      fullPositions, educations, skills, languages }) -> rawPerson */

import { isRecord, records } from "../../../_lib/outside.ts";

export type RawPerson = import("../../../../server/connectors/contracts/people-search.ts").RawPerson;
export type Fields = Record<string, unknown>;
const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export const profileUrl = (handle: unknown) => {
  const h = text(handle);
  return h ? `https://www.linkedin.com/in/${encodeURIComponent(h)}/` : null;
};

const nameOf = (p: Fields) => [text(p.firstName), text(p.lastName)].filter(Boolean).join(" ") || null;

/** { year, month? } -> "YYYY-MM-01", else null. */
export function dayOf(v: unknown) {
  const d = isRecord(v) ? v : {};
  const y = Number(d.year);
  if (!Number.isInteger(y) || y < 1900 || y > 2200) return null;
  const month = Number(d.month),
    m = Number.isInteger(month) && month >= 1 && month <= 12 ? month : 1;
  return `${y}-${String(m).padStart(2, "0")}-01`;
}

const empty = (id: string, name: string): RawPerson => ({
  id,
  name,
  headline: null,
  location: null,
  url: null,
  positions: [],
  education: [],
  skills: [],
  languages: []
});

export function personOfLight(p: Fields) {
  const id = text(p.urn) ?? text(p.entityId);
  const name = nameOf(p);
  if (!id || !name) return null;
  return {
    ...empty(id, name),
    headline: text(p.headline),
    location: text(p.location),
    url: profileUrl(p.publicIdentifier ?? p.handle)
  };
}

export function personOfFull(rec: Fields): RawPerson {
  const id = text(rec.entityId) ?? text(rec.urn) ?? "",
    geo = isRecord(rec.geo) ? rec.geo : {};
  return {
    ...empty(id, nameOf(rec) ?? id),
    headline: text(rec.headline),
    location: text(geo.full) ?? ([text(geo.city), text(geo.country)].filter(Boolean).join(", ") || null),
    url: profileUrl(rec.handle ?? rec.publicIdentifier),
    positions: records(rec.fullPositions)
      .filter(x => text(x.title))
      .map(x => ({ title: text(x.title) ?? "", company: text(x.companyName), from: dayOf(x.start), to: dayOf(x.end) })),
    education: records(rec.educations)
      .filter(x => text(x.schoolName))
      .map(x => ({ school: text(x.schoolName) ?? "", degree: text(x.degree), field: text(x.fieldOfStudy) })),
    skills: list(rec.skills)
      .map(s => text(isRecord(s) ? s.name : s))
      .filter(x => x !== null),
    languages: list(rec.languages)
      .map(l =>
        isRecord(l)
          ? { name: text(l.language ?? l.name) ?? "", level: text(l.proficiency) }
          : { name: text(l) ?? "", level: null }
      )
      .filter(l => l.name)
  };
}
