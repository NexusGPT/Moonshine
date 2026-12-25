/* Where a person lives, and what they speak, in the vendor's own values. Its place fields hold whole values ("ghent", "flanders",
   "belgium"; location_metro: "town, state", United States only), so a place is asked by its parts, never by its written line.

   placeOf(value) -> { clause, loose }
     clause   one clause of the vendor's query, null when the vendor has no such place ("Other")
     loose    true when the text named a wider place the vendor's countries and states do not hold ("Ghent, Flemish Region"): the
              town alone is asked
     place-map.json first (the places the vendor writes another way); then a region, a country or a state of the screen's list;
     then a town, with the country and the state named after it. A word typed alone is a town, a region or a country.
   languagesOf(value) -> the vendor's names of a language */

import { readFileSync } from "node:fs";
import { listsOf } from "../../../_lib/screen-lists.ts";
import type { JsonObject } from "../../../../server/connectors/contracts/_shapes.ts";

/** Any of the entries; of an entry every field (metro, locality, region, country, continent); of a field any value. */
type Place = Record<string, string[]>[];
const MAP: { countries: Record<string, string[]>; areas: Record<string, Place>; languages: Record<string, string[]> } =
  JSON.parse(readFileSync(new URL("./place-map.json", import.meta.url), "utf8"));
const low = (v: string) => v.trim().toLowerCase();
const byName = <T>(o: Record<string, T>) => new Map(Object.entries(o).map(([k, v]) => [low(k), v]));
const COUNTRIES = byName(MAP.countries);
const AREAS = byName(MAP.areas);
const LANGUAGES = byName(MAP.languages);

/* the country of the states the screen lists by their name alone */
const STATES_OF: Record<string, string[]> = {
  Asia: ["india"],
  "Latin America": ["brazil"],
  "North America": ["united states", "canada"]
};
/** A name as written and without its accents: the vendor holds either. */
const forms = (v: string) => [...new Set([v, v.normalize("NFD").replace(/\p{M}/gu, "")])];
const entryOf = (name: string) => listsOf().loc.find(e => low(e.v) === name);
const countryOf = (name: string) => COUNTRIES.get(name) ?? (entryOf(name)?.k === "Country" ? [name] : null);
/** A state of the screen's list, as the vendor's region and country. */
function stateOf(name: string) {
  const e = entryOf(name),
    country = e?.k === "Area" && !name.includes(",") ? STATES_OF[e.g ?? ""] : undefined;
  return country ? { region: forms(name), country } : null;
}

function read(value: string): { place: Place; loose: boolean } {
  const name = low(value),
    sure = (place: Place) => ({ place, loose: false });
  const known = AREAS.get(name);
  if (known) return sure(known);
  if (entryOf(name)?.k === "Region") return sure([{ continent: [name] }]);
  const country = countryOf(name);
  if (country) return sure(country.length ? [{ country }] : []);
  const alone = stateOf(name);
  if (alone) return sure([alone]);

  const [town, ...wider] = name
    .split(",")
    .map(p =>
      p
        .replace(/^greater /, "")
        .replace(/ area$/, "")
        .trim()
    )
    .filter(Boolean);
  if (!town) return sure([]);
  const names = forms(town);
  if (!wider.length) return sure([{ locality: names }, { region: names }, { country: [town] }]);
  const state = wider.map(stateOf).find(Boolean),
    within = wider.map(countryOf).find(c => c?.length);
  if (state)
    return sure([
      { metro: state.region.map(r => `${town}, ${r}`) },
      { locality: names, region: state.region, country: within ?? state.country }
    ]);
  if (within)
    return sure([
      { locality: names, country: within },
      { region: names, country: within }
    ]);
  return { place: [{ locality: names }, { region: names }], loose: true };
}

export function placeOf(value: string): { clause: JsonObject | null; loose: boolean } {
  const { place, loose } = read(value);
  const any = place.map((entry): JsonObject => {
    const all = Object.entries(entry).map(
      ([part, values]): JsonObject => ({ terms: { [`location_${part}`]: values } })
    );
    return all.length === 1 ? all[0] : { bool: { must: all } };
  });
  return { clause: any.length > 1 ? { bool: { should: any } } : (any[0] ?? null), loose };
}

export const languagesOf = (value: string) => LANGUAGES.get(low(value)) ?? [low(value)];
