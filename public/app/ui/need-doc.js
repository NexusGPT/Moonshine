/* The document of one need (page 6A, Brief tab). Plain JavaScript, no framework. REALLY good and REALLY reactive"; "amazing micro animation and
   interaction and transition EVERYWHERE and really fast"; "all the viewing of files and all".

   The contract with the page (frozen):
     O01NEEDDOC = { mount(el, ctx), unmount(el), addNote(needId, text, tag), notes(needId), count(needId) }
     ctx = { K, X, need, readOnly, onChange(kind) }
   documentId(need) keeps existing keys and separates later needs with the same client and title.
   onChange kinds: "edit" (the document changed, sent once the save is due), "saving", "saved", "note", "file", "criteria", "viewer" (detail {mode}),
     "start" (detail {way: crm | paste | write, slot}: a person chose a way to start an empty need), "notes-all" (the person asked for every note),
     "calibrate" (calibration finished), "reorder".
   Also exported (not part of the frozen contract): state(needId) = "idle" | "saving" | "saved" | "memory".

   Saved as one document under "needdoc.<need id>" through AppStore: { blocks: [...], notes: [...], files: [...] }. The bytes of a file
   are not in that document (a stored document stays under 1 MB): each file is cut into pieces of 600 000 characters kept under
   "needdoc-f.<need id>.<file id>.<n>". Sample mode (nostore=1) keeps everything in memory and writes nothing.
   Motion: transform and opacity only, one easing, nothing re-animates on a redraw (only the element that changed plays). */
/** @import { App, Criterion, Need, Needs, ReadNeedAnswer } from "../../../src/screen-types.ts" */
/** @typedef {{ x: string, s: number, o: number }} DocLine one line of a job text: the line, the paragraph it came from, where it starts in it */
/** @typedef {{ x: string, m: string, s: number, o: number }} DocItem one entry of a list found in a job text (m: its mark) */
/** @typedef {{ k: "title" | "intro" | "p", x: string, s: number, o: number } | { k: "list", items: DocItem[] }} DocShape */
/** @typedef {{ id: string, text: string, done: boolean }} DocAction an action point of a recording */
/** @typedef {{ x: string, c: boolean, id?: string }} DocTodo a to-do of a note (and the older form of an action point) */
/** @typedef {{
 *   id: string, t: string, x?: string, c?: boolean, fid?: string,
 *   link?: string, source?: string, externalId?: string | null, title?: string, startedAt?: string, durationSec?: number,
 *   summary?: string, actions?: DocAction[], syncedAt?: string | number | null,
 *   todos?: DocTodo[], date?: string, len?: string
 * }} DocBlock one block of the document (t: its kind) */
/** @typedef {{
 *   id: string, who: string, at: string, text: string, tag: string, by?: string, uid?: string | null, title?: string,
 *   recorder?: boolean, link?: string, todos?: DocTodo[]
 * }} DocNote */
/** @typedef {{
 *   id: string, name: string, kind: string, size: number, mime?: string, n?: number, at?: string, by?: string, ready?: boolean,
 *   read?: () => Promise<Uint8Array<ArrayBuffer>>
 * }} DocFile */
/** @typedef {{ blocks: DocBlock[], notes: DocNote[], files: DocFile[], start?: string }} Doc the document of one need, as stored */
/** @typedef {{ [key: string]: unknown; slot?: Element | null; way?: string }} Detail what an onChange call carries */
/** @typedef {{
 *   K?: App, X: Needs | null, need: Partial<Need>, readOnly?: boolean, onChange?: (kind: string, detail?: Detail) => void,
 *   viewerOnly?: { files: DocFile[], slot: HTMLElement | null }, jobNote?: () => string, noCriteria?: () => boolean
 * }} Ctx what the page hands to mount */
/** @typedef {{ name?: string, what?: string, def?: string, type?: string, assess?: string, quote?: string, origin?: string, weight?: number | string }} AiCriterion a criterion drafted by the read-need answer */
/** @typedef {HTMLElement & { __ro?: ResizeObserver, __h?: string }} BtView the drawn view of the job text */
/** @typedef {{ name: string, must?: boolean, what?: string, def?: string }} CcRow a criterion as the draft dialog lists it */
/** @typedef {{ k: string, l: string, h: string, g: string, kw: string }} SlashItem */
/** @typedef {{
 *   el: HTMLElement, t: HTMLElement, b: DocBlock, pos: number, q: string, sel: number, items: SlashItem[],
 *   update(t2: HTMLElement, b2: DocBlock, p2: number, q2: string): void,
 *   moveHl?: (instant?: boolean) => void, place?: () => void, off?: () => void
 * }} Menu the open slash menu */
/** @typedef {{ zoom?: number | "fit", tx?: number, ty?: number, thumbs?: boolean, page?: number, rate?: number }} ViewPlace what the viewer keeps of a file between two openings */
/** @typedef {{ rec?: DocBlock, file?: DocFile, name: string, kind: string, size: number | null, link?: string, pseudo?: boolean }} ViewItem what the viewer shows: a file or a recording */
/** @typedef {{
 *   key: string, el: HTMLElement, mode: string, rec: string | null, it: ViewItem, slot: HTMLElement | null,
 *   pop?: HTMLElement | null, relayout?: () => void, cleanup?: () => void, noArrows?: boolean, big?: boolean,
 *   pdf?: { go: (n: number, smooth: boolean) => void, setZ: (z: number, fit: boolean) => void, find: (term: string) => Promise<void>, pages: () => number },
 *   slides?: { go: (n: number, smooth: boolean) => void, setZ: (z: number, fit: boolean) => void, count: () => number },
 *   docx?: { go: (n: number, smooth: boolean) => void, setZ: (z: number, fit: boolean) => void, pages: () => number }
 * }} Viewer the open file viewer */
/** @typedef {{ width: number, height: number, transform: number[] }} PdfViewport */
/** @typedef {{ promise: Promise<unknown>, cancel(): void }} PdfRender */
/** @typedef {{ str: string, transform: number[], width: number, height: number }} PdfTextItem */
/** @typedef {{
 *   getViewport(o: { scale: number }): PdfViewport,
 *   render(o: { canvasContext: CanvasRenderingContext2D | null, viewport: PdfViewport }): PdfRender,
 *   getTextContent(): Promise<{ items: PdfTextItem[] }>
 * }} PdfPage */
/** @typedef {{ numPages: number, getPage(n: number): Promise<PdfPage>, destroy(): void }} PdfDoc */
/** @typedef {{
 *   GlobalWorkerOptions: { workerSrc: string }, getDocument(o: { data: Uint8Array }): { promise: Promise<PdfDoc> },
 *   Util: { transform(a: number[], b: number[]): number[] }
 * }} PdfLib the PDF reader of _vendor/pdfjs, the part used here */
/** @typedef {{ [key: string]: unknown }} PptxZip */
/** @typedef {{ slides: { [key: string]: unknown }[], width: number, height: number }} PptxPres */
/** @typedef {{ dispose(): void }} Disposable */
/** @typedef {{
 *   buildPresentation(zip: PptxZip, o: { lazySlides: boolean }): PptxPres,
 *   parseZipLazyMedia(buf: ArrayBufferLike, limits: PptxZip): Promise<PptxZip>,
 *   RECOMMENDED_ZIP_LIMITS: PptxZip,
 *   materializeSlideNodes?: (pres: PptxPres, slide: PptxPres["slides"][number]) => void,
 *   renderSlide(pres: PptxPres, slide: PptxPres["slides"][number], o: {
 *     externalMedia: string, pdfjs: boolean, mediaUrlCache: Map<string, string>, chartInstances: Set<Disposable>,
 *     onNavigate: (target: { slideIndex?: number } | null) => void
 *   }): { element: HTMLElement, dispose(): void }
 * }} PptxLib the PowerPoint reader of _vendor/pptx-renderer, the part used here */
/** @typedef {{ loadDocumentImage?: (...a: string[]) => Promise<string | null>, loadNumberingImage?: (...a: string[]) => Promise<string | null> }} DocxDoc */
/** @typedef {{ className: string, inWrapper: boolean, breakPages: boolean, ignoreLastRenderedPageBreak: boolean, renderHeaders: boolean, renderFooters: boolean, renderFootnotes: boolean, renderEndnotes: boolean, useBase64URL: boolean, experimental: boolean }} DocxOptions */
/** @typedef {{ parseAsync(buf: ArrayBufferLike, o: DocxOptions): Promise<DocxDoc>, renderDocument(wd: DocxDoc, o: DocxOptions): Promise<Node[]> }} DocxLib the Word reader of _vendor/docx-preview, the part used here */
/** @typedef {{ key: string, name: string, from: number, to: number, why?: string, level?: undefined }} SugWeight a weight the choices propose */
/** @typedef {{ key: string, name: string, add?: string, level?: string | number, from?: string[], why?: string }} SugText a sentence the choices propose to add */
/** @typedef {{ key: string, name: string, text?: string, kind?: string, from?: string[], why?: string, level?: undefined }} SugAdded a criterion the choices propose */
/** @typedef {({ k: "weights" } & SugWeight) | ({ k: "texts" } & SugText) | ({ k: "added" } & SugAdded)} SugLine */
/** @typedef {{ n: number, reasons: number, state: string, sample?: boolean, weights?: SugWeight[], texts?: SugText[], added?: SugAdded[] }} Proposals */
/** @typedef {{ s: string, l: number, t: number, w: number, h: number }} PdfTextBox */
/** @typedef {{
 *   n: number, el: HTMLElement, w: number, h: number, rz: number, task: PdfRender | null, text: PdfTextBox[] | null,
 *   hits: unknown[]
 * }} PdfPageBox */
/** @typedef {{
 *   el: HTMLElement, ctx: Ctx, id: string | number, openKey(key: string): void, closeViewer(): void, viewerMode(): string,
 *   tickNote(nid: string, i: number): boolean | null, openNoteRec(nid: string, slot?: HTMLElement | null): void,
 *   noteAdded(n: DocNote): void, stale(): void, destroy(): void, redrawCrit(): void, refresh(): void,
 *   recChanged(bid: string, fresh?: boolean): void
 * }} NeedInst one mounted copy of a document */
/** @typedef {HTMLElement & { __ned?: NeedInst }} NedHost an element a document is mounted in */
/** @typedef {{ id: string, text: string, done?: boolean }} RecAction */
/** @typedef {{
 *   id?: string, externalId?: string | null, source?: string, link?: string, title?: string, startedAt?: string,
 *   durationSec?: number, summary?: string, syncedAt?: string | number | null, actions?: RecAction[]
 * }} RecInput a recording given by the meeting recorder */
/** @typedef {{
 *   documentId(need: Partial<Need>): string | number,
 *   openFiles(o: { id?: string, files: (Omit<DocFile, "kind"> & { kind?: string })[], key?: string, slot: HTMLElement, K?: App, onChange?: (kind: string, detail?: Detail) => void }): { open(key: string): void, close(): void, mode(): string, destroy(): void } | null,
 *   mount(el: NedHost, ctx: Ctx): NeedInst | undefined,
 *   unmount(el: NedHost): void,
 *   addNote(needId: unknown, text: unknown, tag?: string): DocNote | null,
 *   notes(needId: unknown): (DocNote & { when: string })[],
 *   count(needId: unknown): number,
 *   upsertRecording(needId: unknown, rec: RecInput | null): DocBlock | null,
 *   noteHTML(needId: unknown, note: DocNote): string,
 *   tickNote(needId: unknown, noteId: string, i: number): boolean | null,
 *   openRecording(needId: unknown, noteId: string, slot?: HTMLElement | null): boolean,
 *   state(needId: unknown): string,
 *   refresh(el: NedHost): void,
 *   shape(t: string): { k: string, items?: string[], x?: string }[]
 * }} NeedDoc the page's door to the document (O01NEEDDOC) */
/** @typedef {GlobalEventHandlersEventMap & WindowEventHandlersEventMap & DocumentEventMap} EvMap */
import { AppStore } from "./store.js";
import { APPBRAND } from "./words.js";
import { AiSampleLine } from "./ai-sample-line.js";
import { O01NEEDSHUT, O01X } from "./data.js";
import { O01REASON } from "./reason.js";
import { O01NEED } from "./screen-need.js";
import { APP } from "../_kit/app.js";
import { shared } from "./shared.js";

/** @type {NeedDoc} */
export let O01NEEDDOC;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (() => {
    const SRC = (document.currentScript instanceof HTMLScriptElement && document.currentScript.src) || location.href;
    const VENDOR = new URL("../_vendor/pdfjs/", SRC).href;
    const ST = AppStore || null;
    const MAXB = 5 * 1024 * 1024,
      CHUNK = 600000,
      SAVE_MS = 300;
    const uid = () => Math.random().toString(36).slice(2, 9);
    /** @type {{ [c: string]: string }} */
    const ESC_OF = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
    const esc = (/** @type {unknown} */ s) => String(s == null ? "" : s).replace(/[&<>"']/g, c => ESC_OF[c]);
    const el$ = (/** @type {string} */ html) => {
      const t = document.createElement("template");
      t.innerHTML = html.trim();
      const e = t.content.firstElementChild;
      if (!(e instanceof HTMLElement)) throw new Error("no element");
      return e;
    };
    /* the same, for an input */
    const closestIn = (/** @type {Event} */ e, /** @type {string} */ sel) => {
      const m = closest(e, sel);
      return m instanceof HTMLInputElement ? m : null;
    };
    /* the nearest matching element of an event the code reads into without a check: it fails the same way when there is none */
    const must = (/** @type {Event} */ e, /** @type {string} */ sel) => {
      const m = closest(e, sel);
      if (!m) throw new TypeError(`no ${sel}`);
      return m;
    };
    /* true when the event happened inside the element */
    const inside = (/** @type {Element} */ el, /** @type {Event} */ e) =>
      e.target instanceof Node && el.contains(e.target);
    /* the nearest ancestor a built element is known to have */
    const ancestor = (/** @type {Element} */ el, /** @type {string} */ sel) => {
      const e = el.closest(sel);
      if (!(e instanceof HTMLElement)) throw new Error(`missing ${sel}`);
      return e;
    };
    /* the nearest element of the event's target that matches (null when the target is no element) */
    const closest = (/** @type {Event} */ e, /** @type {string} */ sel) => {
      const m = e.target instanceof Element ? e.target.closest(sel) : null;
      return m instanceof HTMLElement ? m : null;
    };
    /* the element a built document is known to hold */
    /**
     * @template {HTMLElement} T
     * @param {ParentNode} r
     * @param {string} sel
     * @param {new () => T} C
     * @returns {T}
     */
    const holdOf = (r, sel, C) => {
      const e = r.querySelector(sel);
      if (!(e instanceof C)) throw new Error(`missing ${sel}`);
      return e;
    };
    const hold = (/** @type {ParentNode} */ r, /** @type {string} */ sel) => holdOf(r, sel, HTMLElement);
    const clamp = (/** @type {number} */ v, /** @type {number} */ a, /** @type {number} */ b) =>
      Math.max(a, Math.min(b, v));
    const REDUCED = () =>
      !!(typeof window.matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
    /* ---------- icons (24 px grid, lucide shapes, drawn inline: nothing to scan or replace on a redraw) ---------- */
    /** @type {{ [name: string]: string }} */
    const IC = {
      doc: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
      file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/>',
      crit: '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>',
      notes:
        '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M13 8H7"/><path d="M17 12H7"/>',
      pen: '<path d="M21.2 6.8a1 1 0 0 0-4-4L3.8 16.2a2 2 0 0 0-.5.8l-1.3 4.4a.5.5 0 0 0 .6.6l4.4-1.3a2 2 0 0 0 .8-.5z"/>',
      image:
        '<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
      mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/>',
      video:
        '<path d="m16 13 5.2 3.5a.5.5 0 0 0 .8-.4V7.9a.5.5 0 0 0-.8-.4L16 11"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
      play: '<polygon points="6 3 20 12 6 21 6 3"/>',
      pause: '<rect x="14" y="4" width="4" height="16" rx="1"/><rect x="6" y="4" width="4" height="16" rx="1"/>',
      x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
      plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
      minus: '<path d="M5 12h14"/>',
      grip: '<circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/>',
      trash:
        '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
      copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
      check: '<path d="M20 6 9 17l-5-5"/>',
      download:
        '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
      max: '<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" x2="14" y1="3" y2="10"/><line x1="3" x2="10" y1="21" y2="14"/>',
      min: '<polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" x2="21" y1="10" y2="3"/><line x1="3" x2="10" y1="21" y2="14"/>',
      zin: '<circle cx="11" cy="11" r="8"/><line x1="21" x2="16.65" y1="21" y2="16.65"/><line x1="11" x2="11" y1="8" y2="14"/><line x1="8" x2="14" y1="11" y2="11"/>',
      zout: '<circle cx="11" cy="11" r="8"/><line x1="21" x2="16.65" y1="21" y2="16.65"/><line x1="8" x2="14" y1="11" y2="11"/>',
      search: '<circle cx="11" cy="11" r="8"/><line x1="21" x2="16.65" y1="21" y2="16.65"/>',
      chl: '<path d="m15 18-6-6 6-6"/>',
      chr: '<path d="m9 18 6-6-6-6"/>',
      chd: '<path d="m6 9 6 6 6-6"/>',
      chu: '<path d="m18 15-6-6-6 6"/>',
      thumbs: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/>',
      fit: '<polyline points="18 8 22 12 18 16"/><polyline points="6 8 2 12 6 16"/><line x1="2" x2="22" y1="12" y2="12"/>',
      sliders:
        '<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>',
      db: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5"/><path d="M3 12a9 3 0 0 0 18 0"/>',
      link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
      up: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
      down: '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
      sparkles:
        '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4"/><path d="M22 5h-4"/><path d="M4 17v2"/><path d="M5 18H3"/>',
      al: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
      ar: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>'
    };
    /**
     * @param {string} n
     * @param {string} [c]
     */
    const ic = (n, c) =>
      `<svg class="ned-i${c ? " " + c : ""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n] || ""}</svg>`;
    /* ---------- file kinds and sizes ---------- */
    /** @type {{ [extension: string]: string }} */
    const EXT = {
      pdf: "pdf",
      png: "image",
      jpg: "image",
      jpeg: "image",
      gif: "image",
      webp: "image",
      svg: "image",
      txt: "text",
      md: "text",
      markdown: "text",
      csv: "text",
      json: "text",
      log: "text",
      mp3: "audio",
      wav: "audio",
      m4a: "audio",
      ogg: "audio",
      aac: "audio",
      mp4: "video",
      webm: "video",
      mov: "video",
      docx: "doc",
      doc: "doc",
      xlsx: "sheet",
      xls: "sheet",
      pptx: "slides",
      ppt: "slides"
    };
    /** @type {{ [kind: string]: string }} */
    const KIND = {
      pdf: "PDF",
      image: "Picture",
      text: "Text",
      audio: "Audio",
      video: "Video",
      doc: "Word",
      sheet: "Excel",
      slides: "PowerPoint",
      other: "File"
    };
    /** @type {{ [kind: string]: string }} */
    const KIC = {
      pdf: "doc",
      image: "image",
      text: "doc",
      audio: "mic",
      video: "video",
      doc: "file",
      sheet: "file",
      slides: "file",
      other: "file"
    };
    const kindOf = (/** @type {string | null | undefined} */ name, /** @type {string | null | undefined} */ mime) => {
      const e = (/\.([a-z0-9]+)$/i.exec(name || "") || [])[1];
      if (e && EXT[e.toLowerCase()]) return EXT[e.toLowerCase()];
      const m = String(mime || "");
      return m === "application/pdf"
        ? "pdf"
        : /^image\//.test(m)
          ? "image"
          : /^audio\//.test(m)
            ? "audio"
            : /^video\//.test(m)
              ? "video"
              : /^text\//.test(m)
                ? "text"
                : "other";
    };
    const fmtSize = (/** @type {number} */ n) =>
      n < 1024 ? n + " B" : n < 1048576 ? Math.round(n / 1024) + " KB" : (n / 1048576).toFixed(1) + " MB";
    const MON = [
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
    const when = (/** @type {string | number | Date} */ iso) => {
      const d = new Date(iso);
      if (isNaN(d.getTime())) return "";
      const n = new Date(),
        p = (/** @type {number} */ v) => String(v).padStart(2, "0"),
        hm = p(d.getHours()) + ":" + p(d.getMinutes()),
        day = (/** @type {Date} */ x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(),
        diff = Math.round((day(n) - day(d)) / 864e5);
      return diff === 0
        ? "Today " + hm
        : diff === 1
          ? "Yesterday " + hm
          : d.getDate() + " " + MON[d.getMonth()] + (d.getFullYear() !== n.getFullYear() ? " " + d.getFullYear() : "");
    };
    const initials = (/** @type {unknown} */ s) =>
      String(s || "?")
        .trim()
        .split(/\s+/)
        .map(w => w[0])
        .join("")
        .slice(0, 2)
        .toUpperCase() || "?";
    const isMedia = (/** @type {string} */ k) => k === "audio" || k === "video";
    const needKey = (/** @type {Partial<Need>} */ n) =>
      n
        ? n.id != null
          ? n.id
          : n.client != null || n.need != null
            ? `${n.client}|${n.need}`
            : n.i != null
              ? n.i
              : "x"
        : "x"; /* the same name as the page gives a need: its id, else client and title */
    const hash = (/** @type {string} */ s) => {
      let h = 5381;
      for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
      return (h >>> 0).toString(36);
    };
    const san = (/** @type {unknown} */ s) => {
      const t = String(s),
        c = t
          .toLowerCase()
          .replace(/[^a-z0-9_-]+/g, "-")
          .replace(/^-+|-+$/g, "");
      return (c.length > 24 || /[^a-z0-9_-]/.test(t) ? c.slice(0, 20) + "-" + hash(t) : c) || "x";
    };
    const keyOf = (/** @type {unknown} */ id) => "needdoc." + san(id),
      chunkKey = (/** @type {unknown} */ id, /** @type {string} */ fid, /** @type {number} */ k) =>
        "needdoc-f." + san(id) + "." + fid + "." + k;
    const hasDoc = (/** @type {unknown} */ id) => ST?.has?.(keyOf(id)) || mem.has(keyOf(id));
    function documentId(/** @type {Partial<Need>} */ need) {
      const key = needKey(need);
      if (!need?.uid || need.id != null) return key;
      const own = "uid:" + need.uid;
      if (hasDoc(own)) return own;
      const list = O01X?.needs;
      if (!list?.some((/** @type {Need} */ n) => n && n.uid !== need.uid && needKey(n) === key)) return key;
      // Preserve an existing shared document once. New documents use the individual uid.
      if (!hasDoc(key)) return own;
      const original = list.find((/** @type {Need} */ n) => n && needKey(n) === key && !hasDoc("uid:" + n.uid));
      return original?.uid === need.uid ? key : own;
    }
    /* ---------- the store layer: one live document per need, shared by every mounted copy of it ---------- */
    /** @type {Map<string, Doc>} */
    const mem = new Map(),
      /** @type {Map<string, Set<NeedInst>>} */
      mounted = new Map(),
      /** @type {Map<string, Uint8Array<ArrayBuffer>>} */
      bytesC = new Map(),
      /** @type {Map<string, string>} */
      saveMark = new Map(),
      /** @type {Map<string, ViewPlace>} */
      places = new Map(),
      timers = new Map();
    /** @type {{ [t: string]: number }} */
    const TEXTT = { p: 1, h1: 1, h2: 1, h3: 1, ul: 1, ol: 1, quote: 1, todo: 1 },
      /** @type {{ [t: string]: number }} */
      FIXED = { job: 1, crit: 1, notes: 1 };
    const JOB = (/** @type {string} */ c) =>
      `${c} needs a contract and claims manager for its grid projects in Belgium. The person runs the contracts of two substation work packages, prepares and defends the claims, and coaches two junior contract engineers.\n\nStart in January, four days a week on site in Antwerp. The client wants someone who has already defended a claim above one million euro.`;
    /* a small invented recording made in code: three seconds of silence (8 kHz, 8 bit, mono), so the sample call note has something to open */
    const silentWav = () => {
      try {
        const n = 24000,
          b = new Uint8Array(44 + n),
          v = new DataView(b.buffer),
          w = (/** @type {number} */ o, /** @type {string} */ t) => {
            for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i);
          };
        w(0, "RIFF");
        v.setUint32(4, 36 + n, true);
        w(8, "WAVEfmt ");
        v.setUint32(16, 16, true);
        v.setUint16(20, 1, true);
        v.setUint16(22, 1, true);
        v.setUint32(24, 8000, true);
        v.setUint32(28, 8000, true);
        v.setUint16(32, 1, true);
        v.setUint16(34, 8, true);
        w(36, "data");
        v.setUint32(40, n, true);
        b.fill(128, 44);
        return URL.createObjectURL(new Blob([b], { type: "audio/wav" }));
      } catch (e) {
        return "";
      }
    };
    /* the job text in paragraphs: the first stays in the Job block, the others are free paragraph blocks right under it (a small gap, as drawn, not an empty line) */
    const splitJob = (/** @type {unknown} */ t) =>
      String(t || "")
        .split(/\n\s*\n/)
        .map(x => x.trim())
        .filter(Boolean);
    /* brief-type: the shape of a job text, read from the text itself (no AI, no server call). Pure: texts in, blocks out; no word changes.
     shapeRun(texts) reads the job block and the paragraph blocks under it as one text (they were split at blank lines) and gives blocks of four kinds:
       { k: "title" | "intro" | "p", x, s, o }  and  { k: "list", items: [{ x, m, s, o }] }   (s: the source text, o: where the shown text starts in it)
     title: a line of 60 characters at most, not ending with a full stop or a colon, followed by a line ending with a colon, by a list, or (alone on its
     line) by a blank line then more text. list: two or more lines that start with a dash, a bullet sign or a number, or two or more one-sentence lines
     under a line ending with a colon (that line is the list's intro). The mark of a marked line is kept apart (m), never shown twice. Everything else: paragraphs. */
    const BT_MARK = /^(\s*)([-–—•*·▪●◦‣]|\d{1,2}[.)])\s+/;
    /** @param {string[]} texts */
    function shapeRun(texts) {
      /** @type {DocLine[]} */
      const L = [];
      const NOLINE = { x: "", s: 0, o: 0 }; /* a blank line */
      (texts || []).forEach((t, s) => {
        if (s) L.push(NOLINE);
        let o = 0;
        String(t == null ? "" : t)
          .split("\n")
          .forEach(x => {
            L.push(x.trim() ? { x, s, o } : NOLINE);
            o += x.length + 1;
          });
      });
      const blank = (/** @type {number} */ i) => !L[i] || L[i] === NOLINE,
        mk = (/** @type {number} */ i) => !blank(i) && BT_MARK.test(L[i].x),
        colon = (/** @type {number} */ i) => !blank(i) && /:\s*$/.test(L[i].x);
      const one = (/** @type {number} */ i) => !blank(i) && !/[.!?]["»”)]?\s+\S/.test(L[i].x.trim());
      const runMk = (/** @type {number} */ i) => {
        let n = 0;
        while (mk(i + n)) n++;
        return n;
      };
      const lead = (/** @type {DocLine} */ l) => l.x.length - l.x.trimStart().length;
      const titleLike = (/** @type {number} */ i) => {
        if (blank(i) || mk(i)) return false;
        const t = L[i].x.trim();
        return t.length <= 60 && !/[.:;,]$/.test(t) && /\p{L}/u.test(t);
      };
      const nextFull = (/** @type {number} */ i) => {
        while (i < L.length && blank(i)) i++;
        return i < L.length ? i : -1;
      };
      const isTitle = (/** @type {number} */ i) =>
        titleLike(i) &&
        (colon(i + 1) || runMk(i + 1) >= 2 || (blank(i + 1) && (i === 0 || blank(i - 1)) && nextFull(i + 1) >= 0));
      const introItems = (/** @type {number} */ j) => {
        let n = 0,
          long = false;
        while (!blank(j + n) && !mk(j + n) && !colon(j + n) && !(titleLike(j + n) && colon(j + n + 1))) {
          if (L[j + n].x.trim().length > 300) long = true;
          n++;
        }
        return long ? 0 : n;
      };
      const endMark = (/** @type {number} */ i) => /[.!?;,]["»”)]?$/.test(L[i].x.trim());
      const glued = (/** @type {number} */ j, /** @type {number} */ n) => {
        const k = j + n - 1;
        if (n < 3 || !titleLike(k) || /[!?]$/.test(L[k].x.trim()) || (!blank(k + 1) && k + 1 < L.length)) return false;
        for (let q = j; q < k; q++) if (!endMark(q)) return false;
        const nx = nextFull(k + 1);
        return nx < 0 || colon(nx);
      };
      /* ! ? or ; and none a title, are a list without
       a colon line. A phrase list with no end mark and no colon line stays text: a postal address or a signature has the same look (the guards of T1). */
      const sent = (/** @type {number} */ i) =>
        one(i) &&
        !mk(i) &&
        !colon(i) &&
        L[i].x.trim().length <= 160 &&
        /[.!?;]["»”)]?$/.test(L[i].x.trim()) &&
        !isTitle(i);
      const runSent = (/** @type {number} */ i) => {
        let n = 0;
        while (sent(i + n)) n++;
        return n;
      };
      const secTitle = (/** @type {number} */ i) => {
        if (blank(i)) return false;
        const t = L[i].x.trim();
        return (
          t.length <= 80 &&
          (/^(\d{1,2}|[IVX]{1,5})[.)]\s+\p{L}/u.test(t) ||
            (/\p{Lu}/u.test(t) && t === t.toLocaleUpperCase() && t.replace(/[^\p{L}]/gu, "").length >= 3))
        );
      };
      const secItems = (/** @type {number} */ j) => {
        let n = 0;
        while (!blank(j + n) && !mk(j + n) && !colon(j + n) && !secTitle(j + n) && L[j + n].x.trim().length <= 200) n++;
        return n;
      };
      /** @type {DocShape[]} */
      const out = [];
      let i = 0;
      const item = (/** @type {DocLine} */ l) => {
        const m = BT_MARK.exec(l.x);
        return m
          ? { x: l.x.slice(m[0].length).trimEnd(), m: m[2], s: l.s, o: l.o + m[0].length }
          : { x: l.x.trim(), m: "", s: l.s, o: l.o + lead(l) };
      };
      const line = (/** @type {"title" | "intro"} */ k, /** @type {DocLine} */ l) => ({
        k,
        x: l.x.trim(),
        s: l.s,
        o: l.o + lead(l)
      });
      while (i < L.length) {
        if (blank(i)) {
          i++;
          continue;
        }
        if (colon(i) && L[i].x.trim().length <= 200) {
          const j = nextFull(i + 1),
            nm = j >= 0 ? runMk(j) : 0,
            j1 = blank(i + 1) && !blank(i + 2) ? i + 2 : i + 1,
            ni = introItems(j1);
          if (nm >= 2) {
            out.push(line("intro", L[i]));
            out.push({ k: "list", items: L.slice(j, j + nm).map(item) });
            i = j + nm;
            continue;
          }
          if (ni >= 2) {
            const g = glued(j1, ni),
              nn = g ? ni - 1 : ni;
            out.push(line("intro", L[i]));
            out.push({ k: "list", items: L.slice(j1, j1 + nn).map(item) });
            if (g) out.push(line("title", L[j1 + nn]));
            i = j1 + ni;
            continue;
          }
        }
        /* Profil", "IV) Missions") or a line in capitals, of
         80 characters at most, over two or more plain lines (no mark, no colon line, no other such title, each 200 characters at most) is a heading over a
         bulleted list of those lines. A numbered list ("1. a" over "2. b") is not one: its next line is itself such a title. */
        {
          const ns = secItems(i + 1);
          if (secTitle(i) && ns >= 2) {
            out.push(line("title", L[i]));
            out.push({ k: "list", items: L.slice(i + 1, i + 1 + ns).map(item) });
            i += 1 + ns;
            continue;
          }
        }
        const nm = runMk(i);
        if (nm >= 2) {
          out.push({ k: "list", items: L.slice(i, i + nm).map(item) });
          i += nm;
          continue;
        }
        const ns = runSent(i);
        if (ns >= 3) {
          out.push({ k: "list", items: L.slice(i, i + ns).map(item) });
          i += ns;
          if (glued(i - ns, ns + 1)) {
            out.push(line("title", L[i]));
            i++;
          }
          continue;
        }
        if (isTitle(i)) {
          out.push(line("title", L[i]));
          i++;
          continue;
        }
        /* a paragraph: its lines up to a blank line or to the start of another kind (its own line breaks are kept) */
        let e = i + 1;
        while (
          !blank(e) &&
          L[e].s === L[i].s &&
          runMk(e) < 2 &&
          runSent(e) < 3 &&
          !isTitle(e) &&
          !(secTitle(e) && secItems(e + 1) >= 2) &&
          !(colon(e) && (introItems(e + 1) >= 2 || runMk(nextFull(e + 1)) >= 2))
        )
          e++;
        const f = L[i],
          last = L[e - 1];
        out.push({
          k: "p",
          x: String(texts[f.s]).slice(f.o + lead(f), last.o + last.x.trimEnd().length),
          s: f.s,
          o: f.o + lead(f)
        });
        i = e;
      }
      return out;
    }
    const shapeJob = (/** @type {string} */ t) =>
      shapeRun([t]).map(b => (b.k === "list" ? { k: "list", items: b.items.map(x => x.x) } : { k: b.k, x: b.x }));
    const SAMPLE_NEED = /contract\s*&\s*claims?\s*manager/i;
    function seedDoc(/** @type {boolean} */ sample, /** @type {Partial<Need> | undefined} */ need) {
      /** @type {Doc} */
      const d = {
        blocks: [
          { id: "job", t: "job", x: "" },
          { id: "crit", t: "crit" },
          { id: "notes", t: "notes" }
        ],
        notes: [],
        files: []
      };
      if (sample && need && SAMPLE_NEED.test(String(need.need || ""))) {
        const now = Date.now(),
          ago = (/** @type {number} */ h) => new Date(now - h * 36e5).toISOString();
        {
          const ps = splitJob(JOB(need.client || "The client"));
          d.blocks[0].x = ps[0];
          ps.slice(1).forEach((x, k) => d.blocks.splice(1 + k, 0, { id: "jp" + k, t: "p", x }));
        }
        d.notes = [
          {
            id: "s3",
            who: "Lena",
            at: ago(5),
            text: "The client prefers someone who has defended a claim above one million euro. I raised the weight of Negotiation.",
            tag: ""
          },
          {
            id: "s2",
            who: "Camille R.",
            at: ago(21),
            text: "Two people of the CRM pool look close. I ask when they are free.",
            tag: ""
          },
          {
            id: "s1",
            who: "Lena",
            at: ago(72),
            title: "Call with the project director",
            tag: "Client",
            text: "Budget confirmed. Start on 12 January. Two people interview: the project director and the contract lead.",
            recorder: true,
            link: silentWav(),
            todos: [
              { x: "Raise the weight of Negotiation", c: true },
              { x: "Send two profiles before 9 December", c: false },
              { x: "Ask the client for the interview dates", c: false }
            ]
          }
        ];
      }
      return d;
    }
    function repair(/** @type {Doc} */ d) {
      if (!Array.isArray(d.blocks)) d.blocks = [];
      if (!Array.isArray(d.notes)) d.notes = [];
      if (!Array.isArray(d.files)) d.files = [];
      ["job", "crit", "notes"].forEach(t => {
        if (!d.blocks.some(b => b.t === t)) {
          /** @type {DocBlock} */
          const b = { id: t, t };
          if (t === "job") b.x = "";
          if (t === "job") d.blocks.unshift(b);
          else d.blocks.push(b);
        }
      });
      d.blocks.forEach(b => {
        if (b.t === "rec") {
          if (b.todos && !b.actions) b.actions = b.todos.map(t => ({ id: t.id || uid(), text: t.x, done: !!t.c }));
          delete b.todos;
          if (!b.actions) b.actions = [];
          if (b.date != null && b.startedAt == null) b.startedAt = b.date;
          if (b.len != null && b.durationSec == null) b.durationSec = (parseInt(b.len, 10) || 0) * 60;
          delete b.date;
          delete b.len;
          b.source = b.source || "manual";
          b.externalId = b.externalId || null;
        }
      });
      const seen = new Set();
      d.blocks = d.blocks.filter(
        b =>
          b &&
          b.id &&
          !seen.has(b.id) &&
          seen.add(b.id) &&
          (FIXED[b.t] || TEXTT[b.t] || b.t === "div" || b.t === "file" || b.t === "rec")
      );
      return d;
    }
    /* A need is asked about (count, notes) before its document is mounted: the sample need is then known from its name, and the mode from the app. */
    const sampleNow = () => !(O01X && O01X.real);
    const needOf = (/** @type {unknown} */ id, /** @type {Partial<Need> | null | undefined} */ need) =>
      need ||
      (typeof id === "string" && id.includes("|")
        ? { client: id.split("|")[0], need: id.split("|").slice(1).join("|") }
        : undefined);
    /* Two tabs on one document (AppStore.rule, run when a save meets a newer one): a block changed by this tab AND by the newer save keeps
     the newer save's version; every other block merges as the store merges. The tabs that show the document are told. */
    /**
     * @param {unknown} x
     * @returns {x is Doc}
     */
    const hasBlocks = x => typeof x === "object" && x !== null && "blocks" in x && Array.isArray(x.blocks);
    /**
     * @param {unknown} c
     * @returns {c is { d: string }}
     */
    const isPiece = c => typeof c === "object" && c !== null && "d" in c && typeof c.d === "string";
    const ruled = new Set();
    function staleRule(/** @type {unknown} */ id, /** @type {string} */ key) {
      if (ruled.has(key) || typeof ST.rule !== "function") return;
      ruled.add(key);
      ST.rule(key, (base, mine, theirs) => {
        if (!hasBlocks(mine) || !hasBlocks(theirs)) return;
        const was = new Map((hasBlocks(base) ? base.blocks : []).map(b => [b && b.id, JSON.stringify(b)])),
          T = new Map(theirs.blocks.map(b => [b && b.id, b]));
        let lost = 0;
        mine.blocks.forEach((b, i) => {
          const t = b && T.get(b.id);
          if (!t) return;
          const ts = JSON.stringify(t);
          if (ts !== JSON.stringify(b) && ts !== was.get(b.id) && JSON.stringify(b) !== was.get(b.id)) {
            mine.blocks[i] = JSON.parse(ts);
            lost++;
          }
        });
        if (lost) return () => (mounted.get(san(id)) || []).forEach(i => i.stale());
      });
    }
    function docFor(
      /** @type {unknown} */ id,
      /** @type {Partial<Need> | null | undefined} */ need,
      /** @type {boolean} */ sample
    ) {
      const key = keyOf(id);
      let d;
      need = needOf(id, need);
      if (ST) {
        d = ST.get(key, () => seedDoc(sample, need), 1);
        staleRule(id, key);
      } else {
        const had = mem.get(key);
        d = had || seedDoc(sample, need);
        if (!had) mem.set(key, d);
      }
      return repair(d);
    }
    const persist = (/** @type {unknown} */ id) => {
      const key = keyOf(id);
      if (ST && !ST.off) {
        ST.save(key);
        return ST.flush();
      }
      return Promise.resolve();
    };
    /* The bytes of a file: kept in memory once read; read from the pieces in the store after a reload. */
    const b64 = (/** @type {Uint8Array} */ u8) => {
      let s = "";
      for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode(...u8.subarray(i, i + 32768));
      return btoa(s);
    };
    const unb64 = (/** @type {string} */ s) => {
      const bin = atob(s),
        u = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      return u;
    };
    /* The bytes of a file: in memory once read. After a reload they are read piece by piece through AppStore.load (the start read does not carry them),
     all the pieces asked at once; a missing or failed piece rejects, never a blank. */
    const bytesOf = (/** @type {unknown} */ id, /** @type {DocFile} */ f) => bytesC.get(f.id) || null,
      reading = new Map();
    function bytesAsync(/** @type {unknown} */ id, /** @type {DocFile} */ f) {
      if (bytesC.has(f.id)) return Promise.resolve(bytesC.get(f.id));
      if (typeof f.read === "function") {
        if (reading.has(f.id)) return reading.get(f.id);
        const q = Promise.resolve()
          .then(() => f.read && f.read())
          .then(u => {
            if (!(u instanceof Uint8Array)) throw new Error("no bytes");
            bytesC.set(f.id, u);
            return u;
          })
          .finally(() => reading.delete(f.id));
        reading.set(f.id, q);
        return q;
      } /* a file given by a page (openFiles): its own lazy reader */
      if (reading.has(f.id)) return reading.get(f.id);
      if (!ST || !f.n || typeof ST.load !== "function") return Promise.reject(new Error("no pieces"));
      const p = Promise.all(Array.from({ length: f.n }, (_, k) => ST.load(chunkKey(id, f.id, k), 1)))
        .then(cs => {
          let len = 0;
          const parts = cs.map(c => {
            if (!isPiece(c)) throw new Error("a piece is missing");
            const u = unb64(c.d);
            len += u.length;
            return u;
          });
          const out = new Uint8Array(len);
          let o = 0;
          parts.forEach(u => {
            out.set(u, o);
            o += u.length;
          });
          bytesC.set(f.id, out);
          return out;
        })
        .finally(() => reading.delete(f.id));
      reading.set(f.id, p);
      return p;
    }
    const blobUrl = (() => {
      const c = new Map();
      return (/** @type {unknown} */ id, /** @type {DocFile} */ f) => {
        if (c.has(f.id)) return c.get(f.id);
        const u = bytesOf(id, f);
        if (!u) return null;
        const url = URL.createObjectURL(new Blob([u], { type: f.mime || "application/octet-stream" }));
        c.set(f.id, url);
        return url;
      };
    })();
    /* ---------- the PDF library (vendored, loaded the first time a PDF is near) ---------- */
    /** @type {Promise<PdfLib> | null} */
    let pdfP = null;
    const pdfLib = () =>
      pdfP ||
      (pdfP = import(/* @vite-ignore */ VENDOR + "pdf.min.mjs").then(m => {
        m.GlobalWorkerOptions.workerSrc = VENDOR + "pdf.worker.min.mjs";
        return m;
      }));
    const warmPdf = () => {
      try {
        pdfLib().catch(() => {
          pdfP = null;
        });
      } catch (e) {
        pdfP = null;
      }
    };
    /*
     The old binary forms (.ppt, .doc) keep Download with one line that says why. */
    const VROOT = new URL("../_vendor/", SRC).href;
    /** @type {Promise<PptxLib> | null} */
    let pptxP = null,
      /** @type {Promise<DocxLib> | null} */
      docxP = null;
    const pptxLib = () =>
      pptxP ||
      (pptxP = import(/* @vite-ignore */ VROOT + "pptx-renderer/pptx-renderer.min.mjs").catch(e => {
        pptxP = null;
        throw e;
      }));
    const docxLib = () =>
      docxP ||
      (docxP = import(/* @vite-ignore */ VROOT + "docx-preview/docx-preview.min.mjs").catch(e => {
        docxP = null;
        throw e;
      }));
    /* viewer-safe: a PowerPoint or Word file can do nothing but be looked at. The readers run in this page but draw INTO a closed frame of their own:
     sandbox="allow-same-origin" only (nothing runs in it, it opens nothing), its document written here with a strict policy as its first tag (no request at all;
     pictures and fonts only from the file's own blob: and data:). Before anything is shown, every link is made inert (its address kept as a tip), every picture
     that points outside the file is dropped and every outside url() of a style is removed. A file over OFFICE_DRAW_MAX bytes is drawn only on a click. */
    const OFFICE_DRAW_MAX = 8000000; /* bytes; the row for docs/CONSTANTS.md is in the viewer-safe handover */
    const FRAME_CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; font-src data: blob:";
    const FRAME_CSS =
      "html,body{margin:0;padding:0;background:transparent}body{font:400 16px/normal Arial,Helvetica,sans-serif;color:#000;text-align:left;overflow:hidden}:root:root *,:root:root *::before,:root:root *::after{box-sizing:content-box}a{color:inherit;cursor:text}@keyframes ned-fade{from{opacity:0}to{opacity:1}}html.still *{animation:none!important}@media (prefers-reduced-motion:reduce){*{animation:none!important}}";
    const BLANK = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
    const SAFE = (/** @type {unknown} */ x) => {
      const u = String(x == null ? "" : x).trim();
      return /^(blob:|data:)/i.test(u) && u !== BLANK;
    };
    /* fix-batch S2: a CSS escape that spells a letter, a digit, "-", "_" or "@" is read first (u\72l( and \75rl( are url(, @\69mport is @import),
     then every @import, every url() that does not point at data:, blob: or # and every image-set() (also -webkit-, which takes a plain string address) is removed */
    const cssUnesc = (/** @type {string} */ t) =>
      String(t)
        .replace(/\\([0-9a-fA-F]{1,6})[ \t\n\r\f]?/g, (m, h) => {
          const c = parseInt(h, 16),
            ch = c > 0 && c <= 0x10ffff ? String.fromCodePoint(c) : "";
          return /^[\w@-]$/.test(ch) ? ch : m;
        })
        .replace(
          /\\([g-zG-Z_@-])/g,
          "$1"
        ); /* a backslash before a hex digit starts a hex escape: kept when it spells something else */
    const dropFn = (/** @type {string} */ t, /** @type {RegExp} */ re) => {
      let m;
      while ((m = re.exec(t))) {
        let i = m.index + m[0].length,
          d = 1;
        while (i < t.length && d) {
          const ch = t[i];
          if (ch === "(") d++;
          else if (ch === ")") d--;
          else if (ch === '"' || ch === "'") {
            const j = t.indexOf(ch, i + 1);
            i = j < 0 ? t.length - 1 : j;
          }
          i++;
        }
        t = t.slice(0, m.index) + "none" + t.slice(i);
        re.lastIndex = m.index + 4;
      }
      return t;
    };
    const tameCss = (/** @type {string} */ t) =>
      dropFn(
        cssUnesc(t)
          .replace(/@import[^;]*;?/gi, "")
          .replace(/url\(\s*(?!['"]?\s*(?:data:|blob:|#))[^)]*\)/gi, "none"),
        /(?:-webkit-)?image-set\(/gi
      );
    /**
     * @template {ParentNode} T
     * @param {T} root
     * @returns {T}
     */
    function tame(root) {
      root
        .querySelectorAll("script,iframe,frame,frameset,object,embed,applet,link,base,meta,form,portal")
        .forEach(n => n.remove());
      root.querySelectorAll("img").forEach(n => {
        if (!SAFE(n.getAttribute("src"))) n.remove();
      });
      root.querySelectorAll("*").forEach(e => {
        if (e.localName === "style") {
          const t = e.textContent ?? "",
            u = tameCss(t);
          if (u !== t) e.textContent = u;
        }
        for (const a of [...e.attributes]) {
          const n = a.name.toLowerCase(),
            ref = /^(image|feimage|use)$/i.test(e.localName);
          if (
            n.startsWith("on") ||
            n === "srcset" ||
            n === "ping" ||
            n === "action" ||
            n === "formaction" ||
            n === "target"
          )
            e.removeAttribute(a.name);
          else if (n === "href" || n === "xlink:href") {
            if (ref && (SAFE(a.value) || /^#/.test(a.value))) continue;
            if (ref) {
              e.remove();
              break;
            }
            if (a.value && !e.getAttribute("title")) e.setAttribute("title", a.value);
            e.removeAttribute(a.name);
          } else if ((n === "src" || n === "poster" || n === "background" || n === "data") && !SAFE(a.value))
            e.removeAttribute(a.name);
          else if (n === "style") {
            const u = tameCss(a.value);
            if (u !== a.value) e.setAttribute("style", u);
          } /* fix-batch S2: an escaped form is found only by tameCss itself */
        }
      });
      return root;
    }
    /* the closed frame: put in its host first, then its document written with the policy as the first tag of its head */
    /** @param {string} [css] */
    function closedFrame(/** @type {Element} */ host, /** @type {string} */ cls, css) {
      const f = document.createElement("iframe");
      f.className = cls;
      f.setAttribute("sandbox", "allow-same-origin");
      f.setAttribute("referrerpolicy", "no-referrer");
      f.setAttribute("title", "File page");
      host.appendChild(f);
      const d = f.contentDocument;
      if (!d) throw new Error("no frame document");
      d.open();
      d.write(
        `<!doctype html><html${document.documentElement.classList.contains("still") ? ' class="still"' : ""}><head><meta http-equiv="Content-Security-Policy" content="${FRAME_CSP}"><style>${FRAME_CSS}${css || ""}</style></head><body></body></html>`
      );
      d.close();
      /* Escape and the arrows typed while the frame has the focus still reach the viewer */
      d.addEventListener("keydown", e => {
        if (e.key === "Escape" || e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          document.dispatchEvent(
            new KeyboardEvent("keydown", { key: e.key, shiftKey: e.shiftKey, bubbles: true, cancelable: true })
          );
        }
      });
      return { el: f, doc: d };
    }
    const DOCX_CSS =
      ".ned-dxw{width:max-content;margin:0 auto}.ned-dxw .ned-dx-wrapper{background:none;padding:12px 0;display:flex;flex-direction:column;align-items:center;gap:12px}.ned-dxw .ned-dx-wrapper>section.ned-dx{margin:0;box-shadow:0 1px 3px rgba(16,24,40,.12),0 8px 20px -10px rgba(16,24,40,.2);animation:ned-fade .18s cubic-bezier(.2,.8,.2,1)}";
    /**
     * @param {{ name: string }} it
     * @param {boolean} [busy]
     */
    const busyH = (it, busy) =>
      busy ? `<p class="ned-busy">Drawing ${esc(it.name)}. The page may be busy a few seconds.</p>` : "";
    const paintFirst = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 40)));
    const legacyOf = (/** @type {string | null | undefined} */ name, /** @type {string} */ kind) => {
      const e = ((/\.([a-z0-9]+)$/i.exec(name || "") || [])[1] || "").toLowerCase();
      return kind === "slides" && e === "ppt" ? "PowerPoint" : kind === "doc" && e === "doc" ? "Word" : "";
    };
    /* ---------- notes: used by the page's Notes tab as well ---------- */
    const whoName = (/** @type {Ctx | null | undefined} */ ctx) => {
      const K = ctx && ctx.K;
      if (K && K.H && K.H.member) return String(K.H.member);
      const m = ST && ST.me && ST.me();
      if (m && m.email) {
        const l = String(m.email)
          .split("@")[0]
          .replace(/[._-]+/g, " ");
        return l.replace(/\b\w/g, c => c.toUpperCase());
      }
      return "You";
    };
    const anyCtx = (/** @type {unknown} */ id) => {
      const s = mounted.get(san(id));
      return s && s.size ? [...s][0].ctx : null;
    };
    /**
     * @param {unknown} id
     * @param {unknown} text
     * @param {string} [tag]
     * @param {Partial<DocNote>} [extra]
     */
    function addNoteTo(id, text, tag, extra) {
      const t = String(text || "").trim();
      if (!t) return null;
      const c = anyCtx(id),
        d = docFor(id, c && c.need, c ? !(c.X && c.X.real) : sampleNow());
      const note = Object.assign(
        {
          id: uid(),
          who: whoName(anyCtx(id)),
          by: whoName(anyCtx(id)),
          uid: ((ST && ST.me && ST.me()) || {}).userId || null,
          at: new Date().toISOString(),
          text: t,
          tag: tag === "Client" ? "Client" : ""
        },
        extra || {}
      );
      d.notes.push(note);
      setTimeout(() => {
        persist(id);
      }, 0);
      (mounted.get(san(id)) || []).forEach(i => i.noteAdded(note));
      return note;
    }
    /* the markup of one note: the Notes part of the document and the Notes tab of the page draw it with this one function */
    const noteSig = (/** @type {DocNote} */ n) => n.id + ":" + (n.todos || []).map(t => (t.c ? 1 : 0)).join("");
    const linkFiles = (/** @type {unknown} */ text, /** @type {DocFile[]} */ files) => {
      let h = esc(text);
      files
        .slice()
        .sort((a, b) => b.name.length - a.name.length)
        .forEach(f => {
          const n = esc(f.name);
          if (n && h.includes(n))
            h = h.split(n).join(`<a class="ned-nf" data-ned-nfile="${esc(f.id)}" tabindex="0">${n}</a>`);
        });
      return h;
    };
    const noteMarkup = (/** @type {DocNote} */ n, /** @type {DocFile[]} */ files, /** @type {string} */ me) =>
      `<div class="ned-note" data-nid="${esc(n.id)}" data-nsig="${esc(noteSig(n))}"><span class="ned-av${n.who === me ? " me" : n.tag === "Client" ? " cl" : ""}">${esc(initials(n.who))}</span><div class="ned-nb"><div class="who"><b>${esc(n.who)}</b>${n.title ? `<b class="ttl">${esc(n.title)}</b>` : ""}${n.tag === "Client" ? `<span class="ned-tag">Client</span>` : ""}<small>${esc(when(n.at))}</small></div><p>${linkFiles(n.text, files)}</p>${n.recorder ? `<div class="ned-recn">${ic("mic")}<span>Written by the meeting recorder from the call. ${esc(n.who)} checked it.</span>${n.link ? `<a class="ned-nlink" data-ned-nrec="${esc(n.id)}" tabindex="0" role="button">Open the recording</a>` : ""}</div>` : ""}${(n.todos || []).map((t, i) => `<div class="ned-td${t.c ? " done" : ""}" data-nt="${i}"><button class="ned-ck${t.c ? " on" : ""}" data-ned-nck role="checkbox" aria-checked="${!!t.c}" aria-label="Done">${ic("check")}</button><span>${esc(t.x)}</span></div>`).join("")}</div></div>`;
    const notesOf = (/** @type {unknown} */ id) => {
      const c = anyCtx(id),
        d = docFor(id, c && c.need, c ? !(c.X && c.X.real) : sampleNow());
      return d.notes
        .slice()
        .sort((a, b) => String(b.at).localeCompare(String(a.at)))
        .map(n => Object.assign({ when: when(n.at), by: n.by || n.who }, n));
    };
    /* ---------- the carets ---------- */
    function caretOf(/** @type {Element} */ t) {
      const s = getSelection();
      const a = s && s.anchorNode;
      if (!s || !s.rangeCount || !a || !t.contains(a)) return null;
      const r = s.getRangeAt(0).cloneRange();
      r.selectNodeContents(t);
      r.setEnd(a, s.anchorOffset);
      return r.toString().length;
    }
    /**
     * @param {Element} t
     * @param {number | null} [off]
     */
    function setCaret(t, off) {
      const s = getSelection(),
        r = document.createRange(),
        w = document.createTreeWalker(t, NodeFilter.SHOW_TEXT);
      if (!s) return;
      let n,
        left = off == null ? Infinity : off,
        last = null;
      while ((n = w.nextNode())) {
        last = n;
        if (left <= (n.nodeValue || "").length) {
          r.setStart(n, left);
          r.collapse(true);
          s.removeAllRanges();
          s.addRange(r);
          return;
        }
        left -= (n.nodeValue || "").length;
      }
      if (last) r.setStart(last, (last.nodeValue || "").length);
      else r.setStart(t, 0);
      r.collapse(true);
      s.removeAllRanges();
      s.addRange(r);
    }
    const caretRect = (/** @type {Element} */ t) => {
      const s = getSelection();
      if (s && s.rangeCount) {
        const r = s.getRangeAt(0).cloneRange();
        r.collapse(true);
        const rs = r.getClientRects();
        if (rs.length) return rs[0];
        const b = r.getBoundingClientRect();
        if (b && (b.width || b.height || b.top)) return b;
      }
      return t.getBoundingClientRect();
    };
    const typing = (/** @type {Event} */ e) => {
      const t = e.target;
      return t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    };

    const SLASH = [
      { k: "p", l: "Text", h: "Plain paragraph", g: "Aa", kw: "text paragraph plain" },
      { k: "h1", l: "Heading 1", h: "Big section title", g: "H1", kw: "heading title h1" },
      { k: "h2", l: "Heading 2", h: "Medium title", g: "H2", kw: "heading h2" },
      { k: "h3", l: "Heading 3", h: "Small title", g: "H3", kw: "heading h3" },
      { k: "ul", l: "Bulleted list", h: "A simple list", g: "•", kw: "bullet list unordered" },
      { k: "ol", l: "Numbered list", h: "A list with numbers", g: "1.", kw: "numbered list ordered" },
      { k: "todo", l: "To-do", h: "A line to tick off", g: "☐", kw: "todo task checkbox" },
      { k: "quote", l: "Quote", h: "A quoted line", g: "“", kw: "quote citation" },
      { k: "div", l: "Divider", h: "A thin line", g: "—", kw: "divider line separator rule" },
      {
        k: "file",
        l: "File",
        h: "A PDF, a picture or a document",
        g: "file",
        kw: "file upload pdf picture image attach"
      },
      { k: "rec", l: "Recording", h: "A meeting recording by its link", g: "mic", kw: "recording meeting call audio" },
      { k: "note", l: "Note", h: "A signed note, as the team", g: "pen", kw: "note comment" }
    ];
    const slashFilter = (/** @type {unknown} */ q0) => {
      const q = String(q0 || "")
        .toLowerCase()
        .trim();
      return SLASH.filter(s => !q || s.l.toLowerCase().includes(q) || s.kw.includes(q));
    };
    const TURN = SLASH.slice(0, 8);
    const PH = {
      p: "Type “/” for blocks",
      h1: "Heading 1",
      h2: "Heading 2",
      h3: "Heading 3",
      ul: "List",
      ol: "List",
      quote: "Quote",
      todo: "To-do"
    };
    /** @type {[RegExp, string][]} */
    const MDS = [
      [/^# $/, "h1"],
      [/^## $/, "h2"],
      [/^### $/, "h3"],
      [/^[-*] $/, "ul"],
      [/^1\. $/, "ol"],
      [/^> $/, "quote"],
      [/^\[ ?\] $/, "todo"]
    ];
    /** @type {[RegExp, string][]} */
    const MDL = [
      [/^### /, "h3"],
      [/^## /, "h2"],
      [/^# /, "h1"],
      [/^[-*] \[[ x]\] /i, "todo"],
      [/^[-*] /, "ul"],
      [/^\d+\. /, "ol"],
      [/^> /, "quote"]
    ];
    const mdLine = (/** @type {string} */ line) => {
      for (const [re, t] of MDL) if (re.test(line)) return { t, x: line.replace(re, "") };
      return { t: "p", x: line };
    };
    const BM = [
      ["up", "Move up", "up"],
      ["down", "Move down", "down"],
      ["dup", "Duplicate", "copy"],
      ["del", "Delete", "trash"]
    ];

    /* =============================================================================================================== */
    function make(/** @type {HTMLElement} */ host, /** @type {Ctx} */ ctx) {
      const need = ctx.need,
        id = documentId(need),
        ro = !!ctx.readOnly,
        X = ctx.X,
        K = ctx.K;
      const VO =
        ctx.viewerOnly ||
        null; /* viewer-only: the files are given by the caller (O01NEEDDOC.openFiles), there is no document, nothing is saved */
      const sample = !(X && X.real),
        d = VO ? { blocks: [], notes: [], files: VO.files } : docFor(id, need, sample),
        skey = san(id);
      /** @type {Map<string, HTMLElement>} */
      const rows = new Map(),
        /** @type {(() => void)[]} */
        cleanup = [];
      let dirty = false,
        /** @type {ReturnType<typeof setTimeout> | undefined} */
        tm,
        burst = false,
        /** @type {string | null} */
        noteAnim = null,
        /** @type {Viewer | null} */
        V = null,
        /** @type {Menu | null} */
        menu = null,
        /** @type {{ el: HTMLElement, id: string, t0: number } | null} */
        bm = null,
        /** @type {{ row: HTMLElement } | null} */
        drag = null,
        saveTok = 0,
        /** @type {{ id: string, pos: number } | null} */
        ph = null,
        ed = false,
        edit0 = null,
        /** @type {{ after: string | null, replace: string | null } | null} */
        adding = null;
      /**
       * @template {keyof EvMap} K
       * @param {EventTarget} t
       * @param {K} ev
       * @param {(e: EvMap[K]) => void} fn
       * @param {boolean | AddEventListenerOptions} [o]
       */
      const on = (t, ev, fn, o) => {
        const heard = { handleEvent: fn };
        t.addEventListener(ev, heard, o);
        cleanup.push(() => t.removeEventListener(ev, heard, o));
      };
      /**
       * @param {string} k
       * @param {Detail} [det]
       */
      const fire = (k, det) => {
        try {
          if (typeof ctx.onChange !== "function") return;
          ctx.onChange(k, det);
          if (k === "viewer") ctx.onChange(det && det.mode === "closed" ? "viewer-close" : "viewer-open", det);
          if (k === "note") ctx.onChange("notes", det);
        } catch (e) {
          console.error(e);
        }
      };
      /* the people of THIS need, as the page counts them; -1 when the page cannot say */
      const needPeople = () => {
        try {
          const N = O01NEED;
          if (N && typeof N.count === "function") return +N.count(need) || 0;
        } catch (e) {
          /* the page cannot say */
        }
        return -1;
      };
      const byId = (/** @type {string | undefined} */ i) => d.blocks.find(b => b.id === i);
      const rowOf = (/** @type {string} */ i) => rows.get(i);
      const fileOf = (/** @type {string | undefined} */ fid) => d.files.find(f => f.id === fid);
      /* ----- the frame ----- */
      host.classList.add("ned-host");
      host.innerHTML = "";
      const root = el$(
        `<div class="ned${ro ? " ned-ro" : ""}" data-ned><div class="ned-wrap"><div class="ned-card" data-ned-doc><div class="ned-dz" aria-hidden="true"><span>${ic("download")}Drop a file to add it here</span></div><div class="ned-notices" role="status" aria-live="polite"></div><div class="ned-list"></div><div class="ned-tail" data-ned-tail></div></div></div></div>`
      );
      host.appendChild(root);
      const wrap = hold(root, ".ned-wrap"),
        card = hold(root, ".ned-card"),
        list = hold(root, ".ned-list"),
        notices = hold(root, ".ned-notices");
      const bRows = () =>
        [...list.querySelectorAll(":scope > .ned-b:not(.ned-out)")].filter(n => n instanceof HTMLElement);
      /* ----- saving: debounced, never in the way of typing ----- */
      const mark = (/** @type {string} */ s) => {
        saveMark.set(skey, s);
      };
      /** @param {string} [kind] */
      function touch(kind) {
        dirty = true;
        if (!burst) {
          burst = true;
          mark("saving");
          fire("saving");
        }
        clearTimeout(tm);
        tm = setTimeout(commit, SAVE_MS);
        if (kind) fire(kind);
      }
      function commit() {
        clearTimeout(tm);
        if (!dirty) return;
        dirty = false;
        burst = false;
        const tok = ++saveTok;
        fire("edit");
        if (!ST || ST.off) {
          mark("memory");
          fire("saved");
          return;
        }
        persist(id).then(() => {
          if (tok === saveTok && !dirty) {
            mark("saved");
            fire("saved");
          }
        });
      }
      cleanup.push(() => {
        if (dirty) {
          clearTimeout(tm);
          dirty = false;
          if (ST && !ST.off) persist(id);
        }
      });
      const pagehide = () => {
        if (dirty) commit();
      };
      on(window, "pagehide", pagehide);
      on(document, "visibilitychange", () => {
        if (document.visibilityState === "hidden") pagehide();
      });
      /* ----- the blocks ----- */
      const editable = (/** @type {HTMLElement} */ t) => {
        t.setAttribute("contenteditable", ro ? "false" : "plaintext-only");
        if (!ro && t.contentEditable !== "plaintext-only") t.setAttribute("contenteditable", "true");
        t.setAttribute("spellcheck", "true");
        t.setAttribute("role", "textbox");
        t.setAttribute("aria-multiline", "true");
      };
      /* Chrome puts a pasted or typed line break of a contenteditable in a div (an empty line
       is <div><br></div>) or a br; textContent drops them, so "Profil ideal" and the next line ran together. Each div starts a new line, a br is a line break
       unless it only holds an empty div open. */
      /** @param {Element} el */
      function plainOf(el) {
        /** @type {string[]} */
        const lines = [];
        /** @type {string | null} */
        let cur = null;
        /** @type {(dv: Node) => string[]} */
        const divLines = (/** @type {Node} */ dv) => {
          if (dv.childNodes.length === 1 && dv.firstChild?.nodeName === "BR") return [""];
          const ls = [""];
          dv.childNodes.forEach(c => {
            if (c.nodeName === "BR") ls.push("");
            else if (c.nodeName === "DIV" || c.nodeName === "P") {
              const sub = divLines(c);
              if (ls[ls.length - 1] === "") ls.pop();
              ls.push(...sub, "");
            } else ls[ls.length - 1] += c.textContent ?? "";
          });
          if (ls.length > 1 && ls[ls.length - 1] === "") ls.pop();
          return ls;
        };
        for (const c of el.childNodes) {
          if (c.nodeName === "BR") {
            lines.push(cur || "");
            cur = "";
          } else if (c.nodeName === "DIV" || c.nodeName === "P") {
            if (cur !== null) lines.push(cur);
            cur = null;
            lines.push(...divLines(c));
          } else cur = (cur || "") + (c.textContent ?? "");
        }
        if (cur !== null && (cur !== "" || !lines.length)) lines.push(cur);
        return lines.join("\n");
      }
      function mkText(/** @type {DocBlock} */ b) {
        const t = document.createElement("div");
        t.className = "ned-t";
        t.dataset.nedT = "";
        editable(t);
        t.textContent = b.x || "";
        if (!b.x) t.classList.add("ned-empty");
        return t;
      }
      function setMarker(/** @type {Element} */ row, /** @type {DocBlock} */ b) {
        let m = row.querySelector(".ned-mk");
        const need = b.t === "ul" || b.t === "ol" || b.t === "todo" || b.t === "quote";
        if (!need) {
          if (m) m.remove();
          return;
        }
        if (!m) {
          m = document.createElement("span");
          m.className = "ned-mk";
          hold(row, ".ned-bc").insertBefore(m, row.querySelector(".ned-t"));
        }
        if (b.t === "todo") {
          m.innerHTML = `<button class="ned-ck${b.c ? " on" : ""}" data-ned-ck role="checkbox" aria-checked="${!!b.c}" aria-label="Done" tabindex="0">${ic("check")}</button>`;
        } else {
          m.innerHTML = "";
          m.textContent = b.t === "ul" ? "•" : b.t === "quote" ? "“" : "";
        }
      }
      function build(/** @type {DocBlock} */ b) {
        const r = document.createElement("div");
        r.className = "ned-b";
        r.dataset.id = b.id;
        r.dataset.t = b.t;
        r.innerHTML = `${ro ? "" : `<button class="ned-grip" data-ned-grip tabindex="-1" aria-label="Drag to move, click for the menu">${ic("grip")}</button>`}<div class="ned-bc"></div>`;
        const c = hold(r, ".ned-bc");
        if (TEXTT[b.t]) {
          c.appendChild(mkText(b));
          setMarker(r, b);
          if (b.t === "todo" && b.c) r.classList.add("done");
        } else if (b.t === "div") c.innerHTML = `<hr class="ned-hr">`;
        else if (b.t === "file") fillFile(r, b);
        else if (b.t === "rec") fillRec(r, b);
        else if (b.t === "job") fillJob(r, b);
        else if (b.t === "crit") fillCrit(r);
        else if (b.t === "notes") fillNotes(r);
        return r;
      }
      function renumber() {
        let n = 0;
        bRows().forEach(r => {
          const b = byId(r.dataset.id);
          if (b && b.t === "ol") {
            n++;
            const m = r.querySelector(".ned-mk");
            if (m && m.textContent !== n + ".") m.textContent = n + ".";
          } else n = 0;
        });
      }
      /** @param {boolean} [animate] */
      function sync(animate) {
        /** @type {HTMLElement | null} */
        let prev = null;
        for (const b of d.blocks) {
          let r = rows.get(b.id),
            fresh = false;
          if (!r) {
            r = build(b);
            rows.set(b.id, r);
            fresh = true;
          }
          /** @type {ChildNode | null} */
          let want = prev ? prev.nextSibling : list.firstChild;
          while (want instanceof Element && want.classList.contains("ned-out")) want = want.nextSibling;
          if (r !== want) list.insertBefore(r, want);
          if (fresh && animate) {
            r.classList.add("ned-in");
            r.addEventListener("animationend", () => r.classList.remove("ned-in"), { once: true });
          }
          prev = r;
        }
        renumber();
        btView();
      }
      function removeRow(/** @type {string} */ bid) {
        const r = rows.get(bid);
        rows.delete(bid);
        if (!r) return;
        if (REDUCED()) return r.remove();
        r.classList.add("ned-out");
        r.addEventListener("animationend", () => r.remove(), { once: true });
        setTimeout(() => r.remove(), 220);
      }
      const idx = (/** @type {string} */ bid) => d.blocks.findIndex(b => b.id === bid);
      /* A focus does not scroll by itself; when the line would leave the view, or sit under a top bar
       that stays in place, the scroll box moves by the smallest amount that brings it back (8 px clear of the bar and of the bottom edge). */
      function reveal(/** @type {HTMLElement | null} */ el) {
        if (!el || !el.getBoundingClientRect) return;
        /** @type {Element | null} */
        let sc = el.parentElement;
        while (
          sc &&
          sc !== document.body &&
          !(/(auto|scroll)/.test(getComputedStyle(sc).overflowY) && sc.scrollHeight > sc.clientHeight + 1)
        )
          sc = sc.parentElement;
        if (!sc || sc === document.body) sc = document.scrollingElement;
        if (!sc) return;
        const box = sc === document.scrollingElement ? { top: 0, bottom: innerHeight } : sc.getBoundingClientRect();
        const bar = [...document.querySelectorAll("header, #top")]
          .filter(h => {
            const s = getComputedStyle(h),
              b = h.getBoundingClientRect();
            return (
              (s.position === "sticky" || s.position === "fixed") &&
              b.top <= box.top + 1 &&
              b.bottom > box.top &&
              b.height < 140 &&
              b.width > 300
            );
          })
          .reduce((a, h) => Math.max(a, h.getBoundingClientRect().bottom), box.top);
        const sel = getSelection(),
          cr = sel && sel.rangeCount && el.contains(sel.anchorNode) ? sel.getRangeAt(0).getBoundingClientRect() : null,
          r = cr && cr.height ? cr : el.getBoundingClientRect(),
          lo = bar + 8,
          hi = box.bottom - 8;
        if (r.top < lo) sc.scrollTop -= Math.ceil(lo - r.top);
        else if (r.bottom > hi) sc.scrollTop += Math.ceil(r.bottom - hi);
      }
      /**
       * @param {string} bid
       * @param {"start" | "end" | number | null} [pos]
       */
      function focusBlock(bid, pos) {
        btFocusing(bid);
        const r = rows.get(bid);
        if (!r) return;
        const /** @type {HTMLElement | null} */ t = r.querySelector(".ned-t,[data-ned-first]");
        if (!t) return;
        t.focus({ preventScroll: true });
        requestAnimationFrame(() => reveal(t));
        if (t.isContentEditable) setCaret(t, pos === "start" ? 0 : pos === "end" || pos == null ? null : pos);
      }
      const textRows = () => d.blocks.filter(b => TEXTT[b.t] || b.t === "job");
      /**
       * @param {number} i
       * @param {DocBlock} b
       * @param {{ focus?: boolean, pos?: "start" | "end" | number | null }} [o]
       */
      function insertAt(i, b, o) {
        d.blocks.splice(i, 0, b);
        sync(true);
        touch();
        if (o && o.focus) focusBlock(b.id, o.pos || "start");
        return b;
      }
      /**
       * @param {string} bid
       * @param {DocBlock} b
       * @param {{ focus?: boolean, pos?: "start" | "end" | number | null }} [o]
       */
      const after = (bid, b, o) => insertAt(idx(bid) + 1, b, o);
      function turn(/** @type {DocBlock} */ b, /** @type {string} */ t) {
        b.t = t;
        if (t === "todo") b.c = !!b.c;
        const r = rows.get(b.id);
        if (!r) return;
        r.dataset.t = t;
        r.classList.toggle("done", t === "todo" && !!b.c);
        setMarker(r, b);
        renumber();
        touch();
      }
      function del(/** @type {string} */ bid) {
        const b = byId(bid);
        if (!b || FIXED[b.t]) return;
        const i = idx(bid);
        d.blocks.splice(i, 1);
        if (b.t === "file" && b.fid) dropFile(b.fid);
        removeRow(bid);
        renumber();
        touch();
        return i;
      }
      function dropFile(/** @type {string} */ fid) {
        if (d.blocks.some(x => x.t === "file" && x.fid === fid)) return;
        const f = fileOf(fid);
        if (!f) return;
        d.files.splice(d.files.indexOf(f), 1);
        bytesC.delete(fid);
        if (ST && f.n) for (let k = 0; k < f.n; k++) ST.set(chunkKey(id, fid, k), null, 1);
        if (V && V.it.file?.id === fid) closeV(true);
      }
      function ensureTextAfter(/** @type {string} */ bid) {
        const i = idx(bid),
          nx = d.blocks[i + 1];
        if (nx && TEXTT[nx.t]) return nx;
        return after(bid, { id: uid(), t: "p", x: "" });
      }
      /* ----- typing, keys, paste ----- */
      on(list, "input", e => {
        const t = closest(e, ".ned-t");
        if (!t || !list.contains(t)) return;
        const row = ancestor(t, ".ned-b"),
          b = byId(row.dataset.id);
        if (!b) return;
        const x = b.t === "job" ? plainOf(t) : t.textContent;
        b.x = x;
        t.classList.toggle("ned-empty", !x);
        touch();
        if (b.t === "p") {
          if (x === "---") {
            b.t = "div";
            b.x = "";
            replaceRow(b);
            const nx = ensureTextAfter(b.id);
            focusBlock(nx.id);
            return;
          }
          for (const [re, tt] of MDS)
            if (re.test(x)) {
              t.textContent = "";
              b.x = "";
              t.classList.add("ned-empty");
              turn(b, tt);
              setCaret(t, 0);
              return;
            }
        }
        slashCheck(t, b);
      });
      function replaceRow(/** @type {DocBlock} */ b) {
        const old = rows.get(b.id),
          r = build(b);
        rows.set(b.id, r);
        if (old) old.replaceWith(r);
        r.classList.add("ned-in");
        r.addEventListener("animationend", () => r.classList.remove("ned-in"), { once: true });
        renumber();
        touch();
      }
      on(list, "keydown", e => {
        const t = closest(e, ".ned-t");
        if (!t) return;
        const row = ancestor(t, ".ned-b"),
          b = byId(row.dataset.id);
        if (!b) return;
        if (menu && menuKey(e, t, b)) return;
        const mod = e.metaKey || e.ctrlKey || e.altKey;
        if ((e.key === "End" || e.key === "Home") && !mod && !e.isComposing) {
          e.preventDefault();
          const sel = getSelection(),
            dir = e.key === "End" ? "forward" : "backward";
          try {
            sel?.modify(e.shiftKey ? "extend" : "move", dir, "lineboundary");
          } catch (er) {
            if (!e.shiftKey) setCaret(t, e.key === "Home" ? 0 : null);
          }
          reveal(t);
          return;
        }
        if (b.t === "job") {
          if (e.key === "ArrowDown" && !mod && atEdge(t, 1)) {
            e.preventDefault();
            nextText(b, 1);
          }
          return;
        }
        if (e.key === "Enter" && !e.shiftKey && !mod && !e.isComposing) {
          e.preventDefault();
          split(b, t);
        } else if (e.key === "Backspace" && !mod && collapsed() && caretOf(t) === 0) {
          e.preventDefault();
          back(b, t);
        } else if ((e.key === "ArrowUp" || e.key === "ArrowDown") && !mod && !e.shiftKey && collapsed()) {
          const dir = e.key === "ArrowUp" ? -1 : 1;
          if (atEdge(t, dir)) {
            e.preventDefault();
            nextText(b, dir);
          }
        }
      });
      const collapsed = () => {
        const s = getSelection();
        return !s || !s.rangeCount || s.isCollapsed;
      };
      function atEdge(/** @type {HTMLElement} */ t, /** @type {number} */ dir) {
        const off = caretOf(t),
          len = t.textContent.length;
        if (off == null) return false;
        if (dir < 0 && off === 0) return true;
        if (dir > 0 && off === len) return true;
        const cr = caretRect(t),
          tr = t.getBoundingClientRect();
        return dir < 0 ? cr.top - tr.top < 6 : tr.bottom - cr.bottom < 6;
      }
      function nextText(/** @type {DocBlock} */ b, /** @type {number} */ dir) {
        const tl = textRows(),
          i = tl.indexOf(b) + dir,
          n = tl[i];
        if (n) focusBlock(n.id, dir < 0 ? "end" : "start");
      }
      function split(/** @type {DocBlock} */ b, /** @type {HTMLElement} */ t) {
        if (!collapsed()) document.execCommand("delete");
        const off = caretOf(t) ?? (t.textContent || "").length,
          x = t.textContent,
          head = x.slice(0, off),
          tail = x.slice(off);
        if ((b.t === "ul" || b.t === "ol" || b.t === "todo") && !x) {
          t.textContent = "";
          turn(b, "p");
          return;
        }
        const same = b.t === "ul" || b.t === "ol" || b.t === "todo" ? b.t : "p",
          /** @type {DocBlock} */
          nb = { id: uid(), t: same, x: tail };
        if (same === "todo") nb.c = false;
        t.textContent = head;
        b.x = head;
        t.classList.toggle("ned-empty", !head);
        after(b.id, nb, { focus: true, pos: "start" });
      }
      function back(/** @type {DocBlock} */ b, /** @type {HTMLElement} */ t) {
        if (b.t !== "p") {
          turn(b, "p");
          return;
        }
        const tl = d.blocks,
          i = idx(b.id),
          pv = tl[i - 1];
        if (!pv) return;
        if (TEXTT[pv.t] || pv.t === "job") {
          const pvRow = rows.get(pv.id);
          if (!pvRow) return;
          const pr = hold(pvRow, ".ned-t"),
            len = (pr.textContent || "").length;
          pr.textContent += b.x;
          pv.x = pr.textContent;
          pr.classList.toggle("ned-empty", !pv.x);
          del(b.id);
          pr.focus();
          setCaret(pr, len);
        } else if (!b.x && pv.t === "div") {
          del(pv.id);
        }
      }
      on(list, "click", e => {
        const ck = closest(e, "[data-ned-ck]");
        if (!ck || ro) return;
        const b = byId(ancestor(ck, ".ned-b").dataset.id);
        if (!b) return;
        b.c = !b.c;
        ck.classList.toggle("on", b.c);
        ck.setAttribute("aria-checked", String(b.c));
        ancestor(ck, ".ned-b").classList.toggle("done", b.c);
        touch();
      });
      on(list, "keydown", e => {
        const ck = closest(e, "[data-ned-ck]");
        if (ck && (e.key === " " || e.key === "Enter")) {
          e.preventDefault();
          ck.click();
        }
      });
      on(list, "focusin", e => {
        const t = closest(e, ".ned-t");
        if (t) ancestor(t, ".ned-b").classList.add("focus");
      });
      on(list, "focusout", e => {
        const t = closest(e, ".ned-t");
        if (t) ancestor(t, ".ned-b").classList.remove("focus");
      });
      on(list, "paste", e => {
        const t = closest(e, ".ned-t");
        if (!t) return;
        const cd = e.clipboardData;
        if (!cd) return;
        if (cd.files && cd.files.length) {
          e.preventDefault();
          const row = ancestor(t, ".ned-b");
          addFiles([...cd.files], row.dataset.id);
          return;
        }
        const text = cd.getData("text/plain");
        if (text == null) return;
        e.preventDefault();
        const row = ancestor(t, ".ned-b"),
          b = byId(row.dataset.id),
          lines = text.replace(/\r/g, "").split("\n");
        if (!b) return;
        if (lines.length === 1 || b.t === "job") {
          document.execCommand("insertText", false, text);
          return;
        }
        const off = caretOf(t) ?? (t.textContent || "").length,
          x = t.textContent,
          head = x.slice(0, off),
          tail = x.slice(off),
          first = lines.shift() ?? "";
        let f0 = first;
        if (b.t === "p" && !head) {
          const m0 = mdLine(first);
          if (m0.t !== "p") {
            turn(b, m0.t);
            f0 = m0.x;
          }
        }
        t.textContent = head + f0;
        b.x = t.textContent;
        t.classList.toggle("ned-empty", !b.x);
        let ref = b.id;
        const last = lines.length - 1;
        lines
          .filter((l, i) => l !== "" || i === last)
          .forEach((l, i, arr) => {
            const m = mdLine(l),
              /** @type {DocBlock} */
              nb = { id: uid(), t: m.t, x: m.x + (i === arr.length - 1 ? tail : "") };
            if (nb.t === "todo") nb.c = false;
            d.blocks.splice(idx(ref) + 1, 0, nb);
            ref = nb.id;
          });
        sync(true);
        touch();
        focusBlock(ref, "end");
      });
      on(list, "dblclick", e => {
        const f = closest(e, "[data-ned-fid]");
        if (f) openV(f.dataset.nedFid || "");
      });
      /* the empty space under the last block gives a place to write */
      on(card, "click", e => {
        if (
          ro ||
          !(
            e.target === card ||
            e.target === list ||
            (e.target instanceof Element && e.target.classList.contains("ned-tail"))
          )
        )
          return;
        /* the line for free writing sits where the drawing puts the writing: under the job text (after the free blocks that already follow it), before Criteria and Notes */
        let at = d.blocks.findIndex(x => x.t === "job") + 1;
        while (at < d.blocks.length && !FIXED[d.blocks[at].t]) at++;
        const run = d.blocks.slice(Math.max(0, d.blocks.findIndex(x => x.t === "job") + 1), at),
          empty = run.find(x => x.t === "p" && !x.x);
        if (empty) return focusBlock(empty.id);
        const b = { id: uid(), t: "p", x: "" };
        insertAt(at, b, { focus: true });
      });
      /* ----- the slash menu ----- */
      function slashCheck(/** @type {HTMLElement} */ t, /** @type {DocBlock} */ b) {
        if (ro) return closeMenu();
        const off = caretOf(t);
        if (off == null) return closeMenu();
        const x = t.textContent.slice(0, off),
          m = /(^|\s)\/([^/\n]*)$/.exec(x);
        if (!m) {
          if (ph && ph.id === b.id) ph = null;
          return closeMenu();
        }
        const pos = off - m[2].length - 1;
        if (ph && ph.id === b.id && ph.pos === pos) return;
        if (/\s/.test(m[2]) && !slashFilter(m[2]).length) {
          ph = { id: b.id, pos };
          return closeMenu();
        } /* two words that match nothing: it was not a command */
        ph = null;
        if (menu) menu.update(t, b, pos, m[2]);
        else openMenu(t, b, pos, m[2]);
      }
      function openMenu(
        /** @type {HTMLElement} */ t,
        /** @type {DocBlock} */ b,
        /** @type {number} */ pos,
        /** @type {string} */ q
      ) {
        const el = el$(
          `<div class="ned-sm" role="listbox" aria-label="Blocks"><div class="ned-sl"><div class="ned-hl"></div><div class="ned-si-list"></div></div></div>`
        );
        document.body.appendChild(el);
        /** @type {Menu} */
        const mn = {
          el,
          t,
          b,
          pos,
          q: "",
          sel: 0,
          items: [],
          update(t2, b2, p2, q2) {
            this.t = t2;
            this.b = b2;
            this.pos = p2;
            if (q2 !== this.q) {
              this.q = q2;
              this.sel = 0;
              fill();
            }
            place();
          }
        };
        menu = mn;
        const sl = hold(el, ".ned-sl"),
          il = hold(el, ".ned-si-list"),
          hl = hold(el, ".ned-hl");
        const fill = () => {
          mn.items = slashFilter(mn.q);
          il.innerHTML = mn.items.length
            ? mn.items
                .map(
                  (s, i) =>
                    `<button class="ned-si${i === mn.sel ? " on" : ""}" data-i="${i}" data-k="${s.k}" role="option" tabindex="-1"><span class="g">${IC[s.g] ? ic(s.g) : esc(s.g)}</span><span class="tx"><b>${esc(s.l)}</b><small>${esc(s.h)}</small></span></button>`
                )
                .join("")
            : `<div class="ned-sn">No block matches “${esc(mn.q)}”</div>`;
          hl.style.display = mn.items.length ? "" : "none";
          moveHl(true);
        };
        /** @param {boolean} [instant] */
        const moveHl = instant => {
          hl.style.transition = instant ? "none" : "";
          hl.style.transform = `translateY(${mn.sel * 40}px)`;
          if (instant) {
            void hl.offsetWidth;
            hl.style.transition = "";
          }
          il.querySelectorAll(".ned-si").forEach((n, i) => n.classList.toggle("on", i === mn.sel));
          const n = il.children[mn.sel];
          if (n instanceof HTMLElement) {
            const top = n.offsetTop,
              h = n.offsetHeight;
            if (top < sl.scrollTop) sl.scrollTop = top;
            else if (top + h > sl.scrollTop + sl.clientHeight) sl.scrollTop = top + h - sl.clientHeight;
          }
        };
        mn.moveHl = moveHl;
        const place = () => {
          const cr = caretRect(mn.t),
            w = 288;
          const left = clamp(cr.left, 8, innerWidth - w - 8);
          const below = innerHeight - cr.bottom - 14,
            above = cr.top - 14;
          sl.style.maxHeight = "";
          const full = Math.min(el.offsetHeight || 340, 340),
            useBelow = below >= full || below >= above,
            room = Math.max(120, Math.min(340, useBelow ? below : above));
          sl.style.maxHeight = room + "px";
          const hh = el.offsetHeight || Math.min(room + 12, 340);
          let top = useBelow ? cr.bottom + 6 : cr.top - hh - 6;
          top = useBelow ? Math.max(top, 8) : clamp(top, 8, Math.max(8, innerHeight - hh - 8));
          el.style.left = left + "px";
          el.style.top = top + "px";
        };
        /* judge-need-4 H1: after "/" low in the window, the page scrolls and the blocks above settle (measured: the line moved 114 px up within 180 ms with no
         scroll event), AFTER the menu was placed. While the menu is open, each frame compares the line's box with the one it was placed for and places the
         menu (fixed) again when it moved, so it stays above (or below) its own line and never covers it */
        let at = "",
          raf = 0;
        const watch = () => {
          raf = 0;
          if (!menu || menu.el !== el || !el.isConnected || !menu.t.isConnected) return;
          const cr = caretRect(menu.t),
            k = Math.round(cr.top) + ":" + Math.round(cr.bottom) + ":" + innerHeight;
          if (k !== at) {
            at = k;
            place();
          }
          raf = requestAnimationFrame(watch);
        };
        mn.off = () => {
          if (raf) cancelAnimationFrame(raf);
          raf = 0;
        };
        raf = requestAnimationFrame(watch);
        on(il, "pointermove", e => {
          const n = closest(e, ".ned-si");
          if (n && Number(n.dataset.i) !== mn.sel) {
            mn.sel = Number(n.dataset.i);
            moveHl();
          }
        });
        on(il, "pointerdown", e => {
          if (closest(e, ".ned-si")) e.preventDefault();
        });
        on(il, "click", e => {
          const n = closest(e, ".ned-si");
          if (n) {
            mn.sel = Number(n.dataset.i);
            pick();
          }
        });
        mn.place = place;
        mn.q = q;
        fill();
        place();
        el.classList.add("ned-sm-in");
      }
      function closeMenu() {
        if (!menu) return;
        if (menu.off) menu.off();
        menu.el.remove();
        menu = null;
      }
      function menuKey(/** @type {KeyboardEvent} */ e, /** @type {HTMLElement} */ t, /** @type {DocBlock} */ b) {
        const mn = menu;
        if (!mn) return false;
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          const n = mn.items.length;
          if (n) {
            mn.sel = (mn.sel + (e.key === "ArrowDown" ? 1 : n - 1)) % n;
            mn.moveHl?.();
          }
          return true;
        }
        if (e.key === "Enter" || e.key === "Tab") {
          e.preventDefault();
          if (mn.items.length) pick();
          else closeMenu();
          return true;
        }
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          ph = { id: b.id, pos: mn.pos };
          closeMenu();
          return true;
        }
        return false;
      }
      function pick() {
        const mn = menu;
        if (!mn) return;
        const it = mn.items[mn.sel];
        if (!it) return;
        const { t, b, pos } = mn,
          off = caretOf(t) ?? (t.textContent || "").length,
          x = t.textContent;
        closeMenu();
        t.textContent = x.slice(0, pos) + x.slice(off);
        b.x = t.textContent;
        t.classList.toggle("ned-empty", !b.x);
        setCaret(t, pos);
        runCmd(it.k, b);
      }
      function runCmd(/** @type {string} */ k, /** @type {DocBlock} */ b) {
        const fixed = !!FIXED[b.t],
          empty = !b.x;
        if (TEXTT[k]) {
          if (!fixed) {
            if (k === "p") {
              turn(b, "p");
            } else turn(b, k);
            focusBlock(b.id);
          } else {
            /** @type {DocBlock} */
            const nb = { id: uid(), t: k, x: "" };
            if (k === "todo") nb.c = false;
            after(b.id, nb, { focus: true });
          }
          return;
        }
        const at = fixed || !empty ? b.id : null,
          pos = at ? idx(at) + 1 : idx(b.id);
        if (k === "div") {
          /** @type {DocBlock} */
          const nb = { id: uid(), t: "div" };
          if (!at) {
            d.blocks.splice(idx(b.id), 1, nb);
            removeRow(b.id);
            sync(true);
            touch();
          } else insertAt(pos, nb);
          const nx = ensureTextAfter(nb.id);
          focusBlock(nx.id);
          return;
        }
        if (k === "file") {
          pickFile(at ? at : prevOf(b.id), !at && empty ? b.id : null);
          return;
        }
        if (k === "rec") {
          /** @type {DocBlock} */
          const nb = {
            id: uid(),
            t: "rec",
            link: "",
            source: "manual",
            externalId: null,
            title: "",
            startedAt: "",
            durationSec: 0,
            summary: "",
            actions: [],
            syncedAt: null
          };
          if (!at) {
            d.blocks.splice(idx(b.id), 1, nb);
            removeRow(b.id);
            sync(true);
            touch("file");
          } else {
            insertAt(pos, nb);
            fire("file");
          }
          {
            const r = rows.get(nb.id),
              /** @type {HTMLElement | null} */ i = r ? r.querySelector("[data-ned-link]") : null;
            if (i) i.focus();
          }
          return;
        }
        if (k === "note") {
          openComposer();
          return;
        }
      }
      const prevOf = (/** @type {string} */ bid) => {
        const i = idx(bid);
        return d.blocks[i - 1] ? d.blocks[i - 1].id : null;
      };
      on(
        document,
        "pointerdown",
        e => {
          if (menu && !inside(menu.el, e)) closeMenu();
          if (bm && !inside(bm.el, e) && !closest(e, "[data-ned-grip]")) closeBm();
        },
        true
      );
      on(
        window,
        "scroll",
        e => {
          if ((menu && inside(menu.el, e)) || (bm && inside(bm.el, e))) return;
          if (menu && menu.place) menu.place();
          if (bm && performance.now() - bm.t0 > 300)
            closeBm(); /* a scroll that lands just after the grip click (the page scrolled the grip into view) must not close the menu it opened */
        },
        true
      );
      cleanup.push(() => {
        closeMenu();
        closeBm();
      });
      /* ----- the grip: a click opens the block menu, a drag moves the block ----- */
      on(list, "pointerdown", e => {
        const g = closest(e, "[data-ned-grip]");
        if (!g || e.button !== 0) return;
        const row = ancestor(g, ".ned-b");
        beginDrag(e, row, g);
      });
      function closeBm() {
        if (bm) {
          bm.el.remove();
          bm = null;
        }
      }
      function openBm(/** @type {HTMLElement} */ row, /** @type {HTMLElement} */ g) {
        closeBm();
        const b = byId(row.dataset.id);
        if (!b) return;
        const fixed = !!FIXED[b.t];
        const el = el$(
          `<div class="ned-bm" role="menu"><div class="ned-bs"><button class="ned-bi" data-a="turn" ${fixed || !TEXTT[b.t] ? "disabled" : ""}><span class="g">${ic("sliders")}</span>Turn into<span class="sp"></span>${ic("chr")}</button><div class="ned-bt" hidden>${TURN.map(s => `<button class="ned-bi" data-a="to" data-k="${s.k}"><span class="g">${esc(s.g)}</span>${esc(s.l)}</button>`).join("")}</div></div>${BM.map(([a, l, i]) => `<button class="ned-bi${a === "del" ? " bad" : ""}" data-a="${a}" ${(a === "del" || a === "dup") && fixed ? 'disabled title="This part stays in the document"' : ""}><span class="g">${ic(i)}</span>${l}</button>`).join("")}</div>`
        );
        document.body.appendChild(el);
        const gr = g.getBoundingClientRect(),
          w = 196;
        el.style.left = clamp(gr.left, 8, innerWidth - w - 8) + "px";
        const hh = el.offsetHeight;
        el.style.top = (gr.bottom + 6 + hh > innerHeight - 8 ? Math.max(8, gr.top - hh - 6) : gr.bottom + 6) + "px";
        bm = { el, id: b.id, t0: performance.now() };
        el.addEventListener("click", e => {
          const bt = closest(e, ".ned-bi");
          if (!(bt instanceof HTMLButtonElement) || bt.disabled) return;
          const a = bt.dataset.a,
            bb = byId(b.id);
          if (a === "turn") {
            const tt = hold(el, ".ned-bt");
            tt.hidden = !tt.hidden;
            return;
          }
          if (!bb) return;
          if (a === "to") {
            turn(bb, bt.dataset.k || "");
            closeBm();
            return;
          }
          if (a === "del") {
            const i = del(bb.id);
            closeBm();
            const nb = i === undefined ? undefined : d.blocks[Math.max(0, i - 1)];
            if (nb && (TEXTT[nb.t] || nb.t === "job")) focusBlock(nb.id, "end");
            return;
          }
          if (a === "dup") {
            /** @type {DocBlock} */
            const c = JSON.parse(JSON.stringify(bb));
            c.id = uid();
            if (c.actions)
              c.actions.forEach(t => {
                t.id = uid();
              });
            after(bb.id, c);
            closeBm();
            return;
          }
          if (a === "up" || a === "down") {
            move(idx(bb.id), idx(bb.id) + (a === "up" ? -1 : 1));
            closeBm();
          }
        });
        el.addEventListener("keydown", e => {
          if (e.key === "Escape") {
            e.stopPropagation();
            closeBm();
            g.focus();
          }
        });
      }
      function move(/** @type {number} */ from, /** @type {number} */ to) {
        if (to < 0 || to >= d.blocks.length || from === to) return;
        const [b] = d.blocks.splice(from, 1);
        d.blocks.splice(to, 0, b);
        sync(false);
        const r = rows.get(b.id);
        if (r) {
          r.classList.add("ned-land");
          r.addEventListener("animationend", () => r.classList.remove("ned-land"), { once: true });
        }
        touch("reorder");
      }
      function beginDrag(/** @type {PointerEvent} */ e, /** @type {HTMLElement} */ row, /** @type {HTMLElement} */ g) {
        const x0 = e.clientX,
          y0 = e.clientY;
        let active = false,
          /** @type {DOMRect[]} */
          rects,
          /** @type {number} */
          from,
          /** @type {number} */
          h,
          /** @type {number} */
          tgt,
          /** @type {HTMLElement[]} */
          others,
          /** @type {number} */
          lineY,
          /** @type {DOMRect} */
          lrect;
        const items = () => bRows();
        const line = document.createElement("div");
        line.className = "ned-line";
        const mv = (/** @type {PointerEvent} */ ev) => {
          const dy = ev.clientY - y0;
          if (!active) {
            if (Math.hypot(ev.clientX - x0, dy) < 4) return;
            active = true;
            const els = items();
            rects = els.map(n => n.getBoundingClientRect());
            from = els.indexOf(row);
            h = rects[from].height;
            others = els.filter(n => n !== row);
            lrect = list.getBoundingClientRect();
            list.classList.add("ned-dragging");
            row.classList.add("ned-lift");
            list.appendChild(line);
            drag = { row };
            closeMenu();
            closeBm();
            document.body.classList.add("ned-grabbing");
          }
          row.style.transform = `translateY(${dy}px)`;
          const c = rects[from].top + dy + h / 2;
          tgt = others.filter((n, j) => {
            const r = rects[j < from ? j : j + 1];
            return r.top + r.height / 2 < c;
          }).length;
          others.forEach((n, j) => {
            const o = j < from ? j : j + 1;
            n.style.transform =
              j >= tgt && o < from ? `translateY(${h}px)` : j < tgt && o > from ? `translateY(${-h}px)` : "";
          });
          const ref =
            tgt < others.length
              ? rects[tgt < from ? tgt : tgt + 1]
              : rects[rects.length - 1 === from ? from - 1 : rects.length - 1];
          lineY = (tgt < others.length ? ref.top : ref.bottom) - lrect.top;
          if (tgt === from) lineY = rects[from].top - lrect.top;
          line.style.transform = `translateY(${lineY}px)`;
        };
        const up = (/** @type {PointerEvent} */ ev) => {
          g.removeEventListener("pointermove", mv);
          g.removeEventListener("pointerup", up);
          g.removeEventListener("pointercancel", up);
          try {
            g.releasePointerCapture(ev.pointerId);
          } catch (x) {
            /* released */
          }
          if (!active) {
            openBm(row, g);
            return;
          }
          const els = items();
          list.classList.remove("ned-dragging");
          document.body.classList.remove("ned-grabbing");
          line.remove();
          drag = null;
          els.forEach(n => {
            n.style.transition = "none";
            n.style.transform = "";
          });
          row.classList.remove("ned-lift");
          void list.offsetWidth;
          els.forEach(n => {
            n.style.transition = "";
          });
          if (tgt !== from) move(from, tgt);
        };
        g.setPointerCapture(e.pointerId);
        g.addEventListener("pointermove", mv);
        g.addEventListener("pointerup", up);
        g.addEventListener("pointercancel", up);
      }
      /* ----- files: by drop, by "/File", by paste ----- */
      const picker = document.createElement("input");
      picker.type = "file";
      picker.multiple = true;
      picker.className = "ned-pick";
      picker.setAttribute("aria-hidden", "true");
      picker.tabIndex = -1;
      root.appendChild(picker);
      picker.addEventListener("change", () => {
        const fs = [...(picker.files || [])],
          at = adding;
        picker.value = "";
        adding = null;
        if (fs.length) addFiles(fs, at && at.after, at && at.replace);
      });
      /**
       * @param {string | null} afterId
       * @param {string | null} replaceId
       */
      function pickFile(afterId, replaceId) {
        adding = { after: afterId, replace: replaceId };
        picker.click();
      }
      const hasFiles = (/** @type {DragEvent} */ e) =>
        e.dataTransfer && [...(e.dataTransfer.types || [])].includes("Files");
      let dz = 0;
      on(wrap, "dragenter", e => {
        if (ro || !hasFiles(e)) return;
        dz++;
        card.classList.add("ned-dzon");
      });
      on(wrap, "dragover", e => {
        if (ro || !hasFiles(e)) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
      });
      on(wrap, "dragleave", e => {
        if (!hasFiles(e)) return;
        dz = Math.max(0, dz - 1);
        if (!dz) card.classList.remove("ned-dzon");
      });
      on(wrap, "drop", e => {
        if (ro || !hasFiles(e)) return;
        e.preventDefault();
        dz = 0;
        card.classList.remove("ned-dzon");
        const rs = bRows();
        let at = null;
        for (const r of rs) {
          const q = r.getBoundingClientRect();
          if (q.top + q.height / 2 < e.clientY) at = r.dataset.id;
        }
        addFiles([...(e.dataTransfer?.files || [])], at || (d.blocks[0] && d.blocks[0].id));
      });
      function notice(/** @type {string} */ msg) {
        const n = el$(
          `<div class="ned-notice" role="alert"><span class="ni">${ic("file")}</span><span class="nt">${esc(msg)}</span><button class="ned-x" aria-label="Dismiss">${ic("x")}</button></div>`
        );
        notices.appendChild(n);
        const gone = () => {
          n.classList.add("out");
          setTimeout(() => n.remove(), 160);
        };
        hold(n, "button").onclick = gone;
        setTimeout(gone, 9000);
      }
      /**
       * @param {File[]} files
       * @param {string | null} [afterId]
       * @param {string | null} [replaceId]
       */
      function addFiles(files, afterId, replaceId) {
        let ref = afterId || (d.blocks.find(b => b.t === "job") || d.blocks[0]).id;
        files.forEach(file => {
          if (file.size > MAXB) {
            notice(
              `“${file.name}” is ${fmtSize(file.size)}. A file can be 5 MB at most in this version, so it was not added.`
            );
            return;
          }
          const f = {
            id: uid(),
            name: file.name,
            kind: kindOf(file.name, file.type),
            mime: file.type || "",
            size: file.size,
            n: 0,
            at: new Date().toISOString(),
            by: whoName(ctx),
            ready: false
          };
          d.files.push(f);
          /** @type {DocBlock} */
          const nb = { id: uid(), t: "file", fid: f.id };
          if (replaceId && byId(replaceId)) {
            d.blocks.splice(idx(replaceId), 1, nb);
            removeRow(replaceId);
            replaceId = null;
            sync(true);
          } else {
            d.blocks.splice(idx(ref) + 1, 0, nb);
            sync(true);
          }
          ref = nb.id;
          touch("file");
          if (f.kind === "pdf") warmPdf();
          const row = rows.get(nb.id),
            /** @type {HTMLElement | null} */ bar = row ? row.querySelector(".ned-prog i") : null;
          const prog = (/** @type {number} */ p) => {
            if (bar) bar.style.transform = `scaleX(${p})`;
          };
          const fr = new FileReader();
          fr.onprogress = ev => {
            if (ev.lengthComputable) prog((ev.loaded / ev.total) * 0.8);
          };
          fr.onerror = () => {
            notice(`“${file.name}” could not be read, so it was not added.`);
            const i = d.blocks.indexOf(nb);
            if (i > -1) {
              d.blocks.splice(i, 1);
              removeRow(nb.id);
            }
            d.files.splice(d.files.indexOf(f), 1);
            touch();
          };
          fr.onload = () => {
            const res = fr.result;
            if (!(res instanceof ArrayBuffer)) return;
            const u = new Uint8Array(res);
            bytesC.set(f.id, u);
            prog(0.9);
            if (ST && !ST.off) {
              const s = b64(u);
              f.n = Math.max(1, Math.ceil(s.length / CHUNK));
              for (let k = 0; k < f.n; k++)
                ST.set(chunkKey(id, f.id, k), { d: s.slice(k * CHUNK, (k + 1) * CHUNK) }, 1);
            }
            f.ready = true;
            prog(1);
            setTimeout(() => {
              const r = rows.get(nb.id);
              if (r) {
                r.classList.add("ready");
                hold(r, ".ned-fm").textContent = `${KIND[f.kind]} · ${fmtSize(f.size)}`;
              }
            }, 220);
            touch("file");
          };
          fr.readAsArrayBuffer(file);
        });
      }
      function fillFile(/** @type {HTMLElement} */ r, /** @type {DocBlock} */ b) {
        const f = fileOf(b.fid) || { name: "File not found", kind: "other", size: 0, ready: true },
          c = hold(r, ".ned-bc");
        if (f.ready !== false) r.classList.add("ready");
        c.innerHTML = `<div class="ned-file" tabindex="0" role="button" data-ned-fid="${esc(b.fid)}" aria-label="Open ${esc(f.name)}"><span class="ned-fi k-${f.kind}">${ic(KIC[f.kind] || "file")}</span><span class="ned-ft"><b>${esc(f.name)}</b><small class="ned-fm">${f.ready === false ? "Adding" : `${KIND[f.kind]} · ${fmtSize(f.size)}`}</small></span><span class="ned-fo">Open${ic("chr")}</span><span class="ned-prog"><i></i></span></div>`;
      }
      on(list, "click", e => {
        const f = closest(e, "[data-ned-fid]");
        if (f) openV(f.dataset.nedFid || "");
      });
      on(list, "keydown", e => {
        const f = closest(e, "[data-ned-fid]");
        if (f && e.target === f && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          openV(f.dataset.nedFid || "");
        }
      });
      on(
        list,
        "pointerenter",
        e => {
          const f = closest(e, "[data-ned-fid]");
          if (f) {
            const fl = fileOf(f.dataset.nedFid || "");
            if (fl && fl.kind === "pdf") warmPdf();
          }
        },
        true
      );
      /* ----- recordings: a link, a date, a length, the summary and the action points (filled by hand in this version) ----- */
      const isMediaLink = (/** @type {string | null | undefined} */ l) =>
        /\.(mp3|wav|m4a|ogg|aac|mp4|webm|mov)(\?|#|$)/i.test(l || "") || /^blob:/.test(l || "");
      function recHTML(/** @type {DocBlock} */ b) {
        const has = !!b.link,
          sync0 = b.source === "nexus-recorder",
          RO = sync0 ? " readonly" : "";
        if (!has)
          return `<div class="ned-rec ask"><span class="ned-fi k-audio">${ic("mic")}</span><div class="ned-rl"><b>Recording</b><input class="ned-in" data-ned-link data-ned-first placeholder="Paste the link to the meeting recording, then press Enter" aria-label="Link to the meeting recording" value=""></div></div>`;
        return `<div class="ned-rec"><div class="ned-rh"><span class="ned-fi k-audio">${ic("mic")}</span><div class="ned-rt"><input class="ned-in ttl" data-ned-f="title" value="${esc(b.title)}" placeholder="Title of the meeting" aria-label="Title"${RO}>${sync0 ? `<span class="ned-tag">From the meeting recorder</span>` : ""}<small><a class="ned-lk" href="${esc(b.link)}" target="_blank" rel="noopener noreferrer">${esc((b.link || "").replace(/^https?:\/\//, "").slice(0, 60))}</a></small></div><button class="ned-btn sm" data-ned-playrec>${ic("play")}Play</button></div>
        <div class="ned-rm"><label>Date<input class="ned-in" data-ned-f="startedAt" value="${esc(b.startedAt)}" placeholder="2 December"${RO}></label><label>Length in minutes<input class="ned-in" data-ned-f="durMin" value="${b.durationSec ? Math.round(b.durationSec / 60) : ""}" placeholder="25"${RO}></label></div>
        <label class="ned-rs">Summary<textarea class="ned-in" rows="2" data-ned-f="summary" placeholder="What was said, in a few lines"${RO}>${esc(b.summary)}</textarea></label>
        <div class="ned-ap"><span class="ned-lab">Action points</span>${(b.actions || []).map(t => recTodo(t)).join("")}${sync0 ? "" : `<button class="ned-btn ghost sm" data-ned-addap>${ic("plus")}Add an action point</button>`}</div></div>`;
      }
      let recRO = false;
      const recTodo = (/** @type {DocAction} */ t) =>
        `<div class="ned-td${t.done ? " done" : ""}" data-tid="${esc(t.id)}"><button class="ned-ck${t.done ? " on" : ""}" data-ned-tck role="checkbox" aria-checked="${!!t.done}" aria-label="Done">${ic("check")}</button><input class="ned-in bare" data-ned-tx value="${esc(t.text)}" placeholder="Action point" aria-label="Action point"${recRO ? " readonly" : ""}></div>`;
      function fillRec(/** @type {HTMLElement} */ r, /** @type {DocBlock} */ b) {
        recRO = b.source === "nexus-recorder";
        hold(r, ".ned-bc").innerHTML = recHTML(b);
      }
      function redrawRec(/** @type {string} */ bid) {
        const r = rows.get(bid),
          b = byId(bid);
        if (r && b) {
          fillRec(r, b);
          const i = r.querySelector("[data-ned-first]");
        }
      }
      on(list, "keydown", e => {
        const i = closestIn(e, "[data-ned-link]");
        if (i && e.key === "Enter") {
          e.preventDefault();
          const b = byId(ancestor(i, ".ned-b").dataset.id),
            v = i.value.trim();
          if (!v || !b) return;
          b.link = v;
          b.actions = b.actions || [];
          b.source = b.source || "manual";
          touch("file");
          redrawRec(b.id);
          fire("file");
          const r = rows.get(b.id),
            /** @type {HTMLElement | null} */ t = r ? r.querySelector('[data-ned-f="title"]') : null;
          if (t) t.focus();
        }
      });
      on(list, "input", e => {
        const t = e.target;
        if (!(t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement)) return;
        /** @type {HTMLElement | null} */
        const row = t.closest(".ned-b");
        if (!row) return;
        const b = byId(row.dataset.id);
        if (!b || b.t !== "rec") return;
        if (t.dataset.nedF) {
          if (b.source === "nexus-recorder") return;
          if (t.dataset.nedF === "durMin") b.durationSec = Math.max(0, Math.round((+t.value || 0) * 60));
          else {
            const k = t.dataset.nedF;
            if (k === "title" || k === "startedAt" || k === "summary") b[k] = t.value;
          }
          touch();
        } else if (t.matches("[data-ned-tx]")) {
          const td = (b.actions || []).find(x => x.id === ancestor(t, ".ned-td").dataset.tid);
          if (td) {
            td.text = t.value;
            touch();
            if (V && V.rec === b.id) refreshVAp();
          }
        }
      });
      on(list, "click", e => {
        const row = closest(e, ".ned-b");
        if (!row) return;
        const b = byId(row.dataset.id);
        if (!b || b.t !== "rec") return;
        if (closest(e, "[data-ned-tck]")) {
          const td = (b.actions || []).find(x => x.id === must(e, ".ned-td").dataset.tid);
          if (td) {
            td.done = !td.done;
            const n = must(e, ".ned-td");
            n.classList.toggle("done", td.done);
            const k = hold(n, ".ned-ck");
            k.classList.toggle("on", td.done);
            k.setAttribute("aria-checked", String(td.done));
            touch();
            if (V && V.rec === b.id) refreshVAp();
          }
        } else if (closest(e, "[data-ned-addap]")) {
          const td = { id: uid(), text: "", done: false };
          if (!b.actions) b.actions = [];
          b.actions.push(td);
          const bt = must(e, "[data-ned-addap]");
          bt.insertAdjacentHTML("beforebegin", recTodo(td));
          const added = bt.previousElementSibling;
          if (added) hold(added, "input").focus();
          touch();
        } else if (closest(e, "[data-ned-playrec]")) openV("rec:" + b.id);
      });
      on(list, "keydown", e => {
        const i = closestIn(e, "[data-ned-tx]");
        if (i && e.key === "Enter") {
          e.preventDefault();
          hold(ancestor(i, ".ned-ap"), "[data-ned-addap]").click();
        }
      });
      /* ----- the fixed parts: Job, Criteria, Notes ----- */
      /** @param {string} [right] */
      const partHead = (/** @type {string} */ icn, /** @type {string} */ title, right) =>
        `<h2 class="ned-ph">${ic(icn)}<span>${title}</span><span class="sp"></span>${right || ""}</h2>`;
      function fillJob(/** @type {HTMLElement} */ r, /** @type {DocBlock} */ b) {
        const c = hold(r, ".ned-bc");
        c.innerHTML = partHead("doc", "Job");
        {
          const jn = typeof ctx.jobNote === "function" ? ctx.jobNote() : "";
          if (jn) c.insertAdjacentHTML("beforeend", jn);
        }
        const t = mkText(b);
        t.classList.add("ned-job");
        t.dataset.ph = "Paste the job description, or write the need in a few lines. Type “/” for blocks.";
        c.appendChild(t);
        const started = !!(
          need &&
          (need.started || need.boId || need.jobText || (need.found || 0) > 0 || needPeople() > 0)
        );
        if (!b.x && !ro && started)
          c.insertBefore(
            el$(`<p class="ned-quiet" data-ned-quiet>No job description yet. Paste it or write it.</p>`),
            t
          );
        else if (!b.x && !ro) {
          const s = el$(
            `<div class="ned-starts"><button class="ned-start" data-way="crm">${ic("db")}<b>From a CRM request</b><small>The client, the title and the text come with it.</small></button><button class="ned-start" data-way="paste">${ic("notes")}<b>Paste a job description</b><small>${esc(APPBRAND.name)} reads it and drafts the criteria.</small></button><button class="ned-start" data-way="write">${ic("pen")}<b>Write it yourself</b><small>Start with a title and a few lines.</small></button></div><div class="ned-slot"></div>`
          );
          c.insertBefore(s, t);
          if (s.nextElementSibling) c.appendChild(s.nextElementSibling);
        }
        jobBnote(c, b);
        btView();
      }
      /*
       Muted text in the Brief's own small type, no box. Each hides while the Job's text says otherwise (typed, or emptied). */
      const jobFrom = () => {
        const q = need && need.boId && need.bq;
        return q && typeof q === "object" && (q.job === "none" || q.job === "criteria") ? q.job : null;
      };
      function jobBnote(/** @type {HTMLElement | null} */ c, /** @type {DocBlock} */ b) {
        if (!c) return;
        c.querySelectorAll("[data-ned-bnote]").forEach(x => x.remove());
        const f = jobFrom(),
          t = c.querySelector(".ned-job");
        if (!f || !t) return;
        const has = !!String(b.x || "").trim();
        if (f === "none")
          (c.querySelector("[data-ned-quiet],.ned-starts") || t).before(
            el$(
              `<p class="ned-bnote" data-ned-bnote="none"${has ? " hidden" : ""}>The CRM holds no description for this request.</p>`
            )
          );
        else
          t.after(
            el$(
              `<p class="ned-bnote ned-bsrc" data-ned-bnote="criteria"${has ? "" : " hidden"}>From the request's criteria field in the CRM</p>`
            )
          );
      }
      on(list, "click", e => {
        const s = closest(e, "[data-way]");
        if (!s) return;
        const way = s.dataset.way,
          row = ancestor(s, ".ned-b"),
          t = hold(row, ".ned-job");
        row.querySelectorAll(".ned-start").forEach(n => n.classList.toggle("on", n === s));
        if (!ro && !VO) {
          d.start = way;
          persist(id);
        } /* J21.1: picking a way starts the need's document (needdoc.<need> is written) */
        if (way !== "crm") {
          t.focus();
          if (way === "paste") t.dataset.ph = "Paste the job description here";
        }
        fire("start", { way, slot: row.querySelector(".ned-slot") });
      });
      on(list, "input", e => {
        const t = closest(e, ".ned-job");
        if (!t) return;
        const row = ancestor(t, ".ned-b"),
          st = row.querySelector(".ned-starts"),
          /** @type {HTMLElement | null} */ qu = row.querySelector("[data-ned-quiet]");
        if (qu) qu.hidden = !!t.textContent.trim();
        [...row.querySelectorAll("[data-ned-bnote]")]
          .filter(n => n instanceof HTMLElement)
          .forEach(x => {
            x.hidden = x.dataset.nedBnote === "none" ? !!t.textContent.trim() : !t.textContent.trim();
          });
        if (st && t.textContent && !st.classList.contains("gone")) {
          st.classList.add("gone");
          setTimeout(() => {
            if (t.textContent) {
              st.remove();
              const sl = row.querySelector(".ned-slot");
              if (sl && !sl.children.length) sl.remove();
            } else st.classList.remove("gone");
          }, 160);
        }
      });
      /* Criteria: the existing model (X.model.crit), never copied. Weights follow each other so the total stays 100. */
      const M = () => X && X.model,
        wOf = (/** @type {Criterion} */ c) => Mm().S.w[c.id] || 0,
        tot = () => (view() || Mm()).scored.reduce((a, c) => a + wOf(c), 0) || 1,
        share = (/** @type {Criterion} */ c) => Math.round((wOf(c) * 100) / tot());
      /* a need the page says has no criteria of its own (the invented data holds one model): the empty state, never another need's criteria */
      /* the model, the view and the needs object where the code already reads into them without a check: it fails the same way when they are not there */
      const Mm = () => {
        const m = M();
        if (!m) throw new TypeError("no model");
        return m;
      };
      const Vw = () => {
        const v = view();
        if (!v) throw new TypeError("no view");
        return v;
      };
      const Vn = () => {
        if (!V) throw new TypeError("no viewer");
        return V;
      };
      const Xn = () => {
        if (!X) throw new TypeError("no needs");
        return X;
      };
      const noCrit = () => typeof ctx.noCriteria === "function" && !!ctx.noCriteria();
      /* view() is what the
       Brief shows: null for none, else the model. */
      const view = () => {
        const m = M();
        if (!m || !m.crit) return null;
        return noCrit() ? null : m;
      };
      const none = () => {
        const v = view();
        return !v || !v.crit.length;
      };
      let first = false; /* the field opened by "Add a criterion" on a need that shows none */
      /* crit-clear C4: the definition and the source of a criterion, as stored (an older criterion has no origin: its definition only) */
      const ccSrc = (/** @type {Criterion} */ c) =>
        c.origin === "assumed"
          ? `Suggested by ${APPBRAND.name}, not in the text`
          : c.origin === "stated"
            ? c.quote
              ? `From the job text: "${c.quote}"`
              : "From the job text"
            : "";
      const ccTip = (/** @type {Criterion} */ c) => {
        const d = String(c.def || "").trim(),
          s = ccSrc(c);
        return d && s ? d + (/[.!?]$/.test(d) ? " " : ". ") + s : d || s;
      };
      const ccTipA = (/** @type {Criterion} */ c) => {
        const t = ccTip(c);
        return t ? ` data-tip="${esc(t)}" tabindex="0"` : "";
      };
      const ccWhat = (/** @type {Criterion} */ c) => {
        const t = String(c.what || c.def || "").trim();
        return t &&
          t.toLowerCase() !==
            String(c.name || "")
              .trim()
              .toLowerCase()
          ? `<small class="o01cc-d" data-o01cc-what>${esc(t)}</small>`
          : "";
      }; /* a line that only repeats the name is not drawn */
      /* crit-clear C5: "Draft again from the job text" (Edit state, an open need with a job text). rd: null, "busy" or "fail" */
      /** @type {"busy" | "fail" | null} */
      let rd = null;
      const jobTxt = () => {
        const t = String((need && need.jobText) || "").trim();
        if (t) return t;
        const j = d.blocks.find(b => b.t === "job");
        return j ? String(j.x || "").trim() : "";
      };
      const canRedraft = () =>
        !ro &&
        !!need &&
        !!(X && typeof X.needOpen === "function" ? X.needOpen(need) : need) &&
        !!jobTxt() &&
        !!(ST && !ST.off && typeof ST.ai === "function");
      const ccCount = (/** @type {CcRow[]} */ l) =>
        `${l.filter(c => c.must).length} must-have, ${l.filter(c => !c.must).length} scored`;
      const ccCol = (/** @type {string} */ k, /** @type {string} */ title, /** @type {CcRow[]} */ l) =>
        `<section class="o01cc-col" data-o01cc-col="${k}"><div class="o01cc-ch"><h4>${title}</h4><span class="o01cc-n" data-o01cc-n>${ccCount(l)}</span></div><ul>${l.map(c => `<li data-o01cc-item><span class="o01cc-k">${ic(c.must ? "check" : "sliders")}</span><span class="o01cc-t"><b>${esc(c.name)}</b>${c.what || c.def ? `<small>${esc(c.what || c.def)}</small>` : ""}</span></li>`).join("")}</ul></section>`;
      async function redraft() {
        if (rd === "busy") return;
        if (!canRedraft()) {
          redrawCrit();
          return;
        } /* the need was closed while its Brief stayed open: the button goes */
        rd = "busy";
        redrawCrit();
        /** @type {ReadNeedAnswer | null} */
        let a = null;
        try {
          const answer = await ST.ai("read-need", { text: jobTxt() });
          a = typeof answer === "object" ? answer : null;
        } catch (e) {
          a = null;
        }
        const list = a && Array.isArray(a.criteria) ? a.criteria.filter(c => c && String(c.name || "").trim()) : [];
        if (!list.length) {
          rd = "fail";
          redrawCrit();
          return;
        }
        rd = null;
        redrawCrit();
        ccDialog(list, !!a && a.sample === true);
      }
      function ccDialog(/** @type {AiCriterion[]} */ list, /** @type {boolean} */ sample) {
        const m = Mm(),
          now = m.crit.map(c => ({ name: c.name, must: !!c.must, what: c.what, def: c.def })),
          nw = list.map(c => ({
            name: String(c.name).trim(),
            must: c.type === "hard",
            what: String(c.what || "").trim(),
            def: ""
          }));
        const pop = el$(
          `<div class="ned-pop o01ov o01cc-pop" role="presentation"><div class="o01cc-dlg" role="dialog" aria-modal="true" aria-labelledby="o01cc-tt"><h3 id="o01cc-tt">Draft again from the job text</h3>${sample && AiSampleLine ? AiSampleLine.html(true) : ""}<div class="o01cc-cols">${ccCol("now", "Now", now)}${ccCol("new", "New draft", nw)}</div><div class="ned-act o01cc-act"><button class="ned-btn pri" data-o01cc-replace>${ic("check")}Replace my criteria</button><button class="ned-btn" data-o01cc-keep>Keep mine</button></div><p class="o01cc-warn" data-o01cc-warn>If you replace them, the weights and calibration of this need start again.</p></div></div>`
        );
        pop.setAttribute("popover", "manual");
        document.body.appendChild(pop);
        try {
          pop.showPopover();
        } catch (e) {
          pop.removeAttribute("popover");
          pop.classList.add("ned-pop-fallback");
        }
        const close = () => {
          try {
            pop.hidePopover();
          } catch (e) {
            /* closed */
          }
          pop.remove();
          document.removeEventListener("keydown", esc0, true);
          const critRow = rows.get("crit");
          /** @type {HTMLElement | null} */
          const b = critRow ? critRow.querySelector("[data-o01cc-redraft]") : null;
          if (b) b.focus({ preventScroll: true });
        };
        const esc0 = (/** @type {KeyboardEvent} */ e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            close();
          }
        };
        document.addEventListener("keydown", esc0, true);
        cleanup.push(() => {
          if (pop.isConnected) close();
        });
        pop.addEventListener("pointerdown", e => {
          if (e.target === pop) close();
        });
        pop.addEventListener("click", e => {
          if (closest(e, "[data-o01cc-keep]")) return close();
          if (closest(e, "[data-o01cc-replace]")) {
            close();
            replaceCrit(list);
          }
        });
        const /** @type {HTMLElement | null} */ k = pop.querySelector("[data-o01cc-keep]");
        if (k) k.focus({ preventScroll: true });
      }
      /* Replace: the old criteria leave as "remove" does (dropCrit), the new ones join through X.addCrit as drafted ones, the weights are the answer's
       weights made to total 100, the criteria count as drafted (not confirmed) and a finished calibration of this need is let go */
      function replaceCrit(/** @type {AiCriterion[]} */ list) {
        const m = M();
        if (!m) return;
        const old = m.crit.slice(),
          S = Xn().spec;
        old.forEach(c => {
          delete m.S.w[c.id];
        });
        m.crit.splice(0);
        m.musts.splice(0);
        m.scored.splice(0);
        if (S) {
          const ids = new Set(old.map(c => c.id));
          S._add = (S._add || []).filter(x => !ids.has(x.id));
          S._rm = [...new Set([...(S._rm || []), ...old.filter(c => !c.isNew).map(c => c.id)])];
          if (Xn().save) Xn().save("spec");
        }
        const made =
          Xn().addCrit(
            list.map(c => ({
              name: String(c.name).trim(),
              source: String(c.assess || c.name),
              must: c.type === "hard",
              drafted: true,
              what: String(c.what || "").trim(),
              quote: String(c.quote || "").trim(),
              origin: c.origin === "assumed" ? "assumed" : "stated"
            }))
          ) || [];
        const sc = made
            .map((c, j) => ({ c, w: Math.max(0, Number(list[j] && list[j].weight) || 0) }))
            .filter(x => !x.c.must),
          tw = sc.reduce((a, x) => a + x.w, 0);
        let acc = 0;
        sc.forEach((x, i) => {
          const v = i === sc.length - 1 ? 100 - acc : tw ? Math.round((x.w * 100) / tw) : Math.round(100 / sc.length);
          m.S.w[x.c.id] = v;
          acc += v;
        });
        m.S.from = "hand";
        if (m.apply) m.apply();
        if (Xn().save) Xn().save("model");
        if (need) {
          need.critOK = null;
          if (Xn().save) Xn().save("needs");
        }
        ed = false;
        rd = null;
        fire("criteria");
        redrawCrit();
      }
      function critHead() {
        const v = view();
        if (!v || none()) return "NONE YET";
        const ok = Xn().critOK && Xn().critOK();
        return `${ed ? "EDITING" : ok ? "CONFIRMED" : "DRAFTED"} · ${v.musts.length} MUST HAVE · ${v.scored.length} SCORED`;
      }
      function fillCrit(/** @type {HTMLElement} */ r) {
        const c = hold(r, ".ned-bc");
        c.innerHTML =
          partHead("crit", "Criteria", `<span class="ned-cap" data-ned-chead>${critHead()}</span>`) +
          `<div class="ned-cb" data-ned-cb></div><div class="ned-sug-host" data-ned-sug></div>`;
        drawCrit(r);
        paintSug();
      }
      /** @param {HTMLElement} [r] */
      function drawCrit(r) {
        r = r || rows.get("crit");
        if (!r) return;
        if (M() && Mm().crit)
          critSig = Mm()
            .crit.map(c => c.id)
            .join();
        const cb = hold(r, "[data-ned-cb]"),
          hd = r.querySelector("[data-ned-chead]");
        if (hd) hd.textContent = critHead();
        if (none()) {
          cb.innerHTML =
            first && !ro
              ? firstHTML()
              : `<p class="ned-p"><b>No criteria yet.</b> ${esc(APPBRAND.name)} drafts the criteria from the job text. You can also add them by hand.</p>${ro ? "" : addCritHTML(true)}`;
          return;
        }
        first = false;
        const musts =
          Vw()
            .musts.map(
              c =>
                `<span class="ned-chip${ed && ccWhat(c) ? " o01cc-chip" : ""}" data-crit="${esc(c.id)}"${ccTipA(c)}>${ic("check")}${ed && ccWhat(c) ? `<span class="o01cc-nm"><span>${esc(c.name)}</span>${ccWhat(c)}</span>` : esc(c.name)}${ed ? `<button class="ned-cx" data-ned-del="${esc(c.id)}" aria-label="Remove ${esc(c.name)}">${ic("x")}</button>` : ""}</span>`
            )
            .join("") + (ed ? `<button class="ned-chip more" data-ned-more>${ic("plus")}Must have</button>` : "");
        const rowsH = Vw()
          .scored.map(
            c =>
              `<div class="ned-cr" data-crit="${esc(c.id)}">${ed ? `<span class="ned-ch" data-ned-ch aria-hidden="true">${ic("grip")}</span>` : ""}${ed && ccWhat(c) ? `<span class="o01cc-cw"><span class="ned-cn"${ccTipA(c)}>${esc(c.name)}</span>${ccWhat(c)}</span>` : `<span class="ned-cn"${ccTipA(c)}>${esc(c.name)}${c.importance === "important" ? " · Important" : c.importance === "nice" ? " · Nice-to-have" : ""}</span>`}${ed ? `<span class="ned-stp"><button data-ned-stp="-5" aria-label="Lower the weight of ${esc(c.name)}">${ic("minus")}</button><b class="ned-pc" data-ned-pc>${share(c)}%</b><button data-ned-stp="5" aria-label="Raise the weight of ${esc(c.name)}">${ic("plus")}</button></span>` : ""}<span class="ned-trk" data-ned-trk><i style="transform:scaleX(${share(c) / 100})"></i></span>${ed ? `<button class="ned-cx" data-ned-del="${esc(c.id)}" aria-label="Remove ${esc(c.name)}">${ic("x")}</button>` : `<b class="ned-pc" data-ned-pc>${share(c)}%</b>`}</div>`
          )
          .join("");
        cb.innerHTML = `${musts ? `<div class="ned-musts">${musts}</div>` : ""}<div class="ned-bars${ed ? " edit" : ""}">${rowsH}</div>${ed ? addCritHTML() : `<div class="ned-act">${ro ? "" : `<button class="ned-btn${calOK() && !(need && (need.state === "filled" || (O01NEEDSHUT && O01NEEDSHUT.shut(need)))) ? " pri" : ""}" data-ned-cal ${calOK() ? "" : "disabled"}>${ic("sliders")}Calibrate</button><button class="ned-btn" data-ned-edit>${ic("pen")}Edit</button>`}${calOK() || ro ? "" : `<span class="ned-hint">Calibrate after the first search finds people</span>`}</div>`}`;
      }
      const caHTML = () =>
        `<div class="ned-ca" data-ned-ca><span class="ned-ico">${ic("pen")}</span><input class="ned-in bare" data-ned-newc placeholder="Describe a criterion in your words" aria-label="Describe a criterion in your words"><span class="ned-wr" data-ned-wr></span></div>`;
      /** @param {boolean} [bare] */
      const addCritHTML = bare =>
        `<div class="ned-addc">${bare ? "" : caHTML()}<div class="ned-act">${bare ? `<button class="ned-btn" data-ned-first>${ic("plus")}Add a criterion</button>` : `<button class="ned-btn pri" data-ned-done>${ic("check")}Done</button><button class="ned-btn" data-ned-addc>${ic("plus")}Add a criterion</button>${canRedraft() ? `<button class="ned-btn" data-o01cc-redraft${rd === "busy" ? " disabled" : ""}>${ic("sparkles")}Draft again from the job text</button>` : ""}<span class="ned-hint">Weights always add up to 100%</span>`}</div>${bare ? "" : rd === "busy" ? `<p class="o01cc-line" data-o01cc-wait role="status"><i class="ned-spin" aria-hidden="true"></i>${esc(APPBRAND.name)} reads the job text again</p>` : rd === "fail" ? `<p class="o01cc-line o01cc-bad" data-o01cc-fail role="status">${esc(APPBRAND.name)} could not read the job text now. Your criteria are unchanged.</p>` : ""}</div>`;
      /* the field in the place of the first criterion: Enter adds and keeps it open, Escape or leaving it empty closes it */
      const firstHTML = () =>
        `<div class="ned-addc ned-first">${caHTML()}<p class="ned-hint ned-fh">Enter adds it. Esc closes.</p></div>`;
      const calOK = () =>
        !!(!none() && K && K.P && K.P.length > 0 && needPeople() !== 0 && typeof Mm().read === "function");
      /** @param {Element | null} [r] */
      const closeFirst = r => {
        first = false;
        redrawCrit();
        /** @type {HTMLElement | null} */
        const b = r ? r.querySelector("[data-ned-first]") : null;
        if (b) b.focus({ preventScroll: true });
      };
      const redrawCrit = () => {
        const r = rows.get("crit");
        if (r) drawCrit(r);
      };
      function setW(/** @type {Criterion} */ c, /** @type {number} */ v) {
        /* v is the share shown (0 to 100); the others follow so the need's total stays 100 */
        const m = Mm(),
          vs = Vw().scored,
          ids = vs.map(x => x.id).filter(x => x !== c.id);
        if (!ids.length) return;
        const T = 100,
          wc = Math.round((v * T) / 100),
          rest = T - wc,
          old = ids.reduce((a, x) => a + (m.S.w[x] || 0), 0) || 1;
        let acc = 0;
        ids.forEach((x, i) => {
          const nv = i === ids.length - 1 ? rest - acc : Math.round(((m.S.w[x] || 0) * rest) / old);
          m.S.w[x] = Math.max(0, nv);
          acc += m.S.w[x];
        });
        m.S.w[c.id] = wc;
        m.S.from = "hand";
        if (m.apply) m.apply();
        if (Xn().save) Xn().save("model");
        paintW();
        fire("criteria");
      }
      /** @param {Set<string>} [flash] */
      function paintW(flash) {
        const r = rows.get("crit");
        if (!r) return;
        const m = Mm();
        m.scored.forEach(c => {
          const /** @type {HTMLElement | null} */ n = r.querySelector(`.ned-cr[data-crit="${CSS.escape(c.id)}"]`);
          if (!n) return;
          const p = share(c),
            /** @type {HTMLElement | null} */ pc = n.querySelector("[data-ned-pc]"),
            /** @type {HTMLElement | null} */ tk = n.querySelector(".ned-trk i");
          if (pc && pc.textContent !== p + "%") {
            pc.textContent = p + "%";
            if (flash || true) {
              pc.classList.remove("ned-bump");
              void pc.offsetWidth;
              pc.classList.add("ned-bump");
            }
          }
          if (tk) tk.style.transform = `scaleX(${p / 100})`;
          if (flash && flash.has(c.id)) {
            n.classList.remove("ned-flash");
            void n.offsetWidth;
            n.classList.add("ned-flash");
          }
        });
      }
      function norm() {
        const m = Mm(),
          t = m.scored.reduce((s, c) => s + (m.S.w[c.id] || 0), 0);
        if (!t) return;
        let acc = 0;
        m.scored.forEach((c, i) => {
          const v = i === m.scored.length - 1 ? 100 - acc : Math.round(((m.S.w[c.id] || 0) * 100) / t);
          m.S.w[c.id] = v;
          acc += v;
        });
      }
      function dropCrit(/** @type {string} */ cid) {
        const m = Mm(),
          c = m.crit.find(x => x.id === cid);
        if (!c) return;
        if (!c.must && Vw().scored.length < 2) {
          notice("A need keeps at least one scored criterion.");
          return;
        }
        m.crit.splice(m.crit.indexOf(c), 1);
        const l = c.must ? m.musts : m.scored;
        const i = l.indexOf(c);
        if (i > -1) l.splice(i, 1);
        delete m.S.w[cid];
        if (!c.must) norm();
        const S = Xn().spec;
        if (S) {
          S._add = (S._add || []).filter(x => x.id !== cid);
          if (!c.isNew) S._rm = [...new Set([...(S._rm || []), cid])];
          if (Xn().save) Xn().save("spec");
        }
        m.S.from = "hand";
        if (m.apply) m.apply();
        if (Xn().save) Xn().save("model");
        redrawCrit();
        fire("criteria");
      }
      function addCrit(/** @type {unknown} */ text, /** @type {boolean} */ must) {
        const t = String(text || "").trim();
        if (!t || !M()) return;
        const made = Xn().addCrit([{ name: t, source: t, must: !!must }]) || [];
        ed = true;
        fire("criteria"); /* first: the page then counts this need as one with criteria of its own */
        redrawCrit();
        const r = rows.get("crit");
        if (r)
          made.forEach(c => {
            const n = r.querySelector(`[data-crit="${CSS.escape(c.id)}"]`);
            if (n) n.classList.add("ned-new");
          });
        const /** @type {HTMLElement | null} */ i = r ? r.querySelector("[data-ned-newc]") : null;
        if (i && !must) i.focus({ preventScroll: true });
      }
      on(list, "click", e => {
        const r = closest(e, '.ned-b[data-t="crit"]');
        if (!r) return;
        if (closest(e, "[data-ned-first]")) {
          first = true;
          redrawCrit();
          const ca = r.querySelector("[data-ned-ca]"),
            /** @type {HTMLElement | null} */ i = r.querySelector("[data-ned-newc]");
          if (ca) ca.classList.add("ned-new");
          if (i) i.focus({ preventScroll: true });
          return;
        }
        if (closest(e, "[data-ned-edit]")) {
          ed = true;
          redrawCrit();
          const /** @type {HTMLElement | null} */ i = r.querySelector("[data-ned-newc]");
          if (i && must(e, "[data-ned-edit]").textContent.includes("Add")) i.focus();
          return;
        }
        if (closest(e, "[data-ned-done]")) {
          ed = false;
          rd = null;
          redrawCrit();
          return;
        }
        if (closest(e, "[data-o01cc-redraft]")) {
          redraft();
          return;
        }
        if (closest(e, "[data-ned-more]")) {
          const b = must(e, "[data-ned-more]");
          b.outerHTML = `<span class="ned-chip more open">${ic("plus")}<input class="ned-in bare" data-ned-newmust placeholder="Describe the must-have" aria-label="Describe the must-have"></span>`;
          const i = holdOf(r, "[data-ned-newmust]", HTMLInputElement);
          i.focus();
          i.addEventListener("blur", () => {
            if (!i.value.trim()) redrawCrit();
          });
          return;
        }
        if (closest(e, "[data-ned-addc]")) {
          const /** @type {HTMLInputElement | null} */ i = r.querySelector("[data-ned-newc]");
          if (i && i.value.trim()) addCrit(i.value, false);
          else if (i) i.focus();
          return;
        }
        const dl = closest(e, "[data-ned-del]");
        if (dl) return dropCrit(dl.dataset.nedDel || "");
        const sp = closest(e, "[data-ned-stp]");
        if (sp) {
          const c = Mm().scored.find(x => x.id === ancestor(sp, ".ned-cr").dataset.crit);
          if (c) setW(c, clamp(Math.round(share(c) / 5) * 5 + Number(sp.dataset.nedStp), 5, 80));
          return;
        }
        if (closest(e, "[data-ned-cal]")) openCal();
      });
      on(list, "focusout", e => {
        const i = closestIn(e, "[data-ned-newc]");
        if (i && first && none() && !i.value.trim() && i.isConnected) closeFirst();
      });
      on(list, "keydown", e => {
        const i = closestIn(e, "[data-ned-newc]");
        if (i && e.key === "Enter") {
          e.preventDefault();
          addCrit(i.value, false);
        } else if (i && e.key === "Escape" && first && none()) {
          e.preventDefault();
          e.stopPropagation();
          closeFirst(i.closest('.ned-b[data-t="crit"]'));
        }
        const mu = closestIn(e, "[data-ned-newmust]");
        if (mu && e.key === "Enter") {
          e.preventDefault();
          addCrit(mu.value, true);
        } else if (mu && e.key === "Escape") {
          e.stopPropagation();
          redrawCrit();
        }
      });
      on(list, "pointerdown", e => {
        const tk = closest(e, "[data-ned-trk]");
        if (!tk || !ed || e.button !== 0) return;
        const c = Mm().scored.find(x => x.id === ancestor(tk, ".ned-cr").dataset.crit);
        if (!c) return;
        e.preventDefault();
        const rc = tk.getBoundingClientRect(),
          at = (/** @type {PointerEvent} */ ev) =>
            clamp(Math.round(((ev.clientX - rc.left) / rc.width) * 20) * 5, 5, 80),
          go = (/** @type {PointerEvent} */ ev) => {
            const v = at(ev);
            if (v !== share(c)) setW(c, v);
          };
        go(e);
        tk.setPointerCapture(e.pointerId);
        const mv = (/** @type {PointerEvent} */ ev) => go(ev),
          up = () => {
            tk.removeEventListener("pointermove", mv);
            tk.removeEventListener("pointerup", up);
          };
        tk.addEventListener("pointermove", mv);
        tk.addEventListener("pointerup", up);
      });
      /* handles of the criteria rows move a criterion in the list */
      on(list, "pointerdown", e => {
        const h = closest(e, "[data-ned-ch]");
        if (!h || e.button !== 0) return;
        e.preventDefault();
        const row = ancestor(h, ".ned-cr"),
          bars = row.parentElement,
          y0 = e.clientY;
        if (!bars) return;
        const kids = () => [...bars.children].filter(n => n instanceof HTMLElement);
        let act = false,
          /** @type {DOMRect[]} */
          rs,
          /** @type {number} */
          from,
          /** @type {number} */
          hh,
          /** @type {number} */
          tgt;
        const mv = (/** @type {PointerEvent} */ ev) => {
          const dy = ev.clientY - y0;
          if (!act) {
            if (Math.abs(dy) < 3) return;
            act = true;
            const els = kids();
            rs = els.map(n => n.getBoundingClientRect());
            from = els.indexOf(row);
            hh = rs[from].height;
            bars.classList.add("ned-dragging");
            row.classList.add("ned-lift");
          }
          row.style.transform = `translateY(${dy}px)`;
          const c = rs[from].top + dy + hh / 2,
            others = kids().filter(n => n !== row);
          tgt = others.filter((n, j) => {
            const r = rs[j < from ? j : j + 1];
            return r.top + r.height / 2 < c;
          }).length;
          others.forEach((n, j) => {
            const o = j < from ? j : j + 1;
            n.style.transform =
              j >= tgt && o < from ? `translateY(${hh}px)` : j < tgt && o > from ? `translateY(${-hh}px)` : "";
          });
        };
        const up = () => {
          h.removeEventListener("pointermove", mv);
          h.removeEventListener("pointerup", up);
          if (!act) return;
          const els = kids();
          bars.classList.remove("ned-dragging");
          els.forEach(n => {
            n.style.transition = "none";
            n.style.transform = "";
          });
          row.classList.remove("ned-lift");
          void bars.offsetWidth;
          els.forEach(n => {
            n.style.transition = "";
          });
          if (tgt !== from) {
            const vs = Vw().scored,
              slots = vs.map(c => Mm().scored.indexOf(c)),
              nv = vs.slice(),
              [c] = nv.splice(from, 1);
            nv.splice(tgt, 0, c);
            slots.forEach((k, j) => {
              Mm().scored[k] = nv[j];
            });
            if (Xn().save) Xn().save("model");
            redrawCrit();
            fire("criteria");
          }
        };
        h.setPointerCapture(e.pointerId);
        h.addEventListener("pointermove", mv);
        h.addEventListener("pointerup", up);
      });
      function openCal() {
        const G = K && typeof K.go === "function" ? K : APP;
        if (!G || typeof G.go !== "function") return;
        shared.O01CRGO = Date.now();
        G.go("o01-criteria");
      }

      /* "From your choices": what Moonshine proposes from the reasons of the recruiter's choices. Read from O01REASON.proposals(needId), acted on through
       O01REASON.decide(needId, key, accept); nothing changes in the criteria before an accept. The card is its own element, so a redraw of the
       bars never replays its motion. */
      const RZ = () =>
        O01REASON && typeof O01REASON.proposals === "function" && typeof O01REASON.decide === "function"
          ? O01REASON
          : null;
      let sugOn = false,
        alive = true,
        critSig = "";
      const sugLines = () => {
        const R = RZ();
        if (!R) return null;
        /** @type {Proposals | undefined} */
        let p;
        try {
          p = R.proposals(String(id));
        } catch (e) {
          return null;
        }
        if (!p) return null;
        const L = [
          ...(p.weights || []).map((/** @type {SugWeight} */ x) =>
            Object.assign({ k: /** @type {const} */ ("weights") }, x)
          ),
          ...(p.texts || []).map((/** @type {SugText} */ x) => Object.assign({ k: /** @type {const} */ ("texts") }, x)),
          ...(p.added || []).map((/** @type {SugAdded} */ x) => Object.assign({ k: /** @type {const} */ ("added") }, x))
        ];
        return { p, L };
      };
      const KT = { weights: "weight", texts: "description", added: "new criterion" };
      function sugLine(/** @type {SugLine} */ l) {
        const right =
          l.k === "weights"
            ? `<span class="ned-ft2" data-up="${l.to > l.from ? 1 : 0}"><s>${Math.round(l.from)}%</s>${ic("ar")}<b>${Math.round(l.to)}%</b></span>`
            : l.k === "texts"
              ? `<span class="ned-ft2 mute">${ic("pen")}new text</span>`
              : `<span class="ned-ft2 mute">${ic("plus")}${l.kind === "must" ? "must have" : "nice to have"}</span>`;
        /* what the line will change, and where it comes from: the sentence it adds (with its level), or the new criterion's text; the recruiter's own words fold under "N quotes" */
        const lv =
          l.level == null || l.level === ""
            ? ""
            : typeof l.level === "number" || /^\d+$/.test(String(l.level))
              ? ` to level ${l.level}`
              : ` to the ${esc(l.level)} level`;
        const what =
            l.k === "texts" && l.add
              ? `Adds${lv}: “${esc(l.add)}”`
              : l.k === "added" && l.text
                ? `Text: “${esc(l.text)}”`
                : "",
          fr = l.k !== "weights" && Array.isArray(l.from) ? l.from.filter(Boolean) : [];
        const more =
          (what ? `<span class="ned-sug-x" data-ned-sugx>${what}</span>` : "") +
          (fr.length
            ? `<button class="ned-sug-qb" data-ned-sugq aria-expanded="false">${fr.length} quote${fr.length === 1 ? "" : "s"}</button><div class="ned-sug-qs"><ul>${fr.map((/** @type {string} */ q) => `<li>“${esc(q)}”</li>`).join("")}</ul></div>`
            : "");
        return `<div class="ned-sug-l" data-key="${esc(l.key)}" data-k="${l.k}"><div class="ned-sug-t"><b>${esc(l.name)}</b><span class="ned-tagk">${KT[l.k]}</span><small>${esc(l.why || "")}</small>${more}</div>${right}<button class="ned-btn sm" data-ned-sugno>Refuse</button><button class="ned-btn sm" data-ned-sugok>${l.k === "added" ? "Add" : "Accept"}</button></div>`;
      }
      /** @type {{ [state: string]: string }} */
      const QUIET = {
        asking: `${APPBRAND.name} is reading your words`,
        failed: `${APPBRAND.name} has not read your words yet`
      };
      function paintSug() {
        const r = rows.get("crit"),
          host = r && r.querySelector("[data-ned-sug]");
        if (!host) return;
        const D = ro ? null : sugLines();
        const show = D && D.p.n >= 5 && (D.L.length || QUIET[D.p.state]);
        if (!show) {
          if (sugOn) {
            sugOn = false;
            host.innerHTML = "";
          }
          return;
        }
        const head = `${D.p.n} choices, ${D.p.reasons} reasons`,
          quiet = QUIET[D.p.state] ? `<p class="ned-sug-q">${esc(QUIET[D.p.state])}</p>` : "";
        if (!sugOn) {
          sugOn = true;
          host.innerHTML = `<div class="ned-sug"><div class="ned-sug-h">${ic("sparkles")}<b>From your choices</b><small>${head}</small><span class="sp"></span>${D.L.length ? `<button class="ned-btn sm" data-ned-sugall="no">Refuse all</button><button class="ned-btn sm pri" data-ned-sugall="ok">Accept all</button>` : ""}</div>${D.p.sample && AiSampleLine ? AiSampleLine.html(true) : ""}<div class="ned-sug-b">${D.L.map(sugLine).join("")}</div>${quiet}</div>`;
          const c = hold(host, ".ned-sug");
          if (!REDUCED()) {
            c.classList.add("ned-in");
            c.addEventListener("animationend", () => c.classList.remove("ned-in"), { once: true });
          }
          return;
        }
        const card = hold(host, ".ned-sug"),
          b = hold(card, ".ned-sug-b"),
          keys = new Set(D.L.map(l => l.key));
        hold(card, ".ned-sug-h small").textContent = head;
        [...b.querySelectorAll(".ned-sug-l")]
          .filter(n => n instanceof HTMLElement)
          .forEach(n => {
            if (!keys.has(n.dataset.key || "")) {
              if (REDUCED()) n.remove();
              else {
                n.classList.add("ned-out");
                setTimeout(() => n.remove(), 140);
              }
            }
          });
        D.L.forEach(l => {
          if (!b.querySelector(`.ned-sug-l[data-key="${CSS.escape(l.key)}"]`)) {
            b.insertAdjacentHTML("beforeend", sugLine(l));
            const n = b.lastElementChild;
            if (n && !REDUCED()) {
              n.classList.add("ned-in");
              n.addEventListener("animationend", () => n.classList.remove("ned-in"), { once: true });
            }
          } else if (l.k === "weights") {
            /** @type {HTMLElement | null} */
            const c = b.querySelector(`.ned-sug-l[data-key="${CSS.escape(l.key)}"] .ned-ft2`);
            if (c) {
              const f = c.querySelector("s"),
                t = c.querySelector("b");
              if (f) f.textContent = Math.round(l.from) + "%";
              if (t) t.textContent = Math.round(l.to) + "%";
              c.dataset.up = l.to > l.from ? "1" : "0";
            }
          }
        });
        const q = card.querySelector(".ned-sug-q");
        if (quiet && !q) card.insertAdjacentHTML("beforeend", quiet);
        else if (!quiet && q) q.remove();
        else if (q) q.textContent = QUIET[D.p.state];
        const hb = hold(card, ".ned-sug-h"),
          all = hb.querySelector("[data-ned-sugall]");
        if (AiSampleLine) AiSampleLine.place(hb, !!D.p.sample);
        if (!D.L.length && all) hb.querySelectorAll("[data-ned-sugall]").forEach(n => n.remove());
        if (!D.L.length && !quiet) {
          sugOn = false;
          card.classList.add("ned-out");
          setTimeout(() => {
            if (!sugOn) host.innerHTML = "";
          }, 140);
        }
      }
      async function sugDecide(/** @type {string[]} */ keys, /** @type {boolean} */ accept) {
        const R = RZ();
        if (!R || !keys.length) return;
        const r = rows.get("crit");
        if (!r) return;
        keys.forEach(k => {
          const /** @type {HTMLElement | null} */ n = r.querySelector(`.ned-sug-l[data-key="${CSS.escape(k)}"]`);
          if (n) n.classList.add("ned-wait");
        });
        for (const k of keys) {
          try {
            await R.decide(String(id), k, accept);
          } catch (e) {
            notice(`${APPBRAND.name} could not apply that line. Nothing was changed by it.`);
            break;
          }
        }
        syncCrit();
        paintSug();
        fire("criteria");
      }
      function syncCrit() {
        const m = M();
        if (!m || !m.crit) return;
        const sig = m.crit.map(c => c.id).join();
        if (sig !== critSig) {
          critSig = sig;
          redrawCrit();
        } else paintW();
      }
      on(list, "click", e => {
        if (!closest(e, ".ned-sug")) return;
        const all = closest(e, "[data-ned-sugall]"),
          qb = closest(e, "[data-ned-sugq]");
        if (qb) {
          const open = qb.getAttribute("aria-expanded") !== "true";
          qb.setAttribute("aria-expanded", String(open));
          ancestor(qb, ".ned-sug-t").classList.toggle("q-open", open);
          return;
        }
        if (all) {
          const D = sugLines();
          if (D)
            sugDecide(
              D.L.map(l => l.key),
              all.dataset.nedSugall === "ok"
            );
          return;
        }
        const ok = closest(e, "[data-ned-sugok]"),
          no = closest(e, "[data-ned-sugno]"),
          /** @type {HTMLElement | null} */ l = ok || no ? ((ok || no)?.closest(".ned-sug-l") ?? null) : null;
        if (l && !l.classList.contains("ned-wait")) sugDecide([l.dataset.key || ""], !!ok);
      });
      {
        const R = O01REASON;
        if (R && typeof R.on === "function") {
          const un = R.on((/** @type {string} */ kind, /** @type {unknown} */ nid) => {
            if (!alive || (nid != null && san(nid) !== san(id))) return;
            if (kind === "proposals") {
              syncCrit();
              paintSug();
            }
          });
          cleanup.push(() => {
            alive = false;
            if (typeof un === "function") un();
          });
        } else
          cleanup.push(() => {
            alive = false;
          });
      }
      /* Notes: signed (who, when); the Notes part shows the latest three, the Notes tab (the page) shows all */
      const noteH = (/** @type {DocNote} */ n) => noteMarkup(n, d.files, whoName(ctx));
      /** @param {number} n */
      const composerH = n =>
        `<div class="ned-comp" data-ned-comp><button class="ned-cmp" data-ned-cmp aria-label="Write a note">${ic("pen")}<span>Write a note</span><kbd>⇧N</kbd></button><div class="ned-ce" hidden><textarea class="ned-in" rows="3" data-ned-ta placeholder="Write a note. It is signed with your name and the time." aria-label="Write a note"></textarea><div class="ned-cf"><button class="ned-chipb" data-ned-ctag aria-pressed="false">${ic("check")}Client</button><span class="ned-hint">Cmd or Ctrl + Enter adds it</span><span class="sp"></span><button class="ned-btn sm" data-ned-ccancel>Cancel</button><button class="ned-btn pri sm" data-ned-csend>Add note</button></div></div></div>`;
      function fillNotes(/** @type {HTMLElement} */ r) {
        const c = hold(r, ".ned-bc"),
          all = notesOf(id);
        c.innerHTML =
          partHead(
            "notes",
            "Notes",
            `<span class="ned-cap" data-ned-ncnt>${all.length} NOTE${all.length === 1 ? "" : "S"}</span>`
          ) +
          (ro ? "" : composerH(all.length)) +
          `<div class="ned-nl" data-ned-nl></div><div class="ned-nm" data-ned-nm></div>`;
        paintNotes(r);
      }
      /** @param {HTMLElement} [r] */
      function paintNotes(r) {
        r = r || rows.get("notes");
        if (!r) return;
        const all = notesOf(id),
          nl = hold(r, "[data-ned-nl]"),
          cnt = r.querySelector("[data-ned-ncnt]"),
          nm = r.querySelector("[data-ned-nm]"),
          cm = r.querySelector(".ned-cmp span");
        if (cnt) cnt.textContent = `${all.length} NOTE${all.length === 1 ? "" : "S"}`;
        if (cm) cm.textContent = "Write a note";
        const show = all.slice(0, 3),
          have = [...nl.children].filter(n => n instanceof HTMLElement).map(n => n.dataset.nsig);
        if (have.join() !== show.map(noteSig).join()) {
          const anim = noteAnim;
          nl.innerHTML = show.map(noteH).join("");
          if (anim) {
            const n = nl.querySelector(`[data-nid="${CSS.escape(anim)}"]`);
            if (n && !REDUCED()) {
              n.classList.add("ned-rise");
              n.addEventListener("animationend", () => n.classList.remove("ned-rise"), { once: true });
            }
            noteAnim = null;
          }
        }
        if (nm)
          nm.innerHTML =
            all.length > 3
              ? `<button class="ned-btn ghost sm" data-ned-nall>Show all ${all.length} notes</button>`
              : "";
      }
      const compOpen = () => {
        const r = rows.get("notes");
        return r && r.querySelector(".ned-ce:not([hidden])");
      };
      function openComposer() {
        const r = rows.get("notes");
        if (!r || ro) return;
        const cm = hold(r, "[data-ned-cmp]"),
          /** @type {HTMLElement | null} */ ce = r.querySelector(".ned-ce");
        if (!ce) return;
        if (ce.hidden) {
          ce.hidden = false;
          cm.classList.add("hide");
          ce.classList.add("ned-grow");
          ce.addEventListener("animationend", () => ce.classList.remove("ned-grow"), { once: true });
        }
        const ta = holdOf(ce, "textarea", HTMLTextAreaElement);
        r.scrollIntoView({ block: "nearest", behavior: REDUCED() ? "auto" : "smooth" });
        ta.focus({ preventScroll: true });
      }
      function closeComposer() {
        const r = rows.get("notes"),
          /** @type {HTMLElement | null} */ ce = r ? r.querySelector(".ned-ce") : null;
        if (!r || !ce || ce.hidden) return;
        ce.hidden = true;
        hold(r, "[data-ned-cmp]").classList.remove("hide");
        holdOf(ce, "textarea", HTMLTextAreaElement).value = "";
        const t = hold(ce, "[data-ned-ctag]");
        t.classList.remove("on");
        t.setAttribute("aria-pressed", "false");
      }
      function sendNote() {
        const r = rows.get("notes");
        if (!r) return;
        const ce = hold(r, ".ned-ce"),
          ta = holdOf(ce, "textarea", HTMLTextAreaElement),
          tag = hold(ce, "[data-ned-ctag]").classList.contains("on") ? "Client" : "";
        if (!ta.value.trim()) return;
        addNoteTo(id, ta.value, tag);
        closeComposer();
      }
      on(list, "click", e => {
        const r = closest(e, '.ned-b[data-t="notes"]');
        if (!r) return;
        if (closest(e, "[data-ned-cmp]")) return openComposer();
        if (closest(e, "[data-ned-ccancel]")) return closeComposer();
        if (closest(e, "[data-ned-csend]")) return sendNote();
        const tg = closest(e, "[data-ned-ctag]");
        if (tg) {
          const on2 = !tg.classList.contains("on");
          tg.classList.toggle("on", on2);
          tg.setAttribute("aria-pressed", String(on2));
          return;
        }
        if (closest(e, "[data-ned-nall]")) return fire("notes-all");
        const nr = closest(e, "[data-ned-nrec]");
        if (nr) return openV("note:" + nr.dataset.nedNrec);
        const nf = closest(e, "[data-ned-nfile]");
        if (nf) return openV(nf.dataset.nedNfile || "");
        const ck = closest(e, "[data-ned-nck]");
        if (ck) {
          const nid = ancestor(ck, ".ned-note").dataset.nid,
            n = d.notes.find(x => x.id === nid),
            td = n && n.todos && n.todos[Number(ancestor(ck, ".ned-td").dataset.nt)];
          if (td) {
            td.c = !td.c;
            ck.classList.toggle("on", td.c);
            ck.setAttribute("aria-checked", String(td.c));
            ancestor(ck, ".ned-td").classList.toggle("done", td.c);
            touch();
          }
        }
      });
      on(list, "keydown", e => {
        if (closest(e, "[data-ned-comp]")) {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            sendNote();
          } else if (e.key === "Escape") {
            e.stopPropagation();
            closeComposer();
          }
        } else if (closest(e, "[data-ned-nfile]") && e.key === "Enter")
          openV(must(e, "[data-ned-nfile]").dataset.nedNfile || "");
        else if (closest(e, "[data-ned-nrec]") && e.key === "Enter")
          openV("note:" + must(e, "[data-ned-nrec]").dataset.nedNrec);
      });
      /* the key N adds a note from anywhere on the page */
      on(
        document,
        "keydown",
        e => {
          if (e.key !== "N" || !e.shiftKey) return;
          if (e.metaKey || e.ctrlKey || e.altKey || typing(e) || ro) return;
          if (!host.isConnected || !host.offsetParent || (V && V.mode === "full")) return;
          e.preventDefault();
          e.stopImmediatePropagation();
          openComposer();
        },
        true
      ); /* captured: on the need page N is this note, before the app's own key table can turn it into New need */
      /* =========================== the file viewer =========================== */
      const items = () =>
        VO
          ? d.files.map(f => ({ key: f.id, id: f.id }))
          : d.blocks
              .filter(b => (b.t === "file" && fileOf(b.fid)) || (b.t === "rec" && b.link))
              .map(b => (b.t === "file" ? { key: b.fid, id: b.id } : { key: "rec:" + b.id, id: b.id }));
      const itemOf = (/** @type {string} */ key) => {
        if (String(key).startsWith("note:")) {
          const n = d.notes.find(x => x.id === String(key).slice(5));
          if (!n) return null;
          /** @type {DocBlock} */
          const ps = {
            id: "note-" + n.id,
            t: "rec",
            title: n.title || "Recording",
            link: n.link || "",
            summary: n.text,
            actions: (n.todos || []).map((t, i) => ({
              id: "nt" + i,
              get text() {
                return t.x;
              },
              get done() {
                return t.c;
              },
              set done(v) {
                t.c = !!v;
              }
            }))
          };
          return {
            rec: ps,
            name: ps.title || "",
            kind: isMediaLink(ps.link) ? (/\.(mp4|webm|mov)/i.test(ps.link || "") ? "video" : "audio") : "link",
            size: null,
            link: ps.link || "",
            pseudo: true
          };
        }
        if (String(key).startsWith("rec:")) {
          const b = byId(String(key).slice(4));
          return b && b.t === "rec"
            ? {
                rec: b,
                name: b.title || b.link || "",
                kind: isMediaLink(b.link) ? (/\.(mp4|webm|mov)/i.test(b.link || "") ? "video" : "audio") : "link",
                size: null,
                link: b.link
              }
            : null;
        }
        const f = fileOf(key);
        return f ? { file: f, name: f.name, kind: f.kind, size: f.size } : null;
      };
      const pl = (/** @type {string} */ key) => {
        let p = places.get(id + "|" + key);
        if (!p) {
          p = {};
          places.set(id + "|" + key, p);
        }
        return p;
      };
      /**
       * @param {string} key
       * @param {HTMLElement | null} [slot]
       */
      function openV(key, slot) {
        const it = itemOf(key);
        if (!it) return;
        if (V && V.key === key) {
          return;
        }
        const mode = V ? V.mode : "beside";
        if (V) teardownV(true);
        const el = el$(
          `<aside class="ned-v" role="dialog" aria-label="File viewer"><header class="ned-vh"><span class="ned-fi k-${it.kind}">${ic(it.kind === "link" ? "link" : KIC[it.kind] || "file")}</span><span class="ned-vt"><b></b><small></small></span><span class="sp"></span><button class="ned-ib" data-vp aria-label="Previous file" title="Previous file">${ic("chl")}</button><button class="ned-ib" data-vn aria-label="Next file" title="Next file">${ic("chr")}</button><button class="ned-ib" data-vd aria-label="Download" title="Download">${ic("download")}</button><button class="ned-ib" data-vx aria-label="Expand" title="Expand to the full window">${ic("max")}</button><button class="ned-ib" data-vc aria-label="Close" title="Close">${ic("x")}</button></header><div class="ned-vb"></div></aside>`
        );
        hold(el, ".ned-vt b").textContent = it.name;
        hold(el, ".ned-vt small").textContent = it.file
          ? `${KIND[it.kind]} · ${fmtSize(it.size ?? 0)}`
          : it.rec
            ? "Recording"
            : "";
        V = {
          key,
          el,
          mode: "beside",
          rec: it.rec ? it.rec.id : null,
          it,
          slot: slot || (V && V.slot) || (VO && VO.slot) || null
        };
        const slotOf = Vn().slot;
        if (slotOf) slotOf.appendChild(el);
        else {
          wrap.appendChild(el);
          host.dataset.nedViewer = "beside";
          wrap.classList.add("ned-split");
        }
        el.classList.add("ned-vin");
        el.addEventListener("animationend", () => el.classList.remove("ned-vin"), { once: true });
        if (mode === "full") setMode("full");
        fire("viewer", { mode: Vn().mode, key });
        requestAnimationFrame(() => {
          if (V && V.el === el) loadV();
        });
        navState();
      }
      function navState() {
        if (!V) return;
        const its = items(),
          i = its.findIndex(x => x.key === Vn().key);
        holdOf(V.el, "[data-vp]", HTMLButtonElement).disabled = i <= 0;
        holdOf(V.el, "[data-vn]", HTMLButtonElement).disabled = i < 0 || i >= its.length - 1;
      }
      function stepV(/** @type {number} */ dir) {
        const its = items(),
          i = its.findIndex(x => x.key === Vn().key),
          n = its[i + dir];
        if (n) openV(n.key || "");
      }
      function setMode(/** @type {string} */ m) {
        if (!V || V.mode === m) return;
        const bt = hold(V.el, "[data-vx]");
        if (m === "full") {
          const pop = el$(`<div class="ned-pop o01ov" role="presentation"></div>`);
          pop.setAttribute("popover", "manual");
          document.body.appendChild(pop);
          pop.appendChild(V.el);
          V.pop = pop;
          V.el.classList.add("ned-vfull");
          try {
            pop.showPopover();
          } catch (e) {
            pop.removeAttribute("popover");
            pop.classList.add("ned-pop-fallback");
          }
          pop.addEventListener("pointerdown", ev => {
            if (ev.target === pop) setMode("beside");
          });
          V.el.classList.add("ned-vpop");
          V.el.addEventListener("animationend", () => V && V.el.classList.remove("ned-vpop"), { once: true });
          wrap.classList.remove("ned-split");
          host.dataset.nedViewer = "full";
          bt.innerHTML = ic("min");
          bt.title = "Back beside the document";
          bt.setAttribute("aria-label", "Back beside the document");
        } else {
          const pop = V.pop;
          (V.slot || wrap).appendChild(V.el);
          V.el.classList.remove("ned-vfull");
          if (pop) {
            try {
              pop.hidePopover();
            } catch (e) {
              /* closed */
            }
            pop.remove();
            V.pop = null;
          }
          wrap.classList.add("ned-split");
          host.dataset.nedViewer = "beside";
          bt.innerHTML = ic("max");
          bt.title = "Expand to the full window";
          bt.setAttribute("aria-label", "Expand");
        }
        V.mode = m;
        if (V.relayout) requestAnimationFrame(V.relayout);
        fire("viewer", { mode: m, key: V.key });
      }
      function teardownV(/** @type {boolean} */ keep) {
        if (!V) return;
        const v = V;
        V = null;
        if (v.cleanup) v.cleanup();
        if (v.pop) {
          try {
            v.pop.hidePopover();
          } catch (e) {
            /* closed */
          }
          v.pop.remove();
        }
        v.el.remove();
        if (!keep) {
          wrap.classList.remove("ned-split");
          delete host.dataset.nedViewer;
        }
      }
      /** @param {boolean} [silent] */
      function closeV(silent) {
        if (!V) return;
        const el = V.el;
        if (!REDUCED() && !silent && V.mode === "beside") {
          const v = V;
          V = null;
          if (v.cleanup) v.cleanup();
          el.classList.add("ned-vout");
          wrap.classList.remove("ned-split");
          delete host.dataset.nedViewer;
          setTimeout(() => el.remove(), 180);
          fire("viewer", { mode: "closed" });
          return;
        }
        teardownV(false);
        fire("viewer", { mode: "closed" });
      }
      on(document, "click", e => {
        /* the viewer may sit outside the document (beside the notes of the page): the document listens */
        if (!V || V.pop) return;
        if (!inside(V.el, e)) return;
        const b = closest(e, "button");
        if (!b) return;
        if (b.hasAttribute("data-vc")) closeV();
        else if (b.hasAttribute("data-vx")) setMode(V.mode === "full" ? "beside" : "full");
        else if (b.hasAttribute("data-vp")) stepV(-1);
        else if (b.hasAttribute("data-vn")) stepV(1);
        else if (b.hasAttribute("data-vd")) download();
      });
      on(document, "click", e => {
        if (V && V.pop && inside(V.pop, e)) {
          const b = closest(e, "button");
          if (!b) return;
          if (b.hasAttribute("data-vc")) closeV();
          else if (b.hasAttribute("data-vx")) setMode("beside");
          else if (b.hasAttribute("data-vp")) stepV(-1);
          else if (b.hasAttribute("data-vn")) stepV(1);
          else if (b.hasAttribute("data-vd")) download();
        }
      });
      on(
        document,
        "keydown",
        e => {
          if (!V) return;
          if (e.key === "Escape") {
            if (menu || bm) return;
            if (V.pop && e.defaultPrevented) return;
            e.preventDefault();
            e.stopPropagation();
            if (V.mode === "full") setMode("beside");
            else closeV();
            return;
          }
          if (typing(e) || e.metaKey || e.ctrlKey) return;
          if (e.key === "ArrowLeft" && !V.noArrows) {
            stepV(-1);
          } else if (e.key === "ArrowRight" && !V.noArrows) {
            stepV(1);
          }
        },
        true
      );
      function download() {
        const it = Vn().it;
        if (it.file) {
          const u = blobUrl(id, it.file);
          if (!u) return;
          const a = document.createElement("a");
          a.href = u;
          a.download = it.file.name;
          document.body.appendChild(a);
          a.click();
          a.remove();
        } else if (it.link) {
          if (/^(blob:|data:)/.test(it.link)) {
            const a = document.createElement("a");
            a.href = it.link;
            a.download =
              (String(it.name || "recording")
                .replace(/[\\/:*?"<>|]+/g, " ")
                .trim() || "recording") + ".wav";
            document.body.appendChild(a);
            a.click();
            a.remove();
          } else window.open(it.link, "_blank", "noopener,noreferrer");
        }
      }
      async function loadV() {
        const v = Vn(),
          body = hold(v.el, ".ned-vb"),
          it = v.it,
          k = it.kind;
        if (it.file && !bytesC.has(it.file.id)) {
          body.innerHTML = `<div class="ned-ploading"><i></i></div>`; /* the frame is already there; the bytes come */
          try {
            await bytesAsync(id, it.file);
          } catch (e) {
            if (V !== v) return;
            body.innerHTML = `<div class="ned-vm ned-verr"><b>This file could not be read. Try again.</b><button class="ned-btn pri" data-retry>${ic("download")}Try again</button></div>`;
            hold(body, "[data-retry]").onclick = () => loadV();
            return;
          }
          if (V !== v) return;
        }
        if (k === "pdf" && it.file) viewPdf(v, body, it.file);
        else if (k === "image" && it.file) viewImg(v, body, it.file);
        else if (k === "text" && it.file) viewText(v, body, it.file);
        else if (isMedia(k)) viewMedia(v, body, it);
        else if ((k === "slides" || k === "doc") && it.file) {
          const old = legacyOf(it.name, k);
          if (old) viewNot(v, body, it, `This older ${old} form cannot be shown here. Download it to read it.`);
          else if (officeSize(it) > OFFICE_DRAW_MAX && !v.big) viewBig(v, body, it);
          else if (k === "slides") viewSlides(v, body, it);
          else viewDocx(v, body, it);
        } else viewOther(v, body, it);
      }
      function viewOther(/** @type {Viewer} */ v, /** @type {HTMLElement} */ body, /** @type {ViewItem} */ it) {
        const isLink = it.kind === "link";
        body.innerHTML = `<div class="ned-vm"><span class="ned-fi big k-${it.kind}">${ic(isLink ? "link" : KIC[it.kind] || "file")}</span><b>${esc(it.name)}</b><small>${isLink ? "A link to the recording" : `${KIND[it.kind]} · ${fmtSize(it.size ?? 0)}`}</small><p>${isLink ? (it.link ? "This link opens in its own page." : "The recording is not linked yet.") : "Preview comes in a later version."}</p>${isLink && !it.link ? "" : `<button class="ned-btn pri" data-vd>${ic(isLink ? "link" : "download")}${isLink ? "Open the link" : "Download"}</button>`}</div>`;
        if (it.rec) {
          body.appendChild(apBlock(it.rec));
        }
        const /** @type {HTMLElement | null} */ dv = body.querySelector("[data-vd]");
        if (dv) dv.onclick = download;
      }
      function viewText(/** @type {Viewer} */ v, /** @type {HTMLElement} */ body, /** @type {DocFile} */ f) {
        const u = bytesOf(id, f) || new Uint8Array(0);
        let txt = "";
        try {
          txt = new TextDecoder("utf-8").decode(u.length > 400000 ? u.subarray(0, 400000) : u);
        } catch (e) {
          txt = "";
        }
        body.innerHTML = `<pre class="ned-vtxt"></pre>`;
        hold(body, ".ned-vtxt").textContent =
          txt + (u.length > 400000 ? "\n\n… the rest is not shown. Download the file to read it all." : "");
      }
      function viewImg(/** @type {Viewer} */ v, /** @type {HTMLElement} */ body, /** @type {DocFile} */ f) {
        const url = blobUrl(id, f),
          P = pl(v.key);
        body.innerHTML = `<div class="ned-vtb"><button class="ned-ib" data-z="-1" aria-label="Zoom out">${ic("zout")}</button><b class="ned-zv">100%</b><button class="ned-ib" data-z="1" aria-label="Zoom in">${ic("zin")}</button><button class="ned-btn sm" data-fit>${ic("fit")}Fit</button></div><div class="ned-vimg"><img alt="" draggable="false"></div>`;
        const box = hold(body, ".ned-vimg"),
          img = holdOf(box, "img", HTMLImageElement),
          zv = hold(body, ".ned-zv");
        let z = typeof P.zoom === "number" ? P.zoom : 0,
          tx = P.tx || 0,
          ty = P.ty || 0,
          base = 1;
        const paint = () => {
          img.style.transform = `translate(calc(-50% + ${tx}px), calc(-50% + ${ty}px)) scale(${z * base})`;
          zv.textContent = Math.round(z * 100) + "%";
          P.zoom = z;
          P.tx = tx;
          P.ty = ty;
        };
        const fit = () => {
          base =
            Math.min(box.clientWidth / (img.naturalWidth || 1), box.clientHeight / (img.naturalHeight || 1), 1) || 1;
          if (!z) z = 1;
          tx = ty = 0;
          paint();
        };
        img.onload = () => {
          const w = img.naturalWidth,
            h = img.naturalHeight;
          base = Math.min((box.clientWidth - 24) / w, (box.clientHeight - 24) / h, 1) || 1;
          img.style.width = w + "px";
          img.style.height = h + "px";
          img.dataset.ready = "1";
          if (!P.zoom) {
            z = 1;
          }
          paint();
          v.el.dataset.ready = "1";
        };
        img.src = url;
        /**
         * @param {number} f
         * @param {number} [cx]
         * @param {number} [cy]
         */
        const zoom = (f, cx, cy) => {
          const nz = clamp(z * f, 0.25, 8),
            r = box.getBoundingClientRect(),
            px = (cx == null ? r.left + r.width / 2 : cx) - r.left - r.width / 2,
            py = (cy == null ? r.top + r.height / 2 : cy) - r.top - r.height / 2;
          tx = px - (px - tx) * (nz / z);
          ty = py - (py - ty) * (nz / z);
          z = nz;
          paint();
        };
        [...body.querySelectorAll("[data-z]")]
          .filter(n => n instanceof HTMLElement)
          .forEach(b => (b.onclick = () => zoom(Number(b.dataset.z) > 0 ? 1.25 : 0.8)));
        hold(body, "[data-fit]").onclick = () => {
          z = 1;
          tx = ty = 0;
          paint();
        };
        box.addEventListener(
          "wheel",
          e => {
            e.preventDefault();
            zoom(e.deltaY < 0 ? 1.1 : 1 / 1.1, e.clientX, e.clientY);
          },
          { passive: false }
        );
        box.addEventListener("dblclick", e => {
          if (z > 1.01) {
            z = 1;
            tx = ty = 0;
            paint();
          } else zoom(2, e.clientX, e.clientY);
        });
        box.addEventListener("pointerdown", e => {
          if (e.button !== 0) return;
          const x0 = e.clientX - tx,
            y0 = e.clientY - ty;
          box.setPointerCapture(e.pointerId);
          box.classList.add("pan");
          const mv = (/** @type {PointerEvent} */ ev) => {
              tx = ev.clientX - x0;
              ty = ev.clientY - y0;
              paint();
            },
            up = () => {
              box.classList.remove("pan");
              box.removeEventListener("pointermove", mv);
              box.removeEventListener("pointerup", up);
            };
          box.addEventListener("pointermove", mv);
          box.addEventListener("pointerup", up);
        });
      }
      function apBlock(/** @type {DocBlock} */ b) {
        const n = document.createElement("div");
        n.className = "ned-vap";
        n.dataset.ap = "";
        n.innerHTML = apHTML(b);
        n.addEventListener("click", e => {
          const ck = closest(e, "[data-ned-vck]");
          if (!ck) return;
          const td = (b.actions || []).find(x => x.id === ck.dataset.nedVck);
          if (!td) return;
          td.done = !td.done;
          touch();
          const r = rows.get(b.id);
          if (r) fillRec(r, b);
          if (V && V.it.pseudo) {
            const nr = rows.get("notes"),
              nl = nr && nr.querySelector("[data-ned-nl]");
            if (nl) nl.innerHTML = notesOf(id).slice(0, 3).map(noteH).join("");
          }
          refreshVAp();
        });
        return n;
      }
      const apHTML = (/** @type {DocBlock} */ b) =>
        `${b.summary ? `<span class="ned-lab">Summary</span><p>${esc(b.summary)}</p>` : ""}<span class="ned-lab">Action points</span>${(b.actions || []).length ? (b.actions || []).map(t => `<div class="ned-td${t.done ? " done" : ""}"><button class="ned-ck${t.done ? " on" : ""}" data-ned-vck="${esc(t.id)}" role="checkbox" aria-checked="${!!t.done}" aria-label="Done">${ic("check")}</button><span>${esc(t.text || "Action point")}</span></div>`).join("") : `<p class="ned-hint">No action point yet.</p>`}`;
      function refreshVAp() {
        if (!V || !V.rec) return;
        const b = V.it.pseudo ? V.it.rec : byId(V.rec),
          /** @type {HTMLElement | null} */
          n = V.el.querySelector("[data-ap]");
        if (b && n) n.innerHTML = apHTML(b);
      }
      function viewMedia(/** @type {Viewer} */ v, /** @type {HTMLElement} */ body, /** @type {ViewItem} */ it) {
        const url = it.file ? blobUrl(id, it.file) : it.link,
          vid = it.kind === "video";
        body.innerHTML = `<div class="ned-vmedia">${vid ? `<video class="ned-mv" preload="metadata" playsinline></video>` : `<div class="ned-wave">${ic("mic")}</div><audio class="ned-mv" preload="metadata"></audio>`}<div class="ned-pl2"><button class="ned-play" data-play aria-label="Play">${ic("play")}</button><span class="ned-tm" data-cur>0:00</span><input class="ned-seek" type="range" min="0" max="1000" value="0" data-seek aria-label="Position"><span class="ned-tm" data-dur>0:00</span><span class="ned-sp">${[1, 1.5, 2].map(s => `<button class="ned-spb${s === 1 ? " on" : ""}" data-rate="${s}">${s}x</button>`).join("")}</span></div></div>`;
        const m = holdOf(body, ".ned-mv", HTMLMediaElement),
          pb = hold(body, "[data-play]"),
          sk = holdOf(body, "[data-seek]", HTMLInputElement),
          cu = hold(body, "[data-cur]"),
          du = hold(body, "[data-dur]"),
          f = (/** @type {number | undefined} */ s) => {
            s = Math.max(0, s || 0);
            return Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
          };
        m.src = url;
        v.noArrows = false;
        let seeking = false;
        m.addEventListener("loadedmetadata", () => {
          du.textContent = f(m.duration);
          v.el.dataset.ready = "1";
        });
        m.addEventListener("timeupdate", () => {
          cu.textContent = f(m.currentTime);
          if (!seeking && m.duration) sk.value = String(Math.round((m.currentTime / m.duration) * 1000));
        });
        m.addEventListener("play", () => {
          pb.innerHTML = ic("pause");
          pb.setAttribute("aria-label", "Pause");
          pb.classList.add("on");
        });
        m.addEventListener("pause", () => {
          pb.innerHTML = ic("play");
          pb.setAttribute("aria-label", "Play");
          pb.classList.remove("on");
        });
        m.addEventListener("ended", () => {
          pb.innerHTML = ic("play");
        });
        m.addEventListener("error", () => {
          du.textContent = "—";
          hold(body, ".ned-vmedia").insertAdjacentHTML(
            "beforeend",
            `<p class="ned-hint err">This recording cannot be played here.${it.link ? " Use the link to open it." : ""}</p>`
          );
        });
        pb.onclick = () => {
          if (m.paused) {
            const p = m.play();
            if (p && p.catch) p.catch(() => {});
          } else m.pause();
        };
        sk.addEventListener("input", () => {
          seeking = true;
          if (m.duration) m.currentTime = (Number(sk.value) / 1000) * m.duration;
        });
        sk.addEventListener("change", () => {
          seeking = false;
        });
        [...body.querySelectorAll("[data-rate]")]
          .filter(n => n instanceof HTMLElement)
          .forEach(
            b =>
              (b.onclick = () => {
                m.playbackRate = Number(b.dataset.rate);
                [...body.querySelectorAll("[data-rate]")]
                  .filter(n => n instanceof HTMLElement)
                  .forEach(x => x.classList.toggle("on", x === b));
                P2(v).rate = Number(b.dataset.rate);
              })
          );
        const P = pl(v.key);
        if (P.rate) {
          m.playbackRate = P.rate;
          [...body.querySelectorAll("[data-rate]")]
            .filter(n => n instanceof HTMLElement)
            .forEach(x => x.classList.toggle("on", Number(x.dataset.rate) === P.rate));
        }
        if (it.rec) body.appendChild(apBlock(it.rec));
        v.cleanup = () => {
          try {
            m.pause();
            m.removeAttribute("src");
            m.load();
          } catch (e) {
            /* gone */
          }
        };
        v.el.dataset.ready = "1";
      }
      const P2 = (/** @type {Viewer} */ v) => pl(v.key);
      /* PDF: pages drawn on canvases as they come near, thumbnails, page n of m, zoom, fit width, find, download */
      async function viewPdf(/** @type {Viewer} */ v, /** @type {HTMLElement} */ body, /** @type {DocFile} */ f) {
        const P = pl(v.key);
        body.innerHTML = `<div class="ned-vtb pdf"><button class="ned-ib${P.thumbs ? " on" : ""}" data-th aria-label="Page thumbnails" title="Page thumbnails">${ic("thumbs")}</button><span class="ned-sep"></span><button class="ned-ib" data-zo aria-label="Zoom out">${ic("zout")}</button><b class="ned-zv">…</b><button class="ned-ib" data-zi aria-label="Zoom in">${ic("zin")}</button><button class="ned-ib" data-zf aria-label="Fit width" title="Fit width">${ic("fit")}</button><span class="ned-sep"></span><span class="ned-pg">Page <input class="ned-pn" data-pn value="1" aria-label="Page number"> of <b data-pm>…</b></span><span class="sp"></span><span class="ned-fd">${ic("search")}<input class="ned-fi2" data-find placeholder="Find in the text" aria-label="Find in the text"><b class="ned-fc" data-fc></b><button class="ned-ib sm" data-fp aria-label="Previous match">${ic("chu")}</button><button class="ned-ib sm" data-fn aria-label="Next match">${ic("chd")}</button></span></div><div class="ned-pdfm"><div class="ned-ths" ${P.thumbs ? "" : "hidden"}></div><div class="ned-pages" tabindex="0"><div class="ned-ploading"><i></i></div></div></div>`;
        const pagesEl = hold(body, ".ned-pages"),
          thEl = hold(body, ".ned-ths"),
          zv = hold(body, ".ned-zv"),
          pn = holdOf(body, "[data-pn]", HTMLInputElement),
          pm = hold(body, "[data-pm]"),
          fc = hold(body, "[data-fc]");
        let /** @type {PdfLib} */ lib, /** @type {PdfDoc} */ doc;
        const dead = () => !V || V !== v;
        try {
          lib = await pdfLib();
          if (dead()) return;
          doc = await lib.getDocument({ data: new Uint8Array(bytesOf(id, f) || []) }).promise;
        } catch (e) {
          if (!dead())
            (body.innerHTML = `<div class="ned-vm"><b>This PDF could not be opened</b><small>Download it to read it elsewhere.</small><button class="ned-btn pri" data-vd>${ic("download")}Download</button></div>`),
              (hold(body, "[data-vd]").onclick = download);
          return;
        }
        if (dead()) {
          doc.destroy();
          return;
        }
        const N = doc.numPages,
          /** @type {PdfPageBox[]} */
          pages = [],
          dpr = Math.min(window.devicePixelRatio || 1, 2);
        pm.textContent = String(N);
        pagesEl.innerHTML = "";
        const p1 = await doc.getPage(1);
        if (dead()) return;
        const vp1 = p1.getViewport({ scale: 1 });
        let fitMode = P.zoom == null || P.zoom === "fit",
          zoom = 1;
        const fitScale = () => Math.max(0.2, (pagesEl.clientWidth - 40) / vp1.width);
        const setZ = (/** @type {number} */ z, /** @type {boolean} */ fit) => {
          fitMode = !!fit;
          zoom = z;
          P.zoom = fit ? "fit" : z;
          zv.textContent = Math.round(zoom * 100) + "%";
          layout();
        };
        const size = (/** @type {PdfPageBox} */ p) => [p.w * zoom, p.h * zoom];
        for (let n = 1; n <= N; n++) {
          const el = document.createElement("div");
          el.className = "ned-page";
          el.dataset.nedPage = String(n);
          pages.push({ n, el, w: vp1.width, h: vp1.height, rz: 0, task: null, text: null, hits: [] });
          pagesEl.appendChild(el);
        }
        const io = new IntersectionObserver(
          es =>
            es.forEach(en => {
              const p = pages[Number(en.target instanceof HTMLElement && en.target.dataset.nedPage) - 1];
              if (en.isIntersecting) render(p);
            }),
          { root: pagesEl, rootMargin: "500px 0px" }
        );
        function layout() {
          zoom = fitMode ? fitScale() : zoom;
          zv.textContent = Math.round(zoom * 100) + "%";
          pages.forEach(p => {
            const [w, h] = size(p);
            p.el.style.width = w + "px";
            p.el.style.height = h + "px";
            if (p.rz && Math.abs(p.rz - zoom) > 0.005) {
              p.rz = 0;
            }
          });
          pages.forEach(p => {
            if (!p.rz && visible(p)) render(p);
          });
        }
        const visible = (/** @type {PdfPageBox} */ p) => {
          const r = p.el.getBoundingClientRect(),
            b = pagesEl.getBoundingClientRect();
          return r.bottom > b.top - 500 && r.top < b.bottom + 500;
        };
        async function render(/** @type {PdfPageBox} */ p) {
          if (dead() || p.rz === zoom) return;
          if (p.task) {
            try {
              p.task.cancel();
            } catch (e) {
              /* done */
            }
          }
          p.rz = zoom;
          const z = zoom;
          try {
            const pg = await doc.getPage(p.n);
            if (dead() || z !== zoom) return;
            const vp = pg.getViewport({ scale: z * dpr });
            let cv = p.el.querySelector("canvas");
            if (!cv) {
              cv = document.createElement("canvas");
              p.el.insertBefore(cv, p.el.firstChild);
            }
            const nc = document.createElement("canvas");
            nc.width = Math.round(vp.width);
            nc.height = Math.round(vp.height);
            p.task = pg.render({ canvasContext: nc.getContext("2d"), viewport: vp });
            await p.task.promise;
            p.task = null;
            if (dead() || z !== zoom) return;
            nc.className = "cv";
            if (cv.parentNode) cv.replaceWith(nc);
            else p.el.insertBefore(nc, p.el.firstChild);
            p.el.dataset.rendered = "1";
            if (p.n === 1 && !v.el.dataset.ready) v.el.dataset.ready = "1";
          } catch (e) {
            if (e && !(typeof e === "object" && "name" in e && e.name === "RenderingCancelledException")) {
              p.rz = 0;
            }
          }
        }
        zoom = fitMode || typeof P.zoom !== "number" ? fitScale() : P.zoom;
        layout();
        pages.forEach(p => io.observe(p.el));
        render(pages[0]);
        const go = (/** @type {number} */ n, /** @type {boolean} */ smooth) => {
          n = clamp(n, 1, N);
          const p = pages[n - 1];
          pagesEl.scrollTo({ top: p.el.offsetTop - 12, behavior: smooth && !REDUCED() ? "smooth" : "auto" });
        };
        if (P.page && P.page > 1) go(P.page, false);
        let raf = 0;
        const cur = () => {
          const t = pagesEl.scrollTop + pagesEl.clientHeight * 0.3;
          let c = 1;
          for (const p of pages) {
            if (p.el.offsetTop <= t) c = p.n;
            else break;
          }
          return c;
        };
        pagesEl.addEventListener(
          "scroll",
          () => {
            if (raf) return;
            raf = requestAnimationFrame(() => {
              raf = 0;
              const c = cur();
              if (String(c) !== pn.value && document.activeElement !== pn) pn.value = String(c);
              P.page = c;
              thMark(c);
            });
          },
          { passive: true }
        );
        pn.addEventListener("change", () => go(+pn.value || 1, true));
        pn.addEventListener("keydown", e => {
          if (e.key === "Enter") {
            e.preventDefault();
            go(+pn.value || 1, true);
          }
          e.stopPropagation();
        });
        hold(body, "[data-zi]").onclick = () => setZ(Math.min(4, +(zoom * 1.25).toFixed(3)), false);
        hold(body, "[data-zo]").onclick = () => setZ(Math.max(0.25, +(zoom / 1.25).toFixed(3)), false);
        hold(body, "[data-zf]").onclick = () => setZ(fitScale(), true);
        v.relayout = () => {
          if (fitMode) layout();
        };
        const ro2 = new ResizeObserver(() => {
          if (fitMode) layout();
        });
        ro2.observe(pagesEl);
        /* thumbnails: drawn when the strip is shown and a thumbnail comes near */
        /** @type {HTMLElement[]} */
        const thumbs = [];
        for (let n = 1; n <= N; n++) {
          const t = document.createElement("button");
          t.className = "ned-th";
          t.dataset.th = String(n);
          t.innerHTML = `<span class="ph"></span><small>${n}</small>`;
          thEl.appendChild(t);
          thumbs.push(t);
        }
        const thRender = async (/** @type {HTMLElement} */ t) => {
          if (t.dataset.done) return;
          t.dataset.done = "1";
          try {
            const n = Number(t.dataset.th),
              pg = await doc.getPage(n),
              vp = pg.getViewport({ scale: (96 / vp1.width) * dpr }),
              cv = document.createElement("canvas");
            cv.width = Math.round(vp.width);
            cv.height = Math.round(vp.height);
            cv.style.aspectRatio = vp1.width + "/" + vp1.height;
            await pg.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise;
            if (!dead()) {
              hold(t, ".ph").replaceWith(cv);
            }
          } catch (e) {
            /* closed */
          }
        };
        const thIO = new IntersectionObserver(
          es =>
            es.forEach(en => {
              if (en.isIntersecting && en.target instanceof HTMLElement) thRender(en.target);
            }),
          { root: thEl, rootMargin: "200px" }
        );
        thumbs.forEach(t => thIO.observe(t));
        const thMark = (/** @type {number} */ c) => {
          thumbs.forEach(t => t.classList.toggle("on", Number(t.dataset.th) === c));
        };
        thEl.addEventListener("click", e => {
          const t = closest(e, ".ned-th");
          if (t) go(Number(t.dataset.th), true);
        });
        hold(body, "[data-th]").onclick = () => {
          const b = hold(body, "[data-th]");
          thEl.hidden = !thEl.hidden;
          P.thumbs = !thEl.hidden;
          b.classList.toggle("on", P.thumbs);
          if (fitMode) layout();
        };
        thMark(1);
        /* find: every page's text is read once; a match is drawn as a mark over the text item that holds it */
        const fi = holdOf(body, "[data-find]", HTMLInputElement);
        let /** @type {{ p: PdfPageBox, n: HTMLElement }[]} */ hits = [],
          hi = -1,
          q = "";
        const textOf = async (/** @type {PdfPageBox} */ p) => {
          if (p.text) return p.text;
          const pg = await doc.getPage(p.n),
            tc = await pg.getTextContent(),
            vp = pg.getViewport({ scale: 1 });
          p.text = tc.items
            .filter(it => it.str)
            .map(it => {
              const t = lib.Util.transform(vp.transform, it.transform);
              return {
                s: it.str,
                l: t[4] / vp.width,
                t: (t[5] - it.height) / vp.height,
                w: it.width / vp.width,
                h: it.height / vp.height
              };
            });
          return p.text;
        };
        const clearHits = () =>
          pages.forEach(p => {
            p.el.querySelectorAll(".ned-hit").forEach(n => n.remove());
          });
        async function find(/** @type {string} */ term) {
          q = term.trim().toLowerCase();
          clearHits();
          hits = [];
          hi = -1;
          fc.textContent = "";
          if (!q) return;
          fc.textContent = "…";
          for (const p of pages) {
            const tx = await textOf(p);
            if (dead() || fi.value.trim().toLowerCase() !== q) return;
            tx.forEach(it => {
              if (it.s.toLowerCase().includes(q)) {
                const n = document.createElement("i");
                n.className = "ned-hit";
                n.style.cssText = `left:${it.l * 100}%;top:${it.t * 100}%;width:${it.w * 100}%;height:${it.h * 100}%`;
                p.el.appendChild(n);
                hits.push({ p, n });
              }
            });
          }
          fc.textContent = hits.length ? `1 of ${hits.length}` : "No match";
          if (hits.length) step(1, true);
        }
        /**
         * @param {number} dir
         * @param {boolean} [first]
         */
        function step(dir, first) {
          if (!hits.length) return;
          hi = first ? 0 : (hi + dir + hits.length) % hits.length;
          hits.forEach((h, i) => h.n.classList.toggle("cur", i === hi));
          fc.textContent = `${hi + 1} of ${hits.length}`;
          const h = hits[hi];
          pagesEl.scrollTo({
            top: h.p.el.offsetTop + h.n.offsetTop - pagesEl.clientHeight / 3,
            behavior: REDUCED() ? "auto" : "smooth"
          });
        }
        /** @type {ReturnType<typeof setTimeout> | undefined} */
        let ft;
        fi.addEventListener("input", () => {
          clearTimeout(ft);
          ft = setTimeout(() => find(fi.value), 200);
        });
        fi.addEventListener("keydown", e => {
          e.stopPropagation();
          if (e.key === "Enter") {
            e.preventDefault();
            if (hits.length && fi.value.trim().toLowerCase() === q) step(e.shiftKey ? -1 : 1);
            else find(fi.value);
          }
          if (e.key === "Escape") {
            fi.value = "";
            find("");
            fi.blur();
          }
        });
        hold(body, "[data-fn]").onclick = () => step(1);
        hold(body, "[data-fp]").onclick = () => step(-1);
        v.cleanup = () => {
          io.disconnect();
          thIO.disconnect();
          ro2.disconnect();
          try {
            doc.destroy();
          } catch (e) {
            /* gone */
          }
        };
        v.pdf = { go, setZ, find, pages: () => pages.length };
      }
      /* A file the viewer cannot draw (an old binary form, a broken file): one plain line and Download, never a blank or an error text */
      function viewNot(
        /** @type {Viewer} */ v,
        /** @type {HTMLElement} */ body,
        /** @type {ViewItem} */ it,
        /** @type {string} */ line
      ) {
        body.innerHTML = `<div class="ned-vm"><span class="ned-fi big k-${it.kind}">${ic(KIC[it.kind] || "file")}</span><b>${esc(it.name)}</b><small>${KIND[it.kind]} · ${fmtSize(it.size ?? 0)}</small><p class="ned-vline">${esc(line)}</p><button class="ned-btn pri" data-vd>${ic("download")}Download</button></div>`;
        hold(body, "[data-vd]").onclick = download;
        v.el.dataset.ready = "1";
        v.el.dataset.cannot = "1";
      }
      /* A PowerPoint or Word file over OFFICE_DRAW_MAX bytes: its size, "Show it here" (drawn with the loading line; the page may be busy a few seconds) and Download */
      const officeSize = (/** @type {ViewItem} */ it) => {
        let n = +(it.size || 0);
        try {
          const u = it.file ? bytesOf(id, it.file) : null;
          if (u && u.length > n) n = u.length;
        } catch (e) {
          /* size from the list */
        }
        return n;
      };
      function viewBig(/** @type {Viewer} */ v, /** @type {HTMLElement} */ body, /** @type {ViewItem} */ it) {
        const sz = fmtSize(officeSize(it));
        body.innerHTML = `<div class="ned-vm"><span class="ned-fi big k-${it.kind}">${ic(KIC[it.kind] || "file")}</span><b>${esc(it.name)}</b><small>${KIND[it.kind]} · ${sz}</small><p class="ned-vline">This file is large (${sz}). It is drawn here only when you ask: the page may be busy a few seconds.</p><span class="ned-vacts"><button class="ned-btn" data-vshow>Show it here</button><button class="ned-btn pri" data-vd>${ic("download")}Download</button></span></div>`;
        hold(body, "[data-vd]").onclick = download;
        v.el.dataset.ready = "1";
        hold(body, "[data-vshow]").onclick = () => {
          if (V !== v) return;
          v.big = true;
          delete v.el.dataset.ready;
          if (it.kind === "slides") viewSlides(v, body, it, true);
          else viewDocx(v, body, it, true);
        };
      }
      /* The toolbar of the slides and of a Word file: the PDF's controls where they make sense (thumbnails for slides, zoom, fit width, page n of N, previous and next) */
      const pageBar = (/** @type {ViewPlace} */ P, /** @type {boolean} */ thumbs, /** @type {string} */ word) =>
        `<div class="ned-vtb pdf">${thumbs ? `<button class="ned-ib${P.thumbs ? " on" : ""}" data-th aria-label="${word} thumbnails" title="${word} thumbnails">${ic("thumbs")}</button><span class="ned-sep"></span>` : ""}<button class="ned-ib" data-zo aria-label="Zoom out">${ic("zout")}</button><b class="ned-zv">…</b><button class="ned-ib" data-zi aria-label="Zoom in">${ic("zin")}</button><button class="ned-ib" data-zf aria-label="Fit width" title="Fit width">${ic("fit")}</button><span class="ned-sep"></span><button class="ned-ib" data-sp aria-label="Previous ${word.toLowerCase()}" title="Previous ${word.toLowerCase()}">${ic("chu")}</button><span class="ned-pg">${word} <input class="ned-pn" data-pn value="1" aria-label="${word} number"> of <b data-pm>…</b></span><button class="ned-ib" data-sn aria-label="Next ${word.toLowerCase()}" title="Next ${word.toLowerCase()}">${ic("chd")}</button><span class="sp"></span></div>`;
      /* the scroll of a list of pages: page n of N follows it; previous, next, the number field and the thumbnails move it */
      /**
       * @param {Viewer} v
       * @param {HTMLElement} body
       * @param {HTMLElement} pagesEl
       * @param {{ n: number, el: { offsetTop: number } }[]} pages
       * @param {ViewPlace} P
       * @param {(page: number) => void} [onMark]
       */
      function pageNav(v, body, pagesEl, pages, P, onMark) {
        const pn = holdOf(body, "[data-pn]", HTMLInputElement),
          N = pages.length;
        const go = (/** @type {number} */ n, /** @type {boolean} */ smooth) => {
          n = clamp(n, 1, N);
          const p = pages[n - 1];
          pagesEl.scrollTo({ top: p.el.offsetTop - 12, behavior: smooth && !REDUCED() ? "smooth" : "auto" });
        };
        const cur = () => {
          const t = pagesEl.scrollTop + pagesEl.clientHeight * 0.3;
          let c = 1;
          for (const p of pages) {
            if (p.el.offsetTop <= t) c = p.n;
            else break;
          }
          return c;
        };
        let raf = 0;
        pagesEl.addEventListener(
          "scroll",
          () => {
            if (raf) return;
            raf = requestAnimationFrame(() => {
              raf = 0;
              const c = cur();
              if (String(c) !== pn.value && document.activeElement !== pn) pn.value = String(c);
              P.page = c;
              if (onMark) onMark(c);
            });
          },
          { passive: true }
        );
        pn.addEventListener("change", () => go(+pn.value || 1, true));
        pn.addEventListener("keydown", e => {
          if (e.key === "Enter") {
            e.preventDefault();
            go(+pn.value || 1, true);
          }
          e.stopPropagation();
        });
        hold(body, "[data-sp]").onclick = () => go(cur() - 1, true);
        hold(body, "[data-sn]").onclick = () => go(cur() + 1, true);
        return { go, cur };
      }
      /* PowerPoint (.pptx): the slides one under the other at the viewer's width, each drawn (HTML and SVG, in the page) when it comes near; thumbnails; zoom; page n of N */
      /**
       * @param {Viewer} v
       * @param {HTMLElement} body
       * @param {ViewItem} it
       * @param {boolean} [busy]
       */
      async function viewSlides(v, body, it, busy) {
        const f = it.file,
          P = pl(v.key);
        body.innerHTML =
          pageBar(P, true, "Slide") +
          `<div class="ned-pdfm"><div class="ned-ths ned-sths" ${P.thumbs ? "" : "hidden"}></div><div class="ned-pages ned-slides" tabindex="0"><div class="ned-ploading"><i></i></div>${busyH(it, busy)}</div></div>`;
        const pagesEl = hold(body, ".ned-pages"),
          thEl = hold(body, ".ned-ths"),
          zv = hold(body, ".ned-zv"),
          pm = hold(body, "[data-pm]");
        const dead = () => !V || V !== v;
        let /** @type {PptxLib} */ lib, /** @type {PptxPres} */ pres;
        try {
          lib = await pptxLib();
          if (dead()) return;
          if (busy) {
            await paintFirst();
            if (dead()) return;
          }
          const u = f ? bytesOf(id, f) : null;
          if (!u) throw new Error("no bytes");
          pres = lib.buildPresentation(
            await lib.parseZipLazyMedia(
              u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength),
              lib.RECOMMENDED_ZIP_LIMITS
            ),
            { lazySlides: true }
          );
          if (!pres || !pres.slides || !pres.slides.length || !(pres.width > 0) || !(pres.height > 0))
            throw new Error("no slide");
        } catch (e) {
          if (!dead()) viewNot(v, body, it, "This PowerPoint could not be shown here. Download it to read it.");
          return;
        }
        if (dead()) return;
        const N = pres.slides.length,
          W = pres.width,
          H = pres.height,
          /** @type {Map<string, string>} */
          media = new Map(),
          /** @type {Set<Disposable>} */
          charts = new Set(),
          /** @type {Set<Disposable>} */
          handles = new Set();
        pm.textContent = String(N);
        pagesEl.innerHTML = "";
        const opts = {
          externalMedia: "block",
          pdfjs: false,
          mediaUrlCache: media,
          chartInstances: charts,
          onNavigate: (/** @type {{ slideIndex?: number } | null} */ t) => {
            if (t && t.slideIndex != null) nav.go(t.slideIndex + 1, true);
          }
        };
        /* a slide is drawn by the reader, made harmless, then moved into its own closed frame (W x H, scaled like the box it replaces) */
        const draw = (/** @type {number} */ n, /** @type {number} */ scale, /** @type {HTMLElement} */ host) => {
          const sl = pres.slides[n - 1];
          if (lib.materializeSlideNodes) lib.materializeSlideNodes(pres, sl);
          const h = lib.renderSlide(pres, sl, opts);
          handles.add(h);
          tame(h.element);
          const fr = closedFrame(host, "ned-sli");
          fr.el.style.cssText = `width:${W}px;height:${H}px;transform:scale(${scale})`;
          fr.doc.body.appendChild(fr.doc.adoptNode(h.element));
          tame(fr.doc.body);
          return fr.el;
        };
        let fitMode = P.zoom == null || P.zoom === "fit",
          zoom = 1;
        const fitScale = () => Math.max(0.1, (pagesEl.clientWidth - 40) / W);
        /** @type {{ n: number, el: HTMLElement, box: HTMLElement | null }[]} */
        const pages = [];
        for (let n = 1; n <= N; n++) {
          const el = document.createElement("div");
          el.className = "ned-page ned-slide";
          el.dataset.nedPage = String(n);
          pages.push({ n, el, box: null });
          pagesEl.appendChild(el);
        }
        const render = (/** @type {{ n: number, el: HTMLElement, box: HTMLElement | null }} */ p) => {
          if (dead() || p.box) return;
          try {
            p.box = draw(p.n, zoom, p.el);
            p.el.dataset.rendered = "1";
          } catch (e) {
            p.box = document.createElement("p");
            p.box.className = "ned-slerr";
            p.box.textContent = "This slide could not be drawn.";
            p.el.appendChild(p.box);
            p.el.dataset.rendered = "0";
          }
          if (p.n === 1 && !v.el.dataset.ready) v.el.dataset.ready = "1";
        };
        function layout() {
          zoom = fitMode ? fitScale() : zoom;
          zv.textContent = Math.round(zoom * 100) + "%";
          pages.forEach(p => {
            p.el.style.width = W * zoom + "px";
            p.el.style.height = H * zoom + "px";
            if (p.box && p.box.classList.contains("ned-sli")) p.box.style.transform = `scale(${zoom})`;
          });
        }
        const setZ = (/** @type {number} */ z, /** @type {boolean} */ fit) => {
          fitMode = !!fit;
          zoom = z;
          P.zoom = fit ? "fit" : z;
          layout();
        };
        zoom = fitMode || typeof P.zoom !== "number" ? fitScale() : P.zoom;
        layout();
        /* the slides near the view are drawn first (slide 1 at once), the others when they come near */
        const io = new IntersectionObserver(
          es =>
            es.forEach(en => {
              if (en.isIntersecting && en.target instanceof HTMLElement)
                render(pages[Number(en.target.dataset.nedPage) - 1]);
            }),
          { root: pagesEl, rootMargin: "400px 0px" }
        );
        render(pages[0]);
        pages.forEach(p => io.observe(p.el));
        /** @type {HTMLElement[]} */
        const thumbs = [];
        const thMark = (/** @type {number} */ c) =>
          thumbs.forEach(t => t.classList.toggle("on", Number(t.dataset.th) === c));
        const nav = pageNav(v, body, pagesEl, pages, P, thMark);
        if (P.page && P.page > 1) nav.go(P.page, false);
        hold(body, "[data-zi]").onclick = () => setZ(Math.min(4, +(zoom * 1.25).toFixed(3)), false);
        hold(body, "[data-zo]").onclick = () => setZ(Math.max(0.1, +(zoom / 1.25).toFixed(3)), false);
        hold(body, "[data-zf]").onclick = () => setZ(fitScale(), true);
        v.relayout = () => {
          if (fitMode) layout();
        };
        const ro2 = new ResizeObserver(() => {
          if (fitMode) layout();
        });
        ro2.observe(pagesEl);
        /* thumbnails: a slide drawn small when the strip is shown and its thumbnail comes near */
        const TW = 84,
          ts = TW / W;
        for (let n = 1; n <= N; n++) {
          const t = document.createElement("button");
          t.className = "ned-th";
          t.dataset.th = String(n);
          t.setAttribute("aria-label", "Slide " + n);
          t.innerHTML = `<span class="ph" style="height:${Math.round(H * ts)}px"></span><small>${n}</small>`;
          thEl.appendChild(t);
          thumbs.push(t);
        }
        const thRender = (/** @type {HTMLElement} */ t) => {
          if (t.dataset.done || dead()) return;
          t.dataset.done = "1";
          const ph = hold(t, ".ph"),
            fr = document.createElement("span");
          fr.className = "ned-sth";
          fr.style.cssText = `width:${TW}px;height:${Math.round(H * ts)}px`;
          ph.replaceWith(fr);
          try {
            draw(Number(t.dataset.th), ts, fr);
          } catch (e) {
            fr.replaceWith(ph); /* the grey place stays */
          }
        };
        const thIO = new IntersectionObserver(
          es =>
            es.forEach(en => {
              if (en.isIntersecting && en.target instanceof HTMLElement) thRender(en.target);
            }),
          { root: thEl, rootMargin: "200px" }
        );
        thumbs.forEach(t => thIO.observe(t));
        thEl.addEventListener("click", e => {
          const t = closest(e, ".ned-th");
          if (t) nav.go(Number(t.dataset.th), true);
        });
        hold(body, "[data-th]").onclick = () => {
          const b = hold(body, "[data-th]");
          thEl.hidden = !thEl.hidden;
          P.thumbs = !thEl.hidden;
          b.classList.toggle("on", P.thumbs);
          if (fitMode) layout();
        };
        thMark(1);
        v.cleanup = () => {
          io.disconnect();
          thIO.disconnect();
          ro2.disconnect();
          handles.forEach(h => {
            try {
              h.dispose();
            } catch (e) {
              /* gone */
            }
          });
          charts.forEach(c => {
            try {
              c.dispose();
            } catch (e) {
              /* gone */
            }
          });
          media.forEach(u => {
            try {
              if (/^blob:/.test(u)) URL.revokeObjectURL(u);
            } catch (e) {
              /* gone */
            }
          });
        };
        v.slides = { go: nav.go, setZ, count: () => N };
      }
      /* Word (.docx): its pages as Word lays them out (docx-preview, in the page), scaled to the viewer's width; zoom; page n of N */
      /**
       * @param {Viewer} v
       * @param {HTMLElement} body
       * @param {ViewItem} it
       * @param {boolean} [busy]
       */
      async function viewDocx(v, body, it, busy) {
        const f = it.file,
          P = pl(v.key);
        body.innerHTML =
          pageBar(P, false, "Page") +
          `<div class="ned-pdfm"><div class="ned-pages ned-docx" tabindex="0"><div class="ned-ploading"><i></i></div>${busyH(it, busy)}</div></div>`;
        const pagesEl = hold(body, ".ned-pages"),
          zv = hold(body, ".ned-zv"),
          pm = hold(body, "[data-pm]");
        const dead = () => !V || V !== v;
        const sheet = document.createElement("div"),
          doc = document.createElement("div");
        doc.className = "ned-dxw";
        try {
          const lib = await docxLib();
          if (dead()) return;
          if (busy) {
            await paintFirst();
            if (dead()) return;
          }
          const u = f ? bytesOf(id, f) : null,
            o = {
              className: "ned-dx",
              inWrapper: true,
              breakPages: true,
              ignoreLastRenderedPageBreak: true,
              renderHeaders: true,
              renderFooters: true,
              renderFootnotes: true,
              renderEndnotes: true,
              useBase64URL: false,
              experimental: false
            };
          /* the reader draws in detached boxes; a picture the file does not hold (an outside address) gets a blank in its place, never a request, and is dropped below */
          if (!u) throw new Error("no bytes");
          const wd = await lib.parseAsync(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength), o);
          for (const k of ["loadDocumentImage", "loadNumberingImage"]) {
            const fn = wd[k];
            if (typeof fn === "function")
              wd[k] = async (/** @type {string[]} */ ...a) => {
                let r = null;
                try {
                  r = await fn.apply(wd, a);
                } catch (e) {
                  r = null;
                }
                return SAFE(r) ? r : BLANK;
              };
          }
          for (const n of await lib.renderDocument(wd, o))
            (n.nodeName === "STYLE" ? sheet : doc).appendChild(
              n
            ); /* 0.4.1: renderDocument(document, options) gives the nodes; renderAsync puts the styles apart the same way */
          if (!doc.querySelector("section")) throw new Error("no page");
        } catch (e) {
          if (!dead()) viewNot(v, body, it, "This Word file could not be shown here. Download it to read it.");
          return;
        }
        if (dead()) return;
        /* a bullet in the Symbol font (Word's own) shows as an empty box on a Mac: the same dot from the page's font */
        {
          /** @type {{ [c: string]: string }} */
          const SYM = { "": "•", "": "▪", "": "➢", "": "❖", "": "✓", "": "■", "": "□" };
          sheet.querySelectorAll("style").forEach(s => {
            const t = s.textContent,
              u = t.replace(/[]/g, c => SYM[c]).replace(/font-family:\s*["']?(Symbol|Wingdings)["']?\s*;/gi, "");
            if (u !== t) s.textContent = u;
          });
        }
        /* made harmless while detached, then moved into the closed frame: the file's styles into the frame's head (never the app's), its pages into its body */
        tame(sheet);
        tame(doc);
        pagesEl.innerHTML = "";
        const fr = closedFrame(pagesEl, "ned-dxf", DOCX_CSS);
        [...sheet.childNodes].forEach(n => fr.doc.head.appendChild(fr.doc.adoptNode(n)));
        fr.doc.body.appendChild(fr.doc.adoptNode(doc));
        tame(fr.doc.body);
        /** @type {NodeListOf<HTMLElement>} */
        const found =
          doc.querySelectorAll("section.ned-dx"); /* in the frame now: no instanceof this window's HTMLElement */
        const secs = [...found],
          pages = secs.map((el, i) => ({ n: i + 1, el }));
        pm.textContent = String(pages.length);
        const W = Math.max(1, ...secs.map(s => s.offsetWidth));
        let fitMode = P.zoom == null || P.zoom === "fit",
          zoom = 1;
        const fitScale = () => Math.max(0.2, Math.min(2, (pagesEl.clientWidth - 40) / W));
        /* the frame takes the height (and, zoomed in, the width) of the pages, so the viewer's own scroll moves them as before */
        const fit = () => {
          const r = doc.getBoundingClientRect();
          fr.el.style.height = Math.ceil(r.height) + "px";
          fr.el.style.width = Math.max(pagesEl.clientWidth, Math.ceil(r.width)) + "px";
        };
        function layout() {
          zoom = fitMode ? fitScale() : zoom;
          zv.textContent = Math.round(zoom * 100) + "%";
          doc.style.zoom = String(zoom);
          fit();
        }
        const setZ = (/** @type {number} */ z, /** @type {boolean} */ fit) => {
          fitMode = !!fit;
          zoom = z;
          P.zoom = fit ? "fit" : z;
          layout();
        };
        zoom = fitMode || typeof P.zoom !== "number" ? fitScale() : P.zoom;
        layout();
        const nav = pageNav(
          v,
          body,
          pagesEl,
          pages.map(p => ({
            n: p.n,
            el: {
              get offsetTop() {
                return (
                  fr.el.getBoundingClientRect().top -
                  pagesEl.getBoundingClientRect().top +
                  pagesEl.scrollTop +
                  p.el.getBoundingClientRect().top
                );
              }
            }
          })),
          P
        );
        if (P.page && P.page > 1) nav.go(P.page, false);
        hold(body, "[data-zi]").onclick = () => setZ(Math.min(3, +(zoom * 1.25).toFixed(3)), false);
        hold(body, "[data-zo]").onclick = () => setZ(Math.max(0.25, +(zoom / 1.25).toFixed(3)), false);
        hold(body, "[data-zf]").onclick = () => setZ(fitScale(), true);
        v.relayout = () => {
          if (fitMode) layout();
        };
        const ro2 = new ResizeObserver(() => {
          if (fitMode) layout();
        });
        ro2.observe(pagesEl);
        v.el.dataset.ready = "1";
        v.cleanup = () => {
          ro2.disconnect();
        };
        v.docx = { go: nav.go, setZ, pages: () => pages.length };
      }
      /* A click on the
       view opens the block it shows at the clicked place, so a person types there as before; leaving the job text draws the view again.
       A text with no title, no list and 24 lines or fewer is not touched (the blocks show as before). */
      /** @type {string | null} */
      let btEdit = null,
        btOpen = false;
      const BT_FOLD = 24;
      const btRun = () => {
        const i = d.blocks.findIndex(b => b.t === "job");
        if (i < 0) return [];
        const r = [d.blocks[i]];
        for (let k = i + 1; k < d.blocks.length && d.blocks[k].t === "p" && String(d.blocks[k].x || "").trim(); k++)
          r.push(d.blocks[k]);
        return r;
      };
      const btLines = (/** @type {DocShape[]} */ sh) =>
        sh.reduce(
          (a, b) =>
            a +
            (b.k === "list"
              ? b.items.reduce((n, it) => n + Math.max(1, Math.ceil(it.x.length / 76)), 0)
              : String(b.x)
                  .split("\n")
                  .reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 80)), 0)),
          0
        );
      const btWords = (/** @type {DocBlock[]} */ run) =>
        run.reduce(
          (a, b) =>
            a +
            String(b.x || "")
              .split("\n")
              .map(l => l.replace(BT_MARK, ""))
              .join(" ")
              .split(/\s+/)
              .filter(Boolean).length,
          0
        ); /* the marks of a list are no words */
      const btCase = (/** @type {string} */ t) =>
        /\p{Lu}/u.test(t) && t === t.toLocaleUpperCase() && t.toLocaleLowerCase().length === t.length
          ? t.charAt(0) + t.slice(1).toLocaleLowerCase()
          : t;
      function btHTML(/** @type {DocBlock[]} */ run, /** @type {DocShape[]} */ sh) {
        const at = (/** @type {{ s: number }} */ b, /** @type {number} */ o) =>
          `data-o01bt-b="${esc(run[b.s].id)}" data-o01bt-o="${o}" data-o01bt-s="${esc(run[b.s].id)}"`;
        return sh
          .map(b =>
            b.k === "title"
              ? `<h3 class="o01bt-h" ${at(b, b.o)}>${esc(btCase(b.x))}</h3>`
              : b.k === "intro"
                ? `<p class="o01bt-in" ${at(b, b.o)}>${esc(b.x)}</p>`
                : b.k === "list"
                  ? `<ul class="o01bt-ul" data-o01bt-s="${esc(run[b.items[0].s].id)}">${b.items.map(it => `<li class="o01bt-li"><span class="o01bt-mk" aria-hidden="true">${/\d/.test(it.m) ? esc(it.m) : "•"}</span><span class="o01bt-lt" ${at(it, it.o)}>${esc(it.x)}</span></li>`).join("")}</ul>`
                  : `<p class="o01bt-p" ${at(b, b.o)}>${esc(b.x)}</p>`
          )
          .join("");
      }
      function btView() {
        const jr = d.blocks.find(b => b.t === "job"),
          row = jr && rows.get(jr.id);
        if (!row) return;
        let /** @type {BtView | null} */ v = row.querySelector("[data-o01bt]"),
          bar = row.querySelector("[data-o01bt-bar]");
        if (v) btUnslot(v, row);
        const run = btRun(),
          sh = shapeRun(run.map(b => b.x || "")),
          lines = btLines(sh),
          on = !!String(jr.x || "").trim() && (sh.some(b => b.k === "title" || b.k === "list") || lines > BT_FOLD);
        const ids = new Set(run.slice(1).map(b => b.id));
        if (btEdit && !run.some(b => b.id === btEdit)) btEdit = null;
        rows.forEach((r, bid) => r.classList.toggle("o01bt-hide", on && ids.has(bid) && bid !== btEdit));
        row.classList.toggle("o01bt-on", on);
        if (!on) {
          btEdit = null;
          if (v) {
            if (v.__ro) v.__ro.disconnect();
            v.remove();
          }
          if (bar) bar.remove();
          return;
        }
        const t = row.querySelector(".ned-job");
        if (!t) return;
        if (!v) {
          v = document.createElement("div");
          v.className = "o01bt-v";
          v.dataset.o01bt = "";
          t.after(v);
        }
        const html = btHTML(run, sh);
        if (v.__h !== html) {
          v.innerHTML = html;
          v.__h = html;
        }
        if (btEdit) btSlot(v, row, btEdit);
        btFold(v, row, run);
      }
      /* The editor's handlers find it as before: the moved element keeps its row (data-id) around its text. */
      function btSlot(/** @type {BtView} */ v, /** @type {HTMLElement} */ row, /** @type {string} */ bid) {
        const els = [...v.querySelectorAll(`:scope > [data-o01bt-s="${CSS.escape(bid)}"]`)];
        if (!els.length) {
          btEdit = null;
          return;
        }
        const mt = getComputedStyle(els[0]).marginTop,
          mb = getComputedStyle(els[els.length - 1]).marginBottom;
        const slot = document.createElement("div");
        slot.className = "o01bt-slot";
        slot.dataset.o01btSlot = bid;
        slot.style.marginTop = mt;
        slot.style.marginBottom = mb;
        els[0].before(slot);
        els.forEach(e => e.classList.add("o01bt-off"));
        const jr = d.blocks.find(b => b.t === "job"),
          el = bid === (jr && jr.id) ? row.querySelector(".ned-job") : rows.get(bid);
        if (!el) return;
        el.classList.remove("o01bt-hide");
        slot.appendChild(el);
      }
      function btUnslot(/** @type {BtView} */ v, /** @type {HTMLElement} */ row) {
        v.querySelectorAll(".o01bt-off").forEach(e => e.classList.remove("o01bt-off"));
        const slot = v.querySelector("[data-o01bt-slot]");
        if (!slot) return;
        const jt = slot.querySelector(":scope > .ned-job");
        if (jt) v.before(jt);
        const /** @type {HTMLElement | null} */ r = slot.querySelector(":scope > .ned-b");
        if (r) {
          const i = d.blocks.findIndex(b => b.id === r.dataset.id),
            pv = i > 0 && rows.get(d.blocks[i - 1].id);
          if (pv && pv !== r) pv.after(r);
          else list.appendChild(r);
        }
        slot.remove();
      }
      /* a block of the job text that gets the focus (a click, an arrow key, Enter that makes a new block) opens in place; the one open before closes */
      function btFocusing(/** @type {string} */ bid) {
        const jr = d.blocks.find(b => b.t === "job"),
          row = jr && rows.get(jr.id);
        if (!row || !row.classList.contains("o01bt-on") || btEdit === bid || !btRun().some(b => b.id === bid)) return;
        btEdit = bid;
        btView();
      }
      const btDrawn = (/** @type {HTMLElement} */ v) => {
        let n = 0;
        v.querySelectorAll(".o01bt-h,.o01bt-p,.o01bt-in,.o01bt-lt").forEach(e => {
          const lh = parseFloat(getComputedStyle(e).lineHeight) || 1,
            h = e.getBoundingClientRect().height;
          n += h ? Math.max(1, Math.round(h / lh)) : 0;
        });
        return n;
      };
      function btFold(/** @type {BtView} */ v, /** @type {HTMLElement} */ row, /** @type {DocBlock[]} */ run) {
        if (!v.isConnected) return;
        if (!v.__ro && window.ResizeObserver) {
          let w0 = -1;
          v.__ro = new ResizeObserver(en => {
            const w = Math.round(en[0].contentRect.width);
            if (w === w0) return;
            w0 = w;
            btFold(v, row, btRun());
          });
          v.__ro.observe(v);
          cleanup.push(() => v.__ro && v.__ro.disconnect());
        }
        if (!v.offsetParent) return; /* not shown yet (another tab): measured when it shows */
        let bar = row.querySelector("[data-o01bt-bar]");
        const fold = btDrawn(v) > BT_FOLD;
        v.classList.toggle("o01bt-fold", fold);
        v.classList.toggle("o01bt-open", fold && btOpen);
        if (!fold || !btOpen) v.style.maxHeight = "";
        if (!fold) {
          if (bar) bar.remove();
          return;
        }
        if (!bar) {
          bar = el$(
            `<div class="o01bt-bar" data-o01bt-bar><button type="button" class="ned-btn ghost sm o01bt-more" data-o01bt-more aria-expanded="false"></button><span class="o01bt-wc" data-o01bt-wc></span></div>`
          );
          v.after(bar);
        }
        const bt = hold(bar, "[data-o01bt-more]");
        bt.textContent = btOpen ? "Show less" : "Show the whole job text";
        bt.setAttribute("aria-expanded", String(btOpen));
        const w = btWords(run);
        hold(bar, "[data-o01bt-wc]").textContent = w + (w === 1 ? " word" : " words");
      }
      on(list, "click", e => {
        const more = closest(e, "[data-o01bt-more]");
        if (more) {
          /** @type {HTMLElement | null} */
          const v = ancestor(more, ".ned-b").querySelector("[data-o01bt]");
          if (!v) return;
          btOpen = !btOpen;
          if (btOpen) {
            v.style.maxHeight = v.getBoundingClientRect().height + "px";
            v.classList.add("o01bt-open");
            void v.offsetHeight;
            v.style.maxHeight = v.scrollHeight + "px";
          } else {
            v.style.maxHeight = v.getBoundingClientRect().height + "px";
            void v.offsetHeight;
            v.classList.remove("o01bt-open");
            v.style.maxHeight = "";
          }
          btView();
          return;
        }
        const v = closest(e, "[data-o01bt]");
        if (!v || ro || closest(e, "[data-o01bt-slot]")) return;
        const sel = getSelection();
        if (sel && !sel.isCollapsed && v.contains(sel.anchorNode)) return; /* a person selecting words to copy them */
        let el = closest(e, "[data-o01bt-o]"),
          off = 0;
        const cr = document.caretRangeFromPoint ? document.caretRangeFromPoint(e.clientX, e.clientY) : null;
        if (cr && cr.startContainer.nodeType === 3) {
          const p = cr.startContainer.parentElement?.closest("[data-o01bt-o]");
          if (p instanceof HTMLElement) {
            el = p;
            off = cr.startOffset;
          }
        }
        if (!el) el = v.querySelector("[data-o01bt-o]");
        if (!el) return;
        const bid = el.dataset.o01btB || "",
          pos = Number(el.dataset.o01btO) + off;
        btEdit = bid;
        btView();
        {
          const r = rows.get(bid),
            t = r && r.querySelector(".ned-t"),
            b = byId(bid);
          if (t && b && t.childElementCount) t.textContent = b.x || "";
        }
        focusBlock(bid, pos);
      });
      on(list, "focusout", e => {
        if (!btEdit && !closest(e, ".ned-t")) return;
        setTimeout(() => {
          /* also a text typed or pasted in the Job is drawn once the person leaves it */ const a =
              document.activeElement,
            ids = new Set(btRun().map(b => b.id)),
            /** @type {HTMLElement | null} */ r = a instanceof Element ? a.closest(".ned-b") : null;
          if (
            r &&
            ids.has(r.dataset.id || "") &&
            list.contains(r) &&
            (!btEdit || r.dataset.id === btEdit || (a && a.closest("[data-o01bt-slot]")))
          )
            return;
          if (a && a.closest && a.closest(".ned-sm,.ned-bm")) return;
          btEdit = null;
          btView();
        }, 0);
      });
      /* ----- first draw ----- */
      const jobSeed = () => {
        const j = d.blocks.find(b => b.t === "job");
        if (j && !j.x && need && need.jobText) {
          const ps = splitJob(need.jobText);
          j.x = ps[0] || "";
          {
            let at = d.blocks.indexOf(j) + 1;
            ps.slice(1).forEach(x => d.blocks.splice(at++, 0, { id: uid(), t: "p", x }));
            if (ps.length > 1 && rows.size) sync(true);
          }
          const r = rows.get(j.id);
          if (r) {
            fillJob(r, j);
          }
          touch();
        } else if (j) {
          const r = rows.get(j.id);
          if (r) jobBnote(r.querySelector(".ned-bc"), j);
        }
      }; /* r12: the line about CRM follows a late answer of the copy */
      jobSeed();
      sync(false);
      paintSug();
      if (d.files.some(f => f.kind === "pdf")) (window.requestIdleCallback || setTimeout)(warmPdf);
      /** @type {NeedInst} */
      const inst = {
        el: host,
        ctx,
        id,
        openKey(key) {
          openV(key);
        },
        closeViewer() {
          closeV();
        },
        viewerMode() {
          return V ? V.mode : "closed";
        },
        tickNote(nid, i) {
          const n = d.notes.find(x => x.id === nid),
            t = n && n.todos && n.todos[i];
          if (!t || ro) return null;
          t.c = !t.c;
          touch();
          paintNotes();
          if (V && V.it && V.it.pseudo) refreshVAp();
          return !!t.c;
        },
        openNoteRec(nid, slot) {
          openV("note:" + nid, slot);
        },
        noteAdded(n) {
          noteAnim = n.id;
          paintNotes();
          fire("note");
        },
        /* another tab saved this document first and changed the blocks this tab changed: their text is kept, drawn again here, and the person told */
        stale() {
          [...rows.keys()].forEach(bid => {
            const b = byId(bid);
            if (b) replaceRow(b);
            else removeRow(bid);
          });
          sync();
          paintNotes();
          notice(
            "Your copy is old: another tab saved this document first. Its text is shown; your change to the same lines was not kept."
          );
        },
        destroy() {
          if (dirty) commit();
          closeV(true);
          teardownV(false);
          cleanup.forEach(f => f());
          cleanup.length = 0;
          host.classList.remove("ned-host");
          delete host.dataset.nedViewer;
          host.innerHTML = "";
        },
        redrawCrit,
        refresh() {
          jobSeed();
          paintNotes();
          redrawCrit();
        },
        recChanged(bid, fresh) {
          if (fresh) sync(true);
          else redrawRec(bid);
        }
      };
      return inst;
    }

    /* One viewer for any list of files, outside a need: the same code as the viewer of the need page (make() in viewer-only mode).
       O01NEEDDOC.openFiles({ id, files, key, slot, K, onChange }) -> { open(key), close(), mode(), destroy() }
       files: [{ id, name, mime, size, read() -> Promise<Uint8Array> }]  (read is called only when that file is opened; kind comes from the name and mime)
       key: the id of the file to open at once; slot: the element where the viewer is drawn beside the page; onChange(kind, detail): "viewer-open" | "viewer-close" (detail.key, detail.mode). */
    const O = (O01NEEDDOC = {
      documentId,
      openFiles(o) {
        if (!o || !Array.isArray(o.files) || !o.slot) return null;
        const holder = document.createElement("div"),
          files = o.files.map(f => Object.assign({}, f, { kind: f.kind || kindOf(f.name, f.mime) }));
        const inst = make(holder, {
          K: o.K,
          X: null,
          need: { id: "files." + String(o.id || "x") },
          readOnly: true,
          onChange: o.onChange,
          viewerOnly: { files, slot: o.slot }
        });
        if (o.key) inst.openKey(o.key);
        return {
          open: k => inst.openKey(k),
          close: () => inst.closeViewer(),
          mode: () => inst.viewerMode(),
          destroy: () => {
            try {
              inst.destroy();
            } catch (e) {
              /* gone */
            }
          }
        };
      },
      mount(el, ctx) {
        if (!el || !ctx || !ctx.need) return;
        O.unmount(el);
        const i = make(el, ctx),
          k = san(i.id);
        let live = mounted.get(k);
        if (!live) {
          live = new Set();
          mounted.set(k, live);
        }
        live.add(i);
        el.__ned = i;
        return i;
      },
      unmount(el) {
        const i = el && el.__ned;
        if (!i) return;
        const k = san(i.id),
          s = mounted.get(k);
        if (s) {
          s.delete(i);
          if (!s.size) mounted.delete(k);
        }
        i.destroy();
        delete el.__ned;
      },
      addNote(needId, text, tag) {
        return addNoteTo(needId, text, tag);
      },
      notes(needId) {
        return notesOf(needId);
      },
      count(needId) {
        const c = anyCtx(needId);
        return docFor(needId, c && c.need, c ? !(c.X && c.X.real) : sampleNow()).notes.length;
      },
      upsertRecording(needId, rec) {
        if (!rec) return null;
        const c = anyCtx(needId),
          d = docFor(needId, c && c.need, c ? !(c.X && c.X.real) : sampleNow());
        let b = rec.externalId != null ? d.blocks.find(x => x.t === "rec" && x.externalId === rec.externalId) : null,
          fresh = false;
        if (!b) {
          b = {
            id: rec.id || uid(),
            t: "rec",
            source: "nexus-recorder",
            externalId: null,
            link: "",
            title: "",
            startedAt: "",
            durationSec: 0,
            summary: "",
            actions: [],
            syncedAt: null
          };
          const ni = d.blocks.findIndex(x => x.t === "notes");
          d.blocks.splice(ni < 0 ? d.blocks.length : ni, 0, b);
          fresh = true;
        }
        /* through JSON: these fields only, and what the recording does not give is left out */
        const kept = ["source", "externalId", "link", "title", "startedAt", "durationSec", "summary", "syncedAt"];
        Object.assign(b, JSON.parse(JSON.stringify(rec, kept)));
        if (!b.source) b.source = "nexus-recorder";
        if (Array.isArray(rec.actions)) {
          const old = new Map((b.actions || []).map(a => [a.id, a]));
          b.actions = rec.actions.map(a => {
            const o = old.get(a.id);
            return {
              id: a.id || uid(),
              text: a.text,
              done: o && o.done !== undefined ? !!o.done || !!a.done : !!a.done
            };
          });
        }
        (mounted.get(san(needId)) || []).forEach(i => i.recChanged(b.id, fresh));
        setTimeout(() => persist(needId), 0);
        return b;
      },
      /* added for the page's Notes tab (not part of the frozen contract, nothing existing changes): the markup of one note as the document draws it,
       ticking a to-do of a note (saved through the document, drawn in the document too), opening the recording of a note in the viewer */
      noteHTML(needId, note) {
        const c = anyCtx(needId),
          d = docFor(needId, c && c.need, c ? !(c.X && c.X.real) : sampleNow());
        return noteMarkup(note, d.files, whoName(c));
      },
      tickNote(needId, noteId, i) {
        const s = mounted.get(san(needId)),
          inst = s && s.size ? [...s][0] : null;
        if (inst) return inst.tickNote(noteId, +i);
        const c = anyCtx(needId),
          d = docFor(needId, c && c.need, sampleNow()),
          n = d.notes.find(x => x.id === noteId),
          t = n && n.todos && n.todos[+i];
        if (!t) return null;
        t.c = !t.c;
        setTimeout(() => persist(needId), 0);
        return !!t.c;
      },
      openRecording(needId, noteId, slot) {
        const s = mounted.get(san(needId)),
          inst = s && s.size ? [...s][0] : null;
        if (inst) inst.openNoteRec(noteId, slot || null);
        return !!inst;
      },
      state(needId) {
        return saveMark.get(san(needId)) || "idle";
      },
      refresh(el) {
        if (el && el.__ned) el.__ned.refresh();
      },
      shape: shapeJob /* brief-type: the shape of a job text (pure; not part of the frozen contract) */
    });
  })();
}
