/* The text read from a person's CV files (GET /api/v3/copy/person/cv), asked once per person per visit. Nothing is shown for a person
   without one. A recruiter sees it; nothing else reads it. */
import { O01COPY } from "../copy.ts";
import { isPersonId } from "../copy-ids.ts";
import { changed } from "./live.ts";
import { txt } from "./text.ts";
import type { CvRec, CvSlot } from "./types.ts";

const slots: { [person: string]: CvSlot } = {};
const records = (j: { records?: unknown } | null): CvRec[] =>
  Array.isArray(j?.records) ? j.records.filter(r => r && typeof r === "object") : [];
async function load(person: string) {
  const slot: CvSlot = { st: "wait", recs: [] };
  slots[person] = slot;
  /* a fast answer shows no skeleton */
  setTimeout(() => {
    slot.slow = true;
    if (slots[person] === slot) changed();
  }, 150);
  const recs = records(
    await fetch(`/api/v3/copy/person/cv?person=${encodeURIComponent(person)}`, { credentials: "same-origin" })
      .then(r => (r.ok ? r.json() : null))
      .catch(() => null)
  );
  slots[person] = { st: recs.length ? "ok" : "none", recs };
  changed();
}
/** what is read of a person's CV; null when there is nothing to show */
export function cvOf(person: string): CvSlot | null {
  if (O01COPY?.mode !== "real" || !isPersonId(person)) return null;
  if (!slots[person]) void load(person);
  const s = slots[person];
  return s.st === "none" || (s.st === "wait" && !s.slow) ? null : s;
}

/** the parts of one record that say something; the server's answer is outside data */
const rows = <T extends object>(v: T[] | undefined): T[] =>
  Array.isArray(v) ? v.filter(x => x && typeof x === "object") : [];
export const partsOf = (r: CvRec) => ({
  role: txt(r.role),
  file: txt(r.file),
  name: txt(r.name),
  languages: rows(r.languages).map(l => ({ name: l.language, level: l.level })),
  tools: rows(r.tools).flatMap(t => txt(t.tool) || []),
  jobs: rows(r.experiences).map(j => ({
    title: [txt(j.role), txt(j.org)].filter(Boolean).join(" · ") || "Not stated",
    when: [[txt(j.start), txt(j.end)].filter(Boolean).join(" to "), txt(j.place)].filter(Boolean).join(" · "),
    text: txt(j.text)
  })),
  degrees: rows(r.degrees).flatMap(d => [txt(d.title), txt(d.school), txt(d.year)].filter(Boolean).join(" · ") || []),
  certificates: rows(r.certifications).flatMap(c => txt(c.title) || [])
});

/** the panel's "Open the full CV": the page of the person lands with its CV in view */
export const goTo: { person: string | null } = { person: null };
