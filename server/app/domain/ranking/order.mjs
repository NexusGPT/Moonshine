// The order of the list of one need. The same input always gives the same order, whatever order it comes in.

/**
 * @typedef {{ personId: string, score: number | null, mustHavesMet: number, likely: number }} OrderRow
 */

/**
 * Compares two rows: score descending (null last), then must-haves `met` descending,
 * then marks `likely` descending, then person id ascending (code-unit order, no locale).
 * @param {OrderRow} a
 * @param {OrderRow} b
 * @returns {number}
 */
export const compareRows = (a, b) => {
  if (a.score !== b.score) {
    if (a.score === null) return 1;
    if (b.score === null) return -1;
    return b.score - a.score;
  }
  if (a.mustHavesMet !== b.mustHavesMet) return b.mustHavesMet - a.mustHavesMet;
  if (a.likely !== b.likely) return b.likely - a.likely;
  return a.personId < b.personId ? -1 : a.personId > b.personId ? 1 : 0;
};

/**
 * In: the rows. Out: a new array sorted by compareRows, each row with `rank` (1-based). The input is not changed.
 * @template {OrderRow} T
 * @param {T[]} rows
 * @returns {(T & { rank: number })[]}
 */
export const orderPeople = (rows) => [...rows].sort(compareRows).map((r, i) => ({ ...r, rank: i + 1 }));

/**
 * The two counts the order reads from one person's marks.
 * In: the need's criteria and the person's marks.
 * Out: `mustHavesMet` = marks `met` on a must-have; `likely` = marks `likely` on any criterion.
 * @param {{ criteria: { id: string, priority: string }[], marks: { criterionId: string, status: string }[] }} input
 */
export const markCounts = ({ criteria, marks }) => {
  const mustHaves = new Set(criteria.filter((c) => c.priority === 'must-have').map((c) => c.id));
  return {
    mustHavesMet: marks.filter((m) => m.status === 'met' && mustHaves.has(m.criterionId)).length,
    likely: marks.filter((m) => m.status === 'likely').length,
  };
};
