/* The sample need "Contract & Claim Manager" at Hollisant (cast C1, journeys/fixtures/app/need-hollisant.txt,
   held here as well because the hosted image has no journeys/ folder; seed.test.mjs fails on drift),
   with its criteria as the task app-read-need gives them: two stated must-haves quoting the text,
   two assumed nice-to-haves with no quote. Deadline 11 December, two profiles at most. */

import { row } from "../rows.mjs";
import { ELIA_CLIENT_ID } from "./clients.mjs";

export const NEED_TEXT = `Contract & Claim Manager

Hollisant is looking for a Contract & Claim Manager for its infrastructure projects.

Requirements:
- Master in a technical, commercial or legal field, or equivalent by experience
- At least five years of experience in contract management, claim management, commercial project management or procurement-related work

Deadline to submit: 11 December. Maximum two profiles per supplier.`;

export const NEED_DEADLINE = "2026-12-11";

export const CRITERIA = [
  {
    key: "studies",
    text: "Master, technical, commercial or legal",
    priority: "must-have",
    factor: "studies",
    origin: "stated",
    quote: "Master in a technical, commercial or legal field, or equivalent by experience"
  },
  {
    key: "experience",
    text: "5 years in contract or claim management",
    priority: "must-have",
    factor: "experience",
    origin: "stated",
    quote:
      "At least five years of experience in contract management, claim management, commercial project management or procurement-related work"
  },
  {
    key: "languages",
    text: "Speaks French and Dutch",
    priority: "nice-to-have",
    factor: "languages",
    origin: "assumed",
    quote: null
  },
  {
    key: "location",
    text: "Lives in Belgium",
    priority: "nice-to-have",
    factor: "location",
    origin: "assumed",
    quote: null
  }
];

export const criterionId = (/** @type {string} */ needId, /** @type {string} */ key) => `${needId}-crit-${key}`;

/** The need and its criteria. */
/** @param {{ id: string, ownerMemberId: string, createdAt: string, status?: string }} args */
export function eliaNeed({ id, ownerMemberId, createdAt, status = "open" }) {
  return [
    row("need", {
      id,
      clientText: NEED_TEXT,
      clientId: ELIA_CLIENT_ID,
      unit: "Projects unit",
      ownerMemberId,
      deadline: NEED_DEADLINE,
      status,
      decider: null,
      createdAt,
      sample: true
    }),
    ...CRITERIA.map(c =>
      row("criterion", {
        id: criterionId(id, c.key),
        needId: id,
        text: c.text,
        priority: c.priority,
        factor: c.factor,
        origin: c.origin,
        quote: c.quote,
        confirmedByClient: c.origin === "stated",
        sample: true
      })
    )
  ];
}
