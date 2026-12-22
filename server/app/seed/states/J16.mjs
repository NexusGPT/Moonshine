/* J16: J1's state (Zoë ruled out: she works at "L'Atelier Ferroviaire", a client of C7), Hélène the
   partner of Team Harbour, and a batch in Outreach with drafts for Mathéo and for the invented
   person Odile Vermeersch, who is NOT on the rules list. */

/** @import { Moment } from "../builders/time.mjs" */
import { journeyBase } from "./common.mjs";
import { eliaJudged, ELIA_NEED } from "../builders/judged.mjs";
import { invented, personRows, P } from "../builders/people.mjs";
import { draft } from "../builders/outreach.mjs";
import { daysAgo } from "../builders/time.mjs";

export const ODILE = "person-odile";

export const build = (/** @type {Moment} */ now) => [
  ...journeyBase(now),
  ...eliaJudged(now),
  ...personRows([
    invented({
      id: ODILE,
      firstName: "Odile",
      lastName: "Vermeersch",
      headline: "Contract Manager, utilities",
      company: "Invented Calderwyn NV",
      title: "Contract Manager",
      languages: ["French", "Dutch"],
      fetchedAt: daysAgo(now, 1)
    })
  ]),
  draft({
    id: "draft-matheo",
    personId: P.matheo,
    needId: ELIA_NEED,
    text: "Bonjour Mathéo,\n\nJe suis Business Manager et je cherche un Contract & Claim Manager pour un client du secteur de l'énergie.\n\nLena Marivaux, Business Manager",
    language: "fr"
  }),
  draft({
    id: "draft-odile",
    personId: ODILE,
    needId: ELIA_NEED,
    text: "Bonjour Odile,\n\nJe suis Business Manager et je cherche un Contract & Claim Manager pour un client du secteur de l'énergie.\n\nLena Marivaux, Business Manager",
    language: "fr"
  })
];
