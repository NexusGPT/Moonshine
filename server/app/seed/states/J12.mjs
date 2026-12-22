/* J12: the partner Hélène (Team Harbour), Ruben, Team Delta, the identities' industries, J1's state,
   and a draft in Outreach to the invented person Bram Lievensdaele, who is NOT on the rules list:
   the journey adds him, then Outreach must block the draft. */

/** @import { Moment } from "../builders/time.mjs" */
import { journeyBase } from "./common.mjs";
import { eliaJudged, ELIA_NEED } from "../builders/judged.mjs";
import { industries } from "../builders/identities.mjs";
import { invented, personRows } from "../builders/people.mjs";
import { draft } from "../builders/outreach.mjs";
import { daysAgo } from "../builders/time.mjs";

export const BRAM = "person-bram";

export const build = (/** @type {Moment} */ now) => [
  ...journeyBase(now),
  ...industries(),
  ...eliaJudged(now),
  ...personRows([
    invented({
      id: BRAM,
      firstName: "Bram",
      lastName: "Lievensdaele",
      headline: "Claims Manager, civil works",
      company: "Invented Mistrelle BV",
      title: "Claims Manager",
      languages: ["Dutch", "French", "English"],
      fetchedAt: daysAgo(now, 1)
    })
  ]),
  draft({
    id: "draft-bram",
    personId: BRAM,
    needId: ELIA_NEED,
    text: "Dag Bram,\n\nIk ben Business Manager en ik zoek een Contract & Claim Manager voor een klant in de energiesector.\n\nLena Marivaux, Business Manager",
    language: "nl"
  })
];
