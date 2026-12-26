/* The words of the Sequences screen: a sequence, what happened in it, and how that reads. */
import type { StepRecord } from "../sequence-figures.ts";
import type { Step } from "./ready.ts";

/** a step the sequences job sent or planned */
export type Sent = StepRecord & { at?: string };
/** what happened to one person in one sequence (or, under "@campaign", to the campaign) */
export type Run = {
  steps?: { [step: string]: Sent };
  stopped?: boolean | string;
  held?: string;
  status?: string;
  accepted?: boolean;
};
export type Runs = { [sequenceId: string]: { [personId: string]: Run } };
export type Seq = {
  id: string;
  name: string;
  need: number | null;
  needId?: string | null;
  steps: Step[];
  own: number[];
  /** the account of who last changed what it sends, which it sends from: the server writes it (server/app/routes/v3/state.ts keepSequences) */
  owner?: string | null;
  state: string;
  people: number;
  sent: number;
  replied: number;
  real?: boolean;
  ready?: string;
  fresh?: boolean;
  lang?: string;
  rules?: boolean[];
  fitted?: string[];
  prev?: string;
};
/** the saved document "x.sequences" */
export type SeqDoc = {
  list: Seq[];
  enrolled: { [sequenceId: string]: string[] };
  runs: Runs;
  tests: { seq: string; step: number; ch: string; at: string; on: string; dry: boolean }[];
};
/** how a state reads: its words, the tone of its badge and its icon */
export type Said = { st: string; tone: string; ic: string };
export type Where = Said & { at: number; done: number; next: string; day?: string };

/** the state of the screen when it opens */
export const FRESH = {
  /** the page: "list", "open" (one sequence) or "step" (its editor) */
  mode: "list",
  /** what lies over the page: "new", "add", "preview" or nothing */
  over: "",
  sel: "",
  tab: "steps",
  step: 0,
  /** the person of the preview, and the person whose panel is open */
  who: 0,
  person: -1,
  way: "ready",
  pick: "r1",
  needFor: 0,
  lang: "EN",
  channel: "inv",
  name: "",
  state: "all",
  filter: "all"
};
