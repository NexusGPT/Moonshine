/* Everything that happened with a client, on one line of time: the actions of the CRM, the people proposed and their answers, the needs
   opened and closed, and what is still to come. The page of the client and the panel of the list both read it, so they count the same. */
import { short, daysTo, due } from "./days.ts";
import { nameOf, flat, talksOf, teamSaid, yourTurn } from "./record.ts";
import type { Action, Proposal, Talk, Visit } from "./types.ts";

export const KINDS = {
  prop: "Proposals",
  ans: "Answers",
  note: "Notes",
  message: "Messages",
  meeting: "Meetings",
  need: "Needs",
  other: "Other"
} as const;
export type Kind = keyof typeof KINDS;
export type Line = {
  key: string;
  kind: Kind;
  at: string;
  /** still to come */
  up: boolean;
  icon: string;
  tone: "" | "good" | "bad" | "info" | "warn";
  title: string;
  text?: string;
  /** the people a line of proposals names */
  people?: string[];
  /** how the line says its day, when a short date is not enough */
  when?: string;
  soon?: boolean;
  talk?: Talk;
};

const kindOf = (label: string): Kind =>
    /note/i.test(label)
      ? "note"
      : /mail|call|answer|prospection|message/i.test(label)
        ? "message"
        : /qm|interview|meeting|follow/i.test(label)
          ? "meeting"
          : "other",
  ICONS = { note: "sticky-note", message: "mail", meeting: "users", other: "list-checks" };
const once = <T extends { id: string }>(rows: T[]) => [...new Map(rows.map(r => [r.id, r])).values()];

function action(a: Action): Line {
  const label = a.type?.label || "Action",
    kind = kindOf(label),
    about = a.about && a.about.kind !== "company" ? a.about.name : "";
  return {
    key: a.id,
    kind,
    at: a.at ?? "",
    up: false,
    icon: /call/i.test(label) ? "phone" : (Object.entries(ICONS).find(([k]) => k === kind)?.[1] ?? "activity"),
    tone: kind === "message" || kind === "meeting" ? "info" : "",
    title: [label, about].filter(Boolean).join(" · "),
    text: [a.by?.name, a.text].filter(Boolean).join(": ")
  };
}
/** one line for the people proposed to a need on the same day */
function proposed(rows: Proposal[]): Line[] {
  const days = new Map<string, Proposal[]>();
  for (const r of rows) {
    const k = `${r.need.id}|${String(r.at).slice(0, 10)}`;
    days.set(k, [...(days.get(k) ?? []), r]);
  }
  return [...days].map(([key, rs]) => ({
    key,
    kind: "prop",
    at: rs[0].at ?? "",
    up: false,
    icon: "send",
    tone: "info",
    title: `${rs.length} ${rs.length === 1 ? "person" : "people"} proposed to ${rs[0].need.title}`,
    people: rs.map(r => nameOf(r.person))
  }));
}
const ANSWERS: { [outcome: string]: Pick<Line, "icon" | "tone"> & { said: (name: string) => string } } = {
  go: { icon: "badge-check", tone: "good", said: n => `Accepted: ${n}` },
  "declined-client": { icon: "x", tone: "bad", said: n => `Refused: ${n}` },
  "declined-person": { icon: "user-x", tone: "bad", said: n => `Declined by ${n}` }
};
const answered = (rows: Proposal[]): Line[] =>
  rows.flatMap(r => {
    const a = ANSWERS[r.outcome?.class ?? ""];
    if (!a) return [];
    return {
      key: `${r.id}:answer`,
      kind: "ans",
      at: r.updatedAt || r.at || "",
      up: false,
      icon: a.icon,
      tone: a.tone,
      title: a.said(nameOf(r.person)),
      text: [r.need.title, r.reason].filter(Boolean).join(" · ")
    };
  });
const needs = (v: Visit): Line[] =>
  v.rec.needs.flatMap(n => {
    const of = { kind: "need" as const, up: false, text: teamSaid(n.team) || undefined },
      won = n.state?.code === 1,
      lines: Line[] = [];
    if (n.received)
      lines.push({
        ...of,
        key: `${n.id}:open`,
        at: n.received,
        icon: "briefcase-business",
        tone: "good",
        title: `Need opened: ${n.title}`
      });
    if (!n.open && n.closed)
      lines.push({
        ...of,
        key: `${n.id}:closed`,
        at: n.closed,
        icon: "archive",
        tone: won ? "good" : "",
        title: `Need closed: ${n.title}, ${won ? "won" : "lost"}`
      });
    if (n.open && n.answerDue && (daysTo(n.answerDue) ?? -1) >= 0)
      lines.push({
        ...of,
        key: `${n.id}:due`,
        at: n.answerDue,
        up: true,
        icon: "calendar-clock",
        tone: "warn",
        title: "Answer due from the client",
        text: [n.title, teamSaid(n.team), `${n.proposals} ${n.proposals === 1 ? "person" : "people"} proposed`]
          .filter(Boolean)
          .join(" · "),
        when: due(n.answerDue),
        soon: (daysTo(n.answerDue) ?? 9) < 7
      });
    return lines;
  });
const waiting = (v: Visit): Line[] =>
  talksOf(v)
    .filter(yourTurn)
    .map(t => ({
      key: `talk:${t.id}`,
      kind: "message",
      at: "",
      up: true,
      icon: "mail",
      tone: "info",
      title: `${t.name} waits for your answer`,
      text: t.last || t.need?.need,
      when: t.time,
      talk: t
    }));

const time = (l: Line) => Date.parse(l.at.length === 10 ? `${l.at}T00:00:00` : l.at) || 0;
/** what is to come, the soonest first and the conversations last; then what happened, the newest first */
export function timeline(v: Visit, more: { actions?: Action[]; proposals?: Proposal[] } = {}): Line[] {
  const rows = once([...v.rec.proposals.rows, ...(more.proposals ?? [])]),
    actions = once([...v.rec.activity.rows, ...(more.actions ?? [])]),
    now = Date.now(),
    all = [...actions.map(action), ...proposed(rows), ...answered(rows), ...needs(v), ...waiting(v)].map(l => ({
      ...l,
      up: l.up || (l.at.length > 10 ? Date.parse(l.at) > now : (daysTo(l.at) ?? 0) > 0)
    }));
  return [
    ...all.filter(l => l.up).sort((a, b) => Number(!!a.talk) - Number(!!b.talk) || time(a) - time(b)),
    ...all.filter(l => !l.up).sort((a, b) => time(b) - time(a))
  ];
}
export const whenOf = (l: Line) => l.when ?? short(l.at);
export const holds = (l: Line, word: string) =>
  flat([l.title, l.text, ...(l.people ?? [])].join(" ")).includes(flat(word));
