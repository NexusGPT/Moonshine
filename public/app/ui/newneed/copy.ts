/* The CRM of a new need: the clients and the open requests of the app's copy of it, and the request the need is made from. In the sample the
   requests are invented and carry their own text. */
import type { Needs } from "../../../../src/screen-types.ts";
import { APP } from "../../_kit/app.ts";
import { copyAsk, copyLine, heldIds } from "../crm-copy.ts";
import { requestsRead, requestsWait } from "../crm-requests.ts";
import { O01X } from "../data.ts";
import { notReady } from "../not-connected.ts";
import type { CopyBody, CopyRequest } from "../screen-need.ts";
import { read } from "./read.ts";
import { S, addTeam, again, asked, draw, putText, real, request, shown, teamsOf } from "./state.ts";
import { guessTitle } from "./text.ts";
import type { Request } from "./types.ts";
import { takeOver } from "./weights.ts";

type Row = Request & { client?: undefined; manager?: string };
export type CrmClient = {
  id: string | null;
  name: string;
  sector: string;
  said: string;
  isClient: boolean;
  picture: string | null;
};
type List<T> = {
  list: T[];
  total: number;
  q: string;
  /** only the requests the signed-in person manages */
  mine: boolean;
  busy: boolean;
  done: boolean;
  err: string | null;
};
const blank = <T>(): List<T> => ({ list: [], total: 0, q: "", mine: false, busy: false, done: false, err: null });
export const requests = blank<Row>();
export const crmClients = blank<CrmClient>();
/** the text of the picked request, as it is read */
export const reading: { busy: boolean; err: string | null } = { busy: false, err: null };

const PAGE = 20;
type ListedRequest = CopyRequest & { hasText?: boolean; manager?: { id?: string | number } | null };
const rowOf = (l: ListedRequest): Row => {
  const { id, t, c, d, place, team } = copyLine(l);
  return {
    id: id == null ? null : String(id),
    t,
    c,
    d,
    place: place ?? null,
    team: team ?? "",
    noText: l?.hasText === false,
    manager: String(l?.manager?.id ?? "")
  };
};
/** asks for one of the lists; an answer for words typed over meanwhile is asked again */
async function load<T>(
  to: List<T>,
  route: string,
  body: () => CopyBody,
  take: (a: { total?: unknown; [list: string]: unknown }) => T[] | null
) {
  if (to.busy) return false;
  Object.assign(to, { busy: true, err: null });
  draw();
  const { q, mine } = to,
    a = await copyAsk("POST", route, body());
  to.busy = false;
  if (q !== to.q || mine !== to.mine) return load(to, route, body, take);
  to.done = true;
  const list = a.empty ? [] : a.available === false ? null : take(a);
  if (list) Object.assign(to, { list, total: Number(a.total) || list.length });
  else {
    to.err = a.reason || "The copy did not answer";
    /* the reason may name a setting: it is for the console, the page says only that nothing answered */
    console.info(`[app new need] CRM copy: ${to.err}`);
  }
  return true;
}
/** no CRM is connected: there is no request to look for */
export const noCrm = () => real() && notReady("crm");
/** why there is no request to list, when the CRM or its copy is the reason */
export const noRequests = () =>
  real() && (noCrm() || (!requests.q && !requests.list.length && requests.done && !requests.busy && !requests.err))
    ? requestsWait("#view .nn", () => Promise.all([loadRequests(), loadClients()]), draw)
    : null;
/** the open requests that are no need yet, twenty at a time */
export async function loadRequests(more = false) {
  requestsRead();
  const X = O01X,
    held = heldIds(X);
  const got = await load<Row>(
    requests,
    "/requests",
    () => ({
      open: true,
      /* the copy is not asked for one person's requests: more are read, and parts.tsx shows theirs */
      limit: requests.mine ? 200 : PAGE,
      offset: more ? requests.list.length : 0,
      ...(requests.q ? { q: requests.q } : {}),
      ...(held.length ? { exclude: held } : {})
    }),
    a => (Array.isArray(a.requests) ? [...(more ? requests.list : []), ...a.requests.map(rowOf)] : null)
  );
  if (got && !(shown() && pickFirst(X))) draw();
}
type CopyClient = {
  id?: string | number;
  name?: string;
  sector?: string;
  needs?: number;
  openNeeds?: number;
  logo?: unknown;
  town?: string | null;
  state?: { label?: string | null } | null;
};
const isPicture = (v: unknown): v is string => typeof v === "string" && /^(https?:|data:image\/)/.test(v);
const pictureOf = (logo: CopyClient["logo"]) =>
  isPicture(logo) ? logo : logo && typeof logo === "object" ? (Object.values(logo).find(isPicture) ?? null) : null;
const clientRow = (c: CopyClient): CrmClient => {
  const isClient = Number(c.needs) > 0 || Number(c.openNeeds) > 0;
  return {
    id: c.id == null ? null : String(c.id),
    name: c.name ?? "",
    sector: typeof c.sector === "string" ? c.sector.trim() : "",
    said: [isClient ? "Client in the CRM" : c.state?.label || "Company in the CRM", c.town].filter(Boolean).join(" · "),
    isClient,
    picture: pictureOf(c.logo)
  };
};
export async function loadClients() {
  await load<CrmClient>(
    crmClients,
    "/clients",
    () => ({ q: crmClients.q, limit: 50, offset: 0 }),
    a =>
      Array.isArray(a.clients)
        ? a.clients
            .map(clientRow)
            .filter(c => c.name)
            .sort((x, y) => Number(y.isClient) - Number(x.isClient))
        : null
  );
  draw();
}
/** the first lists, once for each new need */
export function loadCopy() {
  if (!real()) return;
  if (!requests.done && !requests.busy) loadRequests();
  if (!crmClients.done && !crmClients.busy) loadClients();
}
export const forgetRequests = () => Object.assign(requests, blank<Row>());
let typing: ReturnType<typeof setTimeout> | undefined;
export function mineOnly(mine: boolean) {
  requests.mine = mine;
  draw();
  loadRequests();
}
/** asks again 0.3 s after the last key */
export function find(which: "requests" | "clients", q: string) {
  if (which === "clients") {
    S.q = q;
    crmClients.q = q.trim();
  } else requests.q = q.trim();
  draw();
  if (!real()) return;
  clearTimeout(typing);
  typing = setTimeout(which === "clients" ? loadClients : loadRequests, 300);
}

/* ---- the request the need is made from ---- */

/** SAMPLE: the job descriptions of the invented requests; the first is the one of the sample's own need */
const TEXTS = [
  "",
  "Bid Manager for the grid projects of a grid operator. Five years or more in tenders for infrastructure or energy works. Works in Dutch and French. Knows the rules of public procurement.",
  "Project Planner for rail renewal works in Belgium. At least 3 years of planning on rail or civil works, with Primavera. French or Dutch.",
  "HSE Advisor for a construction group, on large building sites in Brussels. Five years in safety on construction sites. French, Dutch is a plus."
];
export const sampleText = (at: number) => (at === 0 ? (APP.D.need?.text ?? "") : (TEXTS[at] ?? ""));

const NONE = { req: null, reqObj: null, boId: null, place: null, reqNoText: false, carry: null };
/** what another client, request or source leaves behind: the drafted lines were of the text before */
const undrafted = () => {
  S.ac = S.ac.filter(c => c.isNew);
  Object.assign(S, { drafted: false, wby: null });
};
/** a request of the real CRM: its line at once, its text when the copy answers. One that is picked by itself leaves a typed title. */
export function pickRequest(X: Needs, r: Request, itself = false) {
  const { title, titled, team } = S;
  putText("");
  undrafted();
  Object.assign(S, NONE, {
    reqObj: { ...r },
    boId: r.id,
    place: r.place,
    pool: false,
    client: r.c || null,
    team: itself ? r.team || team : null,
    ...(itself && titled ? { title, titled } : { title: r.t, titled: false }),
    tab: "crm",
    tpl: null,
    file: false,
    picked: r.c || S.picked
  });
  takeOver();
  again();
  return readRequest(X);
}
/** the client's first open request, once per client: never over a text that is there, nor once the person cleared it */
export function pickFirst(X: Needs) {
  if (!real() || S.reqObj || S.pool || !S.client || S.picked === S.client || S.jd.trim() || S.file) return false;
  const held = new Set(X.needs.map(n => n.boId)),
    r = requests.list.find(x => x.c === S.client && !held.has(x.id));
  if (!r) return false;
  pickRequest(X, r, true);
  return true;
}
export async function readRequest(X: Needs) {
  const id = S.reqObj?.id;
  if (!id) return;
  const same = asked();
  Object.assign(reading, { busy: true, err: null });
  draw();
  const a = await copyAsk("GET", `/request?id=${encodeURIComponent(id)}`);
  if (!same() || S.reqObj?.id !== id) return;
  reading.busy = false;
  if (a.available === false || !a.request) {
    reading.err = a.reason || "The copy did not answer";
    return draw();
  }
  const n = rowOf(a.request),
    text = typeof a.request.text === "string" ? a.request.text : "";
  S.client = n.c || S.client;
  if (!S.titled) S.title = n.t || S.title;
  S.place = n.place;
  if (n.team && S.team == null && S.client) {
    addTeam(X, S.client, n.team);
    S.team = n.team;
  }
  S.reqNoText = !text.trim();
  /* typed while the copy was asked: it stays, and the CRM's own text is offered beside it */
  if (S.typed && S.jd.trim()) S.spare = S.reqNoText ? S.spare : { text, crm: true };
  else {
    putText(text);
    if (text.trim()) read();
  }
  again();
}
/** a request of the sample, with its text */
export function pickSample(X: Needs, at: number) {
  const r = X.crm[at],
    text = sampleText(at);
  putText(text);
  undrafted();
  Object.assign(S, NONE, {
    req: at,
    pool: false,
    client: r.c,
    team: at === 0 ? X.needs[0].clientTeam : (teamsOf(X, r.c)[0] ?? null),
    tab: "crm",
    tpl: null,
    file: false,
    title: r.t,
    titled: false
  });
  takeOver();
  again();
}
/** no request: with it go its client, its title and its text */
export function dropRequest(X: Needs) {
  const r = request(X);
  if (r && r.c === S.client) Object.assign(S, { client: null, team: null });
  if (r || S.carry) {
    if (!S.typed) putText("");
    if (!S.titled) S.title = "";
  }
  Object.assign(S, NONE, { max: 0, wby: null, tab: S.tab === "crm" ? "paste" : S.tab });
  Object.assign(reading, { busy: false, err: null });
  takeOver();
  again();
}

/* ---- the client ---- */

export function pickClient(X: Needs, name: string) {
  if (S.client === name && !S.pool) return;
  if (S.carry || (request(X) && request(X)?.c !== name)) {
    if (!S.typed) putText("");
    Object.assign(S, NONE);
  }
  Object.assign(S, { client: name, pool: false, team: teamsOf(X, name)[0] ?? null, wby: null });
  if (!request(X) && S.tab === "crm") S.tab = "paste";
  takeOver();
  if (!pickFirst(X)) again();
}
/** a client no need has yet, by the name typed in the search */
export function newClient(X: Needs) {
  const name = S.q.trim();
  if (!name) return;
  pickClient(X, name);
  find("clients", "");
}
export function pickPool() {
  if (!S.typed && request(O01X)) putText("");
  Object.assign(S, NONE, { pool: true, client: null, team: null, wby: null, tab: S.tab === "crm" ? "paste" : S.tab });
  takeOver();
  again();
}
export function pickTeam(X: Needs, team: string | null) {
  if (S.client && team) addTeam(X, S.client, team);
  Object.assign(S, { team, wby: null });
  takeOver();
  again();
}

/* ---- the text from a file or a ready-made one ---- */

/** SAMPLE: the firm's ready-made job descriptions */
export const READY = [
  {
    id: "t1",
    title: "Contract Manager, infrastructure",
    text: "Contract Manager for infrastructure projects in Belgium. Master in engineering or law. At least 5 years in contract management and claim management on rail or energy works. French and Dutch. Knows FIDIC."
  },
  {
    id: "t2",
    title: "Claim Manager, energy",
    text: "Claim Manager for energy grid projects. At least 8 years in claim management with contractors. Master degree. Dutch and English. Brussels or Antwerp."
  },
  {
    id: "t3",
    title: "Bid Manager",
    text: "Bid Manager for civil works. Five years or more in tenders and public procurement. French and Dutch. Based in Belgium."
  },
  {
    id: "t4",
    title: "Project Controller",
    text: "Project Controller for construction projects in Ghent. At least 3 years of cost control and planning with Primavera. Bachelor or Master. Dutch and English."
  }
];
const titled = (X: Needs, text: string, other: string) => {
  if (!S.titled) S.title = guessTitle(X, text) || other;
};
export function pickReady(X: Needs, id: string) {
  const r = READY.find(x => x.id === id);
  if (!r) return;
  putText(r.text);
  S.tpl = r.id;
  titled(X, r.text, r.title);
  again();
}
/** the text of a file as this computer reads it, "" when it is no text file; the first 20,000 signs */
export const textOf = async (f: File) => {
  if (!/^text\//.test(f.type) && !/\.(txt|md|text)$/i.test(f.name)) return "";
  return (await f.text().catch(() => "")).slice(0, 20000);
};
export async function takeFile(X: Needs, f: File) {
  const same = asked(),
    text = await textOf(f);
  if (!same()) return;
  S.file = { name: f.name, text: !!text.trim() };
  if (text.trim()) {
    putText(text);
    titled(X, text, S.title);
  }
  again();
}
/** the job description as it is typed: the title follows it until the person names the need */
export function type(X: Needs, text: string) {
  Object.assign(S, { jd: text, typed: true, fpres: null });
  if (!S.reading) S.ai = null;
  titled(X, text, S.title);
  again();
}
export function swapSpare() {
  if (!S.spare) return;
  const was = S.jd,
    { crm } = S.spare;
  putText(S.spare.text);
  S.typed = !crm;
  S.spare = was.trim() ? { text: was, crm: !crm && !!S.reqObj } : null;
  again();
}
