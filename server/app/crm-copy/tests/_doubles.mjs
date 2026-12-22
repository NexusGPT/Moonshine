/* The searched people of the doubles tests, and the parts of the check's answer they read (the name starts with "_": not a test file). */

import assert from "node:assert/strict";

/** @typedef {import("../doubles.mjs").CheckBody["people"][number]} Searched */
/** A searched person as the page sends it. @param {string} ref @param {Partial<Searched> & Record<string, unknown>} [person] */
export const found = (ref, { name = null, linkedin = null, mails = [], employer = null, ...more } = {}) => ({
  ref,
  name,
  linkedin,
  mails,
  employer,
  ...more
});
/** @param {Awaited<ReturnType<typeof import("../doubles.mjs").checkPeople>>} answer @param {string} ref */
export const resultOf = (answer, ref) => {
  const r = answer.results.find(r => r.ref === ref);
  assert.ok(r, `no result for ${ref}`);
  return r;
};
/** @param {Parameters<typeof resultOf>[0]} answer @param {string} ref */
export const links = (answer, ref) => resultOf(answer, ref).links;
