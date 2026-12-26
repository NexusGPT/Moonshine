/* What a run says of itself, in words: its counters, the lines of its Details, and what of the criteria it did not use. */
import type { App, SearchRec } from "../../../../src/screen-types.ts";
import { O01RUNMAX } from "../screen-search-read.ts";
import { APPBRAND, APPSERVICE } from "../words.ts";
import { data, nf, pl } from "./base.ts";
import { notAsked } from "./body.ts";
import { best } from "./own.ts";
import { RD } from "./reads.ts";
import { RNFULL, lbText, missOf, rnOf } from "./why.ts";

export type Note = { k: string; icon: string; text: string; tip?: string };

/** how many of its words the people search did not take */
export const cutWords = (S: SearchRec) => (Number(S.kwCut?.words) || 0) + (Number(S.kwCut?.long) || 0);

/** the lines of Details */
export function runNotes(S: SearchRec): Note[] {
  const p = S.runP,
    c = S.kwCut,
    out: Note[] = [],
    say = (k: string, icon: string, text: string) => out.push({ k, icon, text });
  if (p?.src) {
    const f = Number(p.filtered) || 0,
      by = [
        [p.fk, "keywords"],
        [p.fl, "languages"],
        [p.fw, "left-out words"]
      ] as const,
      /* a run of before these counts were kept has none of them */
      counted = !!p.done && !!(Number(p.read) || Number(p.excluded) || Number(p.calls));
    if (p.done && Number(p.read)) say("read", "database", `${pl(p.read, "line", "lines")} read`);
    if (p.done) say("kept", "circle-check", `${pl(p.taken, "new person", "new people")} kept`);
    if (counted) say("held", "users", `${nf(p.excluded)} already in this search`);
    if (f)
      say(
        "filtered",
        "filter",
        by.reduce((a, [n]) => a + (Number(n) || 0), 0) === f
          ? `${nf(f)} left out by the filter (${by
              .filter(([n, l]) => Number(n) || l !== "left-out words")
              .map(([n, l]) => `${nf(n)} ${l}`)
              .join(", ")})`
          : p.lb?.length
            ? `At least ${nf(f)} left out by your filters (a person who missed two counts on both lines below)`
            : `${nf(f)} left out by your filters`
      );
    for (const x of p.lb || []) say("leftout", "filter", lbText(x));
    if (p.notShown) say("unsaid", "circle-help", "People whose profile does not mention a criterion are included");
    if (p.leavesOut) say("never", "user-x", `Never listed: ${p.leavesOut}`);
    if (counted && p.budgetStop)
      say(
        "budget",
        "circle-alert",
        `The run stopped on its call budget (${nf(p.calls)} of ${nf(p.budget || p.calls)} calls): loosen the keywords or languages, or raise 'Take at most' to allow more calls.`
      );
    /* the fields that share a reason stand on one line */
    const why = new Map<string, string[]>();
    for (const x of p.ns || []) {
      if (!x.reason) continue;
      const k = `${x.approx ? "Asked loosely" : "Not searched"}|${x.reason}`;
      why.set(k, [...(why.get(k) ?? []), x.label]);
    }
    for (const [k, labels] of why) {
      const i = k.indexOf("|");
      say("ns", "info", `${k.slice(0, i)}: ${labels.filter(Boolean).join(", ")}. Why: ${k.slice(i + 1)}`);
    }
  }
  if (c && (c.groups || c.words || c.long))
    say(
      "cut",
      "info",
      `Left out by the limits of the people search (8 groups, 40 words a group, 60 characters a word): ${[
        c.groups ? pl(c.groups, "group", "groups") : "",
        c.words ? pl(c.words, "word", "words") : "",
        c.long ? pl(c.long, "word too long", "words too long") : ""
      ]
        .filter(Boolean)
        .join(", ")}.`
    );
  return out;
}

/** the people the last run left out only for what their profile does not mention. The people search answers them only once it has nobody
    left who meets everything, so a run that ended full, or was stopped, offers none: a new one would bring, and charge, more matches */
export function unsaid(S: SearchRec) {
  const p = S.runP,
    lb = (p?.lb || []).filter(x => x.notShown);
  if (p?.status !== "done" || !p.asksNotShown || p.notShown || !lb.length) return "";
  if (Number(p.taken) >= Number(p.max)) return "";
  /* one person can miss two checks, so the longest count is the least there can be */
  const n = Math.max(...lb.map(x => x.notShown)),
    all = lb.map(x => x.label).join("; ");
  return lb.length === 1
    ? `${pl(n, "profile does", "profiles do")} not mention ${all}.`
    : `At least ${pl(n, "profile does", "profiles do")} not mention everything you asked for: ${all}.`;
}

/** how many more people "Read more" can ask of the run: of a known total what is left of it, of an unknown one a hundred while there is more */
export function toRead(S: SearchRec) {
  const p = S.runP,
    read = Number(p?.taken) || 0;
  if (!p?.done || !S.runId) return 0;
  const left = p.found == null ? (p.more ? 100 : 0) : Number(p.found) - read;
  return Math.max(0, Math.min(100, left || 0, O01RUNMAX - read));
}

/** the counters of the last run */
export function counters(S: SearchRec): Note[] {
  const p = S.runP;
  if (!p?.src || !p.done) return [];
  const cut = cutWords(S);
  return [
    { k: "read", n: p.read, icon: "database", text: "read", tip: "Lines read from the people search" },
    { k: "kept", n: p.taken, icon: "circle-check", text: "kept", tip: "New people kept by this run" },
    { k: "held", n: p.excluded, icon: "users", text: "already here", tip: "Already in this search" },
    {
      k: "filtered",
      n: p.filtered,
      icon: "filter",
      text: "filtered",
      tip: p.lb?.length ? "Left out by your filters: Details says by which" : "Left out by your filters"
    },
    {
      k: "words",
      n: cut,
      icon: "search-x",
      text: "words not searched",
      tip: "Left out by the limits of the people search"
    }
  ]
    .filter(c => c.k === "kept" || Number(c.n))
    .map(({ n, text, ...c }) => ({ ...c, text: `${nf(n)} ${text}` }));
}

/** the fields of the criteria the answer was not asked with, and those it was asked loosely */
export function notUsed(S: SearchRec): Note[] {
  const not = [...new Set([...(S.notSearched || []), ...notAsked(S)])],
    loose = S.loose || [];
  return [
    ...(not.length ? [{ k: "not", icon: "info", text: `Not used by this search: ${not.join(", ")}.` }] : []),
    ...(loose.length
      ? [{ k: "loose", icon: "info", text: `Asked loosely, not as a filter: ${loose.join(", ")}.` }]
      : [])
  ];
}

/** the reading of the full records after a run: going, or how it ended */
export function reading(S: SearchRec) {
  const st = RD.get(S);
  if (!st || (st.wait && !st.end)) return null;
  const left = st.all.filter(p => p.lite && !st.fail.has(p)).length;
  return {
    done: st.all.filter(p => !p.lite).length,
    all: st.all.length,
    going: !st.end,
    stopped: st.stop,
    out: st.out,
    left: st.stop ? left : 0,
    failed: st.fail.size
  };
}

/** where the people under the table come from; `sample` marks what the sample data made up */
export function source(K: App, S: SearchRec, real: boolean): { text: string; tip?: string; sample?: boolean } | null {
  const X = data(K),
    crm = S.src === "CRM";
  if (missOf(S)) return null;
  if (S.pdl)
    return {
      text: `${S.pdl.n} real profiles from the paid people search`,
      tip: `Live profiles, read by the server from ${rnOf(S) ? RNFULL : APPSERVICE.search}`
    };
  if (S.src === "Moonshine") return { text: `${S.people.length} of ${K.P.length} people in ${APPBRAND.name} match` };
  if (real && crm)
    return {
      text:
        X.crm.available || best(K, S)
          ? `CRM, ${S.btotal || 0} found${S.bq ? ` for "${S.bq}"` : ""}`
          : `The CRM did not answer${X.crm.reason ? `: ${X.crm.reason}` : ""}`
    };
  /* a real list says it above its rows */
  if (real) return { text: "" };
  return { text: `Needs a connected ${crm ? "CRM" : APPSERVICE.searchName} account`, sample: !real };
}

/** how many of 100 profiles state a field that few people fill in */
const STATES: { [field: string]: string } = {
  years: "their years",
  field: "a study",
  degree: "a degree",
  lang: "their languages",
  level: "their level"
};
export function share(S: SearchRec, field: string) {
  const v = S.aiRead?.shares?.[field];
  return Number.isFinite(v) ? `${v} of 100 profiles state ${STATES[field] || "this field"}` : "";
}
