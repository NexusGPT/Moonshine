/* J18: from J4's state. The sequence "Hollisant, 3 steps" (signed J18.1) as a draft with its three steps
   (the label counts the steps, so 3 are seeded; the journey adds one and publishes). Days from the first
   message: 0, 3, 6 (LinkedIn waits 3 to 28 days), so the journey's added step is the only one on day 7; Inès and Pieter-Jan (Kept) enrolled and due today; Mathéo enrolled
   and stopped because he replied: his thread holds the dry-run first message and his reply. */

/** @import { Moment } from "../builders/time.mjs" */
import { row } from "../rows.mjs";
import { journeyBase } from "./common.mjs";
import { eliaJudged, ELIA_NEED, keep, pipelineRow } from "../builders/judged.mjs";
import { thread } from "../builders/outreach.mjs";
import { P } from "../builders/people.mjs";
import { daysAgo, plusMinutes, iso } from "../builders/time.mjs";
import { LENA } from "../builders/identities.mjs";

export const SEQUENCE = "seq-hollisant";

export function build(/** @type {Moment} */ now) {
  const enrol = (
    /** @type {string} */ personId,
    /** @type {{ nextDueAt?: string | null, stopped?: string | null }} */ o
  ) =>
    row("sequence-enrolment", {
      id: `${SEQUENCE}-enr-${personId}`,
      personId,
      sequenceId: SEQUENCE,
      currentStep: 2,
      nextDueAt: null,
      stopped: null,
      sample: true,
      ...o
    });
  return [
    ...journeyBase(now),
    ...eliaJudged(now),
    keep(now, ELIA_NEED, P.pieterJan, LENA, 58),
    pipelineRow(now, { needId: ELIA_NEED, personId: P.pieterJan, stage: "Contacted", daysInStage: 7 }),
    row("sequence", {
      id: SEQUENCE,
      needId: ELIA_NEED,
      status: "draft",
      ownerMemberId: LENA,
      defaultDelayDays: 7,
      sample: true
    }),
    row("sequence-step", {
      id: `${SEQUENCE}-step-1`,
      sequenceId: SEQUENCE,
      number: 1,
      channel: "LinkedIn",
      daysAfterPrevious: 0,
      text: "Hello {firstName}, I am looking for a Contract & Claim Manager for a client in energy. Would you send me your CV?",
      stopRule: "Stop when the person replies",
      sample: true
    }),
    row("sequence-step", {
      id: `${SEQUENCE}-step-2`,
      sequenceId: SEQUENCE,
      number: 2,
      channel: "LinkedIn",
      daysAfterPrevious: 3,
      text: "Hello {firstName}, a short follow-up on my message of last week. Are you open to a call?",
      stopRule: "Stop when the person replies",
      sample: true
    }),
    row("sequence-step", {
      id: `${SEQUENCE}-step-3`,
      sequenceId: SEQUENCE,
      number: 3,
      channel: "LinkedIn",
      daysAfterPrevious: 3,
      text: "Hello {firstName}, my last message on this role. If the timing is wrong, I am glad to keep in touch.",
      stopRule: "Stop when the person replies",
      sample: true
    }),
    enrol(P.ines, { nextDueAt: iso(now) }),
    enrol(P.pieterJan, { nextDueAt: iso(now) }),
    enrol(P.matheo, { stopped: "replied" }),
    ...thread({
      id: "thread-lena-matheo",
      memberId: LENA,
      personId: P.matheo,
      messages: [
        {
          direction: "out",
          text: "Bonjour Mathéo, je cherche un Contract & Claim Manager pour un client du secteur de l'énergie.",
          at: daysAgo(now, 7)
        },
        {
          direction: "in",
          text: "Bonjour Lena, oui, je suis intéressé. Quand pouvons-nous nous appeler ?",
          at: plusMinutes(now, -120)
        }
      ]
    })
  ];
}
