/* Pure computations over the flow facts (flow-facts.ts): the funnel, the need rows, the figures
   under the funnel and a tile's figure. No I/O. */

import { STAGES } from "../../../../src/contracts/base.ts";
import { REPLY_RATE_FLOOR } from "../../../../src/contracts/screens/api-dashboard.ts";
import { MEASURE_RULES, splitAllowed } from "./measures.ts";

import type { Facts } from "./flow-facts.ts";
import type { Stage } from "../../../../src/contracts/types.ts";

/** Message credits per Recruiter seat a month (field facts, section J). */
export const CREDITS_PER_SEAT = 150;
const DAY_MS = 86_400_000;
const at = (stage: Stage) => STAGES.indexOf(stage);
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : null);

/** People in the scope that reached `stage` or a later one. */
export const reached = (cells: Facts["cells"], stage: Stage) =>
  cells.filter(c => at(c.stage) >= at(stage)).reduce((s, c) => s + c.n, 0);

/** The 7 funnel columns, in board order. Count = rows of pipeline_entry with that stage (stage-count). */
export function funnel(facts: Facts) {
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
export const daysLeft = (deadline: string | null, now: string) =>
  deadline
    ? Math.round((Date.parse(`${deadline}T00:00:00Z`) - Date.parse(`${now.slice(0, 10)}T00:00:00Z`)) / DAY_MS)
    : null;

/** One row per need in scope, sorted by deadline (the facts' order). */
export function needRows(facts: Facts, now: string) {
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

/** The four figures under the funnel. */
export function kpis(facts: Facts) {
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

const UNIT: Record<string, string> = {
  "Replies per need": "people",
  "People per stage": "people",
  "Waiting for a team decision": "people",
  "Candidate interviews this week": "interviews",
  "Messages sent this week": "messages",
  "Reply rate": "percent",
  "Message credits left": "credits"
};

/** Group people-weighted rows by a split into { key, label, value }. */
export type Weighted = { needId: string; memberId: string; stage: Stage | null; n: number };
function grouped(rows: Weighted[], split: string | null | undefined, facts: Facts) {
  const needTitle: Map<string | null, string> = new Map(facts.needs.map(n => [n.id, n.title]));
  const memberName: Map<string | null, string> = new Map(facts.members.map(b => [b.id, b.name]));
  const keyers: Record<string, (r: Weighted) => string | null> = {
    need: r => r.needId,
    Member: r => r.memberId,
    stage: r => r.stage
  };
  const labelers: Record<string, (k: string | null) => string | null> = {
    need: k => needTitle.get(k) ?? k,
    Member: k => memberName.get(k) ?? k,
    stage: k => k
  };
  const keyOf = keyers[split ?? ""];
  const labelOf = labelers[split ?? ""];
  const m: Map<string | null, number> = new Map();
  for (const r of rows) m.set(keyOf(r), (m.get(keyOf(r)) ?? 0) + r.n);
  const keys = split === "stage" ? [...STAGES] : [...m.keys()];
  return keys.map(k => ({ key: k, label: labelOf(k), value: m.get(k) ?? 0 }));
}

/** The figure of one tile (measure x split x chart) over the facts. */
export function tileFigure(
  facts: Facts,
  { measure, split, chart }: { measure: string; split?: string | null; chart: string }
): { figure: object | null; error: string | null } {
  if (!MEASURE_RULES[measure]) return { figure: null, error: "This figure could not load. Retry." };
  if (!splitAllowed(measure, split)) return { figure: null, error: `"${measure}" cannot be split by ${split}.` };
  const base = { measure, split: split ?? null, chart, unit: UNIT[measure] };
  const one = (total: number | null) => ({ figure: { ...base, total, values: [] }, error: null });
  const many = (values: { key: string | null; label: string | null; value: number }[]) => ({
    figure: { ...base, total: values.reduce((s, v) => s + v.value, 0), values },
    error: null
  });
  const perMember = (field: "interviews" | "sent") =>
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
export const tilesWithFigures = (facts: Facts) => facts.tiles.map(t => ({ ...t, ...tileFigure(facts, t) }));
