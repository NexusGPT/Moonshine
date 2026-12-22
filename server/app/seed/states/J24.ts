/* J24: J1's state (People of the Hollisant need hold 12 people), Lena's Recruiter line stopped (as J7),
   and four unread alerts for Lena: a reply, new people, the stopped account and a mention. */

import type { Moment } from "../builders/time.ts";
import { row } from "../rows.ts";
import { journeyBase } from "./common.ts";
import { eliaJudged, ELIA_NEED } from "../builders/judged.ts";
import { stoppedRecruiter, accountAlert } from "./J7.ts";
import { thread } from "../builders/outreach.ts";
import { P } from "../builders/people.ts";
import { plusMinutes, daysAgo } from "../builders/time.ts";
import { LENA, RUBEN } from "../builders/identities.ts";

export const build = (now: Moment) => {
  const alert = (id: string, kind: string, target: { record: string; id: string }, minutes: number) =>
    row("alert", { id, memberId: LENA, kind, target, read: false, at: plusMinutes(now, -minutes), sample: true });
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
