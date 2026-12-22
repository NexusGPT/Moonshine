/* Loads the people's CV and competence files into the app: each file is matched to ONE person of the CRM copy FROM ITS TEXT and
   kept through savePersonFile (server/app/files/person-files.mjs), so every check of that function holds here.

     DATABASE_URL=<postgres address> node scripts/load-person-files.mjs <folder> [--dry] [--unmatched <file>] [--limit-mb <n>] [--only <file>]

   It walks <folder> and its sub-folders (a name starting "." and a "__MACOSX" folder are a zip's leftovers: not read, not counted; a link is
   not followed). For each file, in this order:
     its type by its ending (pdf, docx, doc, pptx; else `skipped.type`); its size (over 15 MB: `skipped.too-big`);
     its text (readText below; none: `unmatched.no-text`); its person (matchText of person-files.mjs: `matched.email`, `matched.linkedin` or
     `matched.name`; else `unmatched.no-person` or `unmatched.several`); --only: a person not in the list is `skipped.only`;
     its bytes (not of their type: `skipped.type`); then kept: `stored` (and its bytes added to `bytes.stored`), or `already` when the same
     file (same sha256) was kept before.
   --dry: every check, the person's one included, and no write; `stored` and `bytes.stored` then count what a real run would store.
   --unmatched <file>: one line per unmatched file, "<no-text|no-person|several><TAB><path in the folder>" (written even when empty).
   --limit-mb <n>: no file is stored once the bytes stored by this run reach n MB; the run then stops (`stopped.limit=1`).
   --only <file>: one person key ("candidate:<n>" or "resource:<n>") a line; only files matched to those people are stored.
   The text reader (readText) uses what the repository ships: pdfjs-dist for a PDF, node's zlib for word/document.xml
   (docx) or ppt/slides/slide*.xml (pptx) with the tags stripped; an old .doc by the system's textutil (no shell) where the machine has it.
   It reads PDF_PAGES pages at most.
   What it prints: counts only (one line), never a person's name, an address, a file name, a path or bytes. Exit 0 when it ran, 1 when the
   database failed, 2 on a wrong command line. */

import fs from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import zlib from "node:zlib";
import { pathToFileURL } from "node:url";
/** @import { Queryable, Rows } from "../server/app/db/database.mjs" */
import pg from "pg";
import {
  savePersonFile,
  matchIndex,
  matchText,
  typeOfName,
  hasSignature,
  MAX_BYTES,
  PDF_PAGES
} from "../server/app/files/person-files.mjs";
import { ensureState } from "../server/app/crm-copy/schema.mjs";

const LOG = "[load-person-files]";
const USAGE = `${LOG} usage: node scripts/load-person-files.mjs <folder> [--dry] [--unmatched <file>] [--limit-mb <n>] [--only <file>]`;
/** Files read at the same time (each read may start a system tool). */
const WORKERS = 4;
const TOOL_MS = 30000;
const PERSON = /^(candidate|resource):[0-9]{1,18}$/;

/** @typedef {{ [counter: string]: number }} Counts */
/**
 * The counts of a run, in the order they are printed.
 * @returns {Counts}
 */
const emptyCounts = () => ({
  files: 0,
  matched: 0,
  "matched.email": 0,
  "matched.linkedin": 0,
  "matched.name": 0,
  stored: 0,
  already: 0,
  "bytes.stored": 0,
  "unmatched.no-text": 0,
  "unmatched.no-person": 0,
  "unmatched.several": 0,
  "skipped.type": 0,
  "skipped.too-big": 0,
  "skipped.only": 0,
  "stopped.limit": 0
});
/** The one line printed: counts only. */
/** @param {Counts} counts */
export const countsLine = (counts, /** @type {boolean} */ dry) =>
  `${LOG}${dry ? " dry=1" : ""} ${Object.entries(counts)
    .map(([k, v]) => `${k}=${v}`)
    .join(" ")}`;

/**
 * @param {string} cmd
 * @param {string[]} args
 * @returns {Promise<string | null>}
 */
const run = (cmd, args) =>
  new Promise(resolve => {
    execFile(cmd, args, { timeout: TOOL_MS, maxBuffer: 64 * 1024 * 1024, encoding: "utf8" }, (err, stdout) =>
      resolve(err ? null : stdout)
    );
  });
/** @type {{ [name: string]: string }} */
const ENTITY = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
/** The text of an Office XML part: a paragraph, a line break or a tab as a new line or a space; every other tag removed; entities decoded. */
export const xmlText = (/** @type {string | null | undefined} */ xml) =>
  String(xml ?? "")
    .replace(/<\/(?:w|a):p>|<(?:w|a):br\b[^>]*>/g, "\n")
    .replace(/<w:tab\b[^>]*>/g, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&(#x[0-9a-fA-F]{1,6}|#[0-9]{1,7}|amp|lt|gt|quot|apos);/g, (m, e) =>
      e[0] === "#"
        ? String.fromCodePoint(e[1] === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10))
        : ENTITY[e]
    );

/** The largest part read out of an Office file. */
const PART_BYTES = 64 * 1024 * 1024;
/** The parts of a zip whose names pass `want`, in the zip's order: [name, Buffer]. Stored and deflated parts only. */
/**
 * @param {Buffer} buf
 * @param {(name: string) => boolean} want
 * @returns {[string, Buffer][]}
 */
export function zipParts(buf, want) {
  let end = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--)
    if (buf.readUInt32LE(i) === 0x06054b50) {
      end = i;
      break;
    }
  if (end < 0) return [];
  /** @type {[string, Buffer][]} */
  const out = [];
  const count = buf.readUInt16LE(end + 10);
  for (let n = 0, at = buf.readUInt32LE(end + 16); n < count && buf.readUInt32LE(at) === 0x02014b50; n++) {
    const method = buf.readUInt16LE(at + 10),
      size = buf.readUInt32LE(at + 20),
      nameLen = buf.readUInt16LE(at + 28);
    const local = buf.readUInt32LE(at + 42),
      name = buf.toString("utf8", at + 46, at + 46 + nameLen);
    at += 46 + nameLen + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
    if (!want(name) || buf.readUInt32LE(local) !== 0x04034b50) continue;
    const from = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28),
      raw = buf.subarray(from, from + size);
    if (method === 0) out.push([name, raw]);
    else if (method === 8) out.push([name, zlib.inflateRawSync(raw, { maxOutputLength: PART_BYTES })]);
  }
  return out;
}
const slideNo = (/** @type {[string, Buffer]} */ [name]) => Number(/slide(\d+)\.xml$/.exec(name)?.[1] ?? 0);

/** The text of the first PDF_PAGES pages of a PDF, by pdfjs-dist (a dependency of package.json). */
async function pdfText(/** @type {Buffer} */ bytes) {
  const { getDocument, VerbosityLevel } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  /* a variable, not a literal: the package's types do not list isEvalSupported, which its code reads */
  const options = {
    data: new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.length),
    isEvalSupported: false,
    disableFontFace: true,
    useSystemFonts: false,
    useWorkerFetch: false,
    stopAtErrors: false,
    verbosity: VerbosityLevel.ERRORS
  };
  const task = getDocument(options);
  try {
    const doc = await task.promise;
    /** @type {string[]} */
    const texts = [];
    for (let n = 1; n <= Math.min(doc.numPages, PDF_PAGES); n++) {
      const page = await doc.getPage(n);
      texts.push(
        (await page.getTextContent()).items
          .map(i => ("str" in i ? i.str : "") + ("hasEOL" in i && i.hasEOL ? "\n" : ""))
          .join("")
      );
      page.cleanup();
    }
    return texts.join("\n");
  } finally {
    await task.destroy().catch(() => {});
  }
}

/** The text of a file, or null when it cannot be read: PDF by pdfjs-dist, docx and pptx by node's zlib (the XML parts with the
    tags stripped), an old .doc by the system's textutil where the machine has it (else null). */
/**
 * @param {string} file
 * @param {string} type
 * @returns {Promise<string | null>}
 */
export async function readText(file, type) {
  try {
    if (type === "pdf") return await pdfText(await fs.readFile(file));
    if (type === "docx")
      return (
        zipParts(await fs.readFile(file), n => n === "word/document.xml")
          .map(([, x]) => xmlText(x.toString("utf8")))
          .join("\n") || null
      );
    if (type === "pptx")
      return (
        zipParts(await fs.readFile(file), n => /^ppt\/slides\/slide\d+\.xml$/.test(n))
          .sort((a, b) => slideNo(a) - slideNo(b))
          .map(([, x]) => xmlText(x.toString("utf8")))
          .join("\n") || null
      );
    if (type === "doc") return await run("textutil", ["-convert", "txt", "-stdout", file]);
  } catch {
    return null;
  }
  return null;
}

/** Every file under `folder`, as paths relative to it, in a stable order. */
/**
 * @param {string} folder
 * @param {string} rel
 * @returns {Promise<string[]>}
 */
async function walk(folder, rel = "") {
  /** @type {string[]} */
  const out = [];
  const entries = (await fs.readdir(path.join(folder, rel), { withFileTypes: true })).sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0
  );
  for (const e of entries) {
    if (e.name.startsWith(".") || e.name === "__MACOSX") continue;
    const p = rel ? path.join(rel, e.name) : e.name;
    if (e.isDirectory()) out.push(...(await walk(folder, p)));
    else if (e.isFile()) out.push(p);
  }
  return out;
}

/**
 * Runs the loading over `folder`; `db` answers query(text, params) -> { rows }; `textOf(fullPath, type)` gives a file's text or null.
 * `limitBytes`: stop once this run stored that many bytes; `only`: a Set of person keys. Returns { counts, unmatched: [[reason, relPath], ...] }.
 * The people's names and addresses are read once and stay in memory.
 * @param {{ db: Queryable, folder: string, dry?: boolean, textOf?: (file: string, type: string) => Promise<string | null>, limitBytes?: number | null, only?: Set<string> | null, workers?: number }} run
 */
export async function loadPersonFiles({
  db,
  folder,
  dry = false,
  textOf = readText,
  limitBytes = null,
  only = null,
  workers = WORKERS
}) {
  const counts = emptyCounts();
  /** @type {[string, string][]} */
  const unmatched = [];
  if (!dry) await ensureState(db);
  /** @type {Rows<{ id: string, firstName?: unknown, first_name?: unknown, lastName?: unknown, last_name?: unknown, emails?: unknown, linkedinUrl?: unknown, linkedin_url?: unknown }>} */
  const { rows: people } = await db.query(
    "select id, first_name, last_name, emails, linkedin_url from crm_person where removed_at is null"
  );
  const index = matchIndex(
    people.map(p => ({
      id: p.id,
      firstName: p.firstName ?? p.first_name,
      lastName: p.lastName ?? p.last_name,
      emails: p.emails,
      linkedinUrl: p.linkedinUrl ?? p.linkedin_url
    }))
  );
  const files = await walk(folder);
  let next = 0,
    stop = false;
  const one = async (/** @type {string} */ rel) => {
    const full = path.join(folder, rel),
      name = path.basename(rel),
      type = typeOfName(name);
    if (!type) {
      counts["skipped.type"]++;
      return;
    }
    const stat = await fs.stat(full);
    if (stat.size > MAX_BYTES) {
      counts["skipped.too-big"]++;
      return;
    }
    /** @type {string | null} */
    let text = null;
    try {
      text = await textOf(full, type);
    } catch {
      text = null;
    }
    const m = matchText(text, index);
    if (m.reason) {
      counts[`unmatched.${m.reason}`]++;
      unmatched.push([m.reason, rel]);
      return;
    }
    counts.matched++;
    counts[`matched.${m.by}`]++;
    if (only && !only.has(m.person)) {
      counts["skipped.only"]++;
      return;
    }
    const bytes = await fs.readFile(full);
    if (!hasSignature(type, bytes)) {
      counts.matched--;
      counts[`matched.${m.by}`]--;
      counts["skipped.type"]++;
      return;
    }
    if (stop) {
      counts["stopped.limit"] = 1;
      return;
    }
    const r = await savePersonFile(
      db,
      { person: m.person, name, bytes, at: stat.mtime.toISOString().slice(0, 10) },
      { dry }
    );
    if (!r.ok) {
      counts.matched--;
      counts[`matched.${m.by}`]--;
      if (r.reason === "no-person") {
        counts["unmatched.no-person"]++;
        unmatched.push(["no-person", rel]);
      } else counts["skipped.type"]++;
      return;
    }
    if (r.already) {
      counts.already++;
      return;
    }
    counts.stored++;
    counts["bytes.stored"] += bytes.length;
    if (limitBytes !== null && counts["bytes.stored"] >= limitBytes) {
      stop = true;
      counts["stopped.limit"] = 1;
    }
  };
  const worker = async () => {
    while (!stop && next < files.length) {
      const rel = files[next++];
      counts.files++;
      await one(rel);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, workers) }, worker));
  unmatched.sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
  return { counts, unmatched };
}

/** A database object over one pg pool: the same query(text, params) -> { rows } as the app's, and no statement log line. */
function poolDb(/** @type {string} */ connectionString) {
  const pool = new pg.Pool({ connectionString, max: WORKERS + 1, application_name: "load-person-files" });
  return {
    query: async (/** @type {string} */ text, /** @type {unknown[]} */ params = []) => {
      const { rows, rowCount } = await pool.query(text, params);
      return { rows, rowCount: rowCount ?? 0 };
    },
    close: () => pool.end()
  };
}

/** { folder, dry, unmatchedFile, limitMb, onlyFile } of the command line, or null when it is wrong. */
function argsOf(/** @type {string[]} */ argv) {
  /** @type {string[]} */
  const rest = [];
  /** @type {{ dry: boolean, unmatchedFile: string | null, limitMb: number | null, onlyFile: string | null }} */
  const a = { dry: false, unmatchedFile: null, limitMb: null, onlyFile: null };
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i];
    if (v === "--dry") a.dry = true;
    else if (v === "--unmatched" || v === "--only" || v === "--limit-mb") {
      const val = argv[++i];
      if (val === undefined || val.startsWith("--")) return null;
      if (v === "--unmatched") {
        if (a.unmatchedFile !== null) return null;
        a.unmatchedFile = val;
      } else if (v === "--only") {
        if (a.onlyFile !== null) return null;
        a.onlyFile = val;
      } else {
        const n = Number(val);
        if (a.limitMb !== null || !/^[0-9]+(\.[0-9]+)?$/.test(val) || !(n > 0)) return null;
        a.limitMb = n;
      }
    } else if (v.startsWith("--")) return null;
    else rest.push(v);
  }
  return rest.length === 1 ? { folder: rest[0], ...a } : null;
}

async function main(/** @type {string[]} */ argv) {
  const a = argsOf(argv);
  if (!a) {
    console.error(USAGE);
    return 2;
  }
  if (!process.env.DATABASE_URL) {
    console.error(`${LOG} DATABASE_URL is not set`);
    return 2;
  }
  try {
    if (!(await fs.stat(a.folder)).isDirectory()) throw new Error("not a folder");
  } catch {
    console.error(`${LOG} the folder cannot be read`);
    return 2;
  }
  /** @type {Set<string> | null} */
  let only = null;
  if (a.onlyFile !== null) {
    let lines;
    try {
      lines = (await fs.readFile(a.onlyFile, "utf8"))
        .split(/\r?\n/)
        .map(l => l.trim())
        .filter(Boolean);
    } catch {
      console.error(`${LOG} the --only file cannot be read`);
      return 2;
    }
    const bad = lines.filter(l => !PERSON.test(l)).length;
    if (bad) {
      console.error(`${LOG} the --only file has ${bad} line(s) that are not candidate:<n> or resource:<n>`);
      return 2;
    }
    only = new Set(lines);
  }
  const db = poolDb(process.env.DATABASE_URL);
  try {
    const { counts, unmatched } = await loadPersonFiles({
      db,
      folder: a.folder,
      dry: a.dry,
      only,
      limitBytes: a.limitMb === null ? null : Math.round(a.limitMb * 1024 * 1024)
    });
    if (a.unmatchedFile)
      await fs.writeFile(a.unmatchedFile, unmatched.map(([why, rel]) => `${why}\t${rel}\n`).join(""), "utf8");
    console.log(countsLine(counts, a.dry));
    return 0;
  } catch (e) {
    const code = typeof e === "object" && e !== null && "code" in e ? e.code : undefined;
    console.error(
      `${LOG} failed code=${/^[0-9A-Z]{5}$/.test(String(code)) ? code : "error"}`
    ); /* the code only: a message can carry a value */
    return 1;
  } finally {
    await db.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exitCode = await main(process.argv.slice(2));
