/* The app's people who are not of the CRM and share an address with someone of its copy: each is that person. The server compares them
   (POST /api/v3/copy/doubles/check). Read by the People page (people/doubles.ts) and by the marks beside a name (contact-marks.ts). */
import type { App, Person } from "../../../src/screen-types.ts";
import { O01COPY } from "./copy.ts";

type Link = { id: string };
export const LINKS: {
  /** the record of the CRM, by the id of the app's person */
  of: Map<string, Link>;
  /** counts the times they changed */
  v: number;
  /** whom the last answer was about; "" has them compared again */
  key: string;
} = { of: new Map(), v: 0, key: "" };

export const askDoubles = async (route: string, body: { [key: string]: unknown }) => {
  const r = await fetch(`/api/v3/copy/doubles${route}`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body)
    }).catch(() => null),
    j = await r?.json().catch(() => null);
  return { status: r?.status ?? 0, j: r?.status === 200 && j?.available !== false ? j : null };
};
export const mailsOf = (p: Person) => {
  const c = p.contact || {},
    all = [c.email, c.workEmail, ...(c.personalEmails || []), c.recommendedPersonalEmail];
  for (const e of c.emails || []) all.push(e?.address);
  return [...new Set(all.flatMap(x => (typeof x === "string" && x.trim() ? [x.trim()] : [])))].slice(0, 10);
};
export const outside = (K: App) => K.P.filter(p => p?.id && !p.bo?.id);
export const keyOf = (people: Person[]) => people.map(p => p.id).join("|");

let reading: Promise<boolean> | null = null;
/** compares them once, until who they are changes; false when the server did not answer */
export function readLinks(K: App): Promise<boolean> {
  /* who they are may have changed since that question went out */
  if (reading) return reading.then(() => readLinks(K));
  const people = outside(K),
    key = keyOf(people);
  if (O01COPY.mode !== "real" || key === LINKS.key) return Promise.resolve(true);
  LINKS.key = key;
  reading = read(people).finally(() => {
    reading = null;
  });
  return reading;
}
async function read(people: Person[]) {
  const links = new Map<string, Link>();
  for (let i = 0; i < people.length; i += 200) {
    const { j } = await askDoubles("/check", {
      people: people.slice(i, i + 200).map(p => ({
        ref: String(p.id).slice(0, 80),
        name: String(p.name || "").slice(0, 200),
        linkedin: String(p.linkedin || "").slice(0, 500),
        mails: mailsOf(p),
        employer: String(p.positions?.[0]?.company || "").slice(0, 200)
      }))
    });
    if (!j) return false;
    for (const x of j.results || []) if (x.links?.[0]) links.set(x.ref, x.links[0]);
  }
  LINKS.of = links;
  LINKS.v++;
  return true;
}
