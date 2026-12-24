/* The shapes the start of a search is held in: the box and what was read in it, the settings of Find similar, the writer of a criterion. */
import type {
  AiRead,
  BoxAnswer,
  Employer,
  KeywordOffer,
  SearchFieldState,
  SimilarSettings,
  SimSeed
} from "../../../../src/screen-types-search.ts";
import type { CrmRequestRow } from "../../../../src/screen-types.ts";
import type { Writer } from "../screen-search-read.ts";

export type Det = [label: string, ic: string, re: RegExp, max?: number];
export type Alt = { v: string; ic: string; tag?: string; typed?: number };
export type SimSet = SimilarSettings & { seeds: SimSeed[] };
export type SimCost = {
  none?: boolean;
  over?: number;
  down?: boolean;
  refused?: string;
  places?: string;
  free?: boolean;
  likely?: number;
  ceiling?: number;
  available?: boolean;
};
export type SimSnap = {
  seeds: SimSeed[];
  parts: { [part: string]: { inc: string[]; off: boolean } };
  location: string[];
  languages: string[];
  depth: number;
  max: number;
  at: string;
};
export type Piece = { key: string; a: number; b: number; src?: string; unsure: string; t: string; excl: boolean };
export type ReadOut = {
  fields: { [fieldId: string]: SearchFieldState };
  kg: string[][] | null;
  kgl?: (string | null)[];
  kgf?: boolean[];
  kgo?: KeywordOffer[];
  aiRead: (AiRead & { via?: string; tooLong?: { n: number; max: number } }) | null;
  employer?: Employer | null;
};
export type CwState = {
  open: boolean;
  st: string;
  focus?: boolean;
  text: string;
  props: { name: string; source: string; must: boolean }[];
};
export type DetSpan = { i: number; a: number; b: number; v: string };
export type MState = {
  q: string;
  fq: string;
  file: { name: string; meta: string; ic: string; unread?: boolean; text?: string } | null;
  src: Set<string>;
  jd: string;
  grp: string;
  ff: string;
  sec: Set<string>;
  bool: string;
  ai?: { key: string; found: string[]; off: boolean; wait?: boolean; sample?: boolean; local?: boolean } | null;
  ovClean?: number;
  reading?: number;
  hyd?: number;
  openGrp?: string | null;
  fly?: {
    text: string;
    ctl: AbortController;
    tm: ReturnType<typeof setTimeout>;
    wt: ReturnType<typeof setTimeout>;
  } | null;
  svcWait?: boolean;
  svcNo?: boolean;
  svcT?: ReturnType<typeof setTimeout>;
  svc?: BoxAnswer | null;
  svcSent?: string;
  read?:
    | (Writer & {
        sample?: boolean;
        way?: string;
        when?: { [fieldId: string]: string };
        employer?: Employer | null;
        sim?: { max?: number };
      })
    | null;
  jdq?: string | null;
  bo?: {
    st: string;
    reason?: string;
    rows: CrmRequestRow[];
    on?: number | null;
    copy?: boolean;
    text?: string;
  } | null;
  ex?: Set<string>;
  last?: string;
  pt?: ReturnType<typeof setTimeout>;
};
