/* The built-in file reading (kind "file-reading", name "builtin"): the text of a PDF, a Word file or a text file, read
   inside the app by two open libraries pinned in package.json (README.md names them and their licences): pdfjs-dist for
   PDF and mammoth for Word (.docx). No file leaves this machine and nothing is kept. Contract:
   server/connectors/contracts/file-reading.ts (guide docs/connectors/file-reading.md).

   read({ name, type: "pdf" | "docx" | "txt", base64 }) -> { text, pages }
     pdf: the text of each page, pages apart by a blank line; pages: the number of pages
     docx: the text of each paragraph, paragraphs apart by a blank line; pages: null (a Word file keeps no pages)
     txt: the text as UTF-8; pages: null
   OCR is off, as in the seed's call (connectors/file-reading/address/lib/index.ts, its OCR constant): a PDF whose pages
   hold no text (a scan) answers needs-ocr, and no file goes to an outside OCR.
   A refusal throws ConnectorError "invalid" with `reason`, one of the seed's codes: "bad-request" (not the contract's
   shape), "unsupported" (another type), "empty" (no bytes), "too-big" (over MAX_BYTES), "too-long" (over
   the time or memory of one read, worker.ts), "unreadable" (the bytes are not
   a file of that type, or a locked PDF), "needs-ocr" (a scan). Its message is in words and names no file and no text. */

import { Worker } from "node:worker_threads";
import { ConnectorError } from "../../../server/connectors/errors.ts";

/** The largest file read: 10 MB (a resume or a brief is far smaller). */
export const MAX_BYTES = 10 * 1024 * 1024;
/** What one read may use: far more than a resume needs. */
const MEMORY_MB = 512;
const TIME_MS = 20_000;
export const OCR = "off";
export const TYPES = Object.freeze(["pdf", "docx", "txt"]);

export const REASONS = Object.freeze({
  "bad-request": "the file does not have the shape { name, type, base64 }",
  unsupported: "only PDF, Word (.docx) and text files are read",
  empty: "the file is empty",
  "too-big": `the file is over ${MAX_BYTES / 1024 / 1024} MB`,
  "too-long": "the file takes too much time or memory to read",
  unreadable: "the file could not be read as the type it says it is",
  "needs-ocr": "the file holds pictures of pages and no text: reading it needs OCR, which is off"
});

function refuse(reason: keyof typeof REASONS) {
  return Object.assign(new ConnectorError("invalid", REASONS[reason]), { reason });
}

/** Reads the file in a thread of its own (worker.ts), stopped past MEMORY_MB or TIME_MS: such a file is "too-long". */
function readApart(type: "pdf" | "docx", bytes: Buffer): Promise<{ text: string; pages: number | null }> {
  return new Promise((done, fail) => {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), {
      workerData: { type, bytes: new Uint8Array(bytes) },
      resourceLimits: { maxOldGenerationSizeMb: MEMORY_MB }
    });
    const timer = setTimeout(() => end(() => fail(refuse("too-long"))), TIME_MS);
    const end = (answer: () => void) => {
      clearTimeout(timer);
      answer();
      void worker.terminate();
    };
    worker.once("message", (m: { text: string; pages: number | null } | { reason: keyof typeof REASONS }) =>
      end(() => ("reason" in m ? fail(refuse(m.reason)) : done(m)))
    );
    /* out of memory, or a fault of the library outside its own promise */
    worker.once("error", (e: Error & { code?: string }) =>
      end(() => fail(refuse(e.code === "ERR_WORKER_OUT_OF_MEMORY" ? "too-long" : "unreadable")))
    );
    worker.once("exit", () => end(() => fail(refuse("unreadable"))));
  });
}

const readTxt = (bytes: Buffer) => ({ text: bytes.toString("utf8").replace(/^﻿/, ""), pages: null });

/** Whether both libraries load: { state: "connected" } or { state: "failed", reason }. */
async function test() {
  try {
    await import("pdfjs-dist/legacy/build/pdf.mjs");
  } catch {
    return { state: "failed", reason: "the PDF reader did not load: run pnpm install" };
  }
  try {
    await import("mammoth");
  } catch {
    return { state: "failed", reason: "the Word reader did not load: run pnpm install" };
  }
  return { state: "connected" };
}

export default {
  label: "Built-in file reading",
  logo: { box: "0 0 24 24", line: "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6" },
  connect: { test },

  async read(input: { name?: unknown; type?: unknown; base64?: unknown } | null | undefined) {
    const { name, type, base64 } = input ?? {};
    if (typeof name !== "string" || !name || typeof type !== "string" || typeof base64 !== "string")
      throw refuse("bad-request");
    if (!TYPES.includes(type)) throw refuse("unsupported");
    if (!base64) throw refuse("empty");
    if (Math.floor((base64.length * 3) / 4) > MAX_BYTES + 3) throw refuse("too-big");
    const bytes = Buffer.from(base64, "base64");
    if (!bytes.length) throw refuse("empty");
    if (bytes.length > MAX_BYTES) throw refuse("too-big");
    if (type === "pdf" || type === "docx") return readApart(type, bytes);
    return readTxt(bytes);
  }
};
