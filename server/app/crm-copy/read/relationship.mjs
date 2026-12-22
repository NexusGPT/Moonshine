/*
   N = the requests (crm_opportunity, not removed) the client created in the 365 days before today; F = those of them in state GO.
   points = ln(1 + N) + ln(1 + F). The curve covers the clients with N of 1 or more: z = (points - mean) / deviation (population deviation; 0 when it is 0).
   Level: top from z 1, strong from 0.5, average from -0.5, else low; N = 0: none. place: 1 + the clients with MORE points (equal points share the best place); of: the active clients.
   The numbers are the ones of `relationshipRule` in journeys/v3/fixtures/copy-shapes.json: a test compares them. */

import { plusDays, todayIso } from "./common.mjs";

/* docs/CONSTANTS.md lines 1 to 4 name the rule's numbers (window 365 days, filled state 1, levels from z 1 / 0.5 / -0.5); they are written once here. */
/** @typedef {"top" | "strong" | "average" | "low"} ActiveLevel */
/** @typedef {ActiveLevel | "none"} Level */
/** @type {[ActiveLevel, number | null][]} */
const LEVEL_FROM_Z = [
  ["top", 1],
  ["strong", 0.5],
  ["average", -0.5],
  ["low", null]
];
export const RELATIONSHIP_RULE = Object.freeze({
  windowDays: 365,
  filledState: 1,
  levelFromZ: LEVEL_FROM_Z
});

/** The last level has no floor, so one is always found. @param {number} z */
const levelOf = z => RELATIONSHIP_RULE.levelFromZ.find(([, min]) => min === null || z >= min)?.[0] ?? "low";
/** @param {number} x */
const round2 = x => Math.round(x * 100) / 100;

/** The curve of all clients: { of, byCompany: Map(id -> { n, f, points, z }), pointsList }. One small query over the requests of the window.
    @typedef {Awaited<ReturnType<typeof readCurve>>} Curve
    @param {import("../schema.mjs").Queryable} db @param {string} [today] */
export async function readCurve(db, today = todayIso()) {
  const start = `${plusDays(today, -RELATIONSHIP_RULE.windowDays)}T00:00:00Z`;
  /** @type {import("../../db/database.mjs").Rows<{ companyId: string, n: number, f: number }>} */
  const { rows } = await db.query(
    `select company_id, count(*) as n, count(*) filter (where state = $2) as f from crm_opportunity
     where removed_at is null and company_id is not null and crm_created_at >= $1::timestamptz group by company_id`,
    [start, RELATIONSHIP_RULE.filledState]
  );
  const active = rows.map(r => ({ id: r.companyId, n: r.n, f: r.f, points: Math.log(1 + r.n) + Math.log(1 + r.f) }));
  const mean = active.reduce((a, p) => a + p.points, 0) / (active.length || 1);
  const sd = Math.sqrt(active.reduce((a, p) => a + (p.points - mean) ** 2, 0) / (active.length || 1));
  const byCompany = new Map(active.map(p => [p.id, { ...p, z: sd === 0 ? 0 : (p.points - mean) / sd }]));
  return { of: active.length, byCompany, pointsList: active.map(p => p.points) };
}

/** { level, requests12, filled12, points, place, of } of a client (a CRM number) on the curve.
    @param {Curve} curve @param {string} companyId
    @returns {{ level: Level, requests12: number, filled12: number, points: number, place: number | null, of: number }} */
export function relationshipOf(curve, companyId) {
  const p = curve.byCompany.get(companyId);
  if (!p) return { level: "none", requests12: 0, filled12: 0, points: 0, place: null, of: curve.of };
  const place = 1 + curve.pointsList.filter(x => x > p.points + 1e-9).length;
  return { level: levelOf(p.z), requests12: p.n, filled12: p.f, points: round2(p.points), place, of: curve.of };
}

/** The active clients by place, for the filter and the sort of the list: [{ id, level, place }], best place first. @param {Curve} curve */
export function placesOf(curve) {
  return [...curve.byCompany.keys()]
    .map(id => ({ id, ...relationshipOf(curve, id) }))
    .sort((a, b) => (a.place ?? 0) - (b.place ?? 0) || (a.id < b.id ? -1 : 1))
    .map(r => ({ id: r.id, level: r.level, place: r.place }));
}
