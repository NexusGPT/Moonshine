/* The history of Connections, worked out from the cards' own last test and key, and from the log of x.connections, where the
   hourly check writes one line per check (ev "check", "stop" when the account stopped). */
import { connectionsDoc as doc, OWN, type LogLine } from "../connect-part.ts";
import { pastCopy } from "../crm-copy-state.ts";
import { CONN, type Card } from "../screen-connections.ts";

const { COPY, nameOf, safeMsg } = CONN;
const WEEK = 7 * 864e5;
/** the end of the kept key; "" when the server keeps none of it to show */
const ends = (c: Card) => (c.last4 && c.last4 !== "····" ? c.last4 : "");
export type Event = { at: string; what: string; more: string };

/** The tests, the kept keys, the last copies of the CRM, the stops and the repairs, the newest first. */
export function events(cards: Card[]): Event[] {
  const out: Event[] = [];
  for (const c of cards) {
    const name = nameOf(c);
    if (c.testedAt)
      out.push(
        /* a copy that was refused later takes nothing back from the test */
        c.state === "failed" && !c.refusedAt
          ? { at: c.testedAt, what: `${name} tested: failed`, more: safeMsg(c.reason, "no reason was given") }
          : {
              at: c.testedAt,
              /* the test of a messaging connector asks its account only, it sends no message: the line says so */
              what: `${name} tested: connected${c.kind === "messaging" ? ". Nothing was sent" : ""}`,
              more: ends(c) ? `The key that ends in ${ends(c)} worked.` : "The connector answered."
            }
      );
    if (c.typedAt)
      out.push({
        at: c.typedAt,
        what: `${name}: a key was kept`,
        more: `Typed on this page.${ends(c) ? ` It ends in ${ends(c)}.` : ""}`
      });
  }
  const crm = cards.find(c => c.kind === "crm");
  if (crm)
    for (const copy of COPY.history()) {
      const { how, more } = pastCopy(copy);
      out.push({ at: copy.at, what: `${nameOf(crm)}: ${how}`, more });
    }
  for (const l of doc().log || []) {
    const c = l && cards.find(x => OWN[x.kind] === l.id);
    if (!c || !(l.ev === "stop" || l.ev === "repair") || Date.now() - Date.parse(l.at) > WEEK) continue;
    const name = nameOf(c);
    out.push(
      l.ev === "stop"
        ? {
            at: l.at,
            what: `Stopped: ${name}`,
            more: safeMsg(l.reason, "the hourly check could not reach the account")
          }
        : { at: l.at, what: `Repaired: ${name}`, more: "Connected again; the test passed." }
    );
  }
  return out
    .filter(e => !Number.isNaN(Date.parse(e.at)))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, 40);
}

const checked = (l: LogLine) => l && (l.ev === "check" || l.ev === "stop");
/** the own accounts the hourly check looked at, the one that stopped last first */
export function checkedCards(cards: Card[]): Card[] {
  const log = doc().log || [],
    stopped = log.find(l => l?.ev === "stop")?.id;
  return cards
    .filter(c => log.some(l => checked(l) && l.id === OWN[c.kind]))
    .sort((a, b) => +(OWN[b.kind] === stopped) - +(OWN[a.kind] === stopped));
}
/** The hourly checks of one account: seven days, today last, each with its 24 hours ("" for an hour with no check). */
export function hours(c: Card, now = new Date()): { day: string; cells: ("" | "good" | "bad")[] }[] {
  const days = Array.from({ length: 7 }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + i)),
    cells = days.map(() => Array<"" | "good" | "bad">(24).fill(""));
  for (const l of doc().log || []) {
    if (!checked(l) || l.id !== OWN[c.kind]) continue;
    const d = new Date(l.at),
      row = cells[days.findIndex(day => day.toDateString() === d.toDateString())];
    if (row) row[d.getHours()] = l.ev === "stop" || l.ok === false ? "bad" : row[d.getHours()] || "good";
  }
  return days.map((d, i) => ({
    day: d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric" }),
    cells: cells[i]
  }));
}
