/* How to reach a person a search found, as facts to draw. Two people searches sell the details, each in its way, and only on a press:
   one asks a person's whole record ("Get full info"), the other the e-mail and the phone ("Get contact details"). The server keeps every
   answer, so nothing is paid twice. */
import type { App, Person, PersonContact, ServicePerson } from "../../../../src/screen-types.ts";
import { webLink } from "../dom.ts";
import { APPSERVICE } from "../words.ts";
import { data, str, svcId } from "./base.ts";

type Answer = {
  error?: string | { message?: string };
  outOfCredits?: boolean;
  busy?: string[];
  people?: ServicePerson[];
  contact?: { email?: string; phone?: string; askedAt?: string };
};
type Reply = { status: number; j: Answer | null; msg: string };
export type Stand = { k: "ask" | "busy" | "out" | "fail"; msg?: string };
type Costs = { record: number; email: number; phone: number };

export type Way = { value: string; kind: string };
export type Reach = {
  mails: Way[];
  phones: Way[];
  links: { name: string; url: string }[];
  /** what is known of the e-mail: how sure it is, a domain that takes everything */
  marks: { text: string; warn: boolean }[];
  /** what was asked and not found */
  none: string[];
  button: { text: string; again: boolean; busy: boolean } | null;
  note: { k: string; text: string; warn: boolean } | null;
};

export const MONTHS = "January February March April May June July August September October November December".split(
  " "
);
/** where the ask of a person stands, by id */
export const STANDS = new Map<string, Stand>();
/** the price list, read once; and what is drawn again when an answer arrives */
export const RN: {
  cost: Costs | null;
  asked: boolean;
  hooks: (() => void)[];
  fill?: (p: Person, x: ServicePerson) => void;
} = {
  cost: null,
  asked: false,
  hooks: []
};
export const changed = () => {
  for (const f of RN.hooks) f();
};

/** the person's whole record is sold, contact details included */
export const isWhole = (p: Person) => p.vendor === "renidly";
/** "Get contact details" can be asked for this person */
export const canAsk = (p: Person, runId?: string | null) =>
  !!(APPSERVICE.searchContact && p.pdl && !p.vendor && !p.lite && runId);

export function cost() {
  if (RN.cost || RN.asked) return RN.cost;
  RN.asked = true;
  fetch("/api/v3/people-search/person/cost")
    .then(r => (r.ok ? r.json() : null))
    .then((j: Partial<Costs> | null) => {
      if (!j || !Number.isFinite(Number(j.email)) || !Number.isFinite(Number(j.phone))) return;
      RN.cost = { record: Number(j.record) || 0, email: Number(j.email), phone: Number(j.phone) };
      changed();
    })
    .catch(() => {})
    .finally(() => {
      if (!RN.cost) RN.asked = false;
    });
  return null;
}

const linkKey = (u: string) =>
  u
    .toLowerCase()
    .replace(/^https?:\/\/(www\.)?/, "")
    .replace(/[?#].*$/, "")
    .replace(/\/+$/, "");
const NETS: { [name: string]: string } = {
  github: "GitHub",
  stackoverflow: "Stack Overflow",
  x: "X",
  wordpress: "WordPress",
  gitlab: "GitLab"
};
export const first = (v: string) => v && v[0].toUpperCase() + v.slice(1);
const netName = (name: unknown, u: string) => {
  const v = str(name).toLowerCase() || u.match(/^https?:\/\/(?:www\.)?([^./]+)\./i)?.[1] || "";
  if (v === "linkedin") return APPSERVICE.searchHead;
  return NETS[v.replace(/[\s_-]/g, "")] || first(v) || "Profile";
};
/** the person's pages, each address once, the one of the people search first */
export function linksOf(p: Person) {
  const seen = new Set<string>(),
    out: { name: string; url: string }[] = [];
  for (const q of [{ network: "linkedin", url: p.linkedin }, ...(p.contact?.profiles || [])]) {
    const url = webLink(str(q?.url));
    if (!url || seen.has(linkKey(url))) continue;
    seen.add(linkKey(url));
    out.push({ name: netName(q.network, url), url });
  }
  return out;
}

const once = (list: unknown[]) => [...new Set(list.map(str).filter(Boolean))];
/** each e-mail and phone once, with its kind */
function waysOf(p: Person) {
  const c: Partial<PersonContact> = p.contact || {},
    own = (c.personalEmails || []).map(str);
  const kind = (a: string) =>
    a === str(c.recommendedPersonalEmail)
      ? "Personal, recommended"
      : own.includes(a)
        ? "Personal"
        : a === str(c.workEmail)
          ? "Professional"
          : str((c.emails || []).find(e => str(e?.address) === a)?.type) || "Email";
  return {
    mails: once([
      c.recommendedPersonalEmail,
      ...own,
      c.workEmail,
      ...(c.emails || []).map(e => e?.address),
      p.email
    ]).map(value => ({ value, kind: kind(value) })),
    phones: once([c.mobilePhone, ...(c.phones || []), p.phone]).map(value => ({
      value,
      kind: value === str(c.mobilePhone) ? "Mobile" : "Phone"
    }))
  };
}
const dayOf = (iso: unknown) => {
  const d = new Date(str(iso));
  return Number.isFinite(d.getTime()) ? `${d.getDate()} ${MONTHS[d.getMonth()]}` : "";
};
const sure = (v: string) => {
  const n = v.replace(/%$/, "");
  if (!v) return "";
  if (!/^\d+(\.\d+)?$/.test(n)) return `${v.toLowerCase()} confidence`;
  return `${Math.round(Number(n) <= 1 && n.includes(".") ? Number(n) * 100 : Number(n))}% confidence`;
};
export const outWords = (s: unknown) =>
  str(s)
    .replace(/^The people search\b/, `${APPSERVICE.searchHead}, the paid people search,`)
    .replace(/ The people already read are kept\./, "")
    .replace(
      / Add credits, then press Continue\./,
      ` Add credits in ${APPSERVICE.search}, then press Get full info again.`
    );
export const noDot = (v: unknown) => str(v).replace(/[.\s]+$/, "");
const asking = () => ({ text: `Asking ${APPSERVICE.search}`, again: false, busy: true });

/** the price of one person: both details, and the record when it is not read yet */
export const priceOf = (lite: boolean) =>
  (RN.cost ? RN.cost.email + RN.cost.phone : 10) + (lite ? (RN.cost ? RN.cost.record : 1) : 0);

function wholeOf(p: Person): Reach {
  const c: Partial<PersonContact> = p.contact || {},
    a = c.contactAsked || {},
    s = STANDS.get(str(p.id)),
    prices = cost(),
    details = c.phoneDetails?.length ? c.phoneDetails : (c.phones || []).map(n => ({ number: str(n) })),
    work = str(c.workEmail);
  const r: Reach = {
    mails: work ? [{ value: work, kind: "Professional" }] : [],
    phones: details
      .filter(q => q.number)
      .map(q => ({
        value: q.number,
        kind:
          first(
            str(("lineType" in q && q.lineType) || ("type" in q && q.type) || "")
              .toLowerCase()
              .replace(/_/g, " ")
          ) || "Phone"
      })),
    links: linksOf(p),
    marks: work
      ? [
          { text: sure(str(c.emailConfidence)), warn: false },
          { text: c.emailCatchAll === true ? "catch-all domain" : "", warn: true }
        ].filter(m => m.text)
      : [],
    none: [!work && a.email ? "No email found" : "", !details.length && a.phone ? "No phone found" : ""].filter(
      Boolean
    ),
    button: null,
    note: null
  };
  const say = (k: string, text: string, warn = false) => (r.note = { k, text, warn });
  if (c.contactAskedAt || (a.email && a.phone))
    say("answered", `Asked on ${dayOf(c.contactAskedAt || a.email || a.phone)}. Nothing more to ask.`);
  else if (!p.runId)
    say(
      "norun",
      `The search that found this person is not known here, so ${APPSERVICE.search} cannot be asked from this page.`
    );
  else if (s?.k === "ask") {
    r.button = asking();
    say("ask", `Email and phone from ${APPSERVICE.search}`);
  } else {
    const half = !!(a.email || a.phone),
      again = half || s?.k === "fail",
      miss = a.email ? "phone" : "email";
    r.button = { text: again ? "Try again" : "Get full info", again, busy: false };
    if (s?.k === "busy") say("busy", "This person is being asked by another request. Try again in a moment.", true);
    else if (s?.k === "out") say("out", outWords(s.msg), true);
    else if (half)
      say(
        "partial",
        `The ${miss} could not be read. Only the missing part is asked again · ${prices ? prices[miss] : 5} credits`
      );
    else if (s?.k === "fail")
      say(
        "fail",
        `${APPSERVICE.searchCap} did not answer: ${noDot(s.msg)}. Email and phone from ${APPSERVICE.search} · ${priceOf(!!p.lite)} credits`,
        true
      );
    else say("never", `Email and phone from ${APPSERVICE.search}${prices ? ` · ${priceOf(!!p.lite)} credits` : ""}`);
  }
  return r;
}

/** What is known, what can be asked, and what it costs. Nothing is asked by reading it */
export function reachOf(p: Person, runId?: string | null): Reach {
  if (isWhole(p)) return wholeOf(p);
  const { mails, phones } = waysOf(p),
    asked = !!p.contact?.askedAt,
    open = canAsk(p, runId) && !asked,
    s = STANDS.get(str(p.id)),
    failed = open && s?.k === "fail";
  return {
    mails,
    phones,
    links: linksOf(p),
    marks: [],
    none: mails.length || phones.length || open ? [] : ["No email or phone found for this person."],
    button: !open
      ? null
      : s?.k === "ask"
        ? asking()
        : { text: failed ? "Try again" : "Get contact details", again: failed, busy: false },
    note: !open
      ? null
      : failed
        ? { k: "fail", text: str(s?.msg), warn: true }
        : {
            k: "never",
            text: `Email and phone from ${APPSERVICE.search}, paid with its credits once a person`,
            warn: false
          }
  };
}

export const post = async (url: string, body: object): Promise<Reply> => {
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body)
    });
    const j: Answer | null = await r.json().catch(() => null);
    return {
      status: r.status,
      j,
      msg: str(typeof j?.error === "string" ? j.error : j?.error?.message) || `the server answered ${r.status}`
    };
  } catch {
    return { status: 0, j: null, msg: "the server could not be reached" };
  }
};
export const failure = (msg: unknown, out?: boolean): Stand => ({
  k: out || /no credits left/i.test(str(msg)) ? "out" : "fail",
  msg: str(msg)
});
/** a person kept in a need keeps the details in its found record too */
const keepFound = (K: App, p: Person) => {
  const X = data(K);
  if (p.contact && X.foundOf?.(p.id)) X.foundContact?.(p.id, p.contact);
};

/** the contact as the people search answered it; the phone list is kept whole beside the numbers */
export function rnContact(x: ServicePerson, base: PersonContact | undefined): PersonContact {
  const details = (Array.isArray(x.phones) ? x.phones : [])
      .filter(q => str(q?.number))
      .map(q => ({
        number: str(q.number),
        type: str(q.type) || null,
        lineType: str(q.lineType) || null,
        country: str(q.country) || null,
        shared: typeof q.shared === "boolean" ? q.shared : null
      })),
    listed = (Array.isArray(x.phoneNumbers) ? x.phoneNumbers : []).map(str).filter(Boolean),
    numbers = listed.length ? listed : details.map(q => q.number),
    a = x.contactAsked && typeof x.contactAsked === "object" ? x.contactAsked : {};
  return {
    ...base,
    workEmail: str(x.workEmail) || null,
    emailConfidence: str(x.emailConfidence) || null,
    emailCatchAll: typeof x.emailCatchAll === "boolean" ? x.emailCatchAll : null,
    phoneNumbers: numbers,
    phones: numbers.slice(),
    phoneDetails: details,
    contactAsked: { ...(a.email ? { email: str(a.email) } : {}), ...(a.phone ? { phone: str(a.phone) } : {}) },
    contactAskedAt: str(x.contactAskedAt) || null
  };
}
/** the answer laid on the person: whole on the page of a search (`fill`), the contact only elsewhere */
export function take(K: App, p: Person, x: ServicePerson) {
  if (RN.fill && !p.xf) RN.fill(p, x);
  else p.contact = rnContact(x, p.contact ?? undefined);
  keepFound(K, p);
}

async function askWhole(K: App, p: Person) {
  const id = str(p.id);
  if (!p.runId || STANDS.get(id)?.k === "ask") return;
  STANDS.set(id, { k: "ask" });
  changed();
  const { status, j, msg } = await post("/api/v3/people-search/person", {
    runId: p.runId,
    id: svcId(p),
    contact: true
  });
  const x = status === 200 && Array.isArray(j?.people) ? j.people[0] : null;
  if (x) {
    take(K, p, x);
    if (j?.error) STANDS.set(id, failure(j.error, j.outOfCredits));
    else STANDS.delete(id);
  } else if (status === 409 || (status === 200 && j?.busy?.length)) STANDS.set(id, { k: "busy" });
  else STANDS.set(id, failure(msg, j?.outOfCredits));
  changed();
}
async function askDetails(K: App, p: Person, runId: string) {
  const id = str(p.id);
  if (STANDS.get(id)?.k === "ask") return;
  STANDS.set(id, { k: "ask" });
  changed();
  const { status, j, msg } = await post("/api/v3/people-search/contact", { runId, id: svcId(p) }),
    c = status === 200 ? j?.contact : null;
  if (c) {
    STANDS.delete(id);
    p.contact = {
      ...p.contact,
      emails: c.email ? [{ address: c.email }] : [],
      phones: c.phone ? [c.phone] : [],
      askedAt: c.askedAt
    };
    keepFound(K, p);
  } else STANDS.set(id, { k: "fail", msg });
  changed();
}
/** the press on the button of `reachOf` */
export const askReach = async (K: App, p: Person, runId?: string | null) => {
  if (isWhole(p)) await askWhole(K, p);
  else if (runId && canAsk(p, runId)) await askDetails(K, p, runId);
};
