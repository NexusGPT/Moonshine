/* The client list of each unit (signed choice 4): invented company names (sample/invented-names.json,
   scan/invented-names-used.json), each flagged as a client of the firm. Company names only: no decider (no real person in the seed),
   earlier placements 0 until CRM gives them. */

import { row } from "../rows.mjs";

export const CLIENTS_BY_UNIT = {
  "Life Sciences": ["Brivane", "Ibervane", "Kadenwyck", "Lumenhal"],
  "Projects unit": [
    "Ostrelle",
    "Sorrelune",
    "Talmerei",
    "Garrowick",
    "Oskarden",
    "Pellwick",
    "Tavelund",
    "Astromar Ltd",
    "Hollisant",
    "Brennholt NV",
    "Calderwyn NV"
  ],
  "Finance unit": ["Corvanto BV", "Dornavel BV", "Eskerline NV", "Fennimoor BV"]
};

export const clientId = (/** @type {string} */ name) => `client-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
export const ELIA_CLIENT_ID = clientId("Hollisant");

export function unitClients() {
  return Object.entries(CLIENTS_BY_UNIT).flatMap(([unit, names]) =>
    names.map(name =>
      row("client", {
        id: clientId(name),
        name,
        unit,
        decider: null,
        earlierPlacements: 0,
        ownClient: true,
        sample: true
      })
    )
  );
}
