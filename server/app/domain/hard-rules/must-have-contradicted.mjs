// Hard rule (b): a must-have criterion is marked `not met` (the profile states the contrary).
// `likely` and `not stated` never set a person aside (docs/CONTRACT.md "Words", Marks).
import { RULES, RULE_REASONS } from '../ranking/constants.mjs';

/**
 * @typedef {{ id: string, priority: 'must-have' | 'nice-to-have' }} Criterion
 * @typedef {{ criterionId: string, status: 'met' | 'likely' | 'not met' | 'not stated', profileLine: string | null }} Mark
 */

/**
 * In: the need's criteria and the person's marks.
 * Computation: the marks whose criterion is a must-have AND whose status is exactly `not met`.
 * Out: null when there is none; else the rule hit with each contradicted criterion and its profile line.
 * @param {{ criteria: Criterion[], marks: Mark[] }} input
 * @returns {null | { rule: string, reason: string, contradicted: { criterionId: string, profileLine: string | null }[] }}
 */
export const mustHaveContradicted = ({ criteria, marks }) => {
  const mustHaves = new Set(criteria.filter((c) => c.priority === 'must-have').map((c) => c.id));
  const contradicted = marks
    .filter((m) => mustHaves.has(m.criterionId) && m.status === 'not met')
    .map((m) => ({ criterionId: m.criterionId, profileLine: m.profileLine }));
  if (contradicted.length === 0) return null;
  return { rule: RULES.mustHave, reason: RULE_REASONS.mustHave, contradicted };
};
