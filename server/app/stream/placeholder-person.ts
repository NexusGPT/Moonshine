/* PLACEHOLDER until the identity part lands; identity replaces this function.
   On the test twin only (ctx.twin true, APP_TWIN=1) the header `x-app-test-person`
   names the person. Everywhere else: no identity, so the stream answers 401. */

const PERSON_RE = /^[A-Za-z0-9_.:-]{1,128}$/;

/** @returns the person id, or null */
export function resolvePersonPlaceholder(ctx: import("../router.ts").Ctx): string | null {
  if (ctx.twin !== true) return null;
  const v = ctx.req.headers["x-app-test-person"];
  return typeof v === "string" && PERSON_RE.test(v) ? v : null;
}
