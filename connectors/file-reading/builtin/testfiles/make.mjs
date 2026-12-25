/* Makes the invented test files of the built-in file reading (connectors/file-reading/builtin/testfiles/):
     invented-resume.pdf    a two-page PDF with text (Helvetica, no picture)
     invented-scanned.pdf   a one-page PDF that holds only a picture: no text to read, so read() answers needs-ocr
     invented-resume.docx   a Word file with two paragraphs
   Their texts are KNOWN below; every name in them is invented (sample/invented-names.json).
   Run: node connectors/file-reading/builtin/testfiles/make.mjs   (writes the three files beside this one) */

import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const HERE = path.dirname(fileURLToPath(import.meta.url));

export const KNOWN = Object.freeze({
  pdfPages: ["Ysolde Vantreck, invented resume", "Data engineer at Brivane Group since 2021"],
  docx: ["Corwin Halbeck, invented resume", "Product designer at Lumenhal SAS"],
});

/** A PDF of the given page contents (each a content stream), with Helvetica and the given extra objects. */
/** @param {string[]} pageStreams @param {{ image?: string | null }} [extra] */
function pdf(pageStreams, { image = null } = {}) {
  /** @type {(string | null)[]} */
  const objs = [];
  const add = (/** @type {string | null} */ body) => { objs.push(body); return objs.length; };
  const catalog = add(null);
  const pagesId = add(null);
  const font = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const img = image ? add(image) : null;
  const kids = [];
  for (const s of pageStreams) {
    const content = add(`<< /Length ${Buffer.byteLength(s, "latin1")} >>\nstream\n${s}\nendstream`);
    const res = img ? `<< /XObject << /Im1 ${img} 0 R >> >>` : `<< /Font << /F1 ${font} 0 R >> >>`;
    kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 595 842] /Resources ${res} /Contents ${content} 0 R >>`));
  }
  objs[catalog - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objs[pagesId - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`;
  let out = "%PDF-1.4\n% invented test file of connectors/file-reading/builtin\n";
  /** @type {number[]} */
  const offsets = [];
  objs.forEach((body, i) => { offsets.push(Buffer.byteLength(out, "latin1")); out += `${i + 1} 0 obj\n${body}\nendobj\n`; });
  const xref = Buffer.byteLength(out, "latin1");
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

const textStream = (/** @type {string} */ line) => `BT /F1 18 Tf 72 760 Td (${line}) Tj ET`;

/** A zip of the given { name: text } entries, the form of a .docx. Stored, not deflated: deflate's bytes differ between zlib
    versions, so a deflated file would match make() on one Node version only. */
/** @param {{ [name: string]: string }} entries @param {boolean} [packed] deflated, for a file made and read in one run */
function zip(entries, packed = false) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const [name, text] of Object.entries(entries)) {
    const raw = Buffer.from(text, "utf8");
    const data = packed ? zlib.deflateRawSync(raw) : raw;
    const method = packed ? 8 : 0;
    const nameBuf = Buffer.from(name, "utf8");
    const crc = zlib.crc32(raw);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(0, 6); head.writeUInt16LE(method, 8);
    head.writeUInt32LE(0, 10); head.writeUInt32LE(crc, 14); head.writeUInt32LE(data.length, 18); head.writeUInt32LE(raw.length, 22);
    head.writeUInt16LE(nameBuf.length, 26); head.writeUInt16LE(0, 28);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(0, 8);
    central.writeUInt16LE(method, 10); central.writeUInt32LE(0, 12); central.writeUInt32LE(crc, 16); central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(raw.length, 24); central.writeUInt16LE(nameBuf.length, 28); central.writeUInt32LE(offset, 42);
    locals.push(head, nameBuf, data);
    centrals.push(central, nameBuf);
    offset += head.length + nameBuf.length + data.length;
  }
  const dir = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  const n = Object.keys(entries).length;
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(n, 8); end.writeUInt16LE(n, 10);
  end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, dir, end]);
}

/** @param {string[]} paragraphs @param {boolean} [packed] */
export function docx(paragraphs, packed = false) {
  const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  return zip({
    "[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
    "_rels/.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    "word/document.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="${W}"><w:body>${paragraphs.map((/** @type {string} */ p) => `<w:p><w:r><w:t>${p}</w:t></w:r></w:p>`).join("")}</w:body></w:document>`,
  }, packed);
}

/** An 8 by 8 grey picture, the only thing on the page of the scanned PDF. */
const PICTURE = `<< /Type /XObject /Subtype /Image /Width 8 /Height 8 /ColorSpace /DeviceGray /BitsPerComponent 8 /Length 64 >>\nstream\n${"\x80".repeat(64)}\nendstream`;

export const FILES = {
  "invented-resume.pdf": () => pdf(KNOWN.pdfPages.map(textStream)),
  "invented-scanned.pdf": () => pdf(["q 400 0 0 560 97 141 cm /Im1 Do Q"], { image: PICTURE }),
  "invented-resume.docx": () => docx(KNOWN.docx),
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const [name, make] of Object.entries(FILES)) writeFileSync(path.join(HERE, name), make());
  console.log(`wrote ${Object.keys(FILES).join(", ")} in ${path.relative(process.cwd(), HERE) || "."}`);
}
