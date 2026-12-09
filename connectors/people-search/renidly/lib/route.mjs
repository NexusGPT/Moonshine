/* people-search.mjs imports this file at call time when APP_PEOPLE_VENDOR is renidly; the answer
   keeps the route's shape: { source: "renidly", live: true, total: null, cap, people, notSearched, exactOnly: [], widenSupported, ... }.
   One page is the first RENIDLY_PAGE people of the plan's first query (one call, one credit when anyone matches). */

import { criteriaOf, widenOf, widenCriteria, excludeOf, keywordsCutOf, recordUsage } from "../../../../server/app/routes/v3/people-search.mjs";
import { peopleVendor, UNKNOWN_VENDOR, renidlyAccess, renidlyKey, switchedOn, searchPage, RENIDLY_PAGE } from "./client.mjs";
import { OUT_OF_CREDITS } from "../../../../server/app/routes/v3/people-run.mjs";
import { renidlyPlan } from "./plan.mjs";
import { mapSearchRow } from "./map.mjs";
import { seenKeys, excludeKeys } from "./run.mjs";

export { peopleVendor, UNKNOWN_VENDOR };

/** The sentence and error code of a failed call of a route (no people read yet). */
export function failureOf(r) {
  if (r.kind === "credits") return ["refused", OUT_OF_CREDITS];
  if (r.kind === "key") return ["unavailable", "The people search key is refused"];
  if (r.kind === "refused") return ["refused", `The people search refused this search: ${r.reason}`];
  return ["unavailable", `The people search ${r.reason}`];
}

export async function searchOnePage(ctx, who, b) {
  const { c, withFields } = criteriaOf(b);
  if (!withFields) ctx.fail("invalid", "give the fields of the search (criteria.fields)", "criteria");
  let widen = null;
  if (b?.widen !== undefined && b?.widen !== null) { widen = widenOf(b.widen); if (widen.error) ctx.fail("invalid", widen.error, "widen"); }
  if (widen && widen.kind !== "place" && widen.kind !== "title") ctx.fail("refused", `this people search cannot widen by ${widen.kind}: only by place or by title`, "widen");
  const plan = renidlyPlan(widen ? widenCriteria(c, widen) : c);
  if (plan.error) ctx.fail("refused", plan.error, "criteria");
  if (!plan.queries.length) ctx.fail("invalid", "give at least one criterion to search", "criteria");
  const acc = await renidlyAccess();
  if (acc.error) ctx.fail("unavailable", acc.error);
  const pg = await searchPage(acc.key, plan.queries[0].params, null, { record: (rec) => recordUsage(ctx.db, rec), userId: who.userId ?? null, requestId: ctx.requestId });
  if (!pg.ok) { const [code, text] = failureOf(pg); ctx.fail(code, text); }
  const ex = new Set(excludeKeys(b?.exclude));
  const people = pg.rows.map(mapSearchRow).filter((p) => !seenKeys(p).some((k) => ex.has(k.replace(/^h:/, "").toLowerCase())));
  const kc = keywordsCutOf(b.criteria) || { groups: 0, words: 0, long: 0 }, cut = { ...kc, words: kc.words + plan.wordsCut.length };
  return { source: "renidly", live: true, total: null, unknown: true, cap: RENIDLY_PAGE, people, notSearched: plan.notSearched, exactOnly: [], widenSupported: true,
    ...(widen ? { widen: { kind: widen.kind, value: widen.value } } : {}), ...(cut.groups || cut.words || cut.long ? { keywordsCut: cut } : {}), ...(plan.titlesCut ? { titlesCut: plan.titlesCut } : {}) };
}

/** Whether the paid search can run: no vendor call, no key in the answer. */
export async function status() {
  const on = switchedOn(), hasKey = !!(await renidlyKey());
  return { source: "renidly", live: on && hasKey, switchedOn: on, hasKey, cap: null, page: RENIDLY_PAGE };
}
