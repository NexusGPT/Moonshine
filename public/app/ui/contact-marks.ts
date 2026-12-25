/* How a person may be reached, as the CRM says it now: "Do not contact" stops every channel, "No e-mail" stops e-mail, "No calls" only
   shows. The app keeps a person as they were when they joined it, so the marks are asked from the copy (POST /api/v3/copy/marks) for
   everyone the app holds, also those found on the web who are in the CRM too. An imported file can say "No e-mail" as well, of somebody
   in no CRM too. copy.ts keeps the answer a minute, or until a copy ends. */
import { useSyncExternalStore } from "react";
import type { App, Person } from "../../../src/screen-types.ts";
import { O01COPY } from "./copy.ts";
import { LINKS, readLinks } from "./crm-links.ts";

/** optOutFile: an imported file says the opt-out, and the CRM does not */
export type ContactMarks = { doNotContact: boolean; noEmail: boolean; noCalls: boolean; optOutFile?: boolean };
type Answer = {
  available?: boolean;
  version?: string | null;
  marks?: { [id: string]: ContactMarks };
  inFile?: string[];
} | null;

let marks = new Map<string, ContactMarks>();
/** the people a file opted out, by the id the app has for them */
let inFile = new Set<string>();
/** the marks and the links as they were last drawn */
let said = "[[],[],[]]";
/** the copy the links were compared with */
let version = "";
let reading = false;
/** people of the CRM on screen, held by the app or not: a search of the CRM shows some it does not hold */
const seen = new Set<string>();
const heard = new Set<() => void>();
/** a key of the copy; another id would have the whole question refused */
const KEY = /^(candidate|resource):.{1,45}$/;
const ofCrm = (p: Person | null | undefined) => (KEY.test(String(p?.bo?.id)) ? [String(p?.bo?.id)] : []);

/** in one order, so that the same people are one question */
const idsOf = (K: App) =>
  [...new Set([...K.P.flatMap(ofCrm), ...[...LINKS.of.values()].map(l => String(l.id)), ...seen])].sort();
/** false when the server did not answer: what is known stays, as silence is not "no mark" */
async function readMarks(ids: string[]) {
  const now = new Map<string, ContactMarks>();
  let v = "",
    told: string[] = [];
  for (let i = 0; i === 0 || i < ids.length; i += 500) {
    const a: Answer = await O01COPY.marks(ids.slice(i, i + 500));
    if (!a?.marks) return false;
    for (const [id, m] of Object.entries(a.marks)) now.set(id, m);
    v = a.version ?? "";
    told = a.inFile ?? [];
  }
  /* another copy may have brought someone the app found on the web */
  if (v && v !== version) {
    version = v;
    LINKS.key = "";
  }
  marks = now;
  inFile = new Set(told);
  return true;
}
async function read(K: App) {
  if (reading || O01COPY?.mode !== "real") return;
  reading = true;
  /* the marks of one drawing are asked together */
  await Promise.resolve();
  /* the links, and what is drawn meanwhile, name more people */
  for (let ids = idsOf(K); (await readMarks(ids)) && (await readLinks(K)); ) {
    const more = idsOf(K);
    if (more.join() === ids.join()) break;
    ids = more;
  }
  reading = false;
  const now = JSON.stringify([[...marks].sort(([a], [b]) => (a < b ? -1 : 1)), [...LINKS.of], [...inFile]]);
  if (now === said) return;
  said = now;
  for (const tell of heard) tell();
  /* what a page offers someone hangs on their marks too */
  K.redraw();
}

/** What is known of them now; asks for the rest, and useMarks draws again once it is there. */
export function marksOf(K: App, p: Person): ContactMarks {
  for (const id of ofCrm(p)) seen.add(id);
  void read(K);
  const m = marks.get(String(p.bo?.id ?? LINKS.of.get(p.id)?.id)),
    file = m?.noEmail ? m.optOutFile : inFile.has(String(p.id));
  return {
    doNotContact: p.bo?.doNotContact === true || m?.doNotContact === true,
    noEmail: m?.noEmail === true || file === true,
    noCalls: m?.noCalls === true,
    ...(file ? { optOutFile: true } : {})
  };
}
/** where they opted out of e-mail, as the marks and the reasons say it */
export const optedOutIn = (m: ContactMarks) => (m.optOutFile ? "in an imported file" : "in the CRM");
/** why nothing may be written to them on this channel, by e-mail or not; "" when it may */
const stopIn = (m: ContactMarks, mail: boolean) => {
  if (m.doNotContact) return "Marked Do not contact in the CRM.";
  return mail && m.noEmail ? `Opted out of e-mail ${optedOutIn(m)}.` : "";
};
/** The same, from what is known now. "" while nothing is known: the server asks again before anything leaves. */
export const stopOf = (K: App, p: Person, mail: boolean) => stopIn(marksOf(K, p), mail);
/** An e-mail may be written to them. */
export const canEmail = (K: App, p: Person) => !stopOf(K, p, true);
/** tells when an answer changed the marks; answers how to stop hearing it */
export const listen = (tell: () => void) => {
  heard.add(tell);
  return () => {
    heard.delete(tell);
  };
};
/** marksOf, drawn again when an answer changes it */
export function useMarks(K: App, p: Person) {
  useSyncExternalStore(
    listen,
    () => said,
    () => said
  );
  return marksOf(K, p);
}
/** stopOf, drawn again when an answer changes it */
export const useStop = (K: App, p: Person, mail: boolean) => stopIn(useMarks(K, p), mail);
