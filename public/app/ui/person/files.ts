/* A person's own files (their CV, a competence file), kept by the app: the list is read once per visit, the bytes on a click. A click on a
   file opens the viewer of need-doc.ts in a pop-up over the page. Only with the copy of the CRM, never in the sample. */
import { APP } from "../../_kit/app.ts";
import { O01COPY } from "../copy.ts";
import { must } from "../dom.ts";
import type { NeedDoc } from "../need-doc.ts";
import { changed } from "./live.ts";
import type { FileSlot, PFile } from "./types.ts";

const API = "/api/v3/copy/person/",
  slots: { [person: string]: FileSlot } = {},
  MIME = {
    pdf: "application/pdf",
    doc: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    slides: "application/vnd.openxmlformats-officedocument.presentationml.presentation"
  };
/** the kinds of file, and the order they are shown in */
export const KIND = {
  slides: { word: "PowerPoint", icon: "presentation" },
  pdf: { word: "PDF", icon: "file-text" },
  doc: { word: "Word", icon: "file-type" }
};
const ORDER = Object.keys(KIND);
export const kindOf = (f: PFile) => {
  const t = String(f.type || (/\.([a-z0-9]+)$/i.exec(f.name || "") || [])[1] || "").toLowerCase();
  return t === "pdf" ? "pdf" : t === "pptx" || t === "ppt" ? "slides" : "doc";
};
/** "CV", "Competence file"; a second one of a name is "CV 2" */
export function labels(files: PFile[]) {
  const seen = new Map<string, number>();
  return files.map(f => {
    const l = kindOf(f) === "slides" ? "Competence file" : String(f.label || "File").trim() || "File",
      n = (seen.get(l) ?? 0) + 1;
    seen.set(l, n);
    return n > 1 ? `${l} ${n}` : l;
  });
}

const read = (id: string) =>
  fetch(`${API}file?id=${encodeURIComponent(id)}`, { credentials: "same-origin" }).then(r => {
    if (!r.ok) throw new Error(`read ${r.status}`);
    return r;
  });
/** a failed read stays failed until "Try again" */
async function load(person: string) {
  slots[person] = { st: "wait", files: [] };
  try {
    const r = await fetch(`${API}files?person=${encodeURIComponent(person)}`, { credentials: "same-origin" }),
      j = r.ok ? await r.json() : null;
    if (!Array.isArray(j?.files)) throw new Error("no list");
    const files: PFile[] = j.files.filter((f: PFile | null) => f?.id);
    slots[person] = {
      st: "ok",
      files: files.sort((a, b) => ORDER.indexOf(kindOf(a)) - ORDER.indexOf(kindOf(b)))
    };
  } catch {
    slots[person] = { st: "fail", files: [] };
  }
  changed();
}
/** the files of a person, asked at the first call; null where there is no copy */
export function filesOf(person: string): FileSlot | null {
  if (O01COPY?.mode !== "real" || !person) return null;
  if (!slots[person]) void load(person);
  return slots[person];
}
export function readAgain(person: string) {
  void load(person);
  changed();
}

/* ---- the download ---- */

export const busy = new Set<string>();
/** the file under its own name; while it is on its way a second click starts nothing */
export async function download(id: string, name: string) {
  if (!id || busy.has(id)) return;
  busy.add(id);
  changed();
  const nm = (name || "file").replace(/[\\/:*?"<>|]+/g, " ").trim() || "file";
  try {
    const url = URL.createObjectURL(await (await read(id)).blob()),
      a = document.createElement("a");
    a.href = url;
    a.download = nm;
    a.hidden = true;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch {
    APP.toast(`${nm} could not be downloaded. Try again.`);
  }
  busy.delete(id);
  changed();
}

/* ---- the viewer ---- */

type Viewer = { over: HTMLElement; person: string; id: string; doc: { destroy(): void; close(): void } | null };
let viewer: Viewer | null = null;
/** takes the pop-up away; the focus goes back to the line of the file */
function shut(back: boolean) {
  const v = viewer;
  viewer = null;
  if (!v) return;
  v.doc?.destroy();
  v.over.remove();
  if (back)
    document
      .querySelector<HTMLElement>(`[data-fl-open="${CSS.escape(v.id)}"][data-fl-person="${CSS.escape(v.person)}"]`)
      ?.focus();
}
function view(doc: NeedDoc, person: string, id: string) {
  const files = slots[person]?.files ?? [];
  if (!files.length) return;
  shut(false);
  const over = document.createElement("div");
  over.className = "o01ov o01fl-ov";
  over.setAttribute("popover", "manual");
  const slot = document.createElement("div");
  slot.className = "o01fl-slot";
  over.append(slot);
  document.body.append(over);
  over.showPopover();
  const v: Viewer = { over, person, id, doc: null };
  viewer = v;
  over.addEventListener("pointerdown", e => {
    if (e.target === over) v.doc?.close();
  });
  v.doc = doc.openFiles({
    id: `person.${person}`,
    files: files.map(f => ({
      id: f.id,
      name: f.name,
      mime: MIME[kindOf(f)],
      size: f.size,
      read: () =>
        read(f.id)
          .then(r => r.arrayBuffer())
          .then(b => new Uint8Array(b))
    })),
    key: id,
    slot: must(over, ".o01fl-slot", HTMLElement),
    K: APP,
    onChange: (what: string, d: { [key: string]: unknown } | undefined) => {
      if (what === "viewer-open" && typeof d?.key === "string" && d.key) v.id = d.key;
      if (what === "viewer-close" && viewer === v) setTimeout(() => shut(true), 0);
    }
  });
  if (!v.doc) shut(true);
}
/** opens a file of a person; the list is read first when it is not there yet */
export async function openFile(person: string, id: string) {
  /* the viewer is a large file: it comes with the first file opened */
  const [viewerFile] = await Promise.all([
    import("../need-doc.ts").catch(() => null),
    slots[person]?.st !== "ok" && load(person)
  ]);
  if (viewerFile) view(viewerFile.O01NEEDDOC, person, id);
  else APP.toast("The file viewer did not load. Try again.");
}
/** Escape closes the viewer first: each screen that shows files asks this in its own esc() */
export function esc() {
  const v = viewer;
  if (!v) return false;
  v.doc?.close();
  if (viewer === v) shut(true);
  return true;
}
