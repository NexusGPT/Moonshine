import type { VendorState } from "./types.ts";
import type {
  LeftOut,
  RunAnswer,
  RunAnswerProgress,
  RunProgress,
  SearchMiss,
  SearchRec
} from "../../../../src/screen-types.ts";
import { APPBRAND, APPSERVICE } from "../words.ts";
import { HELD, str, nf, noPDL, pl } from "./base.ts";
import { RUN_STILL } from "./run.ts";

/* the line of a search: stored with its run (pdlMiss), or, for a recruiter's search on a page opened without the paid search, "off" */
export const missOf = (S: SearchRec) =>
  S &&
  (S.pdlMiss ||
    (S.mine && !S.pdl && S.src !== "Moonshine" && !(HELD.m?.real && S.src === "CRM") && noPDL() && !window.__appPdlAsk
      ? { t: "off" }
      : null));
/* The server marks it outOfCredits (people-run.ts); a line kept before this change is known by the server's sentence. */
const NOCREDIT = () =>
  APPSERVICE.searchCap +
  ", the paid people database behind this search, has no credits left. Add credits on that account, then run the search again.";
/* Before a
 run: GET people-search/status (source; no vendor call), asked once a page; after a run: the run's own answer (source "renidly", kept in
 S.runP.src and it.run.src). Not read (a refused route, an older server, a page opened with nopdl=1): "" and the screens stay as they were. */
/* v is null while the vendor is not known; a failed status call (not ok, or no answer) leaves it null, sets fail and
 forgets its promise, so the next caller asks again; the failure is not kept for the life of the page */
export const PSV: VendorState = { v: null, p: null, fail: false };
export const psVendor = () => {
  if (PSV.p) return PSV.p;
  /* a page opened without the paid search asks nothing (a check that answers the route sets __appPdlStatusAsk) */
  if (noPDL() && !window.__appPdlStatusAsk) {
    PSV.v = "";
    PSV.p = Promise.resolve("");
    return PSV.p;
  }
  const p = fetch("/api/v3/people-search/status")
    .then(r => (r.ok ? r.json() : null))
    .catch(() => null)
    .then((j: RunAnswer | null) => {
      PSV.fail = !j;
      PSV.v = !j ? null : typeof j.source === "string" ? j.source : "";
      if (!j && PSV.p === p) PSV.p = null;
      return PSV.v;
    });
  PSV.p = p;
  return p;
};
export const rnOf = (S: SearchRec) => {
  const s = S ? str(S.runP?.src || S.run?.src || S.vend) : "";
  return s ? s === "renidly" : PSV.v === "renidly";
};
export const RNFULL = "renidly, the paid people search";
export const NOCREDIT_RN =
  "renidly, the paid people search, has no credits left. Add credits on that account, then run the search again.";
export const isCredit = (m: SearchMiss | null | undefined) =>
  !!m && (m.t === "credits" || (m.t === "run" && /no credits left/i.test(str(m.msg))));
export const missText = (m: SearchMiss) =>
  m && m.t === "still"
    ? RUN_STILL
    : isCredit(m)
      ? m.v === "renidly" || (!m.v && PSV.v === "renidly")
        ? NOCREDIT_RN
        : NOCREDIT()
      : m.t === "zero"
        ? zeroText(m)
        : m.t === "off"
          ? "This page is opened without the people search."
          : m.t === "run"
            ? m.msg
            : m.t === "none"
              ? "The people search found nobody with these criteria."
              : `The people search did not run: ${m.t === "late" ? "no answer after 25 seconds" : m.msg}`;
/* a run that kept nobody says why, with its numbers; the list it held stays. "found nobody" only when the
 vendor answered no line. */
export const zeroOf = (p: RunProgress | null | undefined) => {
  if (!p?.src || Number(p.taken) > 0) return null;
  return {
    t: "zero",
    lb: lbOf(p.lb),
    read: Number(p.read) || 0,
    /* an older run counted no lines: at least those it left out */ excl: Number(p.excluded) || 0,
    filt: Number(p.filtered) || 0,
    fk: Number(p.fk) || 0,
    fl: Number(p.fl) || 0,
    fw: Number(p.fw) || 0,
    bs: !!p.budgetStop,
    calls: Number(p.calls) || 0,
    max: Number(p.max) || 0
  };
};
const byRule = (m: SearchMiss) =>
  [
    m.fk ? `${nf(m.fk)} by your keywords` : "",
    m.fl ? `${nf(m.fl)} by your languages` : "",
    m.fw ? `${nf(m.fw)} by a left-out word` : ""
  ]
    .filter(Boolean)
    .join(", ");
const budgetText = (m: SearchMiss) =>
  `${APPBRAND.name} stopped after ${pl(m.calls, "call", "calls")}, before 'Take at most' (${nf(m.max)}): loosen your keywords or languages, or raise 'Take at most' to allow more calls.`;
const zeroText = (m: SearchMiss) => {
  let t;
  if (!m.read && !m.excl && !m.filt && !(m.lb || []).length) t = "The people search found nobody with these criteria.";
  else if (m.excl && !m.filt)
    t = `No new person: the ${pl(m.excl, "person", "people")} this run read ${m.excl === 1 ? "is" : "are"} already in this search.`;
  else if (!m.excl && !byRule(m) && (m.lb || []).length)
    t = `No new person: the people search left out the people it found for your filters: ${(m.lb || []).map(lbText).join("; ")}.`;
  else if (m.filt && !m.excl)
    t = `No new person: the ${pl(m.filt, "person", "people")} this run read ${m.filt === 1 ? "was" : "were"} left out by ${byRule(m) ? `the filter: ${byRule(m)}` : "your filters"}.`;
  else if (m.filt && m.excl)
    t = `No new person: of the people this run read, ${nf(m.excl)} ${m.excl === 1 ? "is" : "are"} already in this search and ${nf(m.filt)} ${m.filt === 1 ? "was" : "were"} left out by the filter${byRule(m) ? ` (${byRule(m)})` : ""}.`;
  else t = `No new person: the ${pl(m.read, "line", "lines")} this run read held no one new.`;
  return m.bs ? `${t} ${budgetText(m)}` : t;
};
/* the sentence of a run that kept nobody stands above the list (the list it held stays under it) */
export const above = (S: SearchRec) => {
  const m = missOf(S);
  return !!m && (m.t === "zero" || (m.t !== "none" && m.t !== "off" && !!(S.people || []).length));
};
/* what a run answer adds to the run's progress: its source, the rows the connector's checks left out (progress.filtered), by
 check (progress.leftOutBy, lbOf) and the fields not searched with the server's reason, kept small ({ label, reason }). Every connector
 that answers its checks or its fields not searched (people-run.ts), renidly always; none of them: nothing (the screens as before) */
export const rnRun = (j: RunAnswer | null | undefined): RunProgress =>
  j &&
  (Number.isFinite(Number(j.progress?.filtered)) ||
    Array.isArray(j.progress?.leftOutBy) ||
    Array.isArray(j.notSearched))
    ? {
        src: str(j.source) || "search",
        filtered: Number.isFinite(Number(j.progress?.filtered)) ? Number(j.progress?.filtered) : 0,
        ...rnCounts(j.progress || {}),
        lb: lbOf(j.progress?.leftOutBy),
        ...saidOf(j.progress || {}),
        ns: (Array.isArray(j.notSearched) ? j.notSearched : [])
          .filter(x => x && str(x.reason))
          .slice(0, 30)
          .map(x => ({
            label:
              str(x.label || x.id) +
              (Array.isArray(x.values) && x.values.length
                ? ` (${x.values.map(str).filter(Boolean).slice(0, 8).join(", ")})`
                : ""),
            reason: str(x.reason).slice(0, 300),
            ...(x.approximate === true ? { approx: true } : {})
          }))
      }
    : {};
/* the people each check of the connector left out (progress.leftOutBy: { label, notMet, notShown }), kept small; lbText: in words */
export const lbOf = (v: LeftOut[] | undefined) =>
  (Array.isArray(v) ? v : [])
    .filter(x => x && str(x.label))
    .slice(0, 30)
    .map(x => ({ label: str(x.label).slice(0, 300), notMet: +x.notMet || 0, notShown: +x.notShown || 0 }));
/** what the people search says of the people it does not answer; kept with the run */
export const saidOf = (q: Pick<RunProgress, "asksNotShown" | "notShown" | "leavesOut">) => ({
  asksNotShown: q.asksNotShown === true,
  notShown: q.notShown === true,
  leavesOut: str(q.leavesOut).slice(0, 300)
});
export const lbText = (x: LeftOut) =>
  `${x.label} (${nf(x.notMet)} not met${x.notShown ? `, ${nf(x.notShown)} not shown on the profile` : ""})`;
/* the counts a renidly run answers (people-run.ts progressOf): lines read, people already in this search, left out by rule, the budget */
const rnCounts = (q: RunAnswerProgress) => ({
  read: Number(q.read) || 0,
  excluded: Number(q.excluded) || 0,
  fk: Number(q.filteredBy?.keywords) || 0,
  fl: Number(q.filteredBy?.languages) || 0,
  fw: Number(q.filteredBy?.words) || 0,
  budgetStop: q.budgetStop === true,
  calls: Number(q.calls) || 0,
  budget: Number(q.budget) || 0
});
