/* J24: J1's state (People of the Hollisant need hold 12 people), Lena's Recruiter line stopped (as J7),
   and four unread alerts for Lena: a reply, new people, the stopped account and a mention. */

/** @import { Moment } from "../builders/time.mjs" */
import { row } from "../rows.mjs";
import { journeyBase } from "./common.mjs";
import { eliaJudged, ELIA_NEED } from "../builders/judged.mjs";
import { stoppedRecruiter, accountAlert } from "./J7.mjs";
import { thread } from "../builders/outreach.mjs";
import { P } from "../builders/people.mjs";
import { plusMinutes, daysAgo } from "../builders/time.mjs";
import { LENA, RUBEN } from "../builders/identities.mjs";

export const build = (/** @type {Moment} */ now) => {
  const alert = (
    /** @type {string} */ id,
    /** @type {string} */ kind,
    /** @type {{ record: string, id: string }} */ target,
    /** @type {number} */ minutes
  ) => row("alert", { id, memberId: LENA, kind, target, read: false, at: plusMinutes(now, -minutes), sample: true });
  return [
    ...journeyBase(now, { [LENA]: { connections: stoppedRecruiter } }),
    ...eliaJudged(now),
    ...thread({
      id: "thread-lena-ines",
      memberId: LENA,
      personId: P.ines,
      messages: [
        {
          direction: "out",
          text: "Hello Inès, I am looking for a Contract & Claim Manager for a client in energy.",
          at: daysAgo(now, 2)
        },
        { direction: "in", text: "Hello Lena, thank you. Yes, I would like to hear more.", at: plusMinutes(now, -30) }
      ]
    }),
    row("note", {
      id: "note-ruben-mentions-lena",
      subject: { kind: "person", id: P.matheo },
      authorId: RUBEN,
      text: "@Lena Marivaux he called me back about rail, worth a look",
      mentions: [LENA],
      at: plusMinutes(now, -90),
      sample: true
    }),
    alert("alert-lena-reply", "reply", { record: "thread", id: "thread-lena-ines" }, 30),
    alert("alert-lena-new-people", "new people", { record: "need", id: ELIA_NEED }, 60),
    accountAlert(now, LENA),
    alert("alert-lena-mention", "mention", { record: "note", id: "note-ruben-mentions-lena" }, 90)
  ];
};
