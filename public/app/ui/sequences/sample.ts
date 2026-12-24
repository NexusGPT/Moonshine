/* The sample's own sequences: the first runs on the need of the data with its ten people, the others are invented. */
import type { Need } from "../../../../src/screen-types.ts";
import type { Ready } from "./ready.ts";
import type { Seq } from "./types.ts";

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
