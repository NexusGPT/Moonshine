/* What a new need holds while it is made (state.ts), and the answers it is made from. */
import type {
  NewNeedCriterion,
  NewNeedFollowUp,
  NewNeedPick,
  NewNeedSearch
} from "../../../../src/screen-types-answers.ts";

/** an open request of the CRM, as the lists of the flow show it */
export type Request = {
  id: string | null;
  t: string;
  c: string;
  d: string;
  place: string | null;
  team: string;
  noText: boolean;
};
export type Brief = { name: string; text: string };
/** a sentence that changes the search: asked, then the change it would make, or why there is none */
export type Tweak = {
  busy?: boolean;
  err?: string;
  next?: NewNeedSearch;
  diff?: [mark: string, field: string, value: string][];
  /** how many people match after the change; null with the reason when nothing counted them */
  n?: number | null;
  why?: string;
};
/** the first search of the need just made */
/** The first search of the need. busy: it starts; reading: more pages are being read now; left: this page reads no more of it, and more is there. */
export type FirstRun = {
  busy: boolean;
  source: string;
  found: number;
  err: string | null;
  reading?: boolean;
  left?: boolean;
};

/** what the form keeps while the person types, so that a reload gives it back */
export type Kept = {
  /** the furthest step reached */
  max: number;
  client: string | null;
  team: string | null;
  /** no client: people for the pool */
  pool: boolean;
  /** the teams typed here, by client */
  teams: { [client: string]: string[] };
  /** the sample's request, by its place in the list */
  req: number | null;
  /** the request of the real CRM */
  reqObj: Request | null;
  /** the request's id in the CRM, kept with the need */
  boId: string | null;
  place: string | null;
  /** the CRM holds no job description for the request */
  reqNoText: boolean;
  /** a request handed over by the page of a client in the sample, which has no text of it */
  carry: { t: string; c: string } | null;
  tab: string;
  jd: string;
  /** the text was typed or changed by hand */
  typed: boolean;
  /** a text that is not lost: the typed one another took the place of, or the CRM's own that came after typing */
  spare: { text: string; crm: boolean } | null;
  file: false | { name: string; text: boolean };
  tpl: string | null;
  title: string;
  /** the title was typed: no reading changes it */
  titled: boolean;
  /** the last reading of the text: read, or failed */
  ai: "ok" | "fail" | null;
  /** it was the sample's answer, which read nothing */
  aiSample: boolean;
  /** which fields a real reading found */
  fpres: { [field: string]: boolean } | null;
  ac: NewNeedCriterion[];
  w: { [criterionId: string]: number };
  /** where the weights come from when not from the client: "hand", "review", "calib" or "draft" */
  wby: string | null;
  drafted: boolean;
  /** a drafted criterion was changed by hand: no reading replaces it unasked */
  dtouch: boolean;
  calls: NewNeedCriterion[];
  followUps: NewNeedFollowUp[];
  /** the line being typed under "What matters" */
  extra: string;
  srch: NewNeedSearch | null;
  /** the text the search and the criteria were last read from */
  srchFor: string | null;
  /** the reading wrote no search */
  snull: boolean;
  /** the search as the last reading wrote it, to tell what was changed by hand */
  rsnap: string | null;
  sSample: boolean;
  sv: string;
  smore: boolean;
  /** the Boolean typed by hand; null while it follows the keywords */
  boolTxt: string | null;
  /** the sentence a search is asked with when there is no job description, and its brief */
  sq: string;
  sbrief: Brief | null;
  /** the CRM request the sentence was started from: once each */
  sqFor: string | null;
  pick: NewNeedPick | null;
  cal: string;
  src: Set<string>;
  first: string;
  rep: boolean;
  n: number;
  unit: string;
  days: Set<number>;
  time: string;
  until: string;
  closes: string;
};
export type State = Kept & {
  /** the search of clients */
  q: string;
  /** the client whose first request was picked by itself: once each */
  picked: string | null;
  /** the text is being read */
  reading: boolean;
  /** a search is being written from the sentence */
  writing: boolean;
  /** the text that was last read by itself */
  autoRead: string | null;
  tw: Tweak | null;
  twq: string;
  /** the prompt being written, and its brief */
  pq: string;
  pbrief: Brief | null;
  undo: { c: NewNeedCriterion; at: number; w: { [criterionId: string]: number } } | null;
  /** what the last reading did to the weights */
  wline: string;
  /** a draft of before, offered on opening */
  offer: { title: string } | null;
  created: boolean;
  saving: boolean;
  /** the first search's place in the list of searches */
  madeAt: number | null;
  frun: FirstRun | null;
};
/** the draft as it is stored */
export type Draft = {
  [F in keyof Kept]?: Kept[F] extends Set<infer V> ? V[] : Kept[F];
} & { made?: { at: number | null; frun: FirstRun | null } };
