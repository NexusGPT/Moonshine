/* The sample's own sequences: the first runs on the need of the data with its ten people, the others are invented. */
import type { Need } from "../../../../src/screen-types.ts";
import type { Ready, Step } from "./ready.ts";
import type { Run, Seq, SeqDoc } from "./types.ts";

export type Own = {
  id: string;
  ready: string;
  name: (N: Need[]) => string;
  /** the need it is for: its title, its place when the data has no such need, or null for a pool */
  need: [title: string, place: number] | null;
  own: number[];
  state: string;
  people: number;
  sent?: number;
  replied?: number;
};
export const sampleSequences = (email: string): Own[] => [
  {
    id: "s1",
    ready: "r1",
    name: N => `${N[0].need}, first touch`,
    need: ["", 0],
    own: [0, 1],
    state: "active",
    people: 10,
    sent: 17,
    replied: 3
  },
  {
    id: "s2",
    ready: "r5",
    name: () => "Bid managers, paid message first",
    need: ["Bid Manager", 1],
    own: [1],
    state: "active",
    people: 24,
    sent: 41,
    replied: 7
  },
  {
    id: "s3",
    ready: "r2",
    name: () => "Young engineers, February start",
    need: null,
    own: [2, 0],
    state: "active",
    people: 41,
    sent: 88,
    replied: 14
  },
  {
    id: "s4",
    ready: "r6",
    name: () => `Validation engineers, ${email} only`,
    need: ["Validation Engineer", 2],
    own: [3],
    state: "active",
    people: 18,
    sent: 30,
    replied: 2
  },
  {
    id: "s5",
    ready: "r3",
    name: () => "Open to work, quick reply",
    need: ["HSE Advisor", 3],
    own: [0],
    state: "paused",
    people: 12,
    sent: 19,
    replied: 6
  },
  {
    id: "s6",
    ready: "r4",
    name: () => "Grid operator, contact again after 90 days",
    need: ["Bid Manager", 1],
    own: [1, 2],
    state: "draft",
    people: 0
  }
];

/** the sample as it is first saved: the first sequence holds everyone of the data */
export const sampleList = (own: Own[], N: Need[], everyone: number, readyOf: (id: string) => Ready): Seq[] =>
  own.map(({ id, ready, name, need, own, state, people, sent = 0, replied = 0 }) => ({
    id,
    name: name(N),
    need: need && (N.find(n => n.need === need[0])?.i ?? need[1]),
    steps: readyOf(ready).steps,
    own,
    state,
    people: id === "s1" ? everyone : people,
    sent,
    replied,
    ready: readyOf(ready).name,
    ...(id === "s1" ? { real: true } : {})
  }));

/** The sample's sequences with their texts. `untouched`: the steps, state and people of one nobody changed, by which data.ts tells it from
 *  one a person made their own; built once per id, as the check runs on every read of the list. */
export function sampleOf(readyOf: (id: string) => Ready, withTexts: (steps: Step[]) => Step[], email: string) {
  const own = sampleSequences(email),
    known: { [id: string]: { steps: string; state: string; people: number } | null } = {};
  return {
    untouched(id: string) {
      const o = own.find(x => x.id === id);
      if (known[id] === undefined)
        known[id] = o
          ? { steps: JSON.stringify(withTexts(readyOf(o.ready).steps)), state: o.state, people: o.people }
          : null;
      return known[id];
    },
    list: (N: Need[], everyone: number) =>
      sampleList(own, N, everyone, id => ({ ...readyOf(id), steps: withTexts(readyOf(id).steps) }))
  };
}

/** what the first sequence did, as its figures say it: ten invitations, five messages and two emails, and three people who replied.
 * Those whose stage says they replied, or were interviewed since, come first. */
export function sampleRuns(
  people: { id: string; stage: string }[],
  replied: string,
  now: Date = new Date()
): { [personId: string]: Run } {
  const sent = (ch: string, daysAgo: number) => {
    const on = new Date(now.getTime() - daysAgo * 864e5);
    /* weekdays only: what falls on a weekend went on the Friday */
    on.setUTCDate(on.getUTCDate() - ([2, 0, 0, 0, 0, 0, 1][on.getUTCDay()] ?? 0));
    on.setUTCHours(8, 0, 0, 0);
    return { ch, at: "09:00", on: on.toISOString(), dry: false };
  };
  const told: Run[] = [
    { accepted: true, stopped: "replied", steps: { 0: sent("inv", 16), 1: sent("msg", 13) } },
    { accepted: true, stopped: "replied", steps: { 0: sent("inv", 16), 1: sent("msg", 13), 2: sent("out", 9) } },
    { accepted: true, stopped: "replied", steps: { 0: sent("inv", 16), 1: sent("msg", 12), 2: sent("out", 8) } },
    { accepted: true, steps: { 0: sent("inv", 5), 1: sent("msg", 2) } },
    { accepted: true, steps: { 0: sent("inv", 5), 1: sent("msg", 2) } }
  ];
  const answered = (p: { stage: string }) => p.stage === replied || p.stage === "Interview",
    first = [...people.filter(answered), ...people.filter(p => !answered(p))];
  return Object.fromEntries(first.map(({ id }, i) => [id, told[i] ?? { steps: { 0: sent("inv", 5) } }]));
}

/** the document before anything was saved: everyone in the first sequence, with its record; no sequence, no record */
export const firstDoc = (list: Seq[], people: { id: string; stage: string }[], replied: string): SeqDoc => ({
  list,
  enrolled: { s1: people.map(p => p.id) },
  runs: list.length ? { s1: sampleRuns(people, replied) } : {},
  tests: []
});
