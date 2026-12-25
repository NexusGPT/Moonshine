/* SAMPLE: the three searches of the sample data. The people of the first two are the ten people the sample holds, each in one search. All of it is invented. */
import type { Needs, Person, SearchCrit, SearchRec } from "../../../../src/screen-types.ts";
import { O01CLOCK } from "../data.ts";
import { APPSERVICE } from "../words.ts";

export function samples(X: Needs, top: Person[], inB: (p: Person) => boolean, crit: SearchCrit[]): SearchRec[] {
  const [a, b] = X.searches,
    li = top.filter(p => !inB(p));
  /* when each person of the people search was found */
  const when = (p: Person | undefined) => {
    const i = p ? li.indexOf(p) : -1;
    return i > -1 && i < a.fresh ? 0 : i > -1 && i < a.fresh + 1 ? 1 : 2;
  };
  const T0 = "Today " + O01CLOCK.todayAt(240),
    WHEN = [T0, "Yesterday 07:00", "Monday 07:00"];
  const A: SearchRec = {
    k: "a",
    at: 0,
    name: a.name,
    src: a.src,
    ic: a.ic,
    found: a.found,
    fresh: a.fresh,
    state: a.state,
    last: T0,
    sched0: a.sched,
    f: { rep: "week", n: 1, days: [0, 1, 2, 3, 4], at: "07:00" },
    crit,
    people: li,
    isNew: p => when(p) === 0,
    foundAt: p => WHEN[when(p)],
    runs: [
      ["Monday 07:00, first run", 1, a.found],
      ["Tuesday 07:00", 0, a.found],
      ["Wednesday 07:00", 0, a.found],
      ["Yesterday 07:00", 1, a.found],
      [T0, a.fresh, a.found]
    ],
    pool: 212
  };
  const B: SearchRec = {
    k: "b",
    at: 1,
    name: b.name,
    src: b.src,
    ic: b.ic,
    found: b.found,
    fresh: b.fresh,
    state: b.state,
    last: "Tuesday 09:00",
    sched0: b.sched,
    f: { rep: "once", n: 1, date: "1 December", at: "09:00" },
    crit: [
      { id: "src", l: "In CRM", ic: "database", inc: ["Placed by the firm before"], exc: [] },
      { id: "titles", l: "Job titles", ic: "briefcase", inc: ["Contract manager", "Claim manager"], exc: [] },
      { id: "yrs", l: "Last placement", ic: "calendar", inc: ["2019 to 2025"], exc: [] },
      { id: "rules", l: "Rules of contact", ic: "shield", inc: [], exc: ["Contacted in the last 90 days"] }
    ],
    people: top.filter(inB),
    hidden: Math.max(0, b.found - top.filter(inB).length),
    isNew: () => false,
    foundAt: () => "1 December 09:00",
    runs: [["Tuesday 09:00", b.found, b.found]],
    pool: b.found
  };
  /* a search made a minute ago that found no one: it is not saved to the need yet */
  const E: SearchRec = {
    k: "e",
    name: `${APPSERVICE.searchHead}, NEC contracts in Ghent`,
    src: "LinkedIn",
    ic: "search",
    found: 0,
    fresh: 0,
    state: "No result",
    last: "Today " + O01CLOCK.todayAt(62, 1),
    draft: true,
    f: { rep: "week", n: 2, days: [1], at: "09:00" },
    crit: [
      { id: "titles", l: "Job titles", ic: "briefcase", inc: ["Contract manager"], exc: [] },
      { id: "loc", l: "Locations", ic: "map-pin", inc: ["Ghent"], exc: [] },
      { id: "years", l: "Years of experience", ic: "clock", inc: ["12 to 15 years"], exc: [] },
      { id: "skills", l: "Skills", ic: "wrench", inc: ["NEC contracts"], exc: [] },
      { id: "lang", l: "Spoken languages", ic: "languages", inc: ["French", "Dutch", "German"], exc: [] },
      { id: "rules", l: "Rules of contact", ic: "shield", inc: [], exc: ["Works at the client"] }
    ],
    people: [],
    isNew: () => true,
    foundAt: () => "Today " + O01CLOCK.todayAt(62, 1),
    runs: [["Today " + O01CLOCK.todayAt(62, 1), 0, 0]],
    pool: 0,
    near: 26,
    loosen: [
      ["loc", "map-pin", "Locations", "Ghent", "Ghent and 80 km around", 6],
      ["skills", "wrench", "Skills", "NEC contracts, required", "NEC contracts, as an assessment criterion", 9],
      ["years", "clock", "Years of experience", "12 to 15 years", "8 to 15 years", 4],
      ["lang", "languages", "Spoken languages", "French, Dutch and German", "French and Dutch", 3]
    ]
  };
  return [A, B, E];
}
