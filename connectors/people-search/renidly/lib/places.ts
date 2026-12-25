/* A place of the screens, or a typed one, in the provider's two place filters: geo_country_code (one country, two letters of ISO 3166-1)
   and geo_city (the start of a town's name, small typing mistakes allowed). It has none for a state, a region or a continent.

   readPlace(value) -> { params, wider }
     params   the filters; null when the provider has none for this place ("Iowa", "Europe", "Other"): it must not be sent as a town,
              every search costs a credit
     wider    true when the place named a state too: the town is asked in the whole country
     Countries by their English, French or Dutch name (the platform's own list), or by a name of EXTRA. A Belgian place of
     LinkedIn's list (li-places.ts) is sent whole. */

import { O01PLACES, start as readPlaces } from "../../../../public/app/ui/li-places.ts";
import { listsOf } from "../../../_lib/screen-lists.ts";

/** Lower case, accents folded, single spaces. */
export const fold = (s: unknown) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
const plain = (s: unknown) => fold(s).replace(/&/g, "and");

/* codes the platform names that are no country: unions, test codes and parts of another country */
const NO_COUNTRY = new Set(["EU", "EZ", "UN", "ZZ", "XA", "XB", "QO", "AC", "CP", "DG", "EA", "IC", "TA"]);
/* the names of the screen's list and of everyday typing that the platform writes another way */
const EXTRA: Record<string, string[]> = {
  BN: ["Brunei Darussalam"],
  CD: ["Democratic Republic of the Congo"],
  CG: ["Congo"],
  CI: ["Cote D'Ivoire (Ivory Coast)", "Ivory Coast"],
  CV: ["Cabo Verde"],
  CZ: ["Czech Republic", "Czechia", "République tchèque"],
  FM: ["Federated States of Micronesia"],
  FR: ["France, Metropolitan"],
  GB: ["UK", "Great Britain"],
  GS: ["S. Georgia and S. Sandwich Islands"],
  HK: ["Hong Kong", "Hong Kong SAR", "Hong Kong Special Administrative Region"],
  HM: ["Heard Island and McDonald Islands"],
  KN: ["Saint Kitts and Nevis"],
  KP: ["Korea (North)"],
  KR: ["Korea"],
  MM: ["Myanmar"],
  MO: ["Macau", "Macao", "Macao SAR"],
  NL: ["The Netherlands", "Holland"],
  OM: ["Sultanate of Oman"],
  PM: ["Saint Pierre and Miquelon"],
  PN: ["Pitcairn"],
  PS: ["Palestinian Authority", "Palestine"],
  RU: ["Russian Federation"],
  SH: ["St Helena, Ascension, Tristan da Cunha"],
  SK: ["Slovak Republic"],
  SZ: ["Swaziland"],
  TR: ["Turkey"],
  AE: ["UAE"],
  US: ["USA", "US", "United States of America"],
  VA: ["Vatican City State (Holy See)"],
  VC: ["Saint Vincent and the Grenadines"],
  VG: ["Virgin Islands (British)"],
  VI: ["Virgin Islands (U.S.)"]
};
const COUNTRY: Map<string, string> = new Map();
for (const language of ["en", "fr", "nl"]) {
  const names = new Intl.DisplayNames([language], { type: "region", fallback: "none" });
  for (let a = 65; a <= 90; a++)
    for (let b = 65; b <= 90; b++) {
      const cc = String.fromCharCode(a, b),
        name = names.of(cc);
      /* a code no longer in use ("FX", "UK") is written as today's ("FR", "GB") */
      if (name && !NO_COUNTRY.has(cc) && Intl.getCanonicalLocales(`und-${cc}`)[0] === `und-${cc}`)
        COUNTRY.set(plain(name), cc);
    }
}
for (const [cc, names] of Object.entries(EXTRA)) for (const n of names) COUNTRY.set(plain(n), cc);

const CANADA = new Set(
  [
    "Alberta",
    "British Columbia",
    "Manitoba",
    "New Brunswick",
    "Newfoundland And Labrador",
    "Northwest Territories",
    "Nova Scotia",
    "Nunavut",
    "Ontario",
    "Prince Edward Island",
    "Quebec",
    "Saskatchewan",
    "Yukon"
  ].map(plain)
);
/* typed names wider than a town that are no country of the standard's list */
const WIDER = new Set(["England", "Scotland", "Wales", "Northern Ireland", "European Union"].map(plain));
const STATES_OF: Record<string, string> = { Asia: "IN", "Latin America": "BR", "North America": "US" };
/* towns that carry the name of their state, or that the screen's list writes another way */
const TOWNS: Record<string, { town: string; cc: string }> = Object.fromEntries(
  (
    [
      ["New York", "New York", "US"],
      ["New York City", "New York", "US"],
      ["San Francisco Bay", "San Francisco", "US"],
      ["District Of Columbia", "Washington", "US"],
      ["Washington D.C. Metro", "Washington", "US"],
      ["Rio de Janeiro", "Rio de Janeiro", "BR"],
      ["São Paulo", "São Paulo", "BR"],
      ["Delhi", "Delhi", "IN"],
      ["Chandigarh", "Chandigarh", "IN"],
      ["Puducherry (Pondicherry)", "Puducherry", "IN"],
      ["Beijing City", "Beijing", "CN"],
      ["Shanghai City", "Shanghai", "CN"],
      ["Ålborg", "Aalborg", "DK"],
      ["Århus", "Aarhus", "DK"],
      ["Frankfurt Am Main", "Frankfurt", "DE"],
      ["Almere Stad", "Almere", "NL"]
    ] as const
  ).map(([name, town, cc]): [string, { town: string; cc: string }] => [plain(name), { town, cc }])
);

readPlaces();
const LI = new Map(O01PLACES.places.map(([name]) => [fold(name), name]));
/** LinkedIn's exact name of a place of the list (any case or accents, with or without a final ", Belgium"), or null. */
function liPlace(v: string) {
  const parts = v.split(",");
  if (parts.length > 1 && COUNTRY.get(plain(parts.at(-1))) === O01PLACES.country.code) parts.pop();
  return LI.get(fold(parts.join(","))) ?? null;
}

const entryOf = (name: string) => listsOf().loc.find(e => plain(e.v) === name);
/** The country of a state the screen lists by its name alone, or null. */
function stateOf(name: string) {
  const e = entryOf(name);
  if (e?.k !== "Area" || name.includes(",") || name.endsWith(" area")) return null;
  return CANADA.has(name) ? "CA" : (STATES_OF[e.g ?? ""] ?? null);
}
/** The name without the words a list puts around a town: "Greater Paris Area" is Paris. */
const bare = (part: string) =>
  part
    .replace(/^greater /i, "")
    .replace(/ area$/i, "")
    .trim();

export function readPlace(value: string): { params: Record<string, string> | null; wider: boolean } {
  /* the list writes ":" where a name holds a dot ("St: Louis") */
  const text = String(value).replace(/:/g, ".").trim(),
    name = plain(text),
    entry = entryOf(plain(value)),
    sure = (params: Record<string, string> | null) => ({ params, wider: false });
  const state = stateOf(name),
    country = COUNTRY.get(name);
  if (country && !state) return sure({ geo_country_code: country });
  if (WIDER.has(name) || (entry && entry.k !== "Area")) return sure(null);
  const li = liPlace(text);
  if (li) return sure({ geo_city: li, geo_country_code: O01PLACES.country.code });

  const [first = "", ...rest] = text.split(",").map(bare).filter(Boolean);
  const known = TOWNS[plain(first)],
    states = rest.map(p => stateOf(plain(p))),
    named = rest.map(p => (stateOf(plain(p)) ? undefined : COUNTRY.get(plain(p)))).find(Boolean);
  /* a state alone, or with its country only */
  if (!known && stateOf(plain(first)) && !states.some(Boolean)) return sure(null);
  /* a typed "Tbilisi, Georgia" is no town of the state: the screen's own list alone means the state */
  const inState = entry || !rest.some(p => COUNTRY.has(plain(p))) ? states.find(Boolean) : undefined;
  const cc = named ?? inState ?? known?.cc ?? (entry ? STATES_OF[entry.g ?? ""] : undefined);
  /* "Miami/Fort Lauderdale": the first of the towns */
  const town = known && (!cc || cc === known.cc) ? known.town : first.split("/")[0].trim();
  if (town.length < 3) return sure(null);
  return { params: { geo_city: town, ...(cc ? { geo_country_code: cc } : {}) }, wider: Boolean(inState) };
}
