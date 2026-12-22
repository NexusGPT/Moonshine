/* J22: J1's state plus: Pieter-Jan and Tibo Kept (4 Kept in all with Mathéo and Inès); Tibo on the
   firm's do-not-contact list; Ruben wrote to Inès this calendar month (a dry-run message on his
   thread); drafts in Outreach for the three who can be written to (Mathéo, Inès, Pieter-Jan). */

/** @import { Moment } from "../builders/time.mjs" */
import { journeyBase } from "./common.mjs";
import { eliaJudged, ELIA_NEED, keep } from "../builders/judged.mjs";
import { thread, draft, doNotContact } from "../builders/outreach.mjs";
import { P } from "../builders/people.mjs";
import { monthStart, daysAgo } from "../builders/time.mjs";
import { RUBEN, HELENE, LENA } from "../builders/identities.mjs";

const text = (/** @type {string} */ first) =>
  `Hello ${first},\n\nI am a Business Manager and I am looking for a Contract & Claim Manager for a client in energy. Would you send me your CV?\n\nLena Marivaux, Business Manager`;

export const build = (/** @type {Moment} */ now) => [
  ...journeyBase(now),
  ...eliaJudged(now),
  keep(now, ELIA_NEED, P.pieterJan, LENA, 58),
  keep(now, ELIA_NEED, P.tibo, LENA, 57),
  doNotContact({
    id: "roc-tibo",
    personId: P.tibo,
    reason: "Asked not to be contacted again",
    setBy: HELENE,
    at: daysAgo(now, 20)
  }),
  ...thread({
    id: "thread-ruben-ines",
    memberId: RUBEN,
    personId: P.ines,
    status: "waiting",
    messages: [
      { direction: "out", text: "Hello Inès, I have a mission in rail that may interest you.", at: monthStart(now) }
    ]
  }),
  draft({ id: "draft-matheo", personId: P.matheo, needId: ELIA_NEED, text: text("Mathéo") }),
  draft({ id: "draft-ines", personId: P.ines, needId: ELIA_NEED, text: text("Inès") }),
  draft({ id: "draft-pieter-jan", personId: P.pieterJan, needId: ELIA_NEED, text: text("Pieter-Jan") })
];
