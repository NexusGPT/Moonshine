/* The columns of the People table, over the copy of the CRM and over the app's own people. cells.tsx draws them. */
import type { App, Person } from "../../../../src/screen-types.ts";
import type { Col, Spec } from "../table/model.ts";
import type { TSaved } from "../table/rules.ts";
import { APPBRAND } from "../words.ts";
import { GENERAL, crmViews, remote } from "./copy.ts";
import {
  Q,
  best,
  data,
  furthest,
  furthestEver,
  here,
  idx,
  inCrm,
  inSequence,
  lastOf,
  ms,
  noContact,
  openNeeds,
  ownerOf,
  recordNo,
  recordOf,
  sourceOf,
  sources,
  steps
} from "./members.ts";
import type { Place, Row } from "./types.ts";

const uniq = <T>(xs: T[]) => [...new Set(xs)];
const jobOf = (p: Person | undefined) => p?.positions?.[0];

/** what a cell reads of a line, from the copy when the line is one of the CRM, else from the app's person */
export const about = {
  name: (r: Row) => r.line?.name || r.p?.name || "",
  short: (r: Row) => r.line?.name || r.p?.short || "",
  title: (r: Row) => (r.line ? r.line.title : jobOf(r.p)?.title) || "",
  company: (r: Row) => String(jobOf(r.p)?.company || "").trim(),
  city: (K: App, r: Row) => (r.line ? r.line.city : r.p && K.city(r.p)) || "",
  /** the CRM keeps a band ("6 to 10 years"), the app a number; "No experience" is an empty box there */
  years(r: Row) {
    if (!r.line) return r.p?.years_total == null ? "" : `${r.p.years_total} years`;
    const x = r.line.experience,
      label = x?.label?.trim() ?? "";
    return x?.code === -1 || /^no experience$/i.test(label) ? "" : label;
  },
  skills: (r: Row): string[] => (r.line ? r.line.skills : r.p?.skills) || [],
  languages: (r: Row): string[] =>
    r.line ? r.line.languages.flatMap(l => l ?? []) : (r.p?.languages || []).map(l => l.name),
  blocked: (K: App, r: Row) => !!r.line?.doNotContact || (!!r.p && noContact(K, r.p)),
  /** there is a state to show: someone gone from the CRM, or not to be contacted, says so whatever their state */
  stated: (K: App, r: Row) => about.blocked(K, r) || !!about.state(r) || !!r.line?.removedAt,
  /** the step and score of the line: those of its one need when it stands under one */
  places: (K: App, r: Row): Place[] => (r.p ? ms(K, r.p) : []),
  step: (K: App, r: Row) => (r.m ? r.m.s : r.p ? furthest(K, r.p) : 0),
  best: (K: App, r: Row) => best(r.m ? [r.m] : about.places(K, r)),
  owner: (K: App, r: Row) => (r.line ? r.line.owner?.name : r.p && ownerOf(K, r.p)?.n) || "",
  state(r: Row) {
    const s = r.line?.state?.label;
    return s === "Bench" ? "On the bench" : (s ?? "");
  }
};
const needsOf = (K: App, r: Row) => (r.m ? [r.m] : about.places(K, r)).map(m => data(K).needs[m.n]);

type C = Col<Row>;
const shared = (K: App): { [id: string]: C } => ({
  title: { id: "title", g: "Profile", l: "Job title", w: 180, t: "text", v: about.title },
  exp: { id: "exp", g: "Profile", l: "Experience", w: 88, t: "num", v: about.years },
  loc: { id: "loc", g: "Profile", l: "Location", w: 104, t: "text", v: r => about.city(K, r) },
  lang: { id: "lang", g: "Profile", l: "Languages", w: 180, t: "list", v: about.languages },
  skills: { id: "skills", g: "Profile", l: "Skills", w: 184, t: "list", v: about.skills },
  needs: {
    id: "needs",
    g: "Needs",
    l: "Needs",
    w: 220,
    t: "list",
    quick: true,
    v: r => needsOf(K, r).map(n => n.need)
  },
  best: { id: "best", g: "Needs", l: "Best score", w: 112, t: "num", v: r => about.best(K, r).sc },
  status: {
    id: "status",
    g: "Needs",
    l: "Furthest step",
    w: 136,
    t: "enum",
    opts: steps(),
    v: r => (about.places(K, r).length ? steps()[about.step(K, r)] : "")
  },
  count: { id: "count", g: "Needs", l: "Number of needs", w: 132, t: "num", v: r => about.places(K, r).length },
  owner: { id: "owner", g: "Owner", l: "Owner", w: 168, t: "text", quick: true, v: r => about.owner(K, r) },
  source: {
    id: "source",
    g: "Source",
    l: "Source",
    w: 140,
    t: "enum",
    v: r => (r.p && !r.line ? sources()[sourceOf(K, r.p)].label : "CRM")
  }
});
/** a column of the copy only shows: the server filters and sorts by the few it knows */
const copyColumns = (K: App): C[] => {
  const S = shared(K),
    line = (get: (l: NonNullable<Row["line"]>) => string | null | undefined) => (r: Row) =>
      (r.line && get(r.line)) || "";
  return [
    {
      id: "state",
      g: "CRM",
      l: "CRM state",
      w: 128,
      t: "enum",
      quick: true,
      v: about.state,
      full: r => about.stated(K, r)
    },
    { id: "kind", g: "CRM", l: "Type", w: 112, v: line(l => (l.kind === "consultant" ? "Consultant" : "Candidate")) },
    { id: "bnum", g: "CRM", l: "CRM record", w: 110, v: line(l => recordNo(l.id)) },
    { id: "since", g: "CRM", l: "In the CRM since", w: 140, v: line(l => l.since) },
    {
      id: "upd",
      g: "CRM",
      l: "Updated in the CRM",
      w: 150,
      t: "text",
      v: line(l => l.updatedAt && String(l.updatedAt))
    },
    { id: "avail", g: "CRM", l: "Availability", w: 150, t: "text", v: line(l => l.availability) },
    S.title,
    { ...S.skills, quick: true, grow: true },
    { ...S.exp, full: r => !!about.years(r) },
    { ...S.loc, quick: true, full: r => !!about.city(K, r) },
    { id: "country", g: "Profile", l: "Country", w: 110, v: line(l => l.country) },
    S.lang,
    { ...S.source, id: "src", g: "Profile" },
    { ...S.owner, full: r => !!about.owner(K, r) },
    { ...S.needs, full: r => !!about.places(K, r).length },
    S.count,
    S.best,
    S.status
  ];
};
const ownColumns = (K: App): C[] => {
  const S = shared(K),
    needs = openNeeds(K),
    clients = (r: Row) => (r.client ? [r.client] : uniq(needsOf(K, r).map(n => n.client)));
  return [
    { ...S.needs, w: 256, group: true, opts: needs.map(n => n.need) },
    S.best,
    { ...S.status, quick: true, group: true, dir: ["Furthest step first", "Earliest step first"] },
    S.count,
    { id: "client", g: "Client", l: "Client", w: 160, t: "list", quick: true, group: true, v: clients },
    {
      id: "cteam",
      g: "Client",
      l: "Client team",
      w: 160,
      t: "list",
      v: r => uniq(needsOf(K, r).map(n => n.clientTeam))
    },
    S.title,
    { id: "company", g: "Profile", l: "Company", w: 170, t: "enum", group: true, v: about.company },
    S.loc,
    { ...S.exp, u: "years", v: r => r.p?.years_total },
    S.lang,
    S.skills,
    { ...S.source, quick: true, group: true },
    { ...S.owner, t: "enum", group: true },
    {
      id: "last",
      g: "Contact",
      l: "Last message",
      w: 180,
      t: "text",
      v: r => (r.p ? lastOf(K, r.p, r.m?.s ?? furthestEver(K, r.p)).said : "")
    },
    {
      id: "seq",
      g: "Contact",
      l: "Sequence",
      w: 180,
      t: "enum",
      group: true,
      opts: ["In a sequence", "Not in a sequence"],
      v: r => (r.p && inSequence(K, r.p) ? "In a sequence" : "Not in a sequence")
    },
    {
      id: "crm",
      g: "CRM",
      l: "CRM record",
      w: 160,
      t: "enum",
      group: true,
      opts: ["In the CRM", "Not in the CRM"],
      v: r => (r.p && inCrm(K, r.p) ? "In the CRM" : "Not in the CRM")
    }
  ];
};

/** a person in two needs stands in each of the two groups: a group hides nobody */
function rows(K: App, group: string | null): Row[] {
  const people = here(K).map((p): Row & { p: Person } => ({ id: idx(K, p), p }));
  if (group === "needs") return people.flatMap(r => ms(K, r.p).map(m => ({ ...r, id: `${r.id}-n${m.n}`, m })));
  if (group === "client")
    return people.flatMap(r =>
      uniq(ms(K, r.p).map(m => data(K).needs[m.n].client)).map(client => ({ ...r, id: `${r.id}-c${client}`, client }))
    );
  return people;
}

const view = (id: string, name: string, ic: string, st: Partial<TSaved["st"]>): TSaved => ({
  id,
  name,
  ic,
  st: { f: [], sort: [], group: null, hide: [], ...st }
});
/** columns a person can turn on; the views of free people show when they are free in place of their needs */
const QUIET = ["kind", "bnum", "since", "upd", "title", "country", "lang", "src", "count", "best", "status"];
const copyViews = (): [TSaved, ...TSaved[]] => {
  const [everyone, ...rest] = GENERAL,
    one = ([id, name, ic]: [string, string, string]) =>
      view(id, name, ic, {
        hide: ["consultants", "bench", "free60"].includes(id) ? [...QUIET, "needs"] : [...QUIET, "avail"]
      });
  return [one(everyone), ...crmViews().map(one), ...rest.map(one)];
};
const ownViews = (): [TSaved, ...TSaved[]] => {
  const sort = [{ k: "best", d: -1 }],
    [first, second] = steps();
  return [
    view("all", "All people", "users", { sort }),
    view("multi", "In two needs or more", "layers", { sort, f: [{ c: "count", op: "gte", v: "2" }] }),
    view("todo", "Not contacted", "send", { sort, f: [{ c: "status", op: "in", v: [first, second] }], hide: ["last"] }),
    view("nocrm", "Not in the CRM", "database", { sort, f: [{ c: "crm", op: "in", v: ["Not in the CRM"] }] }),
    view("byneed", "By need", "rows-3", { sort, group: "needs" })
  ];
};

type Shape = Pick<
  Spec<Row>,
  "id" | "title" | "file" | "noun" | "findIn" | "cols" | "name" | "rows" | "key" | "tie" | "views" | "remote"
>;
export const shape = (K: App, copy: boolean, group: () => string | null): Shape => ({
  id: "people",
  title: "People",
  file: "app-people",
  noun: ["person", "people"],
  findIn: copy ? "Search names, titles and skills" : undefined,
  cols: () => (copy ? copyColumns(K) : ownColumns(K)),
  name: {
    l: "Name",
    g: "Name",
    w: copy ? 236 : 280,
    v: about.short,
    q: r => `${about.name(r)} ${about.short(r)} ${about.city(K, r)}`
  },
  rows: () => rows(K, group()),
  key: r => r.id,
  tie: copy ? undefined : (a, b) => (about.best(K, b).sc ?? -1) - (about.best(K, a).sc ?? -1),
  views: copy ? copyViews() : ownViews(),
  remote: copy ? remote : undefined
});

/** what the CRM column of a person of the app says */
export const crmSaid = (K: App, p: Person, real: boolean) =>
  real
    ? { no: recordOf(K, p), since: String(p.bo?.since || "").match(/\d{4}/)?.[0] ?? "" }
    : { no: recordOf(K, p), since: Q.crm.has(idx(K, p)) ? "" : String(2021 + (idx(K, p) % 4)) };
export const HERE = () => `In ${APPBRAND.name} only: not in the CRM`;
