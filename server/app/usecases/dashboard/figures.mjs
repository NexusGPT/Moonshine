/* Pure computations over the flow facts (flow-facts.mjs): the funnel, the need rows, the figures
   under the funnel and a tile's figure. No I/O. */

import { STAGES } from "../../../../src/contracts/base.mjs";
import { REPLY_RATE_FLOOR } from "../../../../src/contracts/screens/api-dashboard.mjs";
import { MEASURE_RULES, splitAllowed } from "./measures.mjs";

/** @import { Facts } from "./flow-facts.mjs" */
/** @import { Stage } from "../../../../src/contracts/types.ts" */

/** Message credits per Recruiter seat a month (field facts, section J). */
export const CREDITS_PER_SEAT = 150;
const DAY_MS = 86_400_000;
const at = (/** @type {Stage} */ stage) => STAGES.indexOf(stage);
const pct = (/** @type {number} */ a, /** @type {number} */ b) => (b ? Math.round((a / b) * 100) : null);

/** People in the scope that reached `stage` or a later one. */
export const reached = (/** @type {Facts["cells"]} */ cells, /** @type {Stage} */ stage) =>
  cells.filter(c => at(c.stage) >= at(stage)).reduce((s, c) => s + c.n, 0);

/** The 7 funnel columns, in board order. Count = rows of pipeline_entry with that stage (stage-count). @param {Facts} facts */
export function funnel(facts) {
  const reach = STAGES.map(stage => reached(facts.cells, stage));
  return STAGES.map((stage, i) => {
    const here = facts.cells.filter(c => c.stage === stage);
    const byNeed = new Map();
    for (const c of here) byNeed.set(c.needId, (byNeed.get(c.needId) ?? 0) + c.n);
    const median = facts.stageDays.find(d => d.stage === stage)?.median;
    return {
      stage,
      count: here.reduce((s, c) => s + c.n, 0),
      reached: reach[i],
      keptFromPrevious: i === 0 ? null : pct(reach[i], reach[i - 1]),
      medianDaysInStage: median == null ? null : Math.round(median * 10) / 10,
      byNeed: [...byNeed].map(([needId, count]) => ({ needId, count }))
    };
  });
}

/** Whole days from today (UTC date of `now`) to a YYYY-MM-DD deadline; null with no deadline. */
export const daysLeft = (/** @type {string | null} */ deadline, /** @type {string} */ now) =>
  deadline
    ? Math.round((Date.parse(`${deadline}T00:00:00Z`) - Date.parse(`${now.slice(0, 10)}T00:00:00Z`)) / DAY_MS)
    : null;

/** One row per need in scope, sorted by deadline (the facts' order). @param {Facts} facts @param {string} now */
export function needRows(facts, now) {
  const names = new Map(facts.members.map(b => [b.id, b.name]));
  return facts.needs.map(n => {
    const cells = facts.cells.filter(c => c.needId === n.id);
    const memberIds = [...new Set([n.owner.id, ...cells.map(c => c.memberId)])];
    return {
      needId: n.id,
      title: n.title,
      client: n.client,
      owner: n.owner,
      members: memberIds.map(id => ({ id, name: id === n.owner.id ? n.owner.name : (names.get(id) ?? id) })),
      deadline: n.deadline,
      daysLeft: daysLeft(n.deadline, now),
      status: n.status,
      counts: STAGES.map(stage => ({
        stage,
        count: cells.filter(c => c.stage === stage).reduce((s, c) => s + c.n, 0),
        reached: reached(cells, stage)
      })),
      waiting: facts.waiting.filter(w => w.needId === n.id).length,
      sample: n.sample
    };
  });
}

/** The four figures under the funnel. @param {Facts} facts */
export function kpis(facts) {
  const replied = reached(facts.cells, "Replied");
  const contacted = reached(facts.cells, "Contacted");
  const percent = pct(replied, contacted);
  const seats = facts.credits?.seats ?? 0;
  return {
    replyRate: {
      replied,
      contacted,
      percent,
      floor: REPLY_RATE_FLOOR,
      aboveFloor: percent === null ? null : percent >= REPLY_RATE_FLOOR
    },
    interviewsThisWeek: {
      count: facts.members.reduce((s, b) => s + b.interviews, 0),
      target: facts.members.reduce((s, b) => s + b.target, 0)
    },
    creditsLeft: { left: seats ? (facts.credits.left ?? null) : null, of: seats * CREDITS_PER_SEAT, seats },
    clientMeetings: null
  };
}

/** @type {Record<string, string>} */
const UNIT = {
  "Replies per need": "people",
  "People per stage": "people",
  "Waiting for a team decision": "people",
  "Candidate interviews this week": "interviews",
  "Messages sent this week": "messages",
  "Reply rate": "percent",
  "Message credits left": "credits"
};

/**
 * Group people-weighted rows by a split into { key, label, value }.
 * @typedef {{ needId: string, memberId: string, stage: Stage | null, n: number }} Weighted
 * @param {Weighted[]} rows @param {string | null | undefined} split @param {Facts} facts
 */
function grouped(rows, split, facts) {
  /** @type {Map<string | null, string>} */
  const needTitle = new Map(facts.needs.map(n => [n.id, n.title]));
  /** @type {Map<string | null, string>} */
  const memberName = new Map(facts.members.map(b => [b.id, b.name]));
  /** @type {Record<string, (r: Weighted) => string | null>} */
  const keyers = { need: r => r.needId, Member: r => r.memberId, stage: r => r.stage };
  /** @type {Record<string, (k: string | null) => string | null>} */
  const labelers = { need: k => needTitle.get(k) ?? k, Member: k => memberName.get(k) ?? k, stage: k => k };
  const keyOf = keyers[split ?? ""];
  const labelOf = labelers[split ?? ""];
  /** @type {Map<string | null, number>} */
  const m = new Map();
  for (const r of rows) m.set(keyOf(r), (m.get(keyOf(r)) ?? 0) + r.n);
  const keys = split === "stage" ? [...STAGES] : [...m.keys()];
  return keys.map(k => ({ key: k, label: labelOf(k), value: m.get(k) ?? 0 }));
}

/**
 * The figure of one tile (measure x split x chart) over the facts.
 * @param {Facts} facts @param {{ measure: string, split?: string | null, chart: string }} tile
 * @returns {{ figure: object | null, error: string | null }}
 */
export function tileFigure(facts, { measure, split, chart }) {
  if (!MEASURE_RULES[measure]) return { figure: null, error: "This figure could not load. Retry." };
  if (!splitAllowed(measure, split)) return { figure: null, error: `"${measure}" cannot be split by ${split}.` };
  const base = { measure, split: split ?? null, chart, unit: UNIT[measure] };
  const one = (/** @type {number | null} */ total) => ({ figure: { ...base, total, values: [] }, error: null });
  const many = (/** @type {{ key: string | null, label: string | null, value: number }[]} */ values) => ({
    figure: { ...base, total: values.reduce((s, v) => s + v.value, 0), values },
    error: null
  });
  const perMember = (/** @type {"interviews" | "sent"} */ field) =>
    facts.members.map(b => ({ key: b.id, label: b.name, value: b[field] }));
  switch (measure) {
    case "Replies per need":
      return many(
        grouped(
          facts.cells.filter(c => at(c.stage) >= at("Replied")),
          split,
          facts
        )
      );
    case "People per stage":
      return many(grouped(facts.cells, split, facts));
    case "Waiting for a team decision":
      if (!split) return one(facts.waiting.length);
      return many(
        grouped(
          facts.waiting.map(w => ({ needId: w.needId, memberId: w.memberId, stage: w.stage, n: 1 })),
          split,
          facts
        )
      );
    case "Candidate interviews this week":
      return split ? many(perMember("interviews")) : one(facts.members.reduce((s, b) => s + b.interviews, 0));
    case "Messages sent this week":
      return split ? many(perMember("sent")) : one(facts.members.reduce((s, b) => s + b.sent, 0));
    case "Reply rate":
      return one(kpis(facts).replyRate.percent);
    default:
      return one(kpis(facts).creditsLeft.left);
  }
}

/** The person's tiles, each with its figure computed now. */
export const tilesWithFigures = (/** @type {Facts} */ facts) =>
  facts.tiles.map(t => ({ ...t, ...tileFigure(facts, t) }));
