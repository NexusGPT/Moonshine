import type { Need, Person, PersonPrivate, RunToken, Sched, SearchRec, Widen } from "../../../../src/screen-types.ts";
export type { KwState } from "./keywords.ts";
export type Model = { L: SearchRec[]; top: Person[]; inB: (p: Person) => boolean; n: number; real: boolean };
type RunNow = { s: number; read: number; tot: number; wait?: boolean };
export type RdState = {
  all: Person[];
  q: Person[];
  fail: Set<Person>;
  busy: Set<Person>;
  busy2: boolean;
  fly: number;
  stop: boolean;
  out: boolean;
  end: boolean;
  pause: boolean;
  ord: Map<Person, number> | null;
  fresh: Person[];
  wait?: boolean;
};
/** the fields of a search while they are changed in their window */
export type Fields = {
  src: string;
  f: { [fieldId: string]: { inc: string[]; exc: string[]; range?: (number | null)[] | null } };
};
/** The state of the page: what is open and picked. An index is the place of a search in the list of the model; a person is known by
   their place (pid). */
export type RState = {
  /** the state of the screen it was made for; "" makes it again */
  last: string;
  sel: number | null;
  person: number | null;
  /** the search whose schedule is open, and the schedule as it is changed */
  sched: number | null;
  draft: Sched | null;
  /** the change of the chat in the sample: 1 shown, 2 undone */
  chg: number;
  added: Set<number>;
  run: RunNow | null;
  busy: Set<number>;
  wdRun: Set<string>;
  wdSim: { [key: string]: string };
  loosen: Set<number>;
  init?: boolean;
  clOpen?: boolean;
  critPan?: boolean;
  /** the person, or the ticked people, that wait for "Add anyway" */
  askAdd?: number | null;
  askSel?: boolean;
  full?: boolean;
  conf?: boolean;
  fd?: Fields | null;
  ren?: boolean;
  /** a search to open and run at once: by its place in the list, or in the store */
  go?: number | null;
  goAt?: number | null;
  runGo?: boolean;
  runTok?: RunToken;
  pvSeq?: number;
  pvLast?: string | number | null;
  bErr?: string;
  bAsk?: boolean;
  bRetry?: number;
};
export type AddMeta = { s?: number; search?: string | null; run?: string | null; sx?: number };
export type VendorState = { v: string | null; p: Promise<string | null> | null; fail: boolean };
export type SimSeed = { t: string; url?: string; id?: string | number; name?: string };
export type SimWindow = { seeds: SimSeed[]; parts?: { [part: string]: { off?: boolean; inc?: string[] } } };
export type PeopleBody = { criteria: { [part: string]: unknown } };
/** what adding people to a need did */
export type Added = { need: Need | null; added: number; had: number; failed?: Person[] };
export type RawDoc = { people: Partial<Person>[]; priv?: { [personId: string]: PersonPrivate }; wd?: Widen | null };
