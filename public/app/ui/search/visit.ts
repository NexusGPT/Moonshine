/* What happens when the page opens and when its state changes: the sentence of the need it was opened for, what the window that opens starts
   from, and the files and CRM requests that are read into it. */
import type { App, CrmRequestRow } from "../../../../src/screen-types.ts";
import { boolFrom, prep } from "./lists.ts";
import { resetList } from "./manual.ts";
import { DET, FROM, foundOf, readNeed } from "./marks.ts";
import { newSession, read } from "./service.ts";
import { DR, EX, FILE, M, MST, SR, TAQ, WAYS, data, sentenceOf, forNeed, resetB, setDraft, way } from "./state.ts";

/** what an earlier visit kept, read once */
function kept(K: App) {
  if (M.hyd) return;
  const r = SR();
  M.hyd = 1;
  /* no invented draft for a signed-in person */
  if (data(K).real) M.bool = "";
  if (typeof r.bool === "string") M.bool = r.bool;
  if (Array.isArray(r.src)) M.src = new Set(r.src.filter(x => x === "LinkedIn" || x === "CRM"));
}

/** a need holds the box: its sentence, nothing read in it yet */
export function host(K: App, key: string, text = sentenceOf(key)) {
  kept(K);
  DR.for = DR.shown = key;
  if (text) setDraft(key, text);
  M.q = text;
  M.last = undefined;
  newSession();
}

/** New search opens for a need and reads `text` at once; with no text it runs the criteria the need has */
export function openFor(K: App, key: string, text: string) {
  if (text) setDraft(key, text);
  Object.assign(DR, { for: key, at: Date.now(), run: true });
  K.go("o01-search");
  const st = text ? "loaded" : "manual";
  if (K.state() !== st) K.setState(st);
}

/** the box comes on screen: the draft of the need it was opened for, nothing open and nothing read but what "Full screen" brings along */
export function arrive(K: App) {
  kept(K);
  const keep = DR.keep;
  /* no click asked for it: opened by its address or by a key, so for no need */
  if (!DR.at && !keep) DR.for = null;
  DR.at = 0;
  DR.keep = false;
  DR.shown = DR.for;
  M.q = sentenceOf(DR.for);
  M.last = undefined;
  resetB();
  EX().clear();
  if (!M.reading && !keep) M.read = null;
  if (M.q.trim() && M.svc?.text !== M.q) read(M.q, true);
}

/** the state the address asks for: a window that opens starts from what it is about */
export function enter(K: App, st: string) {
  const X = data(K);
  X.sgFor = forNeed(X);
  if (st === "file" && !M.file) M.file = X.real ? null : FILE;
  if (st === M.last) return;
  M.last = st;
  const w = way(st);
  if (st !== "loaded") {
    resetB();
    if (!M.reading) M.read = null;
  }
  if (st === "boolean" && !M.bool.trim()) M.bool = boolFrom(M.q);
  if (w === "manual") {
    prep(X);
    M.grp = MST[st] || M.openGrp || "titles";
    M.openGrp = null;
    M.ff = "";
    M.sec = new Set(["main", X.groups.find(g => g.id === M.grp)?.sec ?? "main"]);
    resetList(TAQ[st] || "", st in TAQ);
  }
  if (st === "jd") openJd(K);
  if (st === "file" && M.file?.text) readNeed(M.file.text, K.redraw);
}

/** a start window closes back to where it was opened: the need, or this page */
export function closeWay(K: App) {
  if (K.nsxClose) return K.nsxClose();
  const from = K.arg("from") || "";
  if (/^need/.test(from) && K.arg("state") === way(K.state()))
    return K.go("o01-need", from === "need-searches" ? "tab=searches" : "");
  K.setState("loaded");
}
export const isWay = (st: string) => WAYS.some(w => w[0] === way(st));

/* ---- the open requests of the CRM, in the window Job description ---- */
const post = async (route: string, body: object) => {
  const r = await fetch("/api/v3/copy/" + route, {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  return r.ok ? r.json() : null;
};

export function openJd(K: App) {
  const X = data(K);
  if (X.real && M.jd === "crm" && !M.bo) readRequests(K);
  if (M.jd === "paste" && !M.ai) markJd(M.jdq ?? "");
}

/** the open requests, from the app's copy of the CRM; from the CRM itself when there is no copy */
export function readRequests(K: App) {
  const X = data(K),
    show = (bo: NonNullable<typeof M.bo>) => {
      M.bo = bo;
      K.redraw();
    };
  show({ st: "wait", rows: [], on: null });
  post("requests", { open: true, limit: 50, offset: 0, sort: "received", dir: "desc" })
    .catch(() => null)
    .then(async r => {
      if (r && r.available !== false && Array.isArray(r.requests))
        return show({ st: "ok", rows: r.requests.map(X.crm.asRequest), on: null, copy: true });
      const live = await X.crm.needs({ state: "open" });
      show(
        live && live.available === false
          ? { st: "down", reason: live.reason, rows: [] }
          : { st: "ok", rows: (live?.needs || []).map(X.crm.asRequest), on: null }
      );
    });
}

const requestText = (K: App, row: CrmRequestRow) => {
  const live = () => data(K).crm.need(row.id);
  return M.bo?.copy
    ? fetch("/api/v3/copy/request?id=" + encodeURIComponent(String(row.id)), { credentials: "same-origin" })
        .then(r => (r.ok ? r.json() : null))
        .catch(() => null)
        .then(j => (j?.request ? { need: { text: String(j.request.text || "") } } : live()))
    : live();
};
/** the text of one request goes into the part Paste; a pick made since wins */
export function pickRequest(K: App, i: number) {
  const bo = M.bo,
    row = bo?.rows[i];
  if (!bo || !row) return;
  bo.on = i;
  bo.text = undefined;
  K.redraw();
  requestText(K, row).then(r => {
    if (M.bo !== bo || bo.on !== i) return;
    if (r && r.available === false) M.bo = { ...bo, st: "down", reason: r.reason };
    else {
      bo.text = r?.need?.text || "";
      M.jdq = bo.text;
      markJd(M.jdq);
      M.jd = "paste";
    }
    K.redraw();
  });
}

/** what the page's own reading finds in the text of a job description, until the AI is asked */
function markJd(text: string) {
  M.ai = { key: text.slice(0, 200) + text.length, found: foundOf(text), off: false, local: true };
}
let later: ReturnType<typeof setTimeout> | undefined;
export function typeJd(K: App, text: string) {
  M.jdq = text;
  clearTimeout(later);
  later = setTimeout(() => {
    readNeed(text, K.redraw);
    K.redraw();
  }, 600);
}

/* ---- a file or a long pasted text, in the place of the sentence ---- */
/** what a file button takes: the files whose text is read here */
export const TEXT_FILES = ".txt,.md,.text";
export const isText = (f: Pick<File, "name" | "type">) => /^text\//.test(f.type) || /\.(txt|md|text)$/i.test(f.name);
const showFile = (K: App) => (K.state() === "file" ? K.redraw() : K.setState("file"));

/** a text file is read; another kind is named and not read here */
export async function takeFile(K: App, f: File) {
  const kind = (/\.([a-z0-9]{1,5})$/i.exec(f.name)?.[1] ?? "file").toUpperCase(),
    file: NonNullable<typeof M.file> = {
      name: f.name.slice(0, 120) || "File",
      meta: `${kind} · ${Math.max(1, Math.round(f.size / 1024))} KB`,
      ic: "file-text",
      unread: !isText(f)
    };
  M.file = file;
  M.ai = null;
  if (isText(f)) {
    file.text = (await f.text().catch(() => "")).slice(0, 6000);
    file.unread = !file.text.trim();
  }
  if (M.file !== file) return;
  M.last = undefined;
  showFile(K);
}
export function takePaste(K: App, text: string) {
  M.file = { name: "Pasted text", meta: `${text.trim().split(/\s+/).length} words`, ic: "clipboard", text };
  M.ai = null;
  M.last = undefined;
  showFile(K);
}

/** the six fields a file or a job description can hold, and whether it does */
export const fileFinds = (K: App) => {
  const X = data(K),
    given = M.file && (M.file.text || M.file.unread);
  return DET.map(([label, icon]) => ({
    label,
    icon,
    found: given ? !!M.ai?.found.includes(label) : !!X.groups.find(g => g.id === FROM[label])?.inc.length
  }));
};
