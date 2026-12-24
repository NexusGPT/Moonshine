/* What a client answers to the people proposed: how far each team's proposals came, why it says no and yes, and the reasons a person of the
   app wrote. */
import { O01NEED } from "../screen-need.ts";
import { O01REASON, type Choice } from "../reason.ts";
import { flat, teamSaid, NOTEAM } from "./record.ts";
import { reached } from "./needs.ts";
import type { Outcomes, Proposal, Visit } from "./types.ts";

/** the outcomes in the order of the steps, by the CRM's own names */
export const OUTCOMES: { [outcome: string]: { label: string; tone: string; icon: string } } = {
  idea: { label: "Idea", tone: "mute", icon: "lightbulb" },
  sent: { label: "CF Sent", tone: "info", icon: "send" },
  meeting: { label: "QM", tone: "info", icon: "users" },
  go: { label: "GO", tone: "good", icon: "badge-check" },
  "declined-client": { label: "Declined by client", tone: "mute", icon: "thumbs-down" },
  "declined-person": { label: "Declined by candidate", tone: "mute", icon: "user-x" },
  unknown: { label: "Other", tone: "mute", icon: "circle-help" }
};
export const classOf = (r: Proposal) => (r.outcome && OUTCOMES[r.outcome.class] ? r.outcome.class : "unknown");
export function outcomeSaid(r: Proposal) {
  const kind = classOf(r),
    of = OUTCOMES[kind];
  return { ...of, label: kind === "unknown" ? r.outcome?.label || of.label : of.label };
}

const add = (a: number[], b: number[]) => a.map((v, i) => v + b[i]);
/** the four steps for each team, the largest first; from the fifth on they are one */
export function byTeam(v: Visit) {
  const teams = new Map<string, number[]>();
  for (const r of v.rec.needs) {
    const team = teamSaid(r.team) || NOTEAM;
    teams.set(team, add(teams.get(team) ?? [0, 0, 0, 0], reached(r.byOutcome)));
  }
  const all = [...teams].filter(([, n]) => n[0]).sort((a, b) => b[1][0] - a[1][0]);
  if (all.length <= 4) return all;
  const others = all.slice(3).reduce((a, [, n]) => add(a, n), [0, 0, 0, 0]);
  return [...all.slice(0, 3), ["Other teams", others] satisfies [string, number[]]];
}
export function totals(v: Visit) {
  const sum = (k: string) =>
      v.rec.needs.reduce((a, r) => {
        const o: Outcomes = r.byOutcome ?? {};
        return a + (o[k] ?? 0);
      }, 0),
    no = sum("declined-client"),
    { sent = sum("sent") + sum("meeting") + sum("go") + no, accepted = sum("go") } = v.rec.client;
  return { sent, accepted, no, left: sum("declined-person") };
}

export type Tally = [reason: string, n: number][];
const tally = (words: string[]): Tally => {
  const n = new Map<string, number>();
  for (const w of words) n.set(w, (n.get(w) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]);
};
export const refusals = (rows: Proposal[], by: "declined-client" | "declined-person") =>
  tally(rows.filter(r => classOf(r) === by).map(r => r.reason || "No reason written"));

/* ---- the reasons written in the app ---- */

const names = (c: Choice, ids: string[]) => ids.map(id => c.was?.crit?.find(k => k.id === id)?.name ?? id);
export const choicesOf = (v: Visit) => v.needs.flatMap(n => O01REASON.choices(O01NEED.key(n)));
/** the reason of a choice in words: the text, else the criteria that were named */
export function reasonOf(c: Choice) {
  const { good = [], weak = [], new: made = [], text = "" } = c.reason ?? {};
  return text.trim() || [...names(c, [...good, ...weak]), ...made].join(", ");
}
export const whyYes = (choices: Choice[]): Tally =>
  tally(
    choices
      .filter(c => c.kind === "yes")
      .flatMap(c => {
        const said = [...names(c, c.reason?.good ?? []), ...(c.reason?.new ?? [])].filter(Boolean);
        return said.length ? said : [reasonOf(c)].filter(Boolean);
      })
  ).slice(0, 6);
/** the CRM and the app write a name in two ways ("Ana Silva", "Ana S."): the first name and the first letter of the last one agree */
export function nameKey(name: string | null) {
  const w = flat(name).replaceAll(".", "").split(/\s+/).filter(Boolean);
  return w.length > 1 ? `${w[0]} ${w[w.length - 1][0]}` : (w[0] ?? "");
}
