/* What the People screen keeps and what the server's copy of the CRM answers it. */
import type { CrmLine, NeedAdded, Person } from "../../../../src/screen-types.ts";
import type { Id } from "../table/model.ts";

/** where a person stands in one need: the need's place, the step 0 to 5, the score, the sort key, the day; nc: its criteria are not confirmed */
export type Place = { n: number; s: number; sc: number | null; t: number; at: string; nc?: boolean };
/** one person added to a need, in each shape the store holds */
export type Added = string | number | Partial<NeedAdded>;
/** a line of the table: a person the app holds, a line of the CRM copy, or both; `m` and `client` when it stands under one need or client */
export type Row = { id: Id; p?: Person; line?: CrmLine; m?: Place; client?: string };

export type Removal = { why: string; by?: string; at: string; left: number };
/** what a person changes on this page, kept by person id ("ui.people") */
export type MyDoc = {
  person: string | number | null;
  w: number | null;
  /** the view of the table, for the person */
  view?: string;
  removed: { [id: string]: Removal };
  crm: string[];
  seq: string[];
  dups: { [id: string]: { a: string; keep: { [field: string]: string | undefined }; rec?: string; at: string } };
  added?: Person[];
};
/** the form of a new person */
export type NewPerson = { src: string; name: string; title: string; company: string; city: string; link: string };
export type Sheet = "new" | "add" | "dup" | "removed" | "rm";
export type Memory = {
  /** the state the page was last drawn in */
  last: string;
  /** the line whose person is open beside the table */
  open: Id | null;
  sheet: Sheet | null;
  /** the places of every person, worked out once until a need changes */
  M: Map<number, Place[]> | null;
  removed: Map<number, Removal>;
  crm: Set<number>;
  seq: Set<number>;
  add: { ids: number[]; to: number; st: number };
  /** the pair of doubles on screen, the values picked in it, and the pairs settled */
  dup: { i: number; pick: { [field: string]: string | undefined }; done: Set<number> };
  rm: number[];
  np: NewPerson;
  saved: string;
};

export type Facet = { n: number; label?: string; code?: number; kind?: string; name?: string; id?: string; v?: string };
/** what the copy answers to a question */
export type CopyAnswer = {
  available?: boolean;
  reason?: string;
  stale?: boolean;
  /** the CRM was never copied */
  empty?: boolean;
  total: number;
  tookMs?: number;
  people: CrmLine[];
  views?: { [view: string]: number };
  facets?: { [kind: string]: Facet[] };
};
/** what the copy is asked */
export type CopyQuestion = {
  removed?: string;
  view?: string;
  withinDays?: number;
  sort?: string;
  dir?: string;
  ids?: (string | number)[];
  exceptIds?: (string | number)[];
  q?: string;
  states?: (number | string)[];
  kind?: string;
  skills?: string[];
  towns?: string[];
  owners?: string[];
  maxYears?: number;
  minYears?: number;
};
export type CopyCount = { read: number; total: number; written: number };
export type CopyRun = {
  progress?: { objects?: { candidate?: CopyCount; resource?: CopyCount }; speed?: { projectedEnd?: string } };
};
/** the status of the copy of the CRM */
export type CopyStatus = {
  available?: boolean;
  reason?: string;
  run?: CopyRun | null;
  syncedAt?: string;
  lastFailed?: { endedAt: string };
  counts?: { candidate?: number; resource?: number; fullPeople?: number; removedPeople?: number };
};
/** a person of the copy as the person route gives them: the line and what the full record adds */
export type CopyPerson = NonNullable<
  Awaited<ReturnType<typeof import("../../../../server/app/crm-copy/read/person.ts").readPerson>>
>["person"] & { photo?: string | null };
export type CopyEvent = {
  kind?: string;
  at?: string;
  by?: { name?: string };
  need?: { title?: string; client?: { name: string } };
  outcome?: { label?: string };
  reason?: string;
  text?: string;
  type?: { label?: string };
};
/** the answer of the copy for one person */
export type CopyRecord = {
  loading?: boolean;
  fail?: string;
  id?: string;
  person?: CopyPerson;
  history?: CopyEvent[];
  /** "crm": the history comes after the record, from the CRM itself */
  historyIn?: string;
  /** where that second read is: under way, or why it gave nothing */
  historyRead?: { loading?: boolean; why?: string };
  syncedAt?: string;
};
