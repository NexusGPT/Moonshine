/* What the search box (mod K) finds: the needs, the clients, the people, the pages, and what can be run. The first line opens
   on Enter. */
import type { App, Person } from "../../../../src/screen-types.ts";
import { shared } from "../shared.ts";
import { clients, NO_CLIENT, newNeed, openClient } from "./clients.ts";
import { show } from "./frame.ts";
import { O01NEED } from "../screen-need.ts";

/** the screens the search box and the keys G + letter go to */
export const PAGES: [view: string, letter: string][] = [
  ["o01-home", "h"],
  ["o01-dash", "d"],
  ["o01-needs", "n"],
  ["o01-people", "p"],
  ["o01-sequences", "s"],
  ["o01-inbox", "i"],
  ["o01-connections", "c"],
  ["o01-team", "t"]
];

export type Found = {
  id: string;
  label: string;
  auxiliaryData: { group: string };
  run(): void;
  /** the words before the label that are not searched */
  lead?: string;
  sub?: string;
  /** the colour of the dot of a line of the side bar */
  dot?: string;
  icon?: string;
  keys?: string;
  person?: Person;
};

/** `text` cut at each place `q` stands in it, whatever its case: the odd pieces are the ones found */
export const cut = (text: string, q: string) =>
  q ? text.split(new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "i")) : [text];

const PEOPLE = "People",
  PAGE = "Go to",
  ACT = "Do";
/** the pages, what can be done and the people: what stands in the box before a word is typed */
function always(K: App, q: string): Found[] {
  const SC = shared.SCREENS || {},
    row = (group: string, id: string, label: string, icon: string, keys: string, run: () => void): Found => ({
      id,
      label,
      icon,
      keys,
      run,
      auxiliaryData: { group }
    }),
    all = [
      ...PAGES.filter(([v]) => SC[v]).map(([v, l]) =>
        row(PAGE, `go:${v}`, SC[v].title, SC[v].icon || "square", `G ${l.toUpperCase()}`, () => K.go(v))
      ),
      row(ACT, "do:new", "New need", "plus", "N", () => K.go("o01-newneed")),
      row(ACT, "do:help", "Keyboard shortcuts", "keyboard", "?", () => show({ help: true })),
      ...K.P.map((person, i) => ({
        ...row(PEOPLE, `p:${i}`, person.short, "user", "", () => K.go("o01-person", `p=${K.idx(person)}`)),
        person
      }))
    ];
  return all
    .filter(r => !q || `${r.label} ${r.auxiliaryData.group} ${r.person?.current ?? ""}`.toLowerCase().includes(q))
    .slice(0, 14);
}

export function find(K: App, text: string): Found[] {
  const q = text.trim().toLowerCase(),
    rest = always(K, q);
  if (!q) return rest;
  const list = clients(K),
    has = (s: string) => String(s).toLowerCase().includes(q),
    needs = list.flatMap(c => c.needs.map(x => ({ c, x }))).filter(({ c, x }) => has(x.n.need) || has(c.name)),
    named = list.filter(c => c.name !== NO_CLIENT && has(c.name)),
    of = (group: string) => rest.filter(r => r.auxiliaryData.group === group);
  return [
    ...needs.slice(0, 6).map(({ c, x }) => ({
      id: `n:${x.key}`,
      label: x.n.need,
      sub: `${c.name} · ${x.rv ? `${x.rv} to review` : x.rp ? `${x.rp} replies waiting` : x.so ? "closes soon" : "quiet"}`,
      dot: x.dot,
      auxiliaryData: { group: "Needs" },
      run: () => void O01NEED.open(x.key)
    })),
    ...named.slice(0, 4).map(c => ({
      id: `c:${c.name}`,
      label: c.name,
      sub: `${c.needs.length} ${c.needs.length === 1 ? "need" : "needs"}${c.w ? ` · ${c.w} waiting` : ""}`,
      dot: "q",
      auxiliaryData: { group: "Clients" },
      run: () => openClient(c.name)
    })),
    ...of(PEOPLE),
    ...of(PAGE),
    ...named.slice(0, 3).map(c => ({
      id: `new:${c.name}`,
      lead: "New need for ",
      label: c.name,
      dot: "q",
      auxiliaryData: { group: "Run" },
      run: () => newNeed(c.name)
    })),
    ...of(ACT).map(r => ({ ...r, auxiliaryData: { group: "Run" } }))
  ];
}
