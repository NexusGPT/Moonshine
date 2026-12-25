/* "Add to the CRM": what Moonshine will write to the CRM, read before anything is written. This file holds what the panel knows and
   sends; crm-write/panel.tsx draws it, read when it first opens.

   Opens only on a recruiter's action: AppCrmWrite.open(person, opts), or a click on an element carrying data-crm-write
   (its value is the kind: "candidate", "note" or "state"; data-crm-person="<index in People>" names the person, else the person of
   the open person page). It never opens by itself and sends nothing on open but one read: GET /api/v3/crm/write. One click sends exactly one
   POST /api/v3/crm/write { kind, person, fields, leftOut }; a field left out is in leftOut and never in fields.
   A person marked "Do not contact" in CRM gets a note only, never a message draft.
   Values: only what the person record holds. A value the record lacks shows "Not stated" and is not sent (real mode shows no invented
   value). The words Moonshine chooses itself (the source, the state "Sourced", the comment) are named as such in the code below.
   Sample: while the server is not in real mode the panel carries the "sample" mark. */
import type { Person } from "../../../src/screen-types.ts";
export type RoleValue = { title: string; company: string; town: string; from: string; to: string };
export type FldValue = string | (string | string[])[] | RoleValue;
export type FldBase = {
  k: string;
  l: string;
  i: string;
  on: boolean;
  pick?: string[];
  fixed?: boolean;
  wrap?: boolean;
  need?: boolean;
  who?: boolean;
};
export type RoleFld = FldBase & { role: true; chips?: false; was?: undefined; v: RoleValue };
export type ChipFld = FldBase & { chips: true; role?: false; was?: undefined; v: (string | string[])[] };
export type TextFld = FldBase & { chips?: false; role?: false; was?: string; v: string };
export type Fld = RoleFld | ChipFld | TextFld;
export type WriteAnswer = {
  written?: boolean;
  crmId?: string | number | null;
  available?: boolean;
  reason?: string;
  exists?: boolean;
  error?: { message?: string; field?: string };
  field?: string;
};
export type WriteOpts = { kind?: string; type?: string; text?: string; need?: string; to?: string };
import { isFromFile } from "./copy-ids.ts";
import { AppStore } from "./store.ts";
import { APPBRAND, APPSERVICE, APPWORDS } from "./words.ts";
import { APP } from "../_kit/app.ts";
import { near } from "./dom.ts";

export type WriteBody = {
  kind: string;
  person: { id: string; name: string | null; linkedin: string | null; crmId: string | null };
  fields: { [key: string]: FldValue };
  leftOut: string[];
};

const PATH = "/api/v3/crm/write";
export const NS = "Not stated";

const STATES = [
  "Sourced",
  "Selected",
  "1st Interview",
  "2nd Interview",
  "Offer",
  "Hired",
  "Not retained"
]; /* the states Moonshine offers; CRM keeps its own list */
const srcLab = (v: string) =>
  v === "LinkedIn" && APPSERVICE
    ? APPSERVICE.searchHead
    : v === "Moonshine" && APPBRAND
      ? APPBRAND.name
      : v; /* the source value sent to the CRM stays; a person reads the people search's label, or the product's name of the settings */
const lab = (v: string) =>
  APPWORDS
    ? APPWORDS.stageOf(v)
    : v; /* a state value stays the key sent to the CRM; a stage of the funnel is drawn with the settings' word */
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December"
];
const today = () => {
  const d = new Date();
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

/* ---------- the panel's memory (one panel at a time) ---------- */
export const S: {
  open: boolean;
  kind: string;
  person: Person | null;
  opts: WriteOpts;
  F: Fld[];
  choose: boolean;
  /** the field being changed, and what is typed in it */
  edit: string | null;
  text: string;
  phase: string;
  reason: string;
  field: string | null;
  crmId: string | number | null;
  server: { mode: string; enabled: boolean; reason: string } | null;
  sent: number;
} = {
  open: false,
  kind: "candidate",
  person: null,
  opts: {},
  F: [],
  choose: false,
  edit: null,
  text: "",
  phase: "review",
  reason: "",
  field: null,
  crmId: null,
  server: null,
  sent: 0
};
let panel: { draw(): void; close(): void } | null = null;
export const draw = () => panel?.draw();

const str = (v: unknown) => (v == null ? "" : String(v)).trim();
const list = <T>(v: T | T[] | null | undefined | ""): T[] => (Array.isArray(v) ? v : v == null || v === "" ? [] : [v]);
const firstLast = (p: Person) => {
  const parts = str(p.name).split(/\s+/).filter(Boolean);
  return [str(p.first) || parts[0] || "", str(p.last) || parts.slice(1).join(" ")];
};
const placeOf = (loc: string | undefined) => {
  const parts = str(loc)
    .split(",")
    .map(x => x.trim())
    .filter(Boolean);
  return [parts[0] || "", parts.length > 1 ? parts[parts.length - 1] : ""];
};
const yearsOf = (p: Person) => {
  if (Number.isFinite(Number(p.years)) && Number(p.years) > 0) return Number(p.years);
  const ys = list(p.positions)
    .map(x => Number(x.from))
    .filter(Number.isFinite);
  return ys.length ? new Date().getFullYear() - Math.min(...ys) : 0;
};
const band = (y: number) =>
  !y ? "" : y > 10 ? "More than 10 years" : y >= 5 ? "5 to 10 years" : y >= 2 ? "2 to 5 years" : "Less than 2 years";
const langs = (p: Person) =>
  list(p.languages)
    .map(l => (typeof l === "string" ? [l, ""] : [str(l && l.name), str(l && l.level)]))
    .filter(x => x[0]);
const names = (v: Person["training"]) =>
  list(v)
    .map(x => (typeof x === "string" ? x : str(x && (x.name || x.degree || x.title))))
    .filter(Boolean);
export const dnc = (p: Person | null) =>
  !!(p && (p.dnc || (p.bo && p.bo.state && /do not contact/i.test(str(p.bo.state.label || p.bo.state)))));
/** their record in the CRM, "" when they have none: someone of an imported file has a key of the copy, and no record */
export const crmNo = (p: Person | null) => {
  const id = p && (p.crmId || (p.bo && p.bo.id));
  return id == null || isFromFile(id) ? "" : String(id).split(":").pop();
};
/* The copy marks each link: linkedinFrom "crm" (CRM's own
 field) or "file" (read from a CV), null when it has none. The link goes to CRM only when it came from CRM; a person with no
 linkedinFrom at all is not a person of the copy (the people search found them: the link is that service's own) and keeps it. */
const linkOf = (p: Person) => {
  const l = str(p && p.linkedin);
  if (!l) return "";
  return p && Object.prototype.hasOwnProperty.call(p, "linkedinFrom") ? (p.linkedinFrom === "crm" ? l : "") : l;
};
export const crmState = (p: Person | null) =>
  str(p && p.bo && p.bo.state && (p.bo.state.label || p.bo.state)) || str(p && p.crmState);

/* one field: key, label, icon, value (text, list of texts, list of [name, level], or a role), sent or left out */
function fld(k: string, l: string, i: string, v: string, extra?: Partial<FldBase> & { was?: string }): TextFld;
function fld(k: string, l: string, i: string, v: RoleValue, extra: Partial<FldBase> & { role: true }): RoleFld;
function fld(
  k: string,
  l: string,
  i: string,
  v: (string | string[])[],
  extra: Partial<FldBase> & { chips: true }
): ChipFld;
function fld(
  k: string,
  l: string,
  i: string,
  v: FldValue,
  extra?: Partial<FldBase> & { was?: string; role?: boolean; chips?: boolean }
) {
  return {
    k,
    l,
    i,
    v,
    on: true,
    ...extra
  };
}
export const has = (v: FldValue | undefined) =>
  Array.isArray(v) ? v.length > 0 : v && typeof v === "object" ? !!v.title : str(v) !== "";

function fieldsOf(kind: string, p: Person, o: WriteOpts) {
  if (kind === "note")
    return [
      fld("type", "Type", "phone", str(o.type) || "Call", { pick: ["Call", "Email", "Meeting", "Note"] }),
      fld("date", "Date", "calendar", today(), { fixed: true }),
      fld("text", "Text", "message-square", str(o.text), { wrap: true, need: true }),
      fld("need", "Need", "briefcase", str(o.need))
    ];
  if (kind === "state")
    return [fld("state", "State", "flag", str(o.to) || STATES[2], { pick: STATES, was: crmState(p) || NS })];
  const [first, last] = firstLast(p),
    pos = list(p.positions),
    [town, country] = placeOf(p.location);
  const roles = pos.slice(0, 3).map((r, i) =>
    fld(
      "role" + (i + 1),
      "Role",
      "building-2",
      {
        title: str(r.title),
        company: str(r.company),
        town: placeOf(r.location)[0],
        from: str(r.from),
        to: r.to == null || /^(now|today|present)$/i.test(str(r.to)) ? "today" : str(r.to)
      },
      { role: true }
    )
  );
  return [
    fld("first", "First name", "user", first, { who: true }),
    fld("last", "Last name", "user", last, { who: true }),
    fld("title", "Title", "briefcase", str(p.headline || p.title || (pos[0] && pos[0].title)), { who: true }),
    fld("town", "Town", "map-pin", town, { who: true }),
    fld("country", "Country", "globe", country, { who: true }),
    fld("email", "Email", "mail", str(p.email || p.contact?.workEmail || p.contact?.emails?.[0]?.address)),
    fld("source", "Source", "link", linkOf(p) ? "LinkedIn" : "Moonshine", {
      pick: ["LinkedIn", "Moonshine", "Referral", "Other"]
    }) /* Moonshine's choice: where the person was found; "LinkedIn" only with a link CRM may take (linkOf) */,
    fld("state", "State", "flag", "Sourced", {
      pick: STATES
    }) /* Moonshine's choice: a new candidate starts at "Sourced" */,
    fld("avail", "Availability", "calendar", str(p.availability)),
    fld("mob", "Mobility", "car", str(p.mobility)),
    fld(
      "comment",
      "Comment",
      "message-square",
      o.need ? `Found by ${APPBRAND.name} for ${str(o.need)}.` : `Found by ${APPBRAND.name}.`,
      { wrap: true }
    ) /* Moonshine's words */,
    fld("skills", "Skills", "sparkles", names(p.skills), { chips: true }),
    fld("band", "Experience", "clock", band(yearsOf(p))),
    fld("training", "Training", "book-open", names(p.training).join("; ")),
    fld("langs", "Languages", "languages", langs(p), { chips: true }),
    fld("diplomas", "Diplomas", "graduation-cap", names(p.education || p.diplomas).join("; "), { wrap: true }),
    fld("expert", "Expertise", "target", names(p.expertise), { chips: true }),
    fld("activity", "Activity areas", "factory", names(p.industries || p.activity), { chips: true }),
    fld("tools", "Tools", "wrench", names(p.tools), { chips: true }),
    ...roles
  ];
}

export const sends = () => S.F.filter(f => f.on && has(f.v) && !(f.need && !has(f.v)));
const leftOut = () => S.F.filter(f => !f.on && has(f.v)).map(f => f.k);
export const missingNeed = () => S.F.some(f => f.need && !has(f.v));
export const sample = () => !(S.server && S.server.mode === "real");
export const enabled = () => !!(S.server && S.server.enabled === true);

/* the signed-in person: the store's answer (real), else the kit's sample member (marked sample with the panel) */
export function me() {
  const st = AppStore && typeof AppStore.me === "function" ? AppStore.me() : null;
  if (st && (st.name || st.email)) return str(st.name) || str(st.email);
  if (sample() && APP && APP.H && str(APP.H.member)) return str(APP.H.member);
  return "";
}

/** a value in words, as its field is edited */
export const vtext = (f: Fld) =>
  Array.isArray(f.v)
    ? f.v.map(x => (Array.isArray(x) ? (x[1] ? `${x[0]} ${x[1]}` : x[0]) : x)).join(", ")
    : f.role
      ? `${f.v.title}, ${f.v.company}`
      : str(f.v);
/** the value of a field with one text, as a person reads it */
export const said = (f: Fld, v: string) => (f.k === "state" ? lab(v) : f.k === "source" ? srcLab(v) : v);
export const locked = () => S.phase === "writing";
export const get = (k: string | null) => S.F.find(f => f.k === k);
/** a field the panel always draws for this kind: its absence is a bug */
export const must = (k: string) => {
  const f = get(k);
  if (!f) throw new Error(`Missing field ${k}`);
  return f;
};
/** the person the panel is open on: the panel is drawn only while one is set */
export const who = () => {
  if (!S.person) throw new Error("The panel has no person");
  return S.person;
};

/* ---------- the server ---------- */
async function readServer() {
  try {
    const r = await fetch(PATH, { method: "GET", headers: { accept: "application/json" } });
    const b = await r.json().catch(() => null);
    S.server =
      r.ok && b && typeof b.enabled === "boolean"
        ? { mode: str(b.mode), enabled: b.enabled, reason: str(b.reason) }
        : { mode: "", enabled: false, reason: `The server did not say whether writing is on (answer ${r.status})` };
  } catch (e) {
    S.server = { mode: "", enabled: false, reason: "The server did not answer" };
  }
  draw();
}
function bodyOf() {
  const p = who(),
    fields: { [key: string]: FldValue } = {};
  for (const f of sends()) fields[f.k] = f.v;
  return {
    kind: S.kind,
    person: {
      id: p.id != null ? String(p.id) : crmNo(p) || str(p.name),
      name: str(p.name) || null,
      linkedin: linkOf(p) || null,
      crmId: crmNo(p) || null
    },
    fields,
    leftOut: leftOut()
  };
}
export async function write() {
  keep();
  if (S.phase === "writing" || !enabled() || !sends().length || missingNeed()) return;
  const body = bodyOf();
  S.sent = Object.keys(body.fields).length;
  S.phase = "writing";
  S.edit = null;
  draw();
  /* the panel was closed, and maybe opened on someone else, before the CRM answered */
  const { F } = S,
    left = () => !S.open || S.F !== F;
  let r: Response;
  let b: WriteAnswer | null;
  try {
    r = await fetch(PATH, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(body)
    });
    b = await r.json().catch(() => null);
  } catch (e) {
    if (left()) return;
    S.phase = "failed";
    S.reason = "The server did not answer";
    return draw();
  }
  if (left()) return;
  b = b || {};
  if (r.status === 200 && b.written === true && b.crmId != null) {
    S.phase = "written";
    S.crmId = String(b.crmId);
  } else if (r.status === 200 && b.available === false) {
    S.phase = "off";
    S.reason = str(b.reason) || "Writing to the CRM is switched off on this server";
  } else if (r.status === 409 && b.exists === true) {
    S.phase = "exists";
    S.crmId = b.crmId != null ? String(b.crmId) : "";
  } else if (r.status === 422) {
    S.phase = "refused";
    S.reason = str((b.error && b.error.message) || b.reason) || "No reason given";
    S.field = (b.error && b.error.field) || b.field || null;
  } else {
    S.phase = "failed";
    S.reason = `The server answered ${r.status}${b.error && b.error.message ? ": " + str(b.error.message) : ""}`;
  }
  draw();
}

/* ---------- what a control does ---------- */
/** keeps what is typed in the field being changed */
function keep() {
  const f = get(S.edit),
    t = S.text.trim();
  S.edit = null;
  if (!f) return;
  if (f.chips)
    f.v = t
      ? t
          .split(",")
          .map(x => x.trim())
          .filter(Boolean)
          .map(x => {
            if (f.k !== "langs") return x;
            const m = x.match(/^(\S+)\s+(.*)$/);
            return m ? [m[1], m[2]] : [x, ""];
          })
      : [];
  else if (f.role) {
    const [title, company] = t.split(",").map(x => x.trim());
    f.v = { ...f.v, title: title || f.v.title, company: company || f.v.company };
  } else f.v = t;
  if (S.phase === "refused" && S.field === f.k) S.field = null;
}
/** changes the panel, after what is being typed was kept */
function act(change: () => void) {
  if (locked()) return;
  keep();
  change();
  draw();
}
export const save = () => act(() => {});
export const choose = (on: boolean) => act(() => (S.choose = on));
export const send = (f: Fld, on: boolean) => act(() => (f.on = on));
export const change = (f: Fld) =>
  act(() => {
    S.edit = f.k;
    S.text = vtext(f);
    f.on = true;
  });
export function drop() {
  S.edit = null;
  draw();
}
export const asNote = () => open({ ...who(), crmId: S.crmId ?? undefined }, { ...S.opts, kind: "note" });

/* ---------- open and close ---------- */
async function show() {
  try {
    const { openPanel } = await import("./crm-write/panel.tsx");
    if (S.open) panel ??= openPanel();
  } catch {
    S.open = false;
    APP.toast("This did not load. Reload the page to try again.");
  }
}
function open(person: Person | null | undefined, opts?: WriteOpts) {
  if (!person || typeof person !== "object") return false;
  const o = opts || {};
  let kind = o.kind && ["candidate", "note", "state"].includes(o.kind) ? o.kind : crmNo(person) ? "note" : "candidate";
  if (kind === "candidate" && crmNo(person))
    kind = "note"; /* a person already in CRM gets a note or a state change, never a second record */
  if (dnc(person)) kind = "note"; /* Do not contact: a note only */
  Object.assign(S, {
    open: true,
    kind,
    person,
    opts: o,
    F: fieldsOf(kind, person, o),
    choose: false,
    edit: null,
    phase: "review",
    reason: "",
    field: null,
    crmId: null,
    sent: 0
  });
  if (panel) draw();
  else void show();
  readServer();
  return true;
}
export function close() {
  S.open = false;
  S.edit = null;
  panel?.close();
  panel = null;
  return true;
}

/* a click on any element carrying data-crm-write opens the panel for its person */
function personOfEl(el: HTMLElement) {
  const K = APP,
    a = el.getAttribute("data-crm-person");
  if (K && K.P && a != null && a !== "" && K.P[+a]) return K.P[+a];
  if (K && K.P && typeof K.arg === "function") {
    const i = K.arg("p");
    const j = i == null || i === "" ? 0 : +i;
    if (K.P[j]) return K.P[j];
  }
  return null;
}

export const AppCrmWrite = {
  version: "1",
  open,
  close,
  isOpen: () => S.open,
  body: (): WriteBody | null => (S.open ? bodyOf() : null),
  phase: () => (S.open ? S.phase : "rest")
};

/** What this file does when the page loads: main.ts calls it once, in the page's order. */
export function start() {
  document.addEventListener("click", e => {
    const el = near(e, "[data-crm-write]");
    if (!el || (el instanceof HTMLButtonElement && el.disabled)) return;
    const p = personOfEl(el);
    if (!p) return;
    e.preventDefault();
    e.stopPropagation();
    open(p, {
      kind: el.getAttribute("data-crm-write") || undefined,
      need: el.getAttribute("data-crm-need") || undefined
    });
  });
}
