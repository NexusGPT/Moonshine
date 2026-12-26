/* What a run will take and cost, said before the click that starts it. */
import type { App, RunAnswer, SearchRec } from "../../../../src/screen-types.ts";
import { closed } from "../search-asked.ts";
import { O01RUNMAX } from "../screen-search-read.ts";
import { APPBRAND } from "../words.ts";
import { again, data, nf, noPDL, shown } from "./base.ts";
import { pdlBody } from "./body.ts";
import { matchApp } from "./in-app.ts";
import { put } from "./keep.ts";
import { model } from "./model.ts";
import { RUN_MAX } from "./run.ts";
import { PSV, psVendor } from "./why.ts";

export type Cost = { kind: "wait" | "read" | "count" | "sample"; text: string; note?: string };
const sigOf = (S: SearchRec) => JSON.stringify(pdlBody(S).criteria);

/** the price of a run whose people cannot be counted before it: one credit a person, as the counted line says */
export const upTo = (n: number) => `A run takes up to ${nf(n)} people: up to ${nf(n)} credits.`;
/** the line of the price; null while the people are being counted */
export function costOf(K: App, S: SearchRec): Cost | null {
  const { real } = model(K),
    app = S.src === "Moonshine";
  if (real && S.src === "CRM") return null;
  if (app || !S.mine) {
    const n = app
      ? matchApp(K, data(K), S.crit).length
      : S.k === "e"
        ? S.near || 0
        : Math.max(S.found, S.people.length);
    return {
      kind: "sample",
      text: app ? `${n} of ${K.P.length} people in ${APPBRAND.name} match` : `${n} people match`
    };
  }
  /* no number of credits is said before the server names the service that reads */
  if (PSV.v == null) return { kind: "wait", text: "The cost shows when the people search answers" };
  const n = Math.max(1, Math.min(O01RUNMAX, Number(S.max) || RUN_MAX));
  if (PSV.v === "renidly") {
    const c = Math.ceil(n / 50);
    return {
      kind: "read",
      text: `Read up to ${nf(n)} people (about ${nf(c)} ${c === 1 ? "credit" : "credits"} for the search and ${nf(n)} for their full records)`
    };
  }
  if (S.count?.sig !== sigOf(S)) return null;
  const { total, line } = S.count;
  if (total === null) return { kind: "count", text: upTo(n), note: line };
  return {
    kind: "count",
    text: !total
      ? "Nobody matches these criteria."
      : total > RUN_MAX
        ? `${nf(total)} people match. A run takes the first ${RUN_MAX}: ${RUN_MAX} credits.`
        : `${nf(total)} people match. A run takes all of them: ${nf(total)} credits.`,
    note: line
  };
}

/** asks how many people match, once for each set of criteria; the smallest question the service takes, one credit when anybody matches */
export function askCost(K: App, S: SearchRec) {
  if (!S.mine || closed(S) || S.src === "Moonshine" || (model(K).real && S.src === "CRM")) return;
  const draw = () => shown() && again(K);
  if (PSV.v == null) {
    if (!PSV.p) psVendor().then(v => v != null && draw());
    return;
  }
  const sig = sigOf(S);
  if (PSV.v === "renidly" || S.count?.sig === sig || S.countAsked === sig || (noPDL() && !window.__appPdlCountAsk))
    return;
  S.countAsked = sig;
  fetch("/api/v3/people-search/count", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ criteria: pdlBody(S).criteria })
  })
    .then(r => (r.ok ? r.json() : null))
    .then((j: RunAnswer | null) => {
      const none = j?.unknown && j.credits;
      if (!j || (!none && (j.unknown || j.total == null || !Number.isFinite(Number(j.total))))) return;
      S.count = { sig, total: none ? null : Number(j.total), line: j.line || "" };
      put(K, S, ["count"]);
      draw();
    })
    .catch(() => {});
}
