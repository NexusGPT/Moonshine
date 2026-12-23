/* The sample people search: the invented people of sample/roster.json, with the full profiles of people.json beside
   this file. No key, no network, no database: everything is read from these two files when the connector loads.
   Contract: server/connectors/contracts/people-search.ts (guide: docs/connectors/people-search.md).

   search({ sections, keywords, page })  the seven sections of "Select manually" take the values of the kept page file
       public/app/ui/lists.ts (a section or a value not there: ConnectorError "invalid"). Two values of one section: either
       one; two sections: both. A value a person holds (people.json facets; lang: the languages spoken) finds that person.
       The roster has 10 people and the lists hold about a thousand values, so a value nobody holds is given to three
       people by a fixed rule (a hash of the section and the value): every value answers people, always the same ones.
       keywords: every word is in the headline, a title, a skill, the name or a company. Pages of PAGE_SIZE.
   getProfile({ id })   the full profile; an unknown id: ConnectorError "not-found".
   similar({ id })      up to SIMILAR_MAX others, the most shared skills and industries first.
   cost({ action })     the cost in the connector's own unit word, UNIT: a search is free, a profile or similar people
                        cost one each (a sample: nothing is paid).
   No answer carries an e-mail, a picture, a gender, a birth date or an age. */

import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { ConnectorError } from "../../../server/connectors/errors.ts";
import { SECTIONS } from "../../../server/connectors/contracts/people-search.ts";
import { O01PLACES, start as readPlaces } from "../../../public/app/ui/li-places.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../..");
export const PAGE_SIZE = 5;
export const SIMILAR_MAX = 5;
export const UNIT = "credits";
const COST = { search: 0, profile: 1, similar: 1 };
/** How many people the fixed rule gives a value nobody holds. */
const SPREAD = 3;

const readJson = (p: string) => JSON.parse(readFileSync(p, "utf8"));
const roster: { id: string; name: string; headline: string; location: string; company: string }[] = readJson(
  path.join(ROOT, "sample/roster.json")
).people;
export type RawPerson = import("../../../server/connectors/contracts/people-search.ts").RawPerson;
export type Past = { title: string; company?: string; from?: string; to?: string };
const extra: Record<
  string,
  {
    country?: string;
    since?: string;
    past: Past[];
    education: { school: string; degree?: string; field?: string }[];
    skills: string[];
    speaks: [string, string?][];
    facets: Record<string, string[]>;
  }
> = readJson(path.join(HERE, "people.json")).people;

/** The values of each of the seven sections in lists.ts, lower case -> the value as the list writes it. */
function sectionValues() {
  const file = path.join(ROOT, "public/app/ui/lists.ts");
  const ctx: { window: { O01LISTS?: Record<string, { label?: string; values?: { v: string }[] }> } } = { window: {} };
  vm.runInNewContext(readFileSync(file, "utf8"), ctx, { filename: file });
  return Object.fromEntries(
    SECTIONS.map(s => {
      const L = ctx.window.O01LISTS?.[s];
      return [
        s,
        { label: L?.label ?? s, values: new Map((L?.values ?? []).map(x => [String(x.v).toLowerCase(), x.v])) }
      ];
    })
  );
}
const LISTS = sectionValues();
/* the places the page's own picker offers beside the list ("Ghent, Flemish Region", li-places.ts) are places too */
readPlaces();
const PICKED: string[] = O01PLACES.places.map((p: [string, number]) => p[0]);
for (const name of PICKED) LISTS.loc.values.set(name.toLowerCase(), name);
/** The town of a place as written, without accents: "Liège, Walloon Region" and "Liege Metropolitan Area" are "liege". */
const townOf = (place: string) =>
  place
    .replace(/(,| Metropolitan Area).*/, "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

const PEOPLE = roster.map(r => {
  const x = extra[r.id];
  if (!x) throw new Error(`people.json has no profile for ${r.id}`);
  const profile: RawPerson = {
    id: r.id,
    name: r.name,
    headline: r.headline,
    location: x.country ? `${r.location}, ${x.country}` : r.location,
    url: null,
    positions: [
      { title: r.headline, company: r.company, from: x.since ?? null, to: null },
      ...x.past.map(p => ({ title: p.title, company: p.company ?? null, from: p.from ?? null, to: p.to ?? null }))
    ],
    education: x.education.map(e => ({ school: e.school, degree: e.degree ?? null, field: e.field ?? null })),
    skills: [...x.skills],
    languages: x.speaks.map(([name, level]) => ({ name, level: level ?? null }))
  };
  const facets: Record<string, string[]> = {
    ...x.facets,
    lang: profile.languages.map(l => l.name),
    loc: [...(x.facets.loc ?? []), ...PICKED.filter(name => townOf(name) === townOf(r.location))]
  };
  const held = Object.fromEntries(SECTIONS.map(s => [s, new Set((facets[s] ?? []).map(v => v.toLowerCase()))]));
  const text = [
    profile.name,
    profile.headline,
    ...profile.positions.flatMap(p => [p.title, p.company]),
    ...profile.skills
  ]
    .join(" ")
    .toLowerCase();
  return { profile, held, text };
});
export type Held = (typeof PEOPLE)[number];
const BY_ID = new Map(PEOPLE.map(p => [p.profile.id, p]));

/** A small stable hash (FNV-1a, 32 bits). */
function hash(s: string) {
  let h = 0x811c9dc5;
  for (const ch of s) {
    h ^= ch.codePointAt(0) ?? 0;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}
/** The people the fixed rule gives a value nobody holds: SPREAD people, from a start the hash picks. */
function spread(section: string, value: string) {
  const start = hash(`${section}:${value}`) % PEOPLE.length;
  const step = Math.max(1, Math.floor(PEOPLE.length / SPREAD));
  return new Set(
    Array.from(
      { length: Math.min(SPREAD, PEOPLE.length) },
      (_, i) => PEOPLE[(start + i * step) % PEOPLE.length].profile.id
    )
  );
}
const nobodyHolds: Map<string, Set<string> | null> = new Map();
function holds(person: Held, section: string, value: string) {
  if (person.held[section].has(value)) return true;
  const key = `${section}:${value}`;
  if (!nobodyHolds.has(key))
    nobodyHolds.set(key, PEOPLE.some(p => p.held[section].has(value)) ? null : spread(section, value));
  const ids = nobodyHolds.get(key);
  return !!ids && ids.has(person.profile.id);
}

/** The sections, checked against lists.ts: [[section, [value lower case]]]. */
function checked(sections: Record<string, string[] | undefined>) {
  if (sections == null || typeof sections !== "object" || Array.isArray(sections))
    throw new ConnectorError("invalid", "sections must be an object of the seven sections");
  const out: [section: string, values: string[]][] = [];
  for (const [s, vals] of Object.entries(sections)) {
    if (!SECTIONS.includes(s))
      throw new ConnectorError("invalid", `there is no section ${s}; the sections are ${SECTIONS.join(", ")}`);
    if (vals == null) continue;
    if (!Array.isArray(vals)) throw new ConnectorError("invalid", `the values of ${LISTS[s].label} must be a list`);
    const low = vals.map(v => String(v).trim().toLowerCase()).filter(Boolean);
    for (let i = 0; i < low.length; i++) {
      if (!LISTS[s].values.has(low[i]))
        throw new ConnectorError(
          "invalid",
          `"${vals[i]}" is not a value of ${LISTS[s].label} (public/app/ui/lists.ts)`
        );
    }
    if (low.length) out.push([s, low]);
  }
  return out;
}

const copy = (p: Held) => structuredClone(p.profile);
const one = (id: string) => {
  const p = BY_ID.get(String(id ?? ""));
  if (!p) throw new ConnectorError("not-found");
  return p;
};

const connector = {
  label: "Sample people search (invented people)",
  sample: true,
  /* invented people, no outside account: nothing for a person to connect (the Connections card says connected) */
  noAccount: true,
  connect: {
    test: async () =>
      PEOPLE.length ? { state: "connected" } : { state: "failed", reason: "the invented roster has no people" }
  },

  async search({ sections = {}, keywords, page }) {
    const wanted = checked(sections);
    if (keywords != null && typeof keywords !== "string") throw new ConnectorError("invalid", "keywords must be text");
    if (page != null && !(typeof page === "number" && Number.isInteger(page) && page >= 1))
      throw new ConnectorError("invalid", "page must be a whole number from 1");
    const words = String(keywords ?? "")
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    const found = PEOPLE.filter(
      p => wanted.every(([s, vals]) => vals.some(v => holds(p, s, v))) && words.every(w => p.text.includes(w))
    );
    const n = page ?? 1;
    const people = found.slice((n - 1) * PAGE_SIZE, n * PAGE_SIZE).map(copy);
    return { people, total: found.length, next: n * PAGE_SIZE < found.length ? n + 1 : null };
  },

  async getProfile({ id }) {
    return copy(one(id));
  },

  async similar({ id }) {
    const me = one(id);
    const skills = new Set(me.profile.skills);
    const score = (p: Held) =>
      p.profile.skills.filter(s => skills.has(s)).length * 2 + [...p.held.ind].filter(v => me.held.ind.has(v)).length;
    const people = PEOPLE.filter(p => p !== me)
      .map((p, i) => ({ p, i, s: score(p) }))
      .filter(x => x.s > 0)
      .sort((a, b) => b.s - a.s || a.i - b.i)
      .slice(0, SIMILAR_MAX)
      .map(x => copy(x.p));
    return { people };
  },

  async cost({ action }) {
    if (!Object.hasOwn(COST, action))
      throw new ConnectorError(
        "invalid",
        `there is no action ${action}; the actions are ${Object.keys(COST).join(", ")}`
      );
    return { amount: COST[action], unit: UNIT };
  }
} satisfies import("../../../server/connectors/contracts/people-search.ts").PeopleSearchConnector;
export default connector;
