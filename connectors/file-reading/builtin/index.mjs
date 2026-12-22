/* The built-in file reading (kind "file-reading", name "builtin"): the text of a PDF, a Word file or a text file, read
   inside the app by two open libraries pinned in package.json (README.md names them and their licences): pdfjs-dist for
   PDF and mammoth for Word (.docx). No file leaves this machine and nothing is kept. Contract:
   server/connectors/contracts/file-reading.mjs (guide docs/connectors/file-reading.md).

   read({ name, type: "pdf" | "docx" | "txt", base64 }) -> { text, pages }
     pdf: the text of each page, pages apart by a blank line; pages: the number of pages
     docx: the text of each paragraph, paragraphs apart by a blank line; pages: null (a Word file keeps no pages)
     txt: the text as UTF-8; pages: null
   OCR is off, as in the seed's call (connectors/file-reading/address/lib/index.mjs, its OCR constant): a PDF whose pages
   hold no text (a scan) answers needs-ocr, and no file goes to an outside OCR.
   A refusal throws ConnectorError "invalid" with `reason`, one of the seed's codes: "bad-request" (not the contract's
   shape), "unsupported" (another type), "empty" (no bytes), "too-big" (over MAX_BYTES), "unreadable" (the bytes are not
   a file of that type, or a locked PDF), "needs-ocr" (a scan). Its message is in words and names no file and no text. */

import { ConnectorError } from "../../../server/connectors/errors.mjs";

/** The largest file read: 10 MB (a resume or a brief is far smaller). */
export const MAX_BYTES = 10 * 1024 * 1024;
export const OCR = "off";
export const TYPES = Object.freeze(["pdf", "docx", "txt"]);

export const REASONS = Object.freeze({
  "bad-request": "the file does not have the shape { name, type, base64 }",
  unsupported: "only PDF, Word (.docx) and text files are read",
  empty: "the file is empty",
  "too-big": `the file is over ${MAX_BYTES / 1024 / 1024} MB`,
  unreadable: "the file could not be read as the type it says it is",
  "needs-ocr": "the file holds pictures of pages and no text: reading it needs OCR, which is off"
});

function refuse(/** @type {keyof typeof REASONS} */ reason) {
  return Object.assign(new ConnectorError("invalid", REASONS[reason]), { reason });
}

/** @type {typeof import("pdfjs-dist/legacy/build/pdf.mjs") | null} */
let pdfjs = null;
/** @type {typeof import("mammoth") | null} */
let mammoth = null;
const pdfLib = async () => (pdfjs ??= await import("pdfjs-dist/legacy/build/pdf.mjs"));
const wordLib = async () => (mammoth ??= (await import("mammoth")).default);

/** The text of one page: the library's text items, a new line where the item ends one. */
const pageText = (/** @type {{ items: { str?: string, hasEOL?: boolean, type?: string, id?: string }[] }} */ content) =>
  content.items
    .map(i => (i.str ?? "") + (i.hasEOL ? "\n" : ""))
    .join("")
    .trim();

async function readPdf(/** @type {Buffer} */ bytes) {
  const { getDocument, VerbosityLevel } = await pdfLib();
  const task = getDocument({
    data: new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.length),
    isEvalSupported: false,
    disableFontFace: true,
    useSystemFonts: false,
    useWorkerFetch: false,
    stopAtErrors: false,
    verbosity: VerbosityLevel.ERRORS
  });
  let doc;
  try {
    doc = await task.promise;
  } catch {
    await task.destroy().catch(() => {});
    throw refuse("unreadable");
  }
  try {
    /** @type {string[]} */
    const texts = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      texts.push(pageText(await page.getTextContent()));
      page.cleanup();
    }
    if (doc.numPages > 0 && texts.every(t => !t)) throw refuse("needs-ocr");
    return { text: texts.filter(Boolean).join("\n\n"), pages: doc.numPages };
  } catch (e) {
    throw e instanceof ConnectorError ? e : refuse("unreadable");
  } finally {
    await task.destroy().catch(() => {});
  }
}

async function readDocx(/** @type {Buffer} */ bytes) {
  const lib = await wordLib();
  let out;
  try {
    out = await lib.extractRawText({ buffer: bytes });
  } catch {
    throw refuse("unreadable");
  }
  const text = String(out?.value ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { text, pages: null };
}

const readTxt = (/** @type {Buffer} */ bytes) => ({ text: bytes.toString("utf8").replace(/^﻿/, ""), pages: null });

/** Whether both libraries load: { state: "connected" } or { state: "failed", reason }. */
async function test() {
  try {
    await pdfLib();
  } catch {
    return { state: "failed", reason: "the PDF reader did not load: run pnpm install" };
  }
  try {
    await wordLib();
  } catch {
    return { state: "failed", reason: "the Word reader did not load: run pnpm install" };
  }
  return { state: "connected" };
}

export default {
  label: "Built-in file reading",
  connect: { test },

  async read(/** @type {{ name?: unknown, type?: unknown, base64?: unknown } | null | undefined} */ input) {
    const { name, type, base64 } = input ?? {};
    if (typeof name !== "string" || !name || typeof type !== "string" || typeof base64 !== "string")
      throw refuse("bad-request");
    if (!TYPES.includes(type)) throw refuse("unsupported");
    if (!base64) throw refuse("empty");
    if (Math.floor((base64.length * 3) / 4) > MAX_BYTES + 3) throw refuse("too-big");
    const bytes = Buffer.from(base64, "base64");
    if (!bytes.length) throw refuse("empty");
    if (bytes.length > MAX_BYTES) throw refuse("too-big");
    if (type === "pdf") return readPdf(bytes);
    if (type === "docx") return readDocx(bytes);
    return readTxt(bytes);
  }
};
