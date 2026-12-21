// Invented files for the need document drives: a text, a PDF, a picture, a recording and a spreadsheet.
// makePdf({ pages, imageBytes, title }) returns the bytes of a PDF whose pages hold plain text (and, with imageBytes, one raw grey picture
// of about that many bytes on its first page); writeAll(folder) writes the five files and returns their paths by name.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const crc32 = buf => {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

const esc = s => String(s).replace(/[\\()]/g, m => "\\" + m);
const LINES = [
  "The firm asks for a contract manager who has defended a claim above one million euro.",
  "A claim needs proof: dates, letters and meeting notes kept in one place.",
  "Clause 14.2 sets the claim period at 28 days after the event.",
  "Each claim goes to the project director first, then to the client.",
  "A claim that is late is lost, so the manager keeps a calendar of every deadline."
];

export function makePdf({ pages = 3, imageBytes = 0, title = "Tender notes" } = {}) {
  const objs = []; // index n holds the body of object n + 1
  const add = body => {
    objs.push(body);
    return objs.length;
  };
  const stream = (dict, data) =>
    Buffer.concat([
      Buffer.from(`<< ${dict} /Length ${data.length} >>\nstream\n`, "latin1"),
      data,
      Buffer.from("\nendstream", "latin1")
    ]);
  const catalog = add(null),
    tree = add(null),
    font = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  let img = 0,
    imgH = 0;
  const W = 1024;
  if (imageBytes > 0) {
    imgH = Math.max(1, Math.ceil(imageBytes / W));
    const data = Buffer.alloc(W * imgH);
    for (let i = 0; i < data.length; i++) data[i] = (((i % W) >> 2) + ((i / W) | 0)) & 255;
    img = add(
      stream(
        `/Type /XObject /Subtype /Image /Width ${W} /Height ${imgH} /ColorSpace /DeviceGray /BitsPerComponent 8`,
        data
      )
    );
  }
  const kids = [];
  for (let p = 1; p <= pages; p++) {
    let c = `BT /F1 20 Tf 72 740 Td (${esc(title + ", page " + p)}) Tj ET\n`;
    LINES.forEach((l, i) => {
      c += `BT /F1 12 Tf 72 ${700 - i * 22} Td (${esc(l)}) Tj ET\n`;
    });
    if (img && p === 1) c += "q 300 0 0 300 72 280 cm /Im1 Do Q\n";
    const content = add(stream("", Buffer.from(c, "latin1")));
    kids.push(
      add(
        `<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${font} 0 R >>${img && p === 1 ? ` /XObject << /Im1 ${img} 0 R >>` : ""} >> /Contents ${content} 0 R >>`
      )
    );
  }
  objs[catalog - 1] = `<< /Type /Catalog /Pages ${tree} 0 R >>`;
  objs[tree - 1] = `<< /Type /Pages /Count ${pages} /Kids [${kids.map(k => k + " 0 R").join(" ")}] >>`;
  const parts = [Buffer.from("%PDF-1.4\n", "latin1")],
    offs = [];
  let pos = parts[0].length;
  objs.forEach((b, i) => {
    offs.push(pos);
    const body = Buffer.isBuffer(b) ? b : Buffer.from(b, "latin1"),
      chunk = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`, "latin1"), body, Buffer.from("\nendobj\n", "latin1")]);
    parts.push(chunk);
    pos += chunk.length;
  });
  let x = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  offs.forEach(o => {
    x += String(o).padStart(10, "0") + " 00000 n \n";
  });
  x += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${pos}\n%%EOF\n`;
  parts.push(Buffer.from(x, "latin1"));
  return Buffer.concat(parts);
}

export function makePng(w = 96, h = 64) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    const o = y * (w * 3 + 1);
    raw[o] = 0;
    for (let x = 0; x < w; x++) {
      raw[o + 1 + x * 3] = ((x * 255) / w) | 0;
      raw[o + 2 + x * 3] = ((y * 255) / h) | 0;
      raw[o + 3 + x * 3] = 150;
    }
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, "latin1"), data]),
      crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

export function makeWav(seconds = 12, rate = 8000) {
  const n = seconds * rate,
    b = Buffer.alloc(44 + n);
  b.write("RIFF", 0, "latin1");
  b.writeUInt32LE(36 + n, 4);
  b.write("WAVEfmt ", 8, "latin1");
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate, 28);
  b.writeUInt16LE(1, 32);
  b.writeUInt16LE(8, 34);
  b.write("data", 36, "latin1");
  b.writeUInt32LE(n, 40);
  for (let i = 0; i < n; i++) b[44 + i] = 128 + Math.round(20 * Math.sin((2 * Math.PI * 330 * i) / rate));
  return b;
}

export function makeXlsx() {
  const files = {
    "[Content_Types].xml":
      '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    "_rels/.rels":
      '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    "xl/workbook.xml":
      '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Grid" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels":
      '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/worksheets/sheet1.xml":
      '<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Level</t></is></c><c r="B1" t="inlineStr"><is><t>Day rate</t></is></c></row><row r="2"><c r="A2"><v>1</v></c><c r="B2"><v>450</v></c></row><row r="3"><c r="A3"><v>2</v></c><c r="B3"><v>520</v></c></row></sheetData></worksheet>'
  };
  const local = [],
    central = [];
  let off = 0;
  for (const [name, text] of Object.entries(files)) {
    const nm = Buffer.from(name, "utf8"),
      data = Buffer.from(text, "utf8"),
      crc = crc32(data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(data.length, 18);
    lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(nm.length, 26);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(data.length, 20);
    ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(nm.length, 28);
    ch.writeUInt32LE(off, 42);
    local.push(lh, nm, data);
    central.push(ch, nm);
    off += 30 + nm.length + data.length;
  }
  const cd = Buffer.concat(central),
    end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(off, 16);
  return Buffer.concat([...local, cd, end]);
}

export const BRIEF_TEXT =
  "Brief from the firm\n\nThe firm needs a contract manager who has defended a claim above one million euro.\nThe person runs the contracts of two work packages and coaches two junior engineers.\nStart in January, four days a week on site.\n";

export function writeAll(folder) {
  fs.mkdirSync(folder, { recursive: true });
  const out = {},
    put = (name, data) => {
      const f = path.join(folder, name);
      fs.writeFileSync(f, data);
      out[name] = f;
    };
  put("client-brief.txt", BRIEF_TEXT);
  put("tender-notes.pdf", makePdf({ pages: 3, title: "Tender notes" }));
  put("site-photo.png", makePng());
  put("call-recording.wav", makeWav());
  put("salary-grid.xlsx", makeXlsx());
  return out;
}
