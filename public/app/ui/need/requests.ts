/* The open requests of the CRM that an empty need can start from. They stand inside the need's document (need-doc.ts), which holds
   HTML text, so this part is text too: the list with its search, "Use" on a request, and the line that takes it back. */
import type { App, Need, Needs } from "../../../../src/screen-types.ts";
import { near } from "../dom.ts";
import { copyAsk, copyLine, heldIds } from "../crm-copy.ts";
import { requestsWait } from "../crm-requests.ts";
import { O01LOGO } from "../data.ts";
import type { Said } from "../not-connected.ts";
import type { CopyLine } from "../screen-need.ts";
import { sampleText } from "../newneed/copy.ts";
import { isReal, markRead, snapshot } from "./facts.ts";

type State = {
  st: "idle" | "wait" | "ok" | "off";
  list: CopyLine[];
  total: number;
  q: string;
  shown: CopyLine[];
};
const fresh = (): State => ({ st: "idle", list: [], total: 0, q: "", shown: [] });
let S = fresh();
/** the need just filled from a request, and what it held before */
let used: { n: Need; before: Partial<Need>; had: string[] } | null = null;

const sampleId = (r: CopyLine) =>
    `sample-${String(r.t || "")
      .toLowerCase()
      .replace(/\W+/g, "-")}`,
  many = (n: number) => n.toLocaleString("en-US");

export function resetRequests() {
  S = fresh();
  used = null;
}

function rows(X: Needs, n: Need) {
  const held = new Set(X.needs.map(x => x.boId).filter(Boolean)),
    q = S.q.toLowerCase(),
    all: CopyLine[] = isReal()
      ? S.list.filter(r => !held.has(r.id ?? null))
      : X.crm.filter(b => !b.on && (b.id || sampleId(b)) !== n.boId);
  return all.filter(r => `${r.t} ${r.c}`.toLowerCase().includes(q));
}

const button = (attrs: string, words: string, size = "xs") =>
  `<button type="button" class="btn ${size}" ${attrs}>${words}</button>`;
/** the line of missing.tsx as text, for the document */
let press: (() => void) | undefined;
function saidHtml(K: App, { kind, icon, words, act }: Said) {
  press = act?.press;
  const to = act?.connect ? `data-nc-connect="${act.connect}"` : "data-s-rqact";
  const does = act
    ? button(`${to} aria-label="${K.esc(act.name ?? act.says)}" ${act.busy ? "disabled" : ""}`, act.says, "sm")
    : "";
  return `<div class="nc-line" data-nc>${K.ic(kind ? "unplug" : icon)}<span>${K.esc(words)}</span>${does}</div>`;
}
function listHtml(K: App, X: Needs, n: Need, el?: HTMLElement) {
  if (isReal() && S.st === "wait")
    return `<div class="o01nt-rq sk"><span class="o01nt-sk r"></span><span class="t"><span class="o01nt-sk" style="width:46%"></span><span class="o01nt-sk s" style="width:30%"></span></span></div>`.repeat(
      3
    );
  if (isReal() && S.st === "off")
    return `<p class="o01nt-rqm">${K.ic("cloud-off")}<span>The CRM copy did not answer.</span></p>`;
  const all = rows(X, n);
  S.shown = all.slice(0, 3);
  const wait =
    isReal() && !all.length && !S.q && el
      ? requestsWait(
          "#view [data-s-rqbox]",
          () => load(K, X, n, el, true),
          () => paint(K, X, n, el)
        )
      : null;
  if (wait) return saidHtml(K, wait);
  if (!all.length)
    return `<p class="o01nt-rqm">${K.ic("database")}<span>${S.q ? "No open request matches." : "No open request in the CRM."}</span></p>`;
  const lines = S.shown.map(
      (r, i) =>
        `<div class="o01nt-rq" data-s-rq style="--i:${i}">${O01LOGO(K, { client: r.c || "?", domain: "", tone: "soft" }, "sm")}<span class="t"><b>${K.esc(r.t || "Untitled request")}</b><small>${K.esc([r.c || "No client in the CRM", String(r.d || "").replace(/^Received /, "")].filter(Boolean).join(" · "))}</small></span>${button(`data-s-use="${i}"`, "Use")}</div>`
    ),
    total = isReal() ? S.total : X.crm.filter(b => !b.on).length;
  return `${lines.join("")}<div class="o01nt-act">${button('data-go="o01-needs"', `See all ${many(Math.max(total, all.length))}${K.ic("arrow-up-right")}`)}</div>`;
}

const part = (K: App, X: Needs, n: Need, more: boolean) =>
  `<div class="o01rf-rq" data-s-rqslot>${more ? `<small class="o01rf-more">Or use another request</small>` : `<label class="o01nt-fld wide">${K.ic("search")}<input data-s-rqf autocomplete="off" spellcheck="false" placeholder="Find a CRM request by title or client" value="${K.esc(S.q)}"></label>`}<div class="o01nt-rqs" data-s-rqbox>${listHtml(K, X, n)}</div></div>`;

/** what the document writes over the job text of a need just filled from a request */
export const filledNote = (K: App, X: Needs, n: Need) =>
  used?.n === n
    ? `<div class="ned-fill" data-s-filled>${K.ic("sparkles")}<span>Filled from the CRM request.</span><a data-s-undo role="button" tabindex="0">Undo</a></div>${part(K, X, n, true)}`
    : "";

function paint(K: App, X: Needs, n: Need, el: HTMLElement) {
  const box = el.querySelector("[data-s-rqbox]");
  if (!box) return;
  box.innerHTML = listHtml(K, X, n, el);
  K.icons();
}

/** the document's "From a CRM request" is picked (or another start is): the requests open in its slot */
export function openSlot(K: App, X: Needs, n: Need, el: HTMLElement, way: string | undefined, slot?: Element | null) {
  const starts = el.querySelector(".ned-starts");
  let box = slot?.isConnected ? slot : starts?.parentElement?.querySelector(":scope > [data-rf-slot]");
  if (!box && starts) {
    box = document.createElement("div");
    box.className = "ned-slot";
    box.setAttribute("data-rf-slot", "");
    starts.after(box);
  }
  if (!box) return;
  box.innerHTML = way === "crm" ? part(K, X, n, false) : "";
  paint(K, X, n, el);
  K.icons();
  const field = box.querySelector("[data-s-rqf]");
  if (field instanceof HTMLElement) field.focus();
}

/** reads the open requests of the CRM copy once, without those that are a need already */
export async function load(K: App, X: Needs, n: Need, el: HTMLElement, anew = false) {
  if (!isReal() || (S.st !== "idle" && !anew)) return;
  const mine = S,
    held = heldIds(X);
  mine.st = "wait";
  const r = await copyAsk("POST", "/requests", { open: true, limit: 20, ...(held.length ? { exclude: held } : {}) });
  /* a copy that was never made has no request: crm-requests.ts says why */
  if (!r?.empty && (!r || r.available === false || !Array.isArray(r.requests))) mine.st = "off";
  else {
    mine.list = (r.requests ?? []).map(copyLine);
    mine.total = Number(r.total) || mine.list.length;
    mine.st = "ok";
  }
  if (mine === S) paint(K, X, n, el);
}

/** the clients of the open requests, to say that a typed name is one of the CRM's */
export const clientNames = (X: Needs) => (isReal() ? S.list : X.crm).map(r => r.c);

const TAKEN = [
  "need",
  "client",
  "clientTeam",
  "boId",
  "place",
  "jobText",
  "started",
  "domain",
  "tone",
  "col",
  "bq",
  "edits",
  "contact"
] as const;

async function use(K: App, X: Needs, n: Need, r: CopyLine, refresh: () => void) {
  used = { n, before: Object.fromEntries(TAKEN.map(k => [k, n[k]])), had: Object.keys(n) };
  const known = X.needs.find(x => x !== n && x.client && x.client === r.c);
  delete n.bq;
  delete n.edits;
  Object.assign(n, { need: r.t || "New need", client: r.c || "No client", started: true, boId: r.id || sampleId(r) });
  if (r.place) n.place = r.place;
  if (r.team && !n.clientTeam) n.clientTeam = r.team;
  if (known)
    Object.assign(n, {
      domain: known.domain || "",
      tone: known.tone || "soft",
      col: known.col || n.col,
      clientTeam: n.clientTeam || known.clientTeam || ""
    });
  if (!isReal()) {
    /* a request of the sample brings its own text */
    const text = sampleText(X.crm.indexOf(r));
    if (text) n.jobText = String(text);
    else delete n.jobText;
  }
  X.save("needs");
  const id = isReal() && r.id ? String(r.id) : null;
  if (id) markRead(id, "wait");
  K.redraw();
  if (!id) return;
  const res = await copyAsk("GET", `/request?id=${encodeURIComponent(id)}`),
    q = res?.available !== false && res?.request;
  markRead(id, q ? "ok" : "fail");
  if (q && n.boId === r.id) {
    n.bq = snapshot(q);
    if (q.place && typeof q.place === "string") n.place = n.place || q.place;
    if (q.text) n.jobText = String(q.text);
    X.save("needs");
    refresh();
  }
  K.redraw();
}

function undo(K: App, X: Needs) {
  if (!used) return;
  const { n, before, had } = used;
  used = null;
  Object.assign(n, before);
  for (const k of TAKEN) if (!had.includes(k)) Reflect.deleteProperty(n, k);
  X.save("needs");
  K.redraw();
}

/** the clicks and the typing of this part, inside the element of the document */
export function wire(K: App, X: Needs, n: Need, el: HTMLElement, refresh: () => void) {
  el.addEventListener("input", e => {
    if (!(e.target instanceof HTMLInputElement) || !e.target.matches("[data-s-rqf]")) return;
    S.q = e.target.value;
    paint(K, X, n, el);
  });
  el.addEventListener("click", e => {
    const b = near(e, "[data-s-use],[data-s-undo],[data-s-rqact]");
    if (!b) return;
    if (b.hasAttribute("data-s-rqact")) return press?.();
    if (b.dataset.sUse == null) return undo(K, X);
    const r = S.shown[Number(b.dataset.sUse)];
    if (r) use(K, X, n, r, refresh);
  });
}
