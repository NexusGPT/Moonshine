/* What the card of the client says of a need: each value from the need itself, from its CRM request, or as a person typed it here.
   A typed value stays in Moonshine (n.edits) and wins over the CRM's; emptied, the CRM's shows again. Nothing is written to the CRM. */
import type { BoRef, Need, Needs, Person } from "../../../../src/screen-types.ts";
import { isFromFile, isRequestId } from "../copy-ids.ts";
import { copyAsk, NOTEAM } from "../crm-copy.ts";
import { O01X } from "../data.ts";
import { dayFull, dayWords, nearYear } from "../need-dates.ts";
import type { BqIn, BqView, ClContact } from "../screen-need.ts";

/** true when the app reads the firm's own data, false in the sample */
export const isReal = () => !!O01X?.real;
/** the need comes from a request of the CRM; in the sample, the first need does */
export const fromCrm = (n: Need) => !!(n && (n.boId || (!isReal() && n.i === 0)));
/** the CRM request of a need, whichever way it was stored */
export const requestOf = (n: Need): BoRef | null =>
  !n
    ? null
    : n.bo && typeof n.bo === "object"
      ? n.bo
      : n.crmId
        ? { id: n.crmId, reference: n.reference || null, start: n.start || null, startText: n.startText || null }
        : null;
export const startOf = (b: BoRef | null | undefined) =>
  b ? (b.start ? dayFull(b.start) || String(b.start) : b.startText || "Not stated") : "";

export type Field = "contact" | "place" | "reference" | "start" | "end" | "due" | "closes" | "expertise" | "team";
/** the lines of the card, in their order; `day` is a date */
export const FIELDS: { id: Field; icon: string; label: string; day?: boolean }[] = [
  { id: "contact", icon: "user", label: "Contact" },
  { id: "place", icon: "map-pin", label: "Place" },
  { id: "reference", icon: "hash", label: "Reference" },
  { id: "start", icon: "calendar", label: "Start", day: true },
  { id: "end", icon: "calendar-check", label: "End", day: true },
  { id: "due", icon: "calendar-clock", label: "Answer due", day: true },
  { id: "closes", icon: "calendar-x", label: "Closes", day: true },
  { id: "expertise", icon: "graduation-cap", label: "Expertise" },
  { id: "team", icon: "users", label: "Team" }
];

const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null),
  day = (v: unknown) => (/^\d{4}-\d{2}-\d{2}/.test(String(v || "")) ? String(v).slice(0, 10) : null);

/** what is kept of a CRM request on its need; the CRM sends -1 for "none" in a list field */
export function snapshot(q: BqIn | null | undefined): Need["bq"] {
  const c = q?.contact && text(q.contact.name) ? q.contact : null,
    expertise = text(q?.expertise),
    team = text(q?.team);
  return {
    contact: c ? { name: text(c.name), role: text(c.role), department: text(c.department) } : null,
    place: text(q?.place),
    reference: text(q?.reference),
    start: day(q?.startDate || q?.start),
    end: day(q?.endDate || q?.end),
    due: day(q?.answerDue),
    expertise: expertise === "-1" ? null : expertise,
    team: team && !NOTEAM.test(team) ? team : null,
    job: text(q?.text) ? (q?.textFrom === "criteria" || q?.textFrom === "description" ? q.textFrom : null) : "none"
  };
}

const crmOf = (n: Need): BqView | null =>
  n.bq && typeof n.bq === "object"
    ? n.bq
    : !isReal() && fromCrm(n)
      ? n.i === 0
        ? { contact: { name: "Project director" }, place: "Antwerp · 4 days on site" }
        : { place: text(n.place) }
      : null;

/** the CRM's own value of a line */
function crmValue(n: Need, f: Field): string | ClContact | null {
  const q = crmOf(n);
  if (f === "closes") return null;
  if (q) return f === "expertise" && q.expertise?.trim() === "-1" ? null : (q[f] ?? null);
  if (f === "reference") return requestOf(n)?.reference ?? null;
  return !fromCrm(n) ? null : f === "place" ? text(n.place) : f === "team" ? text(n.clientTeam) : null;
}
const typed = (n: Need, f: Field) =>
  f === "reference"
    ? null
    : n.edits && Object.hasOwn(n.edits, f)
      ? text(n.edits[f])
      : f === "contact"
        ? text(n.contact)
        : null;

/** the closing day is kept in words; this is its date, for a date field */
function closingDate(words: string | null) {
  const m = /^(\d{1,2}) (\w+)(?: (\d{4}))?/.exec(words ?? "");
  if (!m) return day(words);
  for (let month = 0; month < 12; month++)
    if (dayWords(new Date(2000, month, 1)).startsWith(`1 ${m[2]} `))
      return `${m[3] || nearYear(month)}-${String(month + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}

/* the one read of the CRM copy for each request, for a need that holds no values of it yet */
const reads = new Map<string, "wait" | "ok" | "fail">();
export const markRead = (id: string, st: "wait" | "ok" | "fail") => void reads.set(id, st);
const readable = (n: Need) => isReal() && !crmOf(n) && isRequestId(String(n.boId || ""));
const waiting = (n: Need) => readable(n) && reads.get(String(n.boId)) !== "fail";

export async function readCrm(X: Needs, n: Need, done: () => void) {
  const id = String(n.boId);
  if (!readable(n) || reads.has(id)) return;
  reads.set(id, "wait");
  const res = await copyAsk("GET", `/request?id=${encodeURIComponent(id)}`),
    q = res?.available !== false && res?.request,
    /* the copy holds no such request any more: the CRM has nothing for this need */
    gone = !q && /does not hold/i.test(String(res?.reason || ""));
  reads.set(id, q || gone ? "ok" : "fail");
  if ((q || gone) && n.boId === id) {
    n.bq = snapshot(q || null);
    X.save("needs");
  }
  done();
}

export type Fact = {
  /** as it reads on the card; "" when there is none */
  said: string;
  /** a second line: the role of the contact */
  more?: string;
  /** the value as a field holds it (a date as 2026-12-31) */
  value: string;
  /** why there is no value */
  none?: "Not set" | "Not in the CRM" | "Not read";
  /** typed here over a CRM request: what the CRM holds */
  edited?: string;
  tip?: string;
  wait?: boolean;
};
const words = (f: Field, v: string | ClContact | null) =>
  !v ? "" : typeof v === "object" ? (v.name ?? "") : FIELDS.some(x => x.id === f && x.day) ? dayFull(v) || v : v;

export function factOf(n: Need, f: Field): Fact {
  if (f === "closes") {
    const kept = text(n.closes),
      date = closingDate(kept);
    return { said: date ? dayFull(date) : (kept ?? ""), value: date ?? "", none: "Not set" };
  }
  const crm = crmValue(n, f),
    own = typed(n, f),
    request = fromCrm(n);
  if (own)
    return {
      said: words(f, own),
      value: own,
      edited: request ? (words(f, crm) ? `In CRM: ${words(f, crm)}` : "The CRM holds no value") : undefined
    };
  const v =
      f === "team"
        ? text(n.clientTeam) || (request ? crm : null)
        : request
          ? crm
          : f === "place"
            ? text(n.place)
            : null,
    said = words(f, v),
    country = f === "place" ? countryOf(said) : null;
  return {
    said: country ?? said,
    tip: country ? `${country} (stored as ${said})` : undefined,
    more: v && typeof v === "object" ? [v.role, v.department].filter(Boolean).join(" · ") : undefined,
    value: typeof v === "string" ? v : said,
    none: !request ? "Not set" : reads.get(String(n.boId)) === "fail" ? "Not read" : "Not in the CRM",
    wait: request && !v && waiting(n)
  };
}

/** Keeps what a person typed on a line: false when it is no date. Empty, or the CRM's own value, gives the CRM's back. */
export function saveFact(X: Needs, n: Need, f: Field, raw: string): boolean {
  let v = text(raw);
  if (v && FIELDS.some(x => x.id === f && x.day) && !day(v)) return false;
  if (f === "closes") n.closes = v ? dayWords(new Date(`${v}T12:00`)) : "";
  else {
    const crm = crmValue(n, f),
      theirs = crm && typeof crm === "object" ? (crm.name ?? null) : crm;
    if (v === theirs) v = null;
    const edits = { ...n.edits };
    if (v) edits[f] = v;
    else delete edits[f];
    if (Object.keys(edits).length) n.edits = edits;
    else delete n.edits;
    /* the fields the other screens read */
    if (f === "contact") {
      if (v) n.contact = v;
      else delete n.contact;
    }
    if (f === "team") n.clientTeam = v || theirs || "";
    if (f === "place") {
      if (v || theirs) n.place = v || theirs;
      else delete n.place;
    }
  }
  X.save("needs");
  return true;
}

/* The CRM names a place by a key of its world, region and country run together ("worldeuropewesterneuropebelgium"). When it ends on the
   name of a country, the country shows. */
let countries: [key: string, name: string][] | null = null;
function countryOf(place: string) {
  if (!/^world[a-z]+$/.test(place)) return null;
  if (!countries) {
    const names = new Intl.DisplayNames(["en"], { type: "region" }),
      letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
    countries = letters
      .flatMap(a => letters.map(b => a + b))
      .flatMap((code): [string, string][] => {
        const name = names.of(code);
        return name && name !== code ? [[name.toLowerCase().replace(/[^a-z]/g, ""), name]] : [];
      })
      .sort((a, b) => b[0].length - a[0].length);
  }
  return countries.find(([key]) => key.length > 3 && place.endsWith(key))?.[1] ?? null;
}

/** links a need to a client: its logo and colour come from another need of the same client; no team given, the one it has stays */
export function setClient(X: Needs, n: Need, client: string, team?: string) {
  const c = X.needs.find(x => x !== n && x.client === client);
  Object.assign(n, {
    client,
    domain: c?.domain || "",
    tone: c?.tone || "soft",
    col: c?.col || n.col,
    clientTeam: team ?? (n.clientTeam || c?.clientTeam || "")
  });
  X.save("needs");
}

/** Whether the CRM has them: the copy also holds the people of an imported file, who are in no CRM. */
export const inTheCrm = (p: Pick<Person, "bo">) => !!p.bo?.id && !isFromFile(p.bo.id);
/** where someone of the copy comes from, as the need's list says it */
export const copySource = (p: Pick<Person, "bo">) =>
  isFromFile(p.bo?.id) ? { name: "File", ic: "file-up" } : { name: "CRM", ic: "database" };
