/* What was said with a person and what happened to them, over every need. In the sample the messages, the team's earlier notes and the days
   are invented, made from the step the person is at in each need. */
import type { App, Person } from "../../../../src/screen-types.ts";
import { TEAM } from "../../_kit/team.ts";
import { dayTime, historyOf } from "../last-contact.ts";
import { data, idx, isReal, longDay, msAll, steps } from "../people/members.ts";
import type { Place } from "../people/types.ts";
import { type PersonNote, notesOf } from "../person-notes.ts";
import { messagesWith } from "../replies-waiting.ts";
import { O01NEEDPAGE } from "../screen-need.ts";
import { APPSERVICE } from "../words.ts";
import { recordOf } from "./record.ts";

export type Line = ReturnType<typeof historyOf>[number];

const needOf = (K: App, m: Place) => data(K).needs[m.n];
function sampleTalk(K: App, p: Person, places: Place[]): Line[] {
  const first = K.first(p),
    network = { kind: APPSERVICE.networkHead, ic: "linkedin" },
    you = "Sent by you";
  return places
    .flatMap((m): Line[] => {
      const { need } = needOf(K, m),
        line = (at: number, day: string, text: string, by: string, on = network) => ({
          ...on,
          from: need,
          srcIc: "briefcase",
          at,
          day,
          text,
          by
        });
      if (m.n)
        return [
          line(
            3,
            "2 December, 14:30",
            `Hello ${first}, a client prepares a ${need} role for next quarter. Would it interest you?`,
            you,
            { kind: "Email", ic: "mail" }
          )
        ];
      const ask = `Thanks for connecting, ${first}. A client team needs a ${need} from January. Open to 15 minutes this week?`,
        hello = "Invitation with a note: I work with infrastructure owners on contract roles. Glad to connect.",
        yes = "Hello, thank you for reaching out. I am open to hear more. Can we speak Thursday after 17:00?",
        call = "Call of 12 minutes before the interview. Available from January, notice of one month.";
      return [
        ...(m.s >= 4 ? [line(6, "3 December, 11:05", call, "Logged by you", { kind: "Phone call", ic: "phone" })] : []),
        ...(m.s >= 3 ? [line(5, "3 December, 18:04", yes, `From ${first}`)] : []),
        ...(m.s >= 2 ? [line(4, "3 December, 09:12", ask, you), line(2, "2 December, 09:30", hello, you)] : [])
      ];
    })
    .sort((a, b) => b.at - a.at);
}
/** the messages of the Inbox and the history of the CRM, the latest first */
export function talkWith(K: App, p: Person, places: Place[]): Line[] {
  if (!isReal(K)) return sampleTalk(K, p, places);
  const said = messagesWith(K, idx(K, p)).map(m => ({
    ...m,
    by: m.them ? K.first(p) : m.by,
    need: data(K).needs[m.need ?? -1]?.need || ""
  }));
  return historyOf(said, recordOf(p.bo?.id)?.history ?? []);
}

const EARLIER: PersonNote[] = [
  { w: { i: "IK", n: "Ines K." }, t: "Ask the notice period in writing before we present.", at: "2 December, 11:20" },
  {
    w: { i: "TR", n: "Tomas R." },
    t: "Check for a conflict with the client's main contractor.",
    at: "1 December, 16:40"
  }
];
const teamNotes = (K: App, p: Person) => notesOf(K, p, isReal(K), TEAM?.members || []);
export const allNotes = (K: App, p: Person) => [...teamNotes(K, p), ...(isReal(K) ? [] : EARLIER)];

export type Did = { icon: string; what: string; sub: string; day: string };
/** the notes, each step and score in a need, and the events of the CRM */
export function activityOf(K: App, p: Person, places: Place[]): Did[] {
  const real = isReal(K),
    said = real ? messagesWith(K, idx(K, p)) : [],
    /* the day a contact (2) or a reply (3) came is that of its message in this need, else the day the step was set */
    stepDay = (m: Place) =>
      dayTime(
        said.findLast(x => x.need === m.n && (m.s === 3 ? x.them : m.s === 2 && !x.them))?.at ||
          p.o01on?.[String(needOf(K, m).id ?? m.n)]?.[m.s]
      ),
    addedOn = (m: Place) => {
      const a = (needOf(K, m).added ?? []).find(x => typeof x === "object" && x.id === p.id);
      return typeof a === "object" ? a.at : "";
    };
  return [
    ...teamNotes(K, p).map(n => ({
      icon: "sticky-note",
      what: "Note added",
      sub: `By ${n.w.me ? "you" : n.w.n}`,
      day: dayTime(n.at)
    })),
    ...places.flatMap(m => {
      const n = needOf(K, m),
        added = real ? addedOn(m) : "";
      return [
        {
          icon: O01NEEDPAGE.SIC[m.s],
          what: `${steps()[m.s]} in ${n.need}`,
          sub: n.client,
          day: real ? stepDay(m) : (m.at ?? "")
        },
        ...(added ? [{ icon: "plus", what: `Added to ${n.need}`, sub: n.client, day: dayTime(added) }] : []),
        ...(m.n === data(K).open?.i && m.sc != null
          ? [{ icon: "calculator", what: `Score: ${m.sc}`, sub: n.need, day: "" }]
          : [])
      ];
    }),
    ...(recordOf(p.bo?.id)?.history ?? []).map(h => ({
      icon: "database",
      what: h.type?.label || "Action",
      sub: "from the CRM",
      day: longDay(h.date)
    }))
  ];
}

/** every need of a person, the open ones first; the score in the need that is open now is worked out from its readings */
export function placesOf(K: App, p: Person): Place[] {
  const X = data(K),
    all = msAll(K, p).map(m => {
      const n = X.needs[m.n];
      return m.n === X.open?.i && X.critOK(n) ? { ...m, sc: X.scoreOf(p, n) } : m;
    }),
    shut = (m: Place) => !!X.needClosed(X.needs[m.n]);
  return [...all.filter(m => !shut(m)), ...all.filter(shut)];
}
