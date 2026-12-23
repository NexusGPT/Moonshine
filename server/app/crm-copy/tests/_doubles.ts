/* The searched people of the doubles tests, and the parts of the check's answer they read (the name starts with "_": not a test file). */

import assert from "node:assert/strict";

export type Searched = import("../doubles.ts").CheckBody["people"][number];
/** A searched person as the page sends it. */
export const found = (
  ref: string,
  {
    name = null,
    linkedin = null,
    mails = [],
    employer = null,
    ...more
  }: Partial<Searched> & Record<string, unknown> = {}
) => ({
  ref,
  name,
  linkedin,
  mails,
  employer,
  ...more
});
export const resultOf = (answer: Awaited<ReturnType<typeof import("../doubles.ts").checkPeople>>, ref: string) => {
  const r = answer.results.find(r => r.ref === ref);
  assert.ok(r, `no result for ${ref}`);
  return r;
};
export const links = (answer: Parameters<typeof resultOf>[0], ref: string) => resultOf(answer, ref).links;
