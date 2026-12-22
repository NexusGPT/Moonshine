/* J11 (and the ground of J27): Team Harbour's pipeline. 7 people in "Replied" (Lena 4 on the Hollisant
   need, Ruben 3 on a Nordhaven need of C7), 6 Keep decisions of the team with no team decision yet
   (the figure "waiting for a team decision"), and one Keep already decided by last week's team
   review (Marthe), so the 6 is not simply "every Keep". Other stages: Casper Contacted, Noor Sourced. */

/** @import { Moment } from "../builders/time.mjs" */
import { row } from "../rows.mjs";
import { journeyBase } from "./common.mjs";
import { castClients, judgedRows, keep, pipelineRow, ELIA_NEED } from "../builders/judged.mjs";
import { eliaNeed } from "../builders/need.mjs";
import { castPeople, personRows, P } from "../builders/people.mjs";
import { daysAgo } from "../builders/time.mjs";
import { LENA, RUBEN, HELENE } from "../builders/identities.mjs";

export const NORDHAVEN_NEED = "need-nordhaven";

export function teamPipeline(/** @type {Moment} */ now) {
  const people = castPeople();
  const pick = (/** @type {string[]} */ ...ids) =>
    ids.map(id => {
      const found = people.find(p => p.id === id);
      if (!found) throw new Error(`no person ${id}`);
      return found;
    });
  const lenaReplied = [P.matheo, P.ines, P.pieterJan, P.marthe];
  const rubenReplied = [P.silvan, P.delphine, P.tibo];
  const review = "review-harbour-last-week";
  return [
    ...castClients(),
    ...eliaNeed({ id: ELIA_NEED, ownerMemberId: LENA, createdAt: daysAgo(now, 10) }),
    row("need", {
      id: NORDHAVEN_NEED,
      clientText: "Planning engineer for a grid maintenance programme. Dutch and French. Three years at least.",
      clientId: "client-01",
      unit: "Projects unit",
      ownerMemberId: RUBEN,
      deadline: null,
      status: "open",
      decider: null,
      createdAt: daysAgo(now, 9),
      sample: true
    }),
    ...personRows(people),
    ...judgedRows(now, ELIA_NEED, pick(...lenaReplied, P.casper, P.noor)),
    ...judgedRows(now, NORDHAVEN_NEED, pick(...rubenReplied)),
    ...lenaReplied.map(id => pipelineRow(now, { needId: ELIA_NEED, personId: id, stage: "Replied", daysInStage: 2 })),
    ...rubenReplied.map(id =>
      pipelineRow(now, { needId: NORDHAVEN_NEED, personId: id, memberId: RUBEN, stage: "Replied", daysInStage: 3 })
    ),
    pipelineRow(now, { needId: ELIA_NEED, personId: P.casper, stage: "Contacted", daysInStage: 2 }),
    pipelineRow(now, { needId: ELIA_NEED, personId: P.noor, stage: "Sourced", daysInStage: 1 }),
    ...[P.matheo, P.ines, P.pieterJan, P.marthe].map((id, i) => keep(now, ELIA_NEED, id, LENA, 600 + i)),
    ...rubenReplied.map((id, i) => keep(now, NORDHAVEN_NEED, id, RUBEN, 700 + i)),
    row("review-session", {
      id: review,
      kind: "team",
      scope: "team",
      ledBy: HELENE,
      startedAt: daysAgo(now, 7),
      endedAt: daysAgo(now, 6.95),
      peopleCovered: 1,
      sample: true
    }),
    row("team-decision", {
      id: `td-${ELIA_NEED}-${P.marthe}`,
      needId: ELIA_NEED,
      personId: P.marthe,
      outcome: "keep",
      decidedBy: HELENE,
      reviewSessionId: review,
      at: daysAgo(now, 6.96),
      sample: true
    })
  ];
}

export const build = (/** @type {Moment} */ now) => [...journeyBase(now), ...teamPipeline(now)];
