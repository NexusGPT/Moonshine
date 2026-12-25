/* One file read in a thread of its own (index.ts starts it): a small file can unpack to hundreds of MB, so the read has its
   own memory and time, and the app goes on answering. Answers { text, pages } or { reason }. */
import { parentPort, workerData } from "node:worker_threads";

/** The text of one page: the library's text items, a new line where the item ends one. */
const pageText = (content: { items: { str?: string; hasEOL?: boolean; type?: string; id?: string }[] }) =>
  content.items
    .map(i => (i.str ?? "") + (i.hasEOL ? "\n" : ""))
    .join("")
    .trim();

async function readPdf(data: Uint8Array) {
  const { getDocument, VerbosityLevel } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await getDocument({
    data,
    disableFontFace: true,
    useSystemFonts: false,
    useWorkerFetch: false,
    stopAtErrors: false,
    verbosity: VerbosityLevel.ERRORS
  }).promise;
  const texts: string[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    texts.push(pageText(await page.getTextContent()));
    page.cleanup();
  }
  if (doc.numPages > 0 && texts.every(t => !t)) return { reason: "needs-ocr" };
  return { text: texts.filter(Boolean).join("\n\n"), pages: doc.numPages };
}

async function readDocx(data: Uint8Array) {
  const { default: mammoth } = await import("mammoth");
  const out = await mammoth.extractRawText({ buffer: Buffer.from(data) });
  const text = out.value
    .replace(/\r\n?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { text, pages: null };
}

const { type, bytes }: { type: "pdf" | "docx"; bytes: Uint8Array } = workerData;
const answer = await (type === "pdf" ? readPdf(bytes) : readDocx(bytes)).catch(() => ({ reason: "unreadable" }));
parentPort?.postMessage(answer);
