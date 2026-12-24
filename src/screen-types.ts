/* The shapes the screens share. Types only: no code, and the browser never loads this file. A screen's file names the ones it
   uses in a JSDoc import. A field that only some records hold is optional here. */
import type { ComponentType } from "react";
import type {
  AiRead,
  CrmLine,
  Employer,
  KeywordOffer,
  ListSource,
  ListValue,
  Sched,
  SearchCrit,
  SearchFieldState,
  SearchFit,
  SearchMiss,
  SearchRun,
  SimSeed,
  Widen
} from "./screen-types-search.ts";
import type {
  BoRef,
  CalibReview,
  CopySample,
  CritAdd,
  CritSpec,
  CrmApi,
  NewNeedFollowUp,
  NewNeedPair,
  NewNeedSearch,
  PersonContact,
  PersonMark,
  PersonNeedRecord,
  ReadNeedAnswer,
  ReadNeedBody,
  ReadSearchAnswer,
  RequestSnapshot,
  ScorePersonAnswer,
  ScorePersonBody,
  ScoreRead,
  WriteMessageAnswer,
  WriteMessageBody,
  WriteSearchAnswer
} from "./screen-types-answers.ts";

export type * from "./screen-types-answers.ts";
export type * from "./screen-types-search.ts";

/* ---------- a person ---------- */
export interface Position {
  title: string | null;
  company: string;
  industry?: string;
  from?: number | string | null;
  to?: number | string | null;
  location?: string;
  description?: string;
  /** the host name of the company, for its icon */
  website?: string;
}

export interface Education {
  degree?: string;
  field?: string;
  school: string;
  from?: number | null;
  to?: number | null;
}

export type EvaluationStatus = "met" | "probable" | "not_stated" | "not_met";

export interface Evaluation {
  criterion: string;
  status: EvaluationStatus;
  evidence?: string;
}

/** Parts of a person only some records hold (the CRM copy, the "Add to CRM" panel). */
export interface Person {
  id: string;
  name: string;
  short: string;
  initials: string;
  headline: string;
  location: string;
  current: string;
  summary: string;
  picture?: string | null;
  img?: string | null;
  linkedin: string;
  positions: Position[];
  education: Education[];
  languages: { name: string; level?: string }[];
  certifications?: { name: string; by?: string }[];
  skills: string[];
  source?: string;
  years_total: number | null;
  evaluation: Evaluation[];
  to_check: string[];
  score: number | null;
  reason: string;
  /** its place in the list; a person of the CRM or of a search has none */
  rank?: number | null;
  stage?: string | null;
  kept?: boolean;
  skipped?: boolean;
  open_to_work?: boolean | null;
  /** false when a must-have is not met (data.ts model.decide) */
  gate?: boolean;
  bo?: {
    id?: string | number | null;
    kind?: string | null;
    state?: { label?: string | null } | null;
    since?: string | null;
    owner?: { name?: string | null } | null;
    availability?: string | null;
    overdue?: boolean;
    doNotContact?: boolean;
  };
  verdicts?: {
    [need: string]: {
      sig: string;
      at: string;
      of: { [criterionId: string]: { status: EvaluationStatus; ev?: string } };
    };
  };
  /** 1 for a person kept from a search (data.ts) */
  xf?: number;
  /** the criteria signature a list line was saved under */
  sig?: string;
  pdl?: boolean;
  src?: string;
  /** a found person whose full record is not read yet */
  lite?: boolean;
  vendor?: string;
  /** the run that found the person */
  runId?: string;
  /** the key of the document that holds the person's raw record */
  rawKey?: string | null;
  /** the AI has read the person against the criteria of the need */
  computed?: boolean;
  search?: string | null;
  foundAt?: string | null;
  /** the id of the person's record in the roster */
  roster?: string;
  contact?: PersonContact;
  firstName?: string | null;
  lastName?: string | null;
  interests?: string[];
  jobLastVerified?: string | null;
  place?: {
    name: string | null;
    locality: string | null;
    region: string | null;
    country: string | null;
    continent: string | null;
    geo: string | null;
    names: string[];
  };
  company?: { website: string | null; linkedin: string | null; founded: number | null; address: string | null };
  email?: string;
  phone?: string;
  phones?: string[];
  /** a list line of a found person: 1 when the full record has a mail, a phone */
  cm?: number;
  ct?: number;
  /** the people search's own reading of the fit with the criteria */
  fit?: SearchFit;
  /** left on a person by an older save; the page takes them off before it decides again */
  scored?: unknown;
  reasons?: unknown;
  /** the industry and seniority, for the widen actions and Find similar only */
  wdp?: { industry: string | null; seniority: string | null };
  /** what the full record misses, from the server */
  nomatch?: string[];
  /** the CRM record has been read in full */
  bfull?: boolean;
  /** why the CRM could not give this person in full */
  berr?: string;
  /** where the person stands in each need, by the need's key */
  o01st?: { [needKey: string]: number };
  o01skip?: { [needKey: string]: PersonMark };
  o01seq?: { [needKey: string]: PersonMark };
  o01bd?: { [needKey: string]: PersonMark };
  /** the day the person was added to the CRM */
  added?: string;
  first?: string;
  last?: string;
  title?: string;
  years?: number;
  dnc?: boolean;
  crmId?: string | number;
  crmState?: string;
  availability?: string;
  mobility?: string;
  training?: (string | { name?: string; degree?: string; title?: string })[];
  expertise?: (string | { name?: string })[];
  industries?: (string | { name?: string })[];
  activity?: (string | { name?: string })[];
  tools?: (string | { name?: string })[];
  diplomas?: (string | { name?: string; degree?: string; title?: string })[];
  linkedinFrom?: string | null;
  photo?: string | null;
  about?: string;
  /** what the recruiter changed about this person, by the place of the need (screen-profile.ts) */
  pf?: { [place: string]: PersonNeedRecord };
}

/* ---------- a need and its criteria ---------- */
export interface Member {
  n: string;
  i: string;
  me?: boolean;
  ind?: string[];
  rev?: number;
  rep?: number;
  int?: number;
  /** a name read from the CRM, not one of the team */
  real?: boolean;
  email?: string;
}

export interface Counts {
  found: number;
  new: number;
  kept: number;
  contacted: number;
  replied: number;
  interview: number;
  submitted?: number;
}

/** Parts of a need that only the New need flow writes or reads. */
export interface Need {
  need: string;
  client: string;
  state: string;
  own: Member[];
  closes: string;
  team: string;
  mine: boolean;
  clientTeam: string;
  /** the need's place in the list */
  i: number;
  /** the counts of the need; a need made in the app holds none until it has people */
  found?: number;
  new?: number;
  kept?: number;
  contacted?: number;
  replied?: number;
  interview?: number;
  submitted?: number;
  g?: number;
  domain?: string;
  week?: number;
  tone?: string;
  col?: string;
  last_run?: string;
  owners?: number[];
  boId?: string | number | null;
  clientId?: string | number | null;
  title?: string;
  /** the ids of its people */
  people?: (string | number)[];
  added?: (string | number | Partial<NeedAdded>)[];
  critOK?: Confirmation | null;
  gone?: (string | number)[];
  cr?: NeedCrit;
  closed?: { outcome?: string; label?: string; note?: string; day?: string; at?: string; by?: string; was?: string };
  id?: string | number | null;
  place?: string | null;
  bo?: BoRef | null;
  crmId?: string | number | null;
  calib?: { picks?: NewNeedPair[]; w0?: { [criterionName: string]: number }; at?: string };
  reviews?: CalibReview[];
  reviewApplied?: number;
  /** the id the store gave the need (store.NID names the field) */
  uid?: string;
  /** "sample" on a need the seed script made */
  seed?: string;
  /** the need's own copy of the manual search fields, by the field's id */
  sg?: { [fieldId: string]: Partial<SearchField> };
  bq?: RequestSnapshot;
  filledAt?: string;
  briefAnswers?: NewNeedFollowUp[];
  callQuestions?: string[];
  reference?: string;
  start?: string;
  startText?: string;
  /** a typed value of the CRM request's card, by field */
  edits?: { [field: string]: string };
  jobText?: string;
  /** the contact typed in the New client window (a text) */
  contact?: string;
  started?: boolean;
  critMade?: boolean;
  /** set, not saved, on the stored need that a merge matched to one of this page's (screen-need.ts) */
  __claimed?: boolean;
}

export interface Criterion {
  id: string;
  name: string;
  def: string;
  type: string;
  ic: string;
  must?: boolean;
  inferred?: boolean;
  isNew?: boolean;
  keys?: string[];
  importance?: "important" | "nice";
  /** a criterion the AI drafted from the job text: what it asks, the quote, and whether the text states it */
  drafted?: boolean;
  what?: string;
  quote?: string;
  origin?: "stated" | "assumed";
  source?: string;
  /** where a criterion typed by hand was written from */
  src?: string;
  /** set once a person changed the name or words of a criterion of the need */
  edited?: boolean;
}

export interface ScoreSettings {
  neutral: number;
  /** the weight of each scored criterion, by its id */
  w: { [criterionId: string]: number };
  from: string;
  ids?: string[];
  /** the ids of the scored criteria, in order */
  so?: string[];
}

/** The criteria of the open need and how they score a person (data.ts). */
export interface ScoreModel {
  S: ScoreSettings;
  crit: Criterion[];
  scored: Criterion[];
  musts: Criterion[];
  read(p: Person, c: Criterion): ScoreRead;
  score(p: Person): number | null;
  apply(): void;
  mustRank(p: Person): number;
  decide(p: Person): Person;
  pts(p: Person, c: Criterion, w?: { [criterionId: string]: number }, neutral?: number): number;
  counts(p: Person, c: Criterion, neutral?: number): number;
}

/* ---------- the kit's data document ---------- */
export interface HomeFigures {
  member: string;
  campaigns: (Counts & { need: string; client: string; last_run: string; state: string })[];
  accounts: { name: string; state: string; detail: string }[];
  week: { interviews_done: number; interviews_target: number };
  credits: { left: number; of: number; used: number };
  replies_waiting: number;
  inbox_waiting: number;
  followups_due: number;
  new_people: number;
}

export interface AppData {
  note?: string;
  need?: {
    title: string;
    client: string;
    unit: string;
    deadline: string;
    limit: string;
    received: string;
    text: string;
  } | null;
  criteria: { id: string; kind: "must" | "nice"; factor: string; label: string; short: string }[];
  people: Person[];
  factors?: { name: string; level: string }[];
  home?: HomeFigures;
}

/* ---------- the kit handed to each screen (_kit/app.ts) ---------- */
export type Pill = [label: string, tone: string, icon?: string];

export interface AppState {
  view: string;
  scope: string;
  cmd: boolean;
  help: boolean;
  /** the screen's own state, one of its `states` */
  state: string;
  arg: URLSearchParams;
  peek: number | null;
  cur: number;
  checked: Set<number>;
  tab: string;
  q: string;
  filters: { f: string; op: string; v: string | number }[];
  sort: { f: string; d: number };
  group: string | null;
  hidden: Set<string>;
  tview: string;
  rows: Person[];
  extraViews: { id: string; name: string; fs: { f: string; op: string; v: string | number }[] }[];
}

export interface App {
  D: AppData;
  P: Person[];
  H: HomeFigures;
  A: import("../public/app/_kit/alts.ts").Alt;
  T: import("../public/app/_kit/alts.ts").Team;
  S: AppState;
  ROOT: string;
  FULL: boolean;
  $(selector: string, root?: ParentNode): HTMLElement | null;
  $$(selector: string, root?: ParentNode): HTMLElement[];
  /** the text safe to write into HTML */
  esc(text: unknown): string;
  ic(name: string, className?: string): string;
  kbd(keys: string): string;
  av(p: Pick<Person, "initials"> & Partial<Person>, size?: number): string;
  faces(ps: Person[], size?: number, max?: number): string;
  pill(text: string, tone: string, icon?: string): string;
  ring(p: Pick<Person, "score">, size?: number): string;
  marks(p: Person): string;
  city(p: Partial<Pick<Person, "location">>): string;
  img(p: Partial<Person>): string;
  first(p: Pick<Person, "short">): string;
  /** its place in the people list, -1 for a person that is not in it (a panel's own person) */
  idx(p: Person | { bo?: { id: string | null } }): number;
  names(ps: Person[]): string;
  stage(p: Person): string;
  STG: { [stage: string]: string[] };
  STAGES: string[];
  ST: { [status in EvaluationStatus]: string[] };
  ev(p: Person, criterionId: string): EvaluationStatus;
  match(p: Person): string[];
  nw(): Person[];
  NEEDS(): KitNeed[];
  sbar5(c: Counts): string;
  stepsN(n: number, of?: number): string;
  bav(b: Member, size?: number): string;
  bfaces(bs: Member[], size?: number): string;
  flow(c: Counts): [label: string, n: number][];
  toast(text: string, undo?: unknown): void;
  pop(anchor: Element, html: string): void;
  popUp(anchor: Element, html: string, key?: string): void;
  popUpAt(anchor: Element): void;
  closePop(): void;
  go(view: string, tab?: string | null, arg?: string, back?: boolean): void;
  soon(): void;
  icons(): void;
  toggleCmd(on?: boolean): void;
  openPeek(i: number): void;
  recordHTML(p: Person, mode?: string): string;
  peopleHTML(): string;
  homeHTML(): string;
  dashHTML(): string;
  /** a value of the address */
  arg(name: string): string | null;
  state(): string;
  setState(state: string): void;
  redraw(): void;
  /** set while a need's Searches tab hosts the New search screen (screen-need-search.ts): closes it */
  nsxClose?(): void;
}

/** One screen of the registry shared.SCREENS. */
/** a screen written as a React component; it is drawn again on each K.redraw() */
export type ScreenView = ComponentType<{ K: App; state: string }>;

export interface Screen {
  title: string;
  icon?: string;
  nav?: string;
  states: string[][];
  /** the screen as text; a screen has this or `view` */
  html?(K: App, state: string): string;
  /** the screen as a React component, read when the person opens it */
  view?(): Promise<{ default: ScreenView }>;
  mount?(root: HTMLElement, K: App, state?: string): void;
  crumbs?(K: App, state: string): string;
  acts?(K: App, state: string): string;
  /** a key was pressed: true when the screen took it */
  key?(key: string, event: KeyboardEvent, K: App): unknown;
  /** Escape was pressed: true when the screen took it */
  esc?(K: App): unknown;
}

export interface Search {
  name: string;
  src: string;
  ic: string;
  sched: string;
  found: number;
  fresh: number;
  state: string;
  id?: string;
  /** null on the draft of a Find similar window */
  at?: string | null;
  /** the member's confirmation of the search */
  ok?: Confirmation | null;
  need?: number | null;
  way?: string;
  draft?: boolean;
  isNew?: boolean;
  sentence?: string;
  people?: Person[];
  bkind?: string;
  bdays?: number;
  /* what the Searches page keeps with a search (searches/model.ts reads it back into a SearchRec) */
  text?: string;
  f?: Sched;
  /** the criteria "Run now" sends for this search (searches/body.ts pdlBody): a scheduled run asks the same */
  ask?: { [part: string]: unknown };
  crit?: SearchCrit[];
  fields?: { [fieldId: string]: SearchFieldState };
  fieldsFound?: string[];
  runs?: (string | number)[][];
  last?: string;
  paused?: boolean;
  archived?: boolean;
  named?: boolean;
  run?: SearchRun | null;
  runKey?: string;
  runIn?: boolean;
  ids?: string[];
  newIds?: string[];
  kg?: string[][];
  kgl?: (string | null)[];
  kgf?: boolean[];
  kgo?: KeywordOffer[];
  employer?: Employer;
  empGone?: string;
  kwCut?: { groups: number; words: number; long: number };
  aiRead?: AiRead;
  when?: { [fieldId: string]: string };
  count?: { sig: string; total: number; line: string };
  wd?: Widen;
  wdOK?: boolean;
  vend?: string;
  pdl?: { n: number; total: number };
  pdlMiss?: SearchMiss;
  pdlPeople?: Partial<Person>[];
  pdlRaw?: { [personId: string]: PersonPrivate } | null;
  pdlRawKey?: string;
  notSearched?: string[];
  loose?: string[];
  max?: number;
  noPlace?: boolean;
  readAt?: number;
  sim?: {
    seeds: { t: string; url?: string; id?: string | number; name?: string }[];
    parts?: { [part: string]: { off?: boolean; inc?: string[] } };
    depth?: number;
    max?: number;
  };
  bq?: string;
  btotal?: number;
  bpage?: number;
  blines?: CrmLine[];
  omode?: string;
  ocv?: boolean;
  omatch?: { [personId: string]: { r: number | null; k: string[]; cv: boolean } };
  oidx?: { people: number; withCv: number | null };
  progress?: { taken?: number | string | null; total?: number | null; done?: boolean } | null;
  runId?: string;
  stop?: boolean;
  search?: NewNeedSearch | null;
  bool?: string;
  runCrit?: unknown;
  /** a draft of Find similar kept with the need (screen.ts spDraft): its seeds, depth, the parts left out */
  seeds?: SimSeed[];
  depth?: number;
  off?: string[];
  edited?: string;
}

/** One field of the manual search. */
export interface SearchField {
  id: string;
  sec: string;
  l: string;
  ic: string;
  inc: string[];
  exc: string[];
  sug?: string[];
  opt?: string[];
  note?: string;
  pin?: string[];
  ask?: boolean;
  kind?: string;
  min?: number;
  max?: number;
  unit?: string;
  more?: string;
  range?: number[] | null;
  hist?: number[];
  presets?: number[][];
  expr?: string;
  opts?: (string | number)[][];
  one?: boolean;
  /** the values of its list (ui/lists.ts), the page it was read from, why it has none, its note, and whether the people search takes any value live */
  list?: ListValue[];
  src?: ListSource | null;
  gap?: string;
  lnote?: string;
  live?: boolean;
  /** how many values it held when first drawn, for the estimate of the count */
  base?: number;
  bexc?: number;
  /** the place of the chosen word of `opt` */
  oi?: number;
  /** the level chosen on the languages field */
  prof?: number;
  /** the language levels, and the words the keywords field ignores (from lists.ts) */
  levels?: string[];
  stop?: string[];
}

/** Who confirmed criteria, and when. */
export interface Confirmation {
  at: string;
  by: string;
  /** true on the one the sample data holds */
  sample?: boolean;
}

export interface Needs {
  needs: Need[];
  open: Need;
  ui: { open: number; openKey?: string; sbOpen?: string[] | null; sbScroll?: number; sbCollapsed?: boolean };
  funnel: [label: string, n: number, icon: string][];
  weeks: { labels: string[]; linkedin: number[]; app: number[]; recent: number };
  tasks: { t: string; s: string; due: string; tone: string; ic: string; go: string; done?: boolean }[];
  searches: Search[];
  crm: { t: string; c: string; d: string; on?: boolean; id?: string | number | null }[] & CrmApi;
  groups: SearchField[];
  groupsGen: SearchField[];
  groupsOf(n: Need): SearchField[];
  sgFor: Need | null;
  model: ScoreModel;
  spec: CritSpec;
  real: boolean;
  noAi: boolean;
  uidNew: Set<string>;
  NEED_OUTS: string[][];
  sum(field: keyof Counts): number;
  save(key: string): void;
  judge(people: Person[], n?: Need): Promise<unknown>;
  critOf(n: Need): Criterion[];
  critNewId(): string;
  critPool(c: Criterion): Criterion | undefined;
  critAdded(): Criterion[];
  critSample(): boolean;
  critReload(): void;
  critTaken(id: string): boolean;
  /** `importance` and `origin` are any word of the clarify card: only "important", "nice" and "assumed" are kept (else "stated") */
  addCrit(list: CritAdd[]): Criterion[];
  critOK(n?: Need): Confirmation | null;
  confirmCrit(n?: Need): void;
  searchOK(s: Search): Confirmation | null;
  confirmSearch(s: Search, n?: Need): void;
  okDate(ok: Confirmation | null): string;
  noScore(size?: number): string;
  scoreOf(p: Person, n?: Need): number | null;
  ringOf(p: Person, size?: number, n?: Need): string;
  critLine(n?: Need): string;
  openPlace(): number;
  /** the entries the person sees: hidden sample ones left out */
  count(list: unknown[] | null | undefined): number;
  isHidden(list: unknown[], i: number): boolean;
  needOpen(n: Partial<Need> | null | undefined): boolean;
  needClosed(
    n: Need | null | undefined
  ): { outcome: string; label: string; short: string; tone: string; day: string; text: string } | null;
  openNeeds(): { n: Need; i: number }[];
  canContact(p: Person | null | undefined): boolean;
  clients?: string[];
  __bsb4?: boolean;
  foundOf(id: string | number | null | undefined): FoundRecord | null;
  foundContact(
    id: string | number,
    contact: PersonContact | { [field: string]: string | number | boolean | null | (string | number)[] }
  ): Promise<boolean>;
  foundDocs(): { key: string; n: number; chars: number }[];
  foundLimits: { FOUND_DOC_CHARS: number; FOUND_PER_DOC: number };
  keepFound(
    p: Pick<Person, "id"> & Partial<Person>,
    marks?: { search?: string; gender?: string | null; birthYear?: number | null }
  ): Promise<Person | null>;
  hideSequences<T extends object>(list: T[]): T[];
  /** read from the CRM the first time a screen asks for it */
  readonly team: TeamDoc;
  teamMe(): TeamPerson | null;
  teamRetry(): void;
  /** set once the open need was put back from the address or the browser */
  __openBack?: boolean;
}

/* ---------- the store (ui/store.ts) ---------- */
export interface Store {
  /** draws the line that says what could not be read or saved */
  showLine(): void;
  /** the live document of a key; the seed is used when the database holds none, or another version */
  get<T>(key: string, seed: () => T, version?: number | string): T;
  get<T>(key: string, seed: T, version?: number | string): T;
  get<T>(key: string): T | undefined;
  set<T>(key: string, value: T, version?: number | string): T;
  save(key: string): void;
  load(key: string, version?: number | string): Promise<unknown>;
  flush(): Promise<void>;
  /** the JSON answer of POST /api/v3/ai/<name> */
  ai(name: "read-need", body: ReadNeedBody): Promise<ReadNeedAnswer | null>;
  ai(name: "read-search", body: { sentence: string }): Promise<ReadSearchAnswer | null>;
  ai(name: "write-search", body: { sentence: string }): Promise<WriteSearchAnswer | null>;
  ai(name: "score-person", body: ScorePersonBody): Promise<ScorePersonAnswer | null>;
  ai(name: "write-message", body: WriteMessageBody): Promise<WriteMessageAnswer | null>;
  ai(name: string, body: object): Promise<unknown>;
  me(): { userId: string; email: string; memberId?: string | null; name?: string; team?: string; role?: string } | null;
  online(): boolean;
  /** While the list of needs an earlier page left is merged: whether this item of a document came from the database. */
  storedItem(key: string, item: object): boolean;
  error(): string | null;
  readonly off: boolean;
  readonly scope: string;
  readonly NID: "uid";
  startStatus(): number;
  uid(): string;
  fresh(): Set<string>;
  older(): boolean;
  has(key: string): boolean;
  keys(): string[];
  fromStore(key: string): boolean;
  unreadable(): string[];
  onLeave(fn: () => void): () => void;
  clearOutbox(): void;
  /** a list a screen walks, sound: [] for a value that is not a list, the items `ok` accepts */
  listOf<T>(value: unknown, key: string, ok: (item: unknown) => item is T): T[];
  listOf(value: unknown, key?: string, ok?: (item: unknown) => boolean): unknown[];
  keepById<T>(
    base: T[],
    mine: T[],
    theirs: T[],
    idOf: (x: T) => string | number | null
  ): { merged: T[]; map: Map<number, number | null>; added: Set<number> };
  /** the hook a screen has on a merge of a key: fn(base, mine, theirs) may return a function called once the merge is in place */
  rule<T>(key: string, fn?: (base: T, mine: T, theirs: T) => (() => void) | null | undefined): void;
  /** the three-way merge of the documents: what this page had read, what it holds now, what the database holds */
  merge(base: unknown, mine: unknown, theirs: unknown): unknown;
  /** the generation of this code, sent with every save */
  readonly gen: number;
  /** saves a given body { v, d } of a key in place of the page's document */
  saveBody(key: string, value: unknown): void;
  /** the document of a key as read at load, or null */
  readCopy(key: string): { v: number; d: unknown } | null;
}

/* ---------- what one screen leaves for another (ui/shared.ts) ---------- */
export interface Shared {
  SCREENS?: { [id: string]: Screen };
  DATA?: AppData;
  O01?: ((K: App) => Needs) & { __reopen?: boolean };
  /** the client, the CRM request or the sample the New need page starts from */
  O01NNPICK?: {
    id?: string;
    t?: string;
    c?: string;
    d?: string;
    place?: string;
    client?: string;
    team?: string | null;
    pool?: boolean;
    sample?: number;
    /** the popup "From a job description" of the empty Needs screen: a client, a text and a file's name */
    from?: string;
    jd?: string;
    file?: { name: string; text: boolean } | null;
  } | null;
  /** when the person pressed the button that leads to calibration */
  O01CRGO?: number;
  /** the need the Inbox opens filtered on */
  O01INBOXNEED?: number | null;
  /** the invented copy of the CRM, in sample mode only */
  O01COPYSAMPLE?: CopySample;
}

/** The criteria state a need keeps on its record (data.ts stateOf). */
export interface NeedCrit {
  ids: string[];
  so: string[];
  S: ScoreSettings;
}

/** A need as the kit's NEEDS() lists it (the sample campaigns and the team's other needs). */
export interface KitNeed extends Counts {
  need: string;
  client: string;
  state?: string;
  last_run?: string;
  owners?: number[];
  own: Member[];
  closes: string;
  team: string;
  mine: boolean;
}

/** A person a people search found, as the data layer keeps it (data.ts FOUND). */
export interface FoundRecord {
  person: Partial<Person>;
  search?: string | null;
  at?: string | null;
  by?: string | null;
  gender?: string | null;
  birthYear?: number | null;
}

/** One person of the team read from the CRM (data.ts X.team). */
export interface TeamPerson {
  id: string | number;
  first: string;
  last: string;
  name: string;
  role: string | null;
  roleL: string;
  managerId: string | number | null;
  team: string | number | null;
  me: boolean;
  teamId?: string | number | null;
  teamName?: string | null;
}

export interface TeamGroup {
  id: string | number;
  partnerId: string | number | null;
  name: string;
  members: string[];
}

/** The team as X.team reads it: st "off", "wait", "ok" or a failed read. */
export interface TeamDoc {
  st: string;
  reason: string | null;
  people: TeamPerson[];
  teams: TeamGroup[];
  copyAt: string | null;
  fresh: boolean;
  at?: string;
}

/** A person added to a need, with the step reached: 0 found, 1 kept. */
export interface NeedAdded {
  who: string;
  id?: string | number;
  mode: string;
  status: string;
  s: number;
  search: string | null;
  at: string;
  by: string | null;
  run?: string;
  sx?: number;
  /** the score a sample person was added with */
  sc?: number | null;
}

/** What is kept apart from a found person: the whole record and what the rule engine never reads. */
export interface PersonPrivate {
  raw: { [key: string]: unknown } | null;
  gender: string | null;
  birthYear: number | null;
  birthDate: string | null;
}

/** A person as the people search of the server gives them (POST /api/v3/people-search, the run routes). */
export interface ServicePerson {
  id?: string | number;
  name?: string;
  firstName?: string;
  lastName?: string;
  headline?: string;
  title?: string;
  company?: string;
  companyWebsite?: string;
  companyLinkedin?: string;
  companyFounded?: number;
  companyAddress?: string;
  location?: string;
  linkedin?: string;
  years?: number | string | null;
  experience?: {
    title?: string;
    company?: string;
    from?: number | string | null;
    to?: number | string | null;
    summary?: string;
    location?: string;
  }[];
  education?: Education[];
  skills?: string[];
  languages?: string[];
  summary?: string;
  openToWork?: boolean;
  open_to_work?: boolean;
  picture?: string;
  fit?: SearchFit;
  source?: string;
  lite?: boolean;
  industry?: string;
  seniority?: string;
  mismatch?: { rule?: string; language?: string; words?: string[] }[];
  contactKept?: { askedAt?: string; email?: string; phone?: string };
  emailConfidence?: string | number | null;
  emailCatchAll?: boolean | null;
  phones?: { number?: string; type?: string; lineType?: string; country?: string; shared?: boolean }[];
  contactAsked?: { email?: string; phone?: string } | null;
  contactAskedAt?: string | null;
  workEmail?: string;
  personalEmails?: string[];
  recommendedPersonalEmail?: string;
  emails?: { address?: string; type?: string }[];
  phoneNumbers?: string[];
  mobilePhone?: string;
  profiles?: { network?: string; url?: string }[];
  interests?: string[];
  jobLastVerified?: string;
  place?: {
    name?: string;
    locality?: string;
    region?: string;
    country?: string;
    continent?: string;
    geo?: string;
    names?: string[];
  };
  raw?: { [key: string]: unknown };
  gender?: string;
  birthYear?: number;
  birthDate?: string;
}
