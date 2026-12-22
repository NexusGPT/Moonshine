/* "J1's state": what the end of journey J1 leaves. Lena's Hollisant need with its criteria, the 12 people
   of C2/C3 found by the search, judged (evaluation + score), Zoë set aside because she works at a
   client (hard rule, U-08), Mathéo and Inès kept and standing under Sourced, Lucien skipped with a
   reason. Plus the 3 invented clients of C7. Marks and factor marks quote the person's own lines. */

/** @import { Moment } from "./time.mjs" */
/** @typedef {ReturnType<typeof import("./people.mjs").toPerson>} Person */
import { row } from "../rows.mjs";
import { FACTORS } from "../../../../src/contracts/base.mjs";
import { eliaNeed, CRITERIA, criterionId } from "./need.mjs";
import { castPeople, personRows, P } from "./people.mjs";
import { fixture } from "./fixtures.mjs";
import { daysAgo, plusMinutes } from "./time.mjs";
import { LENA } from "./identities.mjs";

export const ELIA_NEED = "need-hollisant";

/** The 3 invented clients of C7 (fixture). The fixture's `note` key is not a client field. */
export function castClients() {
  /** @type {{ clients: { id: string, name: string, unit: string, decider: string, earlierPlacements: number, ownClient: boolean }[] }} */
  const file = fixture("clients.json");
  return file.clients.map(c =>
    row("client", {
      id: c.id,
      name: c.name,
      unit: c.unit,
      decider: c.decider,
      earlierPlacements: c.earlierPlacements,
      ownClient: c.ownClient,
      sample: true
    })
  );
}

/** @param {Person["experiences"][number]} e */
const expLine = e => `${e.title}, ${e.company}`;
/** @param {Person} p */
const langLine = p => `Languages: ${p.languages.map(l => (l.level ? `${l.name} (${l.level})` : l.name)).join(", ")}`;
/** @param {Person} p */
const placeLine = p => (p.location?.city ? `${p.location.city}, ${p.location.country}` : null);

/** The marks of one person against the Hollisant criteria, each quoting a line of the profile. */
export function marksOf(/** @type {string} */ needId, /** @type {Person} */ p) {
  const speaks = (/** @type {string} */ n) => p.languages.some(l => l.name === n);
  return CRITERIA.map(c => {
    const criterionId_ = criterionId(needId, c.key);
    if (c.key === "studies") {
      const line = p.education.find(s => /Master/i.test(s)) ?? p.education[0];
      if (!line) return { criterionId: criterionId_, status: "not stated", profileLine: null };
      return { criterionId: criterionId_, status: /Master/i.test(line) ? "met" : "likely", profileLine: line };
    }
    if (c.key === "experience") {
      if (p.experiences.length === 0) return { criterionId: criterionId_, status: "not stated", profileLine: null };
      return {
        criterionId: criterionId_,
        status: p.experiences.length >= 3 ? "met" : "likely",
        profileLine: expLine(p.experiences[0])
      };
    }
    if (c.key === "languages") {
      if (p.languages.length === 0) return { criterionId: criterionId_, status: "not stated", profileLine: null };
      return {
        criterionId: criterionId_,
        status: speaks("French") && speaks("Dutch") ? "met" : "not met",
        profileLine: langLine(p)
      };
    }
    const place = placeLine(p);
    if (!place) return { criterionId: criterionId_, status: "not stated", profileLine: null };
    return {
      criterionId: criterionId_,
      status: p.location?.country === "Belgium" ? "met" : "not met",
      profileLine: place
    };
  });
}

/** Exactly 8 factor marks in the order of FACTORS; a mark carries its basis line, null carries none. */
export function factorMarksOf(/** @type {Person} */ p) {
  /** @type {{ [factor: string]: { mark: number, basisLine: string | null } | null | undefined }} */
  const by = {
    experience: p.experiences.length
      ? { mark: Math.min(4, p.experiences.length - 1), basisLine: expLine(p.experiences[0]) }
      : null,
    studies: p.education.length ? { mark: 3, basisLine: p.education[0] } : null,
    languages: p.languages.length ? { mark: Math.min(4, p.languages.length + 1), basisLine: langLine(p) } : null,
    location: placeLine(p) ? { mark: 3, basisLine: placeLine(p) } : null
  };
  return FACTORS.map(factor => (by[factor] ? { factor, ...by[factor] } : { factor, mark: null, basisLine: null }));
}

/** Evaluation, score and source of people judged for a need, ranked in the given order. */
export function judgedRows(
  /** @type {Moment} */ now,
  /** @type {string} */ needId,
  /** @type {Person[]} */ people,
  { sourceKind = "campaign search", topScore = 92 } = {}
) {
  const at = daysAgo(now, 1);
  return people.flatMap((p, i) => [
    row("source", {
      id: `src-${needId}-${p.id}`,
      personId: p.id,
      threadId: null,
      kind: sourceKind,
      detail: needId,
      at,
      sample: true
    }),
    row("evaluation", {
      id: `eval-${needId}-${p.id}`,
      needId,
      personId: p.id,
      marks: marksOf(needId, p),
      traits: [],
      factorMarks: factorMarksOf(p),
      reasonLine: p.headline ? p.headline.split(/[,|]/)[0].trim().split(/\s+/).slice(0, 20).join(" ") : "",
      computedAt: at,
      sample: true
    }),
    row("score", {
      id: `score-${needId}-${p.id}`,
      needId,
      personId: p.id,
      value: Math.max(5, topScore - i * 6),
      factors: [
        { factor: "experience", weight: 0.4 },
        { factor: "studies", weight: 0.2 },
        { factor: "languages", weight: 0.25 },
        { factor: "location", weight: 0.15 }
      ],
      calibratedAt: null,
      computedAt: at,
      sample: true
    })
  ]);
}

export const keep = (
  /** @type {Moment} */ now,
  /** @type {string} */ needId,
  /** @type {number | string} */ personId,
  memberId = LENA,
  minutesAgo = 60
) =>
  row("decision", {
    id: `dec-${needId}-${personId}`,
    needId,
    personId,
    memberId,
    kind: "keep",
    reason: null,
    at: plusMinutes(now, -minutesAgo),
    sample: true
  });
export const skip = (
  /** @type {Moment} */ now,
  /** @type {string} */ needId,
  /** @type {string} */ personId,
  /** @type {string} */ reason,
  memberId = LENA
) =>
  row("decision", {
    id: `dec-${needId}-${personId}`,
    needId,
    personId,
    memberId,
    kind: "skip",
    reason,
    at: plusMinutes(now, -50),
    sample: true
  });

/** A pipeline row: the stage and the date of each stage reached so far. */
export function pipelineRow(
  /** @type {Moment} */ now,
  /** @type {{ needId: string, personId: string, memberId?: string, stage: string, daysInStage?: number, interviewAt?: string | null, notes?: string | null }} */ {
    needId,
    personId,
    memberId = LENA,
    stage,
    daysInStage = 1,
    interviewAt = null,
    notes = null
  }
) {
  const at = daysAgo(now, daysInStage);
  const order = ["Sourced", "Contacted", "Replied", "Interview", "In the CRM", "Presented", "Accepted"];
  /** @type {{ [stage: string]: string }} */
  const stageDates = {};
  order.slice(0, order.indexOf(stage) + 1).forEach((s, i, all) => {
    stageDates[s] = daysAgo(now, daysInStage + (all.length - 1 - i));
  });
  stageDates[stage] = at;
  return row("pipeline-entry", {
    id: `pe-${needId}-${personId}`,
    personId,
    needId,
    memberId,
    stage,
    stageDates,
    interviewAt,
    notes,
    sample: true
  });
}

/** J1's state for Lena (without the identities: the state file adds them first). */
export function eliaJudged(/** @type {Moment} */ now, { pipeline = true } = {}) {
  const people = castPeople();
  const ranked = people.filter(p => p.id !== P.zoe);
  const zoe = people.find(p => p.id === P.zoe);
  if (!zoe) throw new Error("the cast has no Zoe");
  return [
    ...castClients(),
    ...eliaNeed({ id: ELIA_NEED, ownerMemberId: LENA, createdAt: daysAgo(now, 1) }),
    ...personRows(people),
    ...judgedRows(now, ELIA_NEED, [...ranked, zoe]),
    row("ruled-out", {
      id: `ro-${ELIA_NEED}-${P.zoe}`,
      needId: ELIA_NEED,
      personId: P.zoe,
      rule: "works at a client",
      reason: "Works at L'Atelier Ferroviaire, a client",
      at: daysAgo(now, 1),
      broughtBack: null,
      sample: true
    }),
    keep(now, ELIA_NEED, P.matheo),
    keep(now, ELIA_NEED, P.ines, LENA, 55),
    skip(now, ELIA_NEED, P.lucien, "Too little experience for this need"),
    ...(pipeline
      ? [
          pipelineRow(now, { needId: ELIA_NEED, personId: P.matheo, stage: "Sourced" }),
          pipelineRow(now, { needId: ELIA_NEED, personId: P.ines, stage: "Sourced" })
        ]
      : [])
  ];
}
