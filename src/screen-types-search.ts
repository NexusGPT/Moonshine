/* The shapes of a search and of its value lists. Types only; screen-types.ts hands them on. */
import type { App, Person, PersonPrivate, ServicePerson } from "./screen-types.ts";
import type { NewNeedCriterion, NewNeedFollowUp, NewNeedState, NewNeedSuggestion } from "./screen-types-answers.ts";

/* ---------- the searches of a need (ui/screen-searches.ts) ---------- */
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
  /** the week days an hourly or daily schedule keeps to, 0 = Monday; every day when absent */
  only?: number[];
  /** the first run, "2026-12-24T07:00" in the server's time; the repeats come after it */
  first?: string;
  /** "close": no run after the closing date of its need */
  until?: "close";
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
  unsure?: { field: string; side?: string; value: string; words?: string }[];
  /** what is in no field of the search: set aside, or a soft trait */
  aside?: { kind: string; label?: string; words?: string }[];
  added?: { [fieldId: string]: string[] };
  /** how long the read took */
  ms?: number | null;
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
  /** the vendor that gave the answer */
  v?: string;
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
  acts?: { kind: string; value: string; label?: string }[];
  runs: { kind: string; value: string; label: string; found: number; fresh: number; at: string }[];
  by: { [personId: string]: string[] };
}

/** What a search keeps of one field of the people search (S.fields). */
export interface SearchFieldState {
  inc: string[];
  exc: string[];
  range?: (number | null)[] | null;
  /** the key words: their groups, labels and the groups left off */
  groups?: string[][];
  labels?: (string | null)[];
  more?: KeywordOffer[] | null;
}

/** The employer concept the AI added to the job titles of a search. */
export interface Employer {
  titles: { concept: string; label: string; why?: string };
}

/** The people search's own reading of one person against the criteria (the answer's fit). */
export interface SearchFit {
  score?: number;
  reason?: string;
  checks?: { verdict: string; label: string; field?: string; evidence?: string }[];
  [key: string]: unknown;
}

/** A line of the CRM copy: what X.crm.toPerson reads (server/app/crm-copy/read/person-line.ts); a list line also carries the stamp of the kept photo (read/people.ts). */
export type CrmLine = ReturnType<typeof import("../server/app/crm-copy/read/person-line.ts").personLine> & {
  photo?: string | null;
};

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

/** One search of a need as the Searches page holds it (screen-searches.ts model). */
export interface SearchRec {
  /** "a", "b", "e" for the three samples, "x<n>" for the others */
  k: string;
  cls?: string;
  /** its place in the list of searches of the needs object */
  at?: number;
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
  /** the loosening changes the person ticked and ran, the last 20 */
  loosened?: { id: string; from: string; to: string; n?: number | null; at: string }[];
  /** the ids the shared document held for the search before the list moved to its own document */
  ids?: string[];
  newIds?: string[];
  pdlRaw?: { [personId: string]: PersonPrivate } | null;
  pdlPeople?: Partial<Person>[];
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
  /** Best matches of a CRM search (screen-search-own.ts) */
  omode?: string;
  ocv?: boolean;
  omatch?: { [personId: string]: { r: number | null; k: string[]; cv: boolean } } | null;
  oidx?: { people: number; withCv: number | null } | null;
  olines?: CrmLine[] | null;
}

/* ---------- the value lists of the manual search (ui/lists.ts) ---------- */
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
    /** the HTML last drawn in the layer under the search box (screen.ts) */
    _h?: string | null;
  }
  interface Window {
    /** set by a check to ask the people count where the page would not */
    __appPdlCountAsk?: boolean;
    /** set only by a test before the page loads: lifts the rule that asks no company icon */
    APP_ICON_TEST?: boolean;
    /** the test hook of ui/main.ts: every shared value and module export by name; the ones a test reads */
    moonshine: {
      AppStore: typeof import("../public/app/ui/store.ts").AppStore;
      APPWORDS: typeof import("../public/app/ui/words.ts").APPWORDS;
      O01X: typeof import("../public/app/ui/data.ts").O01X;
    };
  }
  interface Node {
    /** the HTML a node was drawn from (screen.ts morph) */
    _src?: string | null;
    __nsx?: boolean;
  }
  interface Event {
    __o6?: boolean;
    __nx?: boolean;
  }
  interface Window {
    __appPdlAsk?: boolean;
    __appPdlStatusAsk?: boolean;
    __appPdlFake?: boolean;
    __appPdlCountAsk?: boolean;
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
    lucide?: {
      createIcons(options?: object): void;
      /** each icon by its name in capitals (FileCheck2): the svg tag, its attributes and the shapes inside */
      icons?: { [name: string]: [string, object, [tag: string, attributes: object][]] };
    };
    /** the value lists of the manual search, by field id (lists.ts) */
    O01LISTS?: { [fieldId: string]: ListDef };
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
  /** the field the menu was opened on, kept while a field is chosen for a piece */
  kk?: string;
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
  selFn?: (() => void) | null;
  pump?: (now?: boolean) => void;
  paint?: () => void;
}

/** What the sentence service answered for the box: its fields, and what its next question hands back. */
export interface BoxAnswer {
  available?: boolean;
  text?: string;
  fields?: { field: string; type?: string; text: string; unsure?: boolean | string }[];
  identified?: object[];
  session?: string;
}

/** A profile Find similar starts from: a person ("p"), a pasted address ("li") or a resume ("cv", with the fields read from it). */
export interface SimSeed {
  t: string;
  id?: string;
  name?: string;
  url?: string;
  size?: number;
  st?: string;
  f?: { field: string; type?: string; text: string }[] | null;
}

/** The settings of the Find similar window for one need. */
export interface SimilarSettings {
  seeds: SimSeed[] | null;
  /** the values a person added to a part and took from it, by part */
  ed: { [key: string]: { add?: string[]; rm?: string[] } };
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
  presets?: {
    at: string;
    need: number;
    groups: { id: string; inc: string[]; exc: string[]; range: number[] | null; expr: string | null }[];
  }[];
}

/** A run of a search as the server and the page keep it. */
export interface SearchRun {
  id?: string;
  status?: string;
  taken?: number | string | null;
  total?: number | null;
  found?: number | null;
  max?: number | null;
  running?: boolean;
  line?: string;
  src?: string;
  filtered?: number;
  ns?: NotSearched[];
  lb?: LeftOut[];
  prev?: string[];
  by?: string;
  kind?: string;
  at?: string;
  people?: ServicePerson[];
  error?: string;
  done?: boolean;
}
