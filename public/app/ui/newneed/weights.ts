/* The weights of the scored criteria of a new need: taken over from the team, else from the client, else even; they total 100. */
import type { Need, Needs } from "../../../../src/screen-types.ts";
import { spread } from "../criteria/weights.ts";
import { O01X } from "../data.ts";
import { O01NEEDMADE } from "../screen-need.ts";
import { plural } from "../words.ts";
import { S, teamsOf } from "./state.ts";

/** where weights come from: a team, a client, the person's own hand, or nowhere yet */
export type Source = { from: "team" | "client" | "hand" | "none"; title: string; said: string; list?: Named[] };
type Named = { name: string; w: number };

/* SAMPLE: the teams whose weights were calibrated, when, and those weights by the ids of the sample's criteria. */
const DATED: { [team: string]: string } = {
  "Team North": "12 November",
  "Team South": "3 November",
  "Team Central": "20 October"
};
const SAMPLE: { [from: string]: { [criterionId: string]: number } } = {
  team: { c3: 40, c4: 25, i1: 35 },
  client: { c3: 45, c4: 30, i1: 25 },
  none: { c3: 34, c4: 33, i1: 33 }
};

/** the weights of a team in the app's own data: those of its newest need; null when that need has none */
export function ofTeam(X: Needs, client: string, team: string | null): { need: Need; list: Named[] } | null {
  const n = X.needs.findLast(x => x?.client === client && x.clientTeam === team);
  if (!team || !n) return null;
  const w = (n === X.open ? X.model?.S.w : n.cr?.S?.w) ?? {},
    list = X.critOf(n)
      .filter(c => !c.must && w[c.id] > 0)
      .map(c => ({ name: c.name, w: Math.round(w[c.id]) }));
  return list.length ? { need: n, list } : null;
}
export const weightsSaid = (list: Named[]) => list.map(x => `${x.name} ${x.w}%`).join(" · ");

/** the weights a need of this client and team starts from */
export function sourceOf(client: string | null, team: string | null): Source {
  const X = O01X;
  if (!client) return { from: "none", title: "No weights yet", said: "No client: calibrate or set them by hand" };
  const none: Source = { from: "none", title: "No weights yet", said: `Nothing calibrated for ${client}` };
  if (X.real) {
    const own = ofTeam(X, client, team);
    if (own)
      return {
        from: "team",
        title: `Weights of the ${team} team`,
        said: `From ${own.need.need}, the newest need of this team`,
        list: own.list
      };
    const other = teamsOf(X, client).find(t => t !== team && ofTeam(X, client, t)),
      theirs = other ? ofTeam(X, client, other) : null;
    return theirs
      ? {
          from: "client",
          title: `Weights of ${client}`,
          said: `This team has none yet. Taken from ${other}`,
          list: theirs.list
        }
      : none;
  }
  /* only a need of the invented data has invented weights, never one made here */
  const teams = X.needs.filter(n => n.client === client && !n.boId && !O01NEEDMADE.has(n)).map(n => n.clientTeam);
  if (team && DATED[team] && teams.includes(team))
    return { from: "team", title: `Weights of the ${team} team`, said: `Calibrated on ${DATED[team]}` };
  const other = teams.find(t => DATED[t]);
  return other
    ? {
        from: "client",
        title: `Weights of ${client}`,
        said: `This team has none yet. Taken from ${other}, ${DATED[other]}`
      }
    : none;
}
const scored = () => S.ac.filter(c => !c.must);
const plain = (name: string) => name.trim().toLowerCase();
/** where the weights of this need come from now */
export function source(): Source {
  const choices = S.pick?.list.filter(e => e.k !== "cannot").length ?? 0;
  if (S.wby === "review")
    return { from: "hand", title: "Weights from your reviews", said: "Approved during calibration" };
  if (S.wby === "calib")
    return { from: "hand", title: `Weights from your ${plural(choices, "choice")}`, said: "Calibrated on this page" };
  if (S.wby === "hand") return { from: "hand", title: "Weights set by you", said: "Changed on this page" };
  if (S.wby === "draft")
    return { from: "none", title: "Weights drafted with the criteria", said: "Proposed from the job text" };
  const from = sourceOf(S.pool ? null : S.client, S.team),
    names = from.list?.map(x => plain(x.name));
  /* no criterion here has the name of one of theirs, so nothing of theirs was taken over */
  return names && scored().length && !scored().some(c => names.includes(plain(c.name)))
    ? { from: "none", title: "Even weights", said: "The criteria of this client have other names" }
    : from;
}

export const total = () => scored().reduce((sum, c) => sum + (S.w[c.id] || 0), 0);
export const even = () => spread(S.w, scored(), 100);
/** one weight as set; the others share the rest */
export function weigh(id: string, to: number) {
  const rest = scored().filter(c => c.id !== id);
  S.w[id] = rest.length ? Math.max(0, Math.min(100, Math.round(to))) : 100;
  spread(S.w, rest, 100 - S.w[id]);
}
/** the weights of the client and team over the criteria that have their names */
export function takeOver() {
  S.wby = null;
  const { from, list } = source(),
    by = new Map(list?.map(x => [plain(x.name), x.w]));
  S.w = Object.fromEntries(scored().map(c => [c.id, (list ? by.get(plain(c.name)) : SAMPLE[from]?.[c.id]) ?? 0]));
  even();
}
