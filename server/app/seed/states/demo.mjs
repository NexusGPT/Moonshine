/* State 'demo': base plus a living firm for the owner's sign-in on the hosted app. Additive over base:
   every base row keeps its id and content, the demo rows have their own ids (prefix demo-), so
   `run.mjs demo` can insert only what is absent. Reads no file (the hosted image has no journeys/).

   The demo person is base's `member-sample-ilse`, the owner of base's sample need (`need-sample-hollisant`):
   an existing row may not change, so she becomes the partner of Team Harbour by a NEW membership row
   (role partner, effective 14 days before now; membership is dated, the latest in force wins) and a
   new team row whose partnerId is hers. Her member row changes only by the door's identity exception. */

/** @import { Moment } from "../builders/time.mjs" */
import { row } from "../rows.mjs";
import { build as base, SAMPLE_NEED_ID } from "./base.mjs";
import { SAMPLE_MEMBERS, ENTITY_ID, memberRows } from "../builders/org.mjs";
import { demoPeople } from "../builders/demo-people.mjs";
import { judgedRows, keep, skip, pipelineRow } from "../builders/judged.mjs";
import { campaign, campaignPeople, campaignRun } from "../builders/campaigns.mjs";
import { thread, draft } from "../builders/outreach.mjs";
import { clientId } from "../builders/clients.mjs";
import { daysAgo, plusMinutes, todayAt, iso, dayOf } from "../builders/time.mjs";

const ILSE = SAMPLE_MEMBERS.find(b => b.id === "member-sample-ilse");
if (!ILSE) throw new Error("base has no member-sample-ilse");
export const DEMO_PERSON = ILSE.id;
export const DEMO_TEAM = "team-harbour";
export const SECOND_MEMBER = {
  id: "member-demo-wout",
  name: "Wout Hasselbeke",
  unit: "Projects unit",
  teamId: DEMO_TEAM,
  role: "member"
};
export const HOSTED_TEST_MEMBER = {
  id: "member-hosted-test",
  name: "Hosted Testperson",
  unit: "Life Sciences",
  teamId: "team-delta",
  role: "member"
};
export const SECOND_NEED = "demo-need-fluvius";
const NEED = SAMPLE_NEED_ID;
const ME = DEMO_PERSON;

/** Pipeline of the Hollisant need: [person, stage, days in stage]; 3 people stuck 7 days or more. */
/** @type {[string, import("../../../../src/contracts/types.ts").PipelineEntry["stage"], number][]} */
const PIPE = [
  ["demo-p01", "Presented", 2],
  ["demo-p02", "In the CRM", 3],
  ["demo-p07", "Interview", 10],
  ["demo-p03", "Replied", 8],
  ["demo-p05", "Replied", 1],
  ["demo-p04", "Contacted", 9],
  ["demo-p06", "Contacted", 2],
  ["demo-p08", "Sourced", 1],
  ["demo-p09", "Sourced", 2]
];

export function demoRows(/** @type {Moment} */ now) {
  const people = demoPeople(daysAgo(now, 6));
  const by = (/** @type {string} */ id) => {
    const found = people.find(p => p.id === id);
    if (!found) throw new Error(`no demo person ${id}`);
    return found;
  };
  const eliaPeople = [
    "demo-p01",
    "demo-p02",
    "demo-p07",
    "demo-p03",
    "demo-p05",
    "demo-p04",
    "demo-p06",
    "demo-p08",
    "demo-p09",
    "demo-p11",
    "demo-p10",
    "demo-p12"
  ].map(by);
  const runToday = ["demo-p13", "demo-p14", "demo-p15"].map(by);
  const camp = "demo-camp-hollisant";
  const poolCamp = "demo-camp-pool-harbour";
  const seq = "demo-seq-hollisant";
  const alert = (
    /** @type {string} */ id,
    /** @type {string} */ kind,
    /** @type {{ record: string, id: string }} */ target,
    /** @type {number} */ minutes
  ) => row("alert", { id, memberId: ME, kind, target, read: false, at: plusMinutes(now, -minutes), sample: true });
  return [
    row("team", { id: DEMO_TEAM, name: "Team Harbour", entityId: ENTITY_ID, partnerId: ME, sample: true }),
    row("team", { id: "team-delta", name: "Team Delta", entityId: ENTITY_ID, partnerId: null, sample: true }),
    row("membership", {
      id: `mem-${ME}-harbour`,
      memberId: ME,
      teamId: DEMO_TEAM,
      role: "partner",
      effectiveFrom: dayOf(daysAgo(now, 14)),
      sample: true
    }),
    ...memberRows(now, SECOND_MEMBER, { nexusIdentity: `sample-${SECOND_MEMBER.id}` }),
    ...memberRows(now, HOSTED_TEST_MEMBER, { nexusIdentity: `sample-${HOSTED_TEST_MEMBER.id}` }),
    ...people.map(p => row("person", p)),
    // The Hollisant need of base: 12 judged people, one set aside by the client rule.
    ...judgedRows(now, NEED, eliaPeople),
    row("ruled-out", {
      id: "demo-ro-p12",
      needId: NEED,
      personId: "demo-p12",
      rule: "works at a client",
      reason: "Works at Calderwyn NV, a client",
      at: daysAgo(now, 5),
      broughtBack: null,
      sample: true
    }),
    ...PIPE.map(([personId], i) => keep(now, NEED, personId, ME, 9000 + i)),
    skip(now, NEED, "demo-p10", "Too little experience for this need", ME),
    skip(now, NEED, "demo-p11", "No studies listed", ME),
    ...PIPE.map(([personId, stage, d]) =>
      pipelineRow(now, {
        needId: NEED,
        personId,
        memberId: ME,
        stage,
        daysInStage: d,
        interviewAt: stage === "Interview" ? plusMinutes(now, 60) : null
      })
    ),
    // A second need of a second member of the team.
    row("need", {
      id: SECOND_NEED,
      clientText: "Planning engineer for a grid maintenance programme. Dutch and French. Three years at least.",
      clientId: clientId("Talmerei"),
      unit: "Projects unit",
      ownerMemberId: SECOND_MEMBER.id,
      deadline: null,
      status: "open",
      decider: null,
      createdAt: daysAgo(now, 4),
      sample: true
    }),
    row("criterion", {
      id: `${SECOND_NEED}-crit-languages`,
      needId: SECOND_NEED,
      text: "Speaks Dutch and French",
      priority: "must-have",
      factor: "languages",
      origin: "stated",
      quote: "Dutch and French.",
      confirmedByClient: true,
      sample: true
    }),
    row("criterion", {
      id: `${SECOND_NEED}-crit-experience`,
      needId: SECOND_NEED,
      text: "Three years of experience",
      priority: "must-have",
      factor: "experience",
      origin: "stated",
      quote: "Three years at least.",
      confirmedByClient: true,
      sample: true
    }),
    ...judgedRows(now, SECOND_NEED, ["demo-p06", "demo-p13", "demo-p17"].map(by), { topScore: 81 }),
    keep(now, SECOND_NEED, "demo-p06", SECOND_MEMBER.id, 3000),
    pipelineRow(now, {
      needId: SECOND_NEED,
      personId: "demo-p06",
      memberId: SECOND_MEMBER.id,
      stage: "Contacted",
      daysInStage: 3
    }),
    // The campaign of the Hollisant need, with today's run of 3 new people to review.
    ...campaign({ id: camp, needId: NEED, teamId: DEMO_TEAM, ownerMemberId: ME, createdAt: daysAgo(now, 6) }),
    ...campaignPeople(
      camp,
      eliaPeople.filter(p => p.id !== "demo-p12").map(p => p.id),
      daysAgo(now, 6)
    ),
    campaignRun({
      id: `${camp}-run-1`,
      campaignId: camp,
      at: daysAgo(now, 6),
      peopleFound: 11,
      newPeople: 11,
      asked: "Contract & Claim Manager, Belgium"
    }),
    ...judgedRows(now, NEED, runToday, { topScore: 74 }),
    ...campaignPeople(
      camp,
      runToday.map(p => p.id),
      todayAt(now, "07:30")
    ),
    campaignRun({
      id: `${camp}-run-2`,
      campaignId: camp,
      at: todayAt(now, "07:30"),
      peopleFound: 5,
      newPeople: 3,
      asked: "Contract & Claim Manager, Belgium"
    }),
    // The pool: a campaign with no need.
    ...campaign({
      id: poolCamp,
      needId: null,
      teamId: DEMO_TEAM,
      ownerMemberId: ME,
      createdAt: daysAgo(now, 20),
      poolFirst: true,
      schedule: "Every Monday at 08:00"
    }),
    ...campaignPeople(poolCamp, ["demo-p16"], daysAgo(now, 2), "proactive email"),
    ...campaignPeople(poolCamp, ["demo-p17"], daysAgo(now, 2), "LinkedIn inbound"),
    ...campaignPeople(poolCamp, ["demo-p18"], daysAgo(now, 2), "website form"),
    // A reply waiting, and the sequence with people due today.
    ...thread({
      id: "demo-thread-p05",
      memberId: ME,
      personId: "demo-p05",
      messages: [
        {
          direction: "out",
          text: "Bonjour Bastien, je cherche un Contract & Claim Manager pour un client du secteur de l'énergie.",
          at: daysAgo(now, 3)
        },
        {
          direction: "in",
          text: "Bonjour, oui, cela m'intéresse. Je suis libre jeudi pour un appel.",
          at: plusMinutes(now, -45)
        }
      ]
    }),
    row("sequence", {
      id: seq,
      needId: NEED,
      status: "published",
      ownerMemberId: ME,
      defaultDelayDays: 7,
      sample: true
    }),
    row("sequence-step", {
      id: `${seq}-step-1`,
      sequenceId: seq,
      number: 1,
      channel: "LinkedIn",
      daysAfterPrevious: 0,
      text: "Hello {firstName}, I am looking for a Contract & Claim Manager for a client in energy. Would you send me your CV?",
      stopRule: "Stop when the person replies",
      sample: true
    }),
    row("sequence-step", {
      id: `${seq}-step-2`,
      sequenceId: seq,
      number: 2,
      channel: "LinkedIn",
      daysAfterPrevious: 7,
      text: "Hello {firstName}, a short follow-up on my message of last week. Are you open to a call?",
      stopRule: "Stop when the person replies",
      sample: true
    }),
    ...["demo-p04", "demo-p06"].map(personId =>
      row("sequence-enrolment", {
        id: `${seq}-enr-${personId}`,
        personId,
        sequenceId: seq,
        currentStep: 2,
        nextDueAt: iso(now),
        stopped: null,
        sample: true
      })
    ),
    draft({
      id: "demo-draft-p08",
      personId: "demo-p08",
      needId: NEED,
      text: "Dag Saar,\n\nIk ben Business Manager en ik zoek een Contract & Claim Manager voor een klant in de energiesector. Stuur je me je cv?\n\nIlse Brakelmeers, Business Manager",
      language: "nl"
    }),
    draft({
      id: "demo-draft-p09",
      personId: "demo-p09",
      needId: NEED,
      text: "Bonjour Mehdi,\n\nJe suis Business Manager et je cherche un Contract & Claim Manager pour un client du secteur de l'énergie.\n\nIlse Brakelmeers, Business Manager",
      language: "fr"
    }),
    alert("demo-alert-reply", "reply", { record: "thread", id: "demo-thread-p05" }, 45),
    alert("demo-alert-new-people", "new people", { record: "campaign", id: camp }, 120)
  ];
}

export const build = (/** @type {Moment} */ now) => [...base(now), ...demoRows(now)];
