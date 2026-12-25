/* The same person twice: once in the app, once in the CRM. The server finds the pairs over its copy; without a copy each name is looked
   up in the CRM; the sample shows two pairs it makes up. Each gives the same shape, so the window is one. */
import { APP } from "../../_kit/app.ts";
import type { App, CrmLine, Person } from "../../../../src/screen-types.ts";
import { O01COPY } from "../copy.ts";
import { AppStore } from "../store.ts";
import { APPBRAND, APPSERVICE, plural } from "../words.ts";
import {
  Q,
  again,
  data,
  idx,
  isReal,
  longDay,
  mine,
  mode,
  ms,
  page,
  ranked,
  recordNo,
  recordOf,
  shown,
  sources
} from "./members.ts";

type Link = { id: string };
type ServerPair = { ref: string; pair: string; copy?: CrmLine; employer?: string; why?: string[] };
/** a line of the comparison: the value here, the value there; `pick` when a person can choose between them */
export type Field = { id: string; name: string; a: string; b: string; pick: boolean; keep: "a" | "b" };
export type Pair = {
  p: Person;
  record: string;
  /** how likely it is, and why */
  sure: string;
  why: string[];
  fields: Field[];
  here: string;
  there: string;
  /** what a merge does, in a sentence */
  does: string;
  merge: string;
};
export const DB: {
  /** the server answers about doubles */
  ok: boolean;
  total: number;
  pairs: ServerPair[];
  /** people that share an address with a record of the CRM: already one person */
  links: Map<string, Link>;
  /** counts the times the links changed */
  v: number;
  key: string;
  busy: boolean;
  note: string;
  /** the look-up by name, without a copy: "", "wait", "off" or "done" */
  look: string;
  why: string;
  byName: Map<string, CrmLine>;
} = {
  ok: false,
  total: 0,
  pairs: [],
  links: new Map(),
  v: 0,
  key: "",
  busy: false,
  note: "",
  look: "",
  why: "",
  byName: new Map()
};

const post = async (route: string, body: { [key: string]: unknown }) => {
  const r = await fetch(`/api/v3/copy/doubles${route}`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body)
    }).catch(() => null),
    j = await r?.json().catch(() => null);
  return { status: r?.status ?? 0, j: r?.status === 200 && j?.available !== false ? j : null };
};
const mailsOf = (p: Person) => {
  const c = p.contact || {},
    all = [c.email, c.workEmail, ...(c.personalEmails || []), c.recommendedPersonalEmail];
  for (const e of c.emails || []) all.push(e?.address);
  return [...new Set(all.flatMap(x => (typeof x === "string" && x.trim() ? [x.trim()] : [])))].slice(0, 10);
};
const outside = (K: App) => K.P.filter(p => p?.id && !p.bo?.id);

/** the doubtful pairs, but not the sample agency's own people, who are in the sample CRM on purpose; read again when the window opens and after each decision */
export async function readPairs(K: App) {
  const refs = outside(K)
      .filter(p => !/^sample-\d+$/.test(String(p.id)))
      .map(p => String(p.id))
      .slice(0, 200),
    { j } = await post("", { offset: 0, limit: 50, refs });
  if (j) Object.assign(DB, { ok: true, total: j.total, pairs: j.pairs || [] });
}
/** everyone who is not in the CRM is compared with the copy, once until who that is changes */
export async function compare(K: App) {
  const people = outside(K),
    key = people.map(p => p.id).join("|");
  if (!mode.copy || O01COPY.mode !== "real" || DB.busy || key === DB.key) return;
  DB.busy = true;
  DB.key = key;
  const links = new Map<string, Link>();
  for (let i = 0; i < people.length; i += 200) {
    const { j } = await post("/check", {
      people: people.slice(i, i + 200).map(p => ({
        ref: String(p.id).slice(0, 80),
        name: String(p.name || "").slice(0, 200),
        linkedin: String(p.linkedin || "").slice(0, 500),
        mails: mailsOf(p),
        employer: String(p.positions?.[0]?.company || "").slice(0, 200)
      }))
    });
    if (!j) {
      DB.ok = false;
      DB.busy = false;
      return;
    }
    for (const x of j.results || []) if (x.links?.[0]) links.set(x.ref, x.links[0]);
  }
  DB.links = links;
  DB.v++;
  await readPairs(K);
  DB.busy = false;
  page.T?.ask(true);
  if (shown()) again();
}

/** without a copy: each name is looked up in the CRM */
export async function lookUp(K: App) {
  if (DB.look === "wait") return;
  DB.look = "wait";
  const people = outside(K)
      .filter(p => String(p.name || "").trim())
      .slice(0, 20),
    same = (v: string | null | undefined) =>
      String(v || "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " "),
    found = await Promise.all(people.map(p => data(K).crm.people({ kind: "candidates", q: p.name }))),
    none = found.find(r => !r || r.available === false);
  DB.byName = new Map();
  if (none !== undefined) Object.assign(DB, { look: "off", why: none?.reason || "" });
  else {
    people.forEach((p, i) => {
      const l = found[i]?.people?.find(x => same(x.name) === same(p.name));
      if (l) DB.byName.set(p.id, l);
    });
    DB.look = "done";
  }
  again();
}

/* ---- one shape for the three ---- */

const both = (id: string, name: string, a: string, b: string, pick = true, keep: "a" | "b" = "a"): Field => ({
  id,
  name,
  a,
  b,
  pick: pick && a !== b,
  keep
});
const placeOf = (l: Partial<CrmLine>) => [l.city, l.country].filter(Boolean).join(", ");

function fromServer(K: App, x: ServerPair): Pair[] {
  const p = K.P.find(y => y?.id === x.ref),
    c: Partial<CrmLine> = x.copy ?? {},
    why = x.why ?? [];
  if (!p) return [];
  const sure = why.includes("mail") || why.includes("linkedin"),
    mail = why.includes("mail") ? mailsOf(p)[0] : "",
    job = p.positions?.[0];
  return [
    {
      p,
      record: recordNo(c.id),
      sure: sure ? "Very likely the same person" : "Maybe the same person: no shared address",
      why: [
        why.includes("mail") ? "Same email" : "",
        why.includes("linkedin") ? `Same ${APPSERVICE.search} profile` : "",
        why.includes("name") ? "Same name" : "",
        why.includes("employer") ? "Same employer" : ""
      ].filter(Boolean),
      fields: [
        both("name", "Name", p.name || "", c.name || ""),
        both("title", "Job title", job?.title || p.headline || "", c.title || ""),
        both("company", "Employer", job?.company || "", x.employer || ""),
        both("loc", "Location", K.city(p) || "", c.city || ""),
        ...(mail ? [both("mail", "Email", mail, mail)] : [])
      ],
      here: p.source === "manual" ? "Added by hand" : "Found by a search",
      there: `Record ${recordNo(c.id)}`,
      does: `One person stays in ${APPBRAND.name}, with every need, the CRM link and the values picked. The CRM stays as it is.`,
      merge: "Merge into one person"
    }
  ];
}
function fromCrm(K: App, p: Person, l: CrmLine): Pair {
  const no = recordNo(l.id),
    since = longDay(l.since);
  return {
    p,
    record: no,
    sure: "Possible match: the same name",
    why: [],
    fields: [
      both("name", "Name", p.name || p.short, l.name || "", false),
      both("title", "Job title", p.positions?.[0]?.title || "", l.title || "", false),
      both("loc", "Location", K.city(p) || "", placeOf(l), false),
      both("at", "Created", `In ${APPBRAND.name}`, since ? `In the CRM since ${since}` : "", false)
    ],
    here: "Kept",
    there: `Record ${no}`,
    does: `The person here stays and shows the CRM record. The CRM stays as it is.`,
    merge: "Link to the CRM record"
  };
}
/** SAMPLE: the second record is made up from the person's earlier job */
function made(K: App, p: Person, first: boolean): Pair {
  const [job, earlier = job] = p.positions || [],
    [firstName = "", ...rest] = String(p.name || p.short)
      .trim()
      .split(/\s+/),
    needs = ms(K, p).map(m => data(K).needs[m.n].need);
  return {
    p,
    record: recordOf(K, p),
    sure: `${first ? 94 : 81}% likely the same person`,
    why: first
      ? ["Same name, written last name first", "Same past company", "Same place"]
      : ["Same name", "Same past role", "Same languages"],
    fields: [
      both("name", "Name", p.short, first ? `${rest.join(" ").toUpperCase()} ${firstName}`.trim() : p.short),
      both("title", "Job title", job?.title || "", earlier?.title || job?.title || ""),
      both("company", "Company", String(job?.company || "").trim(), String(earlier?.company || "").trim()),
      both("loc", "Location", K.city(p), first ? K.city(p) : "Belgium"),
      both("phone", "Phone", "", "+44 7700 900004", true, "b"),
      both("mail", "Email", "", first ? "Work email on file" : "Private email on file", true, "b"),
      both("needs", "Needs", needs.join(", "), "None", false),
      both("at", "Created", "Added 1 December", first ? "14 March 2021" : "Received 9 October", false)
    ],
    here: sources().search.label,
    there: first ? recordOf(K, p) && `Record ${recordOf(K, p)}` : "A CV sent to the firm",
    does: "One person stays, with every need, every message and the CRM link. The other record leaves the list.",
    merge: "Merge into one person"
  };
}
const open = (K: App, p: Person | undefined): p is Person =>
  !!p && !Q.dup.done.has(idx(K, p)) && !Q.removed.has(idx(K, p));
export function pairs(K: App): Pair[] {
  if (DB.ok) return DB.pairs.flatMap(x => fromServer(K, x));
  if (!isReal(K)) {
    const R = ranked(),
      two = [R[1], R[4]];
    return two.filter(p => open(K, p)).map(p => made(K, p, p === two[0]));
  }
  return K.P.flatMap(p => {
    const l = DB.byName.get(p.id);
    return l && open(K, p) ? [fromCrm(K, p, l)] : [];
  });
}
export const pairCount = (K: App) => (DB.ok ? DB.total : pairs(K).length);

/* ---- the decision ---- */

/** the person here stays, takes the CRM link and each value picked from the CRM */
function mergeServer(K: App, { p, fields }: Pair, copy: Partial<CrmLine>, pick: typeof Q.dup.pick) {
  for (const { id, b } of fields) {
    if (pick[id] !== "b" || !b) continue;
    const job = p.positions?.[0];
    if (id === "name") {
      const w = b.trim().split(/\s+/),
        last = w.length > 1 ? w[w.length - 1][0] : "";
      Object.assign(p, { name: b, short: b, initials: `${w[0][0]}${last}`.toUpperCase() });
    } else if (id === "title") {
      p.headline = b;
      if (job) job.title = b;
    } else if (id === "company") {
      if (job) job.company = b;
      else p.positions = [{ title: p.headline || null, company: b, from: null, to: "now" }];
    } else if (id === "loc") p.location = b;
  }
  p.bo = data(K).crm.toPerson(copy).bo;
  data(K).save("data");
  /* written before the list is read again */
  return AppStore.flush();
}
async function decideServer(K: App, at: number, same: boolean) {
  const pair = DB.pairs[at],
    [shape] = pair ? fromServer(K, pair) : [],
    /* the window can close, and forget the picks, before the server answers */
    pick = { ...Q.dup.pick };
  if (!pair) return;
  const { status } = await post("/decide", { pair: pair.pair, decision: same ? "same" : "two" });
  DB.note = status === 404 || status === 409 ? "The list changed, so it was read again." : "";
  if (status === 200) {
    if (same && shape) await mergeServer(K, shape, pair.copy ?? {}, pick);
    DB.key = "";
    say(K, same, shape?.p);
  } else if (!DB.note) K.toast("The decision was not saved. Try again");
  await readPairs(K);
  if (!DB.key) await compare(K);
}
const say = (K: App, same: boolean, p?: Person) =>
  K.toast(
    same ? `Merged: ${p?.short ?? "this"} is one person now` : `Kept as two people. ${APPBRAND.name} will not ask again`
  );
/** the pair on screen is one person, or two */
export async function settle(K: App, same: boolean) {
  const list = pairs(K),
    at = Math.min(Q.dup.i, list.length - 1),
    pair = list[at];
  if (!pair) return;
  if (DB.ok) await decideServer(K, at, same);
  else {
    const { p } = pair,
      i = idx(K, p),
      line = DB.byName.get(p.id);
    Q.dup.done.add(i);
    if (same && line) {
      p.bo = data(K).crm.toPerson(line).bo;
      DB.byName.delete(p.id);
      data(K).save("data");
    } else if (same) Q.crm.add(i);
    if (Q.last === "loaded")
      mine().dups[p.id] = {
        a: same ? "merged" : "not the same",
        keep: { ...Q.dup.pick },
        rec: pair.record,
        at: new Date().toISOString()
      };
    say(K, same, p);
  }
  Q.dup.pick = {};
  Q.dup.i = Math.min(Q.dup.i, Math.max(0, pairs(K).length - 1));
  again();
}
/** the button over the table */
export const doublesSaid = (K: App) => {
  const n = pairCount(K);
  return n ? plural(n, "duplicate") : isReal(K) && !DB.ok && DB.look !== "done" ? "Find duplicates" : "No duplicates";
};
export const openPairs = (K: App) => {
  if (DB.ok) readPairs(K).then(again);
  else if (isReal(K)) lookUp(APP);
};
