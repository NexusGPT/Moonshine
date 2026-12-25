/* What the copy of the CRM and the search answer about one person. All of it is outside data: it is drawn as text. */
import type { CopyEvent } from "../people/types.ts";

export type PFile = { id: string; name: string; type?: string; label?: string; size: number; at?: string };
export type FileSlot = { st: string; files: PFile[] };
/** one CV record of the copy's answer: text read from a person's CV */
export type CvLang = { language?: string; level?: string };
export type CvJob = { role?: string; org?: string; start?: string; end?: string; place?: string; text?: string };
export type CvRec = {
  name?: string;
  file?: string;
  role?: string;
  languages?: CvLang[];
  tools?: { tool?: string }[];
  experiences?: CvJob[];
  degrees?: { title?: string; school?: string; year?: string }[];
  certifications?: { title?: string }[];
} & CvJob;
export type CvSlot = { st: string; recs: CvRec[]; slow?: boolean };
/** a job or a school of a person from the copy */
export type PcJob = {
  title?: string;
  company?: string;
  from?: unknown;
  to?: unknown;
  location?: string;
  description?: string;
};
/** the person the panel of People hands over: a person of the copy, with its CRM id */
export type FxPanelPerson = {
  bo?: { id: string | null };
  linkedin?: string | null;
  linkedinFrom?: string | null;
  id?: undefined;
  vendor?: undefined;
};
export type FxWho = { key: string; li: string | null; lf: string | null; vendorId: string | null };
/** what the server answered of a person (outside data): the text is read with txt() */
export type FxPerson = {
  title?: unknown;
  company?: unknown;
  headline?: unknown;
  location?: unknown;
  experience?: unknown;
  education?: unknown;
  skills?: unknown;
  languagesLevel?: unknown;
  languages?: unknown;
};
/** k: "" not asked, "ask", "ok" or "fail" */
export type FxState = { k: string; person?: FxPerson; readAt?: unknown; msg?: string };

export type CrmEvent = Omit<CopyEvent, "text"> & { date?: string | null; text?: string | null };
export type CrmPerson = {
  summary?: string;
  training?: string;
  diplomas?: string | string[];
  languageLevels?: { name: string; level?: string }[];
  languages?: (string | { name: string; level?: string })[];
  positions?: PcJob[];
  cvs?: number;
  emails?: string[];
  phones?: string[];
  email?: string;
  phone?: string;
  inNeeds?: number;
  skills?: (string | { name?: string })[];
  photo?: string;
  linkedin?: string;
  linkedinFrom?: string | null;
};
export type CrmCopy = {
  available?: boolean;
  reason?: string;
  person?: CrmPerson;
  history?: CrmEvent[];
  historyIn?: string;
  syncedAt?: string;
  detailSyncedAt?: string;
};
