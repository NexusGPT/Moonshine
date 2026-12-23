/* The shapes of the answers a screen reads: the people search, the CRM copy, the New need flow. Types only;
   screen-types.ts hands them on. */
import type { Criterion, EvaluationStatus, Person, ServicePerson } from "./screen-types.ts";
import type { CrmLine, LeftOut } from "./screen-types-search.ts";

/* ---------- what the people search of the server answers (ui/screen-searches.ts) ---------- */
/** One field the search could not use, as the server tells it. */
export interface NotSearchedField {
  id?: string;
  label?: string;
  values?: string[];
  reason?: string;
  approximate?: boolean;
}

/** The progress of a run, as the server tells it. */
export interface RunAnswerProgress {
  taken?: number;
  total?: number | null;
  kept?: number;
  done?: boolean;
  filtered?: number;
  leftOutBy?: LeftOut[];
  filteredBy?: { keywords?: number; languages?: number; words?: number };
  read?: number;
  pages?: number;
  excluded?: number;
  budgetStop?: boolean;
  calls?: number;
  budget?: number;
}

/** The answer of a run route of the people search. */
export interface RunAnswer {
  people?: ServicePerson[];
  busy?: string[];
  status?: string;
  progress?: RunAnswerProgress;
  total?: number | null;
  runId?: string;
  error?: string | { message?: string };
  source?: string;
  notSearched?: NotSearchedField[];
  line?: string;
  at?: string;
  widenSupported?: boolean;
  waiting?: boolean;
  outOfCredits?: boolean;
  keywordsCut?: { groups?: number; words?: number; long?: number };
  retryAt?: string;
  gone?: boolean;
  reason?: string;
  unknown?: boolean;
  available?: boolean;
  filtered?: number;
  leftOutBy?: LeftOut[];
}

/** A CRM request a need or a person comes from. */
export interface BoRef {
  id?: string | number | null;
  since?: string | number | null;
  reference?: string | null;
  start?: string | null;
  startText?: string | null;
  owner?: { name?: string | null } | null;
}

/** What the CRM copy said about the request of a need (kept on the need as `bq`). */
export interface RequestSnapshot {
  contact: { name: string | null; role: string | null; department: string | null } | null;
  place: string | null;
  reference: string | null;
  start: string | null;
  end: string | null;
  due: string | null;
  expertise: string | null;
  team: string | null;
  /** where the Job text comes from: "criteria" or "description", "none" when the CRM holds none, or null */
  job: string | null;
}

export type PersonMark = string | number | boolean | { reason: string; at: number } | null;

/** One person judged alone in the calibration (calib-review.ts). */
export interface CalibReview {
  id: string;
  label: string;
  verdict: string;
  reasons: string[];
  note: string;
}

/** A criterion kept to be reused on another need. */
export interface SavedCriterion {
  id: string;
  name: string;
  def: string;
  mine?: boolean;
  must?: boolean;
}

/** What a criterion keeps of its edits (data.ts spec): `my` is what a person changed. */
export type CritSpecEntry = Partial<Criterion> & { my?: { name: string; must: boolean; def: string; edited: boolean } };

/** The document "spec": the texts of each criterion by its id, and three lists whose names start with an underscore. */
export interface CritSpec {
  /** the criteria a person added */
  _add?: Criterion[];
  /** the ids of the need's criteria a person removed */
  _rm?: string[];
  /** the team's own saved criteria */
  _mine?: SavedCriterion[];
  [criterionId: string]: CritSpecEntry | Criterion[] | string[] | SavedCriterion[] | undefined;
}

/** How one criterion reads for one person (data.ts model.read): v is 0 to 10, sure is 1 once the AI has read the person, else 0. */
export interface ScoreRead {
  v: number;
  sure: number;
  status: EvaluationStatus;
  /** the sentence the reading rests on */
  ev: string;
  computed: boolean;
  /** true when the AI has not read this person yet */
  pending?: boolean;
  r?: { parts: { kind: string; why?: string }[] };
  pts?: number;
  why?: string;
}

/* ---------- the copy of the CRM (copy.ts, copy-sample.ts) ---------- */
/** What a question to the copy may hold; each call reads the fields it needs. */
export interface CopyQuery {
  q?: string;
  slot?: string;
  removed?: string;
  kind?: string;
  view?: string;
  withinDays?: number;
  states?: number[];
  skills?: string[];
  towns?: string[];
  owners?: string[];
  ids?: string[];
  clients?: string[];
  exceptIds?: string[];
  minYears?: number | null;
  maxYears?: number | null;
  sort?: string;
  dir?: string;
  facets?: string[];
  facetQ?: string;
  counts?: boolean;
  offset?: number;
  limit?: number | null;
  withOpenNeeds?: boolean;
  levels?: string[];
  rest?: boolean;
}

/** The fields every answer of the copy carries; each route adds its own. */
export interface CopyAnswer {
  mode?: string;
  available?: boolean;
  reason?: string;
  stale?: boolean;
}

/** The invented copy (copy-sample.ts), as copy.ts calls it. */
export interface CopySample {
  state: string;
  delay: number;
  set(state: string): boolean;
  start(): void;
  status(): CopyAnswer;
  people(q: CopyQuery): CopyAnswer;
  person(id: string): CopyAnswer;
  clients(q: CopyQuery): CopyAnswer;
  client(key: { id?: string; name?: string }): CopyAnswer;
  proposals(id: string, offset: number): CopyAnswer;
  activity(id: string, offset: number): CopyAnswer;
}

/* ---------- the New need flow (screen-newneed.ts, clarify.ts) ---------- */
/** A criterion drafted or added in the flow (the list S.ac, or a call question in S.calls). */
export interface NewNeedCriterion {
  id: string;
  name: string;
  def?: string;
  must?: boolean;
  type?: string;
  ic?: string;
  /** "must", "important", "nice" or "scored", as the clarify card sets it */
  priority?: string;
  callMust?: boolean;
  isNew?: boolean;
  /** drafted by the reader: its own sentence, the text's words and where it comes from */
  drafted?: boolean;
  what?: string;
  quote?: string;
  origin?: string;
  /** the weight a criterion had before it became a must-have */
  w0?: number;
  suggestion?: undefined;
}

/** A line of the clarify card the person has not yet put in a list. */
export interface NewNeedSuggestion {
  name: string;
  suggestion: true;
  id?: undefined;
  must?: undefined;
  priority?: undefined;
  origin?: undefined;
  callMust?: undefined;
}

export interface NewNeedPair {
  a: string;
  b: string;
  k: string;
}

/** The calibration of the flow: the pairs chosen and the weights they start from. */
export interface NewNeedPick {
  list: NewNeedPair[];
  /** the fields below are absent on a pick kept only for its reviews */
  at?: number;
  skip?: number;
  w0?: { [criterionId: string]: number } | null;
  done?: boolean;
  skipped?: boolean;
  wby0?: string | null;
  /** the person's reviews, kept as the calibration panel gives them */
  reviews?: CalibReview[];
  applied?: number;
}

export interface NewNeedFollowUp {
  text: string;
  answer: string;
}

/** An open request of the CRM as the flow lists it (a line of the copy, or a sample request). */
export interface NewNeedRequest {
  t: string;
  c: string;
  d: string;
  on: boolean;
  id: string | null;
  place: string | null;
  team: string;
  noText: boolean;
}

/** One row of the search criteria drafted from the text (the fields of the people search). */
export interface NewNeedSearchGroup {
  id: string;
  l: string;
  ic: string;
  inc: string[];
  exc: string[];
  sug: string[];
  /** how many values it held when the text was read */
  b: number;
  be: number;
}

/** The state of the New need flow, one object for its six steps. */
export interface NewNeedState {
  init: boolean;
  max: number;
  client: string | null;
  team: string | null;
  pool: boolean;
  req: number | null;
  q: string;
  nt: boolean;
  ntv: string;
  teams: { [client: string]: string[] };
  tab: string;
  jd: string;
  /** the file the person chose: false when none */
  file: false | { name: string; text: boolean };
  tpl: string | null;
  title: string;
  titled: boolean;
  sc: NewNeedSearchGroup[] | null;
  scFor: string | null;
  open: string | null;
  ac: NewNeedCriterion[];
  w: { [criterionId: string]: number };
  wby: string | null;
  cal: string;
  src: Set<string>;
  first: string;
  rep: boolean;
  n: number;
  unit: string;
  days: Set<number>;
  time: string;
  until: string;
  top: number;
  keep: boolean;
  quiet: boolean;
  ai: string | null;
  fpres: { [fieldId: string]: boolean } | null;
  created: boolean;
  allf: boolean;
  pick: NewNeedPick | null;
  reqObj: NewNeedRequest | null;
  boId: string | null;
  place: string | null;
  reqNoText: boolean;
  reqErr: string | null;
  reqBusy: boolean;
  closes: string;
  calls: NewNeedCriterion[];
  followUps: NewNeedFollowUp[];
  extra: string;
  aiSample: boolean;
  drafted: boolean;
  undo?: { c: NewNeedCriterion; at: number; w: { [criterionId: string]: number } } | null;
  dtouch?: boolean;
  /** the search written from the text, and the way the person edits it (manual or Boolean) */
  srch: NewNeedSearch | null;
  /** the text the search was last read from */
  srchFor?: string;
  sv: string;
  smore: boolean;
  tw: NewNeedTweak | null;
  boolTxt: string | null;
  pop: string | null;
  hand: boolean;
  sq: string;
  sqFor?: string | null;
  sqSel?: boolean;
  pq?: string;
  sbrief?: NewNeedBrief | null;
  pbrief?: NewNeedBrief | null;
  /** the search as the last reading wrote it, to tell a hand edit */
  rsnap?: string | null;
  snull?: boolean;
  sSample?: boolean;
  sanim: boolean;
  yanim?: boolean;
  ask?: boolean;
  sgo?: boolean;
  /** the request carried over from the client page */
  carry: { t: string; c: string } | null;
  offer?: { title: string } | null;
  dsig?: string | null;
  madeAt?: number | null;
  frun?: { busy: boolean; source: string; found: number; err: string | null } | null;
  reopen?: boolean;
  back?: boolean;
  kept?: boolean;
  reading?: boolean;
  wwH?: number;
  wline?: string;
  winAdded?: string[] | null;
  libNote?: string | null;
  libT?: ReturnType<typeof setTimeout> | null;
  undoT?: ReturnType<typeof setTimeout> | null;
  rqT?: ReturnType<typeof setTimeout> | null;
  cqT?: ReturnType<typeof setTimeout> | null;
  swap?: boolean;
  rowOpen?: string | null;
  picked1?: string | null;
  ntxAnim?: boolean;
  rfold?: boolean;
  autoRead?: string | null;
  saving?: boolean;
}

export interface NewNeedValue {
  value: string;
  from: string;
}

export interface NewNeedLanguage extends NewNeedValue {
  level: string | null;
}

/** One group of words that stand for the same thing, in the three languages of the search. */
export interface NewNeedKeywordGroup {
  concept: string;
  fr: string[];
  nl: string[];
  en: string[];
  from: string;
  offered?: boolean;
}

/** The people search written from the job text (the form of the search card). */
export interface NewNeedSearch {
  location: NewNeedValue[];
  languages: NewNeedLanguage[];
  keywords: NewNeedKeywordGroup[];
  pastCompanies: NewNeedValue[];
  currentCompanies: NewNeedValue[];
  schools: NewNeedValue[];
  fieldsOfStudy: NewNeedValue[];
  years: { min: number; max: number; from: string } | null;
  notes: string[];
}

/** A brief file's name and text. */
export interface NewNeedBrief {
  name: string;
  text: string;
}

/** The window that tweaks the search: busy, then a proposed change or a failure. */
export interface NewNeedTweak {
  q: string;
  busy?: true;
  diff?: string[][];
  next?: NewNeedSearch;
  n?: number | null;
  nwhy?: string;
  err?: string;
}

/** A search as the reader or a file may give it: every part optional, values as text or as objects. */
export interface RawSearch {
  location?: (string | { value?: string; from?: string })[] | null;
  languages?: (string | { value?: string; level?: string | null; from?: string })[] | null;
  keywords?:
    | {
        concept?: string;
        fr?: (string | number)[] | null;
        nl?: (string | number)[] | null;
        en?: (string | number)[] | null;
        from?: string;
        offered?: boolean;
      }[]
    | null;
  pastCompanies?: (string | { value?: string; from?: string })[] | null;
  currentCompanies?: (string | { value?: string; from?: string })[] | null;
  schools?: (string | { value?: string; from?: string })[] | null;
  fieldsOfStudy?: (string | { value?: string; from?: string })[] | null;
  years?: { min?: number | string; max?: number | string; from?: string } | null;
  notes?: (string | number)[] | null;
}

/** What the New need flow sends to POST /api/v3/ai/read-need. */
export interface ReadNeedBody {
  text: string;
  /** a sentence that changes the search given in `search` */
  tweak?: string;
  search?: NewNeedSearch;
}

/** A criterion the reader drafted from the text. */
export interface ReadNeedCriterion {
  name?: string;
  type?: string;
  assess?: string;
  weight?: number | string;
  quote?: string;
  what?: string;
  origin?: string;
}

/** The answer of POST /api/v3/ai/read-need, as the flow reads it. */
export interface ReadNeedAnswer {
  title?: string;
  fields?: { [field: string]: string | number | string[] | null | undefined };
  criteria?: ReadNeedCriterion[];
  questions?: unknown;
  search?: RawSearch | null;
  searchFields?: { key?: { groups?: unknown[] } };
  /** true when the canned runner answered: nothing was read from the text */
  sample?: boolean;
  criteriaSample?: boolean;
  writerSample?: boolean;
  searchSample?: boolean;
}

/* ---------- the reading of a search sentence (screen.ts) ---------- */
/** One value the AI read in a sentence, with the words it comes from. */
export interface AiValue {
  value?: string;
  words?: string;
  sure?: boolean;
  origin?: string;
}

export interface AiCriterion {
  field: string;
  include?: AiValue[];
  exclude?: AiValue[];
  range?: { min?: number | null; max?: number | null; words?: string } | null;
  when?: string;
  employer?: { concept?: string; label?: string; why?: string } | null;
}

/** Something the sentence says that no field holds. */
export interface AiAside {
  kind: string;
  label?: string;
  words?: string;
  why?: string;
}

/** The answer of POST /api/v3/ai/read-search. */
export interface ReadSearchAnswer {
  available?: boolean;
  sample?: boolean;
  criteria?: AiCriterion[];
  set_aside?: AiAside[];
  reasons?: { use?: string; why?: string; words?: string }[];
  research?: { term?: string; question?: string }[];
  shares?: { [field: string]: number };
  evaluate?: { label?: string; words?: string; why?: string }[];
  ms?: number | null;
}

/** The answer of POST /api/v3/ai/write-search. */
export interface WriteSearchAnswer {
  available?: boolean;
  sample?: boolean;
  fields?: {
    [fieldId: string]: {
      range?: { min?: number | null; max?: number | null } | null;
      inc?: (string | number | null)[];
      groups?: (string | number | null)[][];
      labels?: (string | null)[];
      more?: unknown;
    } | null;
  };
  notes?: (string | { why?: string; text?: string; note?: string })[];
  ms?: number | null;
}

/** The values of one field of the people search. */
export interface NewNeedFieldValue {
  inc: string[];
  exc?: string[];
  range?: { min: number | null; max: number | null } | null;
  groups?: string[][];
  labels?: string[];
  more?: { label: string; words: string[] }[];
}

export interface PersonNeedRecord {
  st: number | null;
  out: boolean;
  seq: number | null;
  bo: boolean;
  draft: string | null;
  notes: { t: string; at: string; by?: { name?: string; email?: string } }[];
  sent: (string | { t: string; at?: string })[];
  /** [icon, tone, what, detail, at] */
  act: string[][];
}

export interface PersonBo {
  id: string | null;
  kind: string | null;
  /** the CRM's own words, or a record with a label */
  state: { label?: string | null } | null;
  since: string | null;
  owner: { name?: string | null } | null;
  availability: string | null;
  overdue: boolean;
  doNotContact: boolean;
}

export interface PersonContact {
  /** the one address an import or the sample gave */
  email?: string | null;
  workEmail?: string | null;
  personalEmails?: string[];
  recommendedPersonalEmail?: string | null;
  emails?: { address?: string; type?: string | null }[];
  mobilePhone?: string | null;
  phones?: string[];
  profiles?: { url: string; network?: string | null }[];
  emailConfidence?: string | null;
  emailCatchAll?: boolean | null;
  phoneNumbers?: string[];
  /** the phone list of the server, kept whole */
  phoneDetails?: {
    number: string;
    type: string | null;
    lineType: string | null;
    country: string | null;
    shared: boolean | null;
  }[];
  contactAsked?: { email?: string; phone?: string };
  contactAskedAt?: string | null;
  askedAt?: string;
}

export interface CrmApi {
  available: boolean;
  mode: string;
  reason: string | null;
  people(a?: {
    kind?: string;
    q?: string;
    page?: number;
    withinDays?: number;
  }): Promise<{ available?: boolean; reason?: string; people?: CrmLine[]; total?: number } | null>;
  /** the open requests (or the given state) of the CRM */
  needs(a?: { state?: string; q?: string; page?: number }): Promise<{
    available?: boolean;
    reason?: string;
    needs?: CrmRequestLine[];
  } | null>;
  /** one request, with the text of its job description */
  need(id: string | number | null): Promise<{ available?: boolean; reason?: string; need?: { text?: string } } | null>;
  /** a request of the CRM in the shape the screens list */
  asRequest(l?: CrmRequestLine | null): CrmRequestRow;
  /** a line of the CRM as a person of Moonshine */
  toPerson(b: Partial<CrmLine>): Person & { bo: PersonBo };
  /** adds the person to Moonshine, saved with the people; the same CRM id twice gives one person */
  add(b: CrmLine): Person | null;
  /** one CRM person in full */
  person(id: string | number): Promise<{ available?: boolean; reason?: string; person?: CrmLine } | null>;
  /** the actions and messages of one CRM person, newest first */
  history(id: string | number): Promise<{
    available?: boolean;
    reason?: string;
    history?: { type?: { label?: string }; text?: string; date?: string; at?: string }[];
  } | null>;
  /** the people and the teams of the CRM */
  team(): Promise<{
    available?: boolean;
    reason?: string;
    people?: CrmTeamLine[];
    teams?: CrmTeamGroupLine[];
    at?: string;
  } | null>;
}

/** A person of the CRM's team read. */
export interface CrmTeamLine {
  id: string | number;
  firstName?: string | null;
  lastName?: string | null;
  role?: string | null;
  managerId?: string | number | null;
  team?: string | number | null;
  me?: boolean;
}

/** A team of the CRM's team read. */
export interface CrmTeamGroupLine {
  id: string | number;
  partnerId?: string | number | null;
  name?: string | null;
  members?: (string | number)[];
}

/** An open request as the CRM gives it. */
export interface CrmRequestLine {
  id?: string | number;
  title?: string;
  client?: { name?: string } | null;
  received?: string;
  place?: string;
}

/** An open request as the screens list it. */
export interface CrmRequestRow {
  t: string;
  c: string;
  d: string;
  on: boolean;
  id: string | number | null;
  place: string | null;
}

/* ---------- the saved Inbox document (x.inbox) ---------- */
/** One conversation of the Inbox's saved document, by its id in `c` (screen-inbox.ts writes it). */
export interface InboxConv {
  unread?: boolean;
  /** a member id; in the sample a place in K.T.members */
  own?: number | string | null;
  status?: string;
  snooze?: string | null;
  archived?: boolean;
  /** a place in X.needs */
  need?: number | null;
  added?: boolean;
  /** a place in K.D.people */
  person?: number;
  replies: { from?: string; text?: string; at?: string }[];
  seq?: { name?: string; done?: number; stoppedOnReply?: boolean };
  dry?: (string | { t: string; at?: string; dry?: boolean })[];
  draft?: string | null;
  /** who a conversation started on the page is with ("bo:<CRM id>" or "id:<person id>") */
  who?: string;
}

/** The Inbox's saved document: its conversations by id. */
export interface InboxDoc {
  c: { [id: string]: InboxConv };
}

/** What a screen sends to POST /api/v3/ai/write-message. */
export interface WriteMessageBody {
  person: {
    name?: string;
    first: string;
    current?: string;
    title?: string;
    company?: string;
    city?: string;
    headline?: string;
    location?: string;
    positions?: { title: string; company: string; from: number | string | null; to: number | string | null }[];
    lastMessage?: string;
  };
  need: { title: string; client: string };
  step: { channel: string; intent: string };
  tone: string;
  language: string;
}

export interface WriteMessageAnswer {
  text?: string;
  subject?: string;
  /** true when the text is a sample, not one the AI wrote */
  sample?: boolean;
}

/** What the AI is asked about one person (the step judge-profile) */
export interface ScorePersonBody {
  person: { [field: string]: unknown };
  needTitle: string;
  criteria: { name: string; type: "hard" | "soft" }[];
}

/** The answer of the step judge-profile: one score per criterion, or a sample reading about somebody else */
export interface ScorePersonAnswer {
  sample?: boolean;
  scores?: { status?: string; evidence?: string[] }[];
}

/** What screen-table.ts keeps on the elements it draws and on the window (read back at the next pass, never by another file). */
declare global {
  interface Element {
    /** the columns the table hides at its edge, by place */
    __hide?: number[];
    __next?: number | null;
    __pad?: number;
    __go?: boolean;
    __edge?: boolean;
    __ro?: ResizeObserver;
  }
  interface IntersectionObserverInit {
    /** the margin of the scrolled box (newer browsers; the lib of this compiler does not list it yet) */
    scrollMargin?: string;
  }
  interface Window {
    /** a test sets it to [] to read the cost of each slide of a table */
    __slideMs?: number[];
  }
}

/** What X.addCrit takes of a criterion. */
export type CritAdd = Omit<Partial<Criterion>, "importance" | "origin"> & { importance?: string; origin?: string };

declare module "./screen-types.ts" {
  interface Person {
    /** read by the Searches columns beside `phones`; no screen sets it today (a found person keeps its mails in `contact`) */
    emails?: (string | { address?: string })[];
  }
  interface Need {
    /** read by the Intake notes row of a need's settings (screen.ts); nothing in this app writes it (a need's notes live in its document, need-doc.ts), so the row always says none */
    notes?: unknown[];
  }
}
