/* The tool's records, in the people-search contract's shape (server/connectors/contracts/people-search.mjs rawPerson).
   Only the fields the contract names are read: no picture, no gender, no birth date, no age ever leaves here.

   personOfLight(p)   a person of the search or the similar answer ({ urn | entityId, publicIdentifier | handle,
                      firstName, lastName, headline, location? }) -> rawPerson, or null with no id or no name
   personOfFull(rec)  the full profile (lib/index.mjs enrich: { entityId, handle, firstName, lastName, headline, geo,
                      fullPositions, educations, skills, languages }) -> rawPerson */

const text = v => (typeof v === "string" && v.trim() ? v.trim() : null);
const list = v => (Array.isArray(v) ? v : []);

export const profileUrl = handle =>
  text(handle) ? `https://www.linkedin.com/in/${encodeURIComponent(text(handle))}/` : null;

const nameOf = p => [text(p?.firstName), text(p?.lastName)].filter(Boolean).join(" ") || null;

/** { year, month? } -> "YYYY-MM-01", else null. */
export function dayOf(d) {
  const y = Number(d?.year);
  if (!Number.isInteger(y) || y < 1900 || y > 2200) return null;
  const m = Number.isInteger(Number(d?.month)) && d.month >= 1 && d.month <= 12 ? Number(d.month) : 1;
  return `${y}-${String(m).padStart(2, "0")}-01`;
}

const empty = (id, name) => ({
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

export function personOfLight(p) {
  const id = text(p?.urn) ?? text(p?.entityId);
  const name = nameOf(p);
  if (!id || !name) return null;
  return {
    ...empty(id, name),
    headline: text(p.headline),
    location: text(p.location),
    url: profileUrl(p.publicIdentifier ?? p.handle)
  };
}

export function personOfFull(rec) {
  const id = text(rec?.entityId) ?? text(rec?.urn);
  return {
    ...empty(id, nameOf(rec) ?? id),
    headline: text(rec.headline),
    location: text(rec.geo?.full) ?? ([text(rec.geo?.city), text(rec.geo?.country)].filter(Boolean).join(", ") || null),
    url: profileUrl(rec.handle ?? rec.publicIdentifier),
    positions: list(rec.fullPositions)
      .filter(x => text(x?.title))
      .map(x => ({ title: text(x.title), company: text(x.companyName), from: dayOf(x.start), to: dayOf(x.end) })),
    education: list(rec.educations)
      .filter(x => text(x?.schoolName))
      .map(x => ({ school: text(x.schoolName), degree: text(x.degree), field: text(x.fieldOfStudy) })),
    skills: list(rec.skills)
      .map(s => text(typeof s === "string" ? s : s?.name))
      .filter(Boolean),
    languages: list(rec.languages)
      .map(l =>
        typeof l === "string"
          ? { name: text(l), level: null }
          : { name: text(l?.language ?? l?.name), level: text(l?.proficiency) }
      )
      .filter(l => l.name)
  };
}
