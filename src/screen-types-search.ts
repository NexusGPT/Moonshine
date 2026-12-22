/* The shapes of a search and of its value lists. Types only; screen-types.ts hands them on. */
import type { App, Person, PersonPrivate, SearchRun, ServicePerson } from "./screen-types.ts";
import type { NewNeedCriterion, NewNeedFollowUp, NewNeedState, NewNeedSuggestion } from "./screen-types-answers.ts";

/* ---------- the searches of a need (ui/screen-searches.js) ---------- */
/** When a search runs again: every `n` `rep`s (hour, day, week, month), or once on `date`. */
export interface Sched {
  rep: string;
  n: number;
  at: string;
  /** the week days, 0 = Monday */
  days?: number[];
  date?: string;
  /** the day of the month */
  dom?: number;
}

/** One criterion of a search: what it keeps (inc) and leaves out (exc). */
export interface SearchCrit {
  id: string;
  l: string;
  ic: string;
  inc: string[];
  exc: string[];
  range?: (number | null)[] | null;
  add?: string[];
  del?: string[];
}

/** What a search's sentence was read as by the AI (kept with the search as aiRead). */
export interface AiRead {
  ok?: boolean;
  when?: { [fieldId: string]: string };
  /** how many of 100 profiles state the field, by field id */
  shares?: { [fieldId: string]: number };
  research?: { term: string; question?: string }[];
  reasons?: { why: string }[];
  /** a reading it is not sure of: a dashed chip with Keep and Not this */
  unsure?: { field: string; side?: string; value?: string; words?: string }[];
  /** what is in no field of the search: set aside, or a soft trait */
  aside?: { kind: string; label?: string; words?: string }[];
  added?: { [fieldId: string]: string[] };
}

/** What the connector left out, by check. */
export interface LeftOut {
  label: string;
  notMet: number;
  notShown: number;
}

/** A field of the search that was not used, with the reason. */
export interface NotSearched {
  label: string;
  reason: string;
  approx?: boolean;
}

/** How far a run of a search has come (runP). */
export interface RunProgress {
  taken?: number;
  total?: number | null;
  done?: boolean;
  status?: string;
  src?: string;
  found?: number | null;
  max?: number | null;
  filtered?: number;
  ns?: NotSearched[];
  lb?: LeftOut[];
  read?: number;
  excluded?: number;
  fk?: number;
  fl?: number;
  fw?: number;
  budgetStop?: boolean;
  calls?: number;
  budget?: number;
}

/** Why a search shows no people (pdlMiss). */
export interface SearchMiss {
  t: string;
  msg?: string;
  lb?: LeftOut[];
  read?: number;
  excl?: number;
  filt?: number;
  fk?: number;
  fl?: number;
  fw?: number;
  bs?: boolean;
  calls?: number;
  max?: number;
}

/** The widen actions of a search and what they found. */
export interface Widen {
  acts?: { kind: string; value: string }[];
  runs?: { kind: string; value: string; label: string; found: number; fresh: number; at: string }[];
  by?: { [personId: string]: string[] };
}

/** What a search keeps of one field of the people search (S.fields). */
export interface SearchFieldState {
  inc: string[];
  exc: string[];
  range?: number[] | null;
  /** the key words: their groups, labels and the groups left off */
  groups?: string[][];
  labels?: string[];
  more?: string[][] | null;
}

/** The employer concept the AI added to the job titles of a search. */
export interface Employer {
  titles: { concept: string; label: string; why?: string };
}

/** A line of the CRM copy: what X.crm.toPerson reads (server/app/crm-copy/read/person-line.mjs). */
export type CrmLine = ReturnType<typeof import("../server/app/crm-copy/read/person-line.mjs").personLine>;

/** The token of one run of a search, only ever compared by identity. */
export type RunToken = { [key: string]: never };

/** One way to loosen a search that found nobody, with how many people it would add. */
export interface LzChange {
  id: string;
  ic: string;
  l: string;
  from: string;
  to: string;
  inc: string[] | null;
  range?: (number | null)[];
  n?: number | null;
}

/** A group of key words the AI offers to narrow a search with. */
export interface KeywordOffer {
  label: string;
  words: string[];
}

/** One column of the list of people of a search. */
export interface SearchCol {
  id: string;
  l: string;
  w: string;
  sort?: string;
  cl?: string;
  td: (p: Person) => string;
}

/** How many people each filter of a search's list keeps. */
export interface ListCounts {
  all: number;
  new: number;
  need: number;
  otw: number;
  av: number;
  mail: number;
  tel: number;
}

/** What the criteria rows read of a search: its criteria, and the key word groups when it has them (the writer's box has no more). */
export type SearchLike = Pick<SearchRec, "crit"> & Partial<Omit<SearchRec, "crit">>;

/** One search of a need as the Searches page holds it (screen-searches.js model). */
export interface SearchRec {
  /** "a", "b", "e" for the three samples, "x<n>" for the others */
  k: string;
  cls?: string;
  /** its place in the list of searches of the needs object */
  at: number;
  name: string;
  src: string;
  ic: string;
  found: number;
  fresh: number;
  state: string;
  last: string;
  sched0?: string;
  sched?: string;
  f: Sched;
  said?: boolean;
  crit: SearchCrit[];
  people: Person[];
  mine?: boolean;
  isNew: (p: Person) => boolean;
  foundAt: (p?: Person) => string;
  runs: (string | number)[][];
  pool: number;
  draft?: boolean;
  near?: number;
  loosen?: [string, string, string, string, string, number][];
  hidden?: number;
  hasF?: boolean;
  sentence?: string;
  named?: boolean;
  created?: number;
  paused?: boolean;
  archived?: boolean;
  kg?: string[][] | null;
  kgl?: (string | null)[];
  kgf?: boolean[];
  kgo?: KeywordOffer[];
  aiRead?: AiRead | null;
  when?: { [fieldId: string]: string } | null;
  count?: { sig: string; total: number; line: string };
  countAsked?: string;
  run?: SearchRun;
  runId?: string;
  runPrev?: string[];
  runLine?: string;
  runP?: RunProgress;
  runAt?: string;
  runKey?: string;
  runLost?: boolean;
  readAt?: number;
  noPlace?: boolean;
  max?: number | null;
  kwCut?: { groups: number; words: number; long: number } | null;
  empGone?: string;
  employer?: Employer | null;
  pdlMiss?: SearchMiss | null;
  listCut?: boolean;
  pdlRawKey?: string | null;
  notSearched?: string[];
  loose?: string[];
  pdlRaw?: { [personId: string]: PersonPrivate } | null;
  pdlPeople?: Person[];
  wd?: Widen | null;
  wdOK?: boolean;
  vend?: string | null;
  pdl?: { n: number; total: number };
  takeRun?: ServicePerson[];
  ownFound?: boolean;
  fields?: { [fieldId: string]: SearchFieldState };
  fullState?: string | null;
  failPv?: number;
  /** a list of the people the search is still being asked for, with the counts of what loosening a criterion would add */
  lz?: { list: LzChange[]; tick: Set<number>; tot: number | null; busy: boolean } | null;
  o01skGo?: boolean;
  o01skStop?: boolean;
  o01skTok?: RunToken | null;
  o01skCancel?: () => void;
  runLoad?: boolean;
  needPlace?: string;
  /** a CRM search: the lines it listed, the words, the kind, the days of availability, the total and the page */
  blines?: CrmLine[];
  bq?: string | null;
  bkind?: string;
  bdays?: number | null;
  btotal?: number;
  bpage?: number;
  /** Best matches of a CRM search (screen-search-own.js) */
  omode?: string;
  ocv?: boolean;
  omatch?: { [personId: string]: { r: number | null; k: string[]; cv: boolean } } | null;
  oidx?: { people: number; withCv: number | null } | null;
  olines?: CrmLine[] | null;
}

/* ---------- the value lists of the manual search (ui/lists.js) ---------- */
/** Where a list was read from. */
export interface ListSource {
  page: string;
  saved: string;
  quote: string;
  read_on?: string;
}

export interface ListValue {
  v: string;
  g?: string;
  path?: string;
  k?: string;
  d?: string;
}

export interface ListDef {
  label: string;
  source: ListSource | null;
  values: ListValue[];
  read_on?: string;
  note?: string;
  gap?: string;
  examples?: string[];
  examples_source?: ListSource;
  also?: ListSource;
  live?: boolean;
}

declare global {
  interface HTMLElement {
    __soMo?: boolean;
    __so?: boolean;
    __o01sr?: boolean;
  }
  interface Event {
    __o6?: boolean;
    __nx?: boolean;
  }
  interface Window {
    NeedClarification: {
      card(K: App, s: NewNeedState): string;
      mount(
        root: HTMLElement,
        s: NewNeedState,
        K: App,
        normalize: () => void,
        redraw: (K: App) => void,
        persist: () => void
      ): void;
      rows(s: NewNeedState): (NewNeedCriterion | NewNeedSuggestion)[];
      decide(
        s: NewNeedState,
        row: NewNeedCriterion | NewNeedSuggestion | undefined,
        choice: string,
        normalize: () => void
      ): void;
      /** the questions the reader asked, kept with the answers already typed */
      questions(previous: NewNeedFollowUp[], incoming: unknown): NewNeedFollowUp[];
    };
    /** the icon library of the page (a script tag); it draws the icons named in data-lucide */
    lucide?: { createIcons(options?: object): void };
  }
}

/** A piece of the sentence in the search box: a field the service or the box found, at a..b of the text. */
export interface BoxPiece {
  key: string;
  a: number;
  b: number;
  src?: string;
  unsure?: string;
}

/** The compact menu of the search box: the piece (a) or the field (k) it is open on. */
export interface BoxMenu {
  view: string;
  q: string;
  from: string;
  a?: number;
  k?: string;
  focus?: boolean;
}

/** The page state of the search box (never saved). */
export interface BoxState {
  menu: BoxMenu | null;
  /** the piece the keyboard is on */
  kf: number;
  ring: string[] | null;
  ringK?: string | null;
  done: { t: string; soft?: number; find?: number } | null;
  undo: { q: string; ov: string; force: string; ex?: string[] } | null;
  mi: number;
  items: { act: string; k?: string; v?: string }[];
  box: Element | null;
  av?: boolean;
  selFn?: ((e: Event) => void) | null;
  pump?: (now?: boolean) => void;
  paint?: () => void;
}

/** What the sentence service answered for the box: its fields, and what its next question hands back. */
export interface BoxAnswer {
  text?: string;
  fields?: { field: string; type?: string; text: string; unsure?: string }[];
  identified?: object[];
  session?: string;
}

/** The settings of the Find similar window for one need. */
export interface SimilarSettings {
  seeds: { t: string; id?: string; name?: string; url?: string }[] | null;
  ed: { [key: string]: string[] };
  off: { [key: string]: boolean | number };
  depth: number;
  max: number;
  dflt?: boolean;
  used?: object | null;
}

/** ui.search: what New search keeps over a reload. */
export interface SearchUi {
  pick: string[] | null;
  /** by the words of a piece: its field, mark removed, kept */
  ov?: { [words: string]: { k?: string; rm?: number | boolean; keep?: number | boolean; excl?: number | boolean } };
  /** the values a person picked: field and words */
  force?: { k: string; t: string }[];
  avail?: { now: boolean; soon: boolean; days: number };
  byNeed?: { [need: string]: string };
  sim?: { [need: string]: SimilarSettings };
  q?: string;
  bool?: string;
  src?: string[];
  presets?: object[];
}
