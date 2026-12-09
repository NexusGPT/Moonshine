// node journeys/v3/drive-file-viewer.mjs   The file viewer (need-doc.js, O01NEEDDOC.openFiles) shows a PowerPoint as its slides and a Word file as its pages,
// The way a file reaches the viewer is the person's Files block
// (screen-person.js, real mode), as in drive-person-copy.mjs: the routes of the copy (person, files, file, cv, photo) are answered inside the page
// from the invented files of journeys/v3/fixtures/viewer/ (no real file, no real person). Every address carries nopdl=1.
// APP_BASE: the real-mode front (e.g. http://localhost:5264/app/ui/index.html). SHOTS=<folder>: the pictures. RUNS=<n>: the speed runs (3).
// One line per step: OK or BAD; exit 1 on any BAD or page error.
import "./lib/env.mjs";
import path from "node:path";
import fs from "node:fs";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { fakePerson, tinyPdf } from "./drive-person-copy.mjs";
const here = path.dirname(fileURLToPath(import.meta.url)), FX = path.join(here, "fixtures/viewer");
const BASE = (v => /^https?:\/\/[^/]+\/?$/.test(v) ? v.replace(/\/?$/, "/app/ui/index.html") : v)(process.env.APP_BASE || "http://localhost:5264/app/ui/index.html");
const SH = process.env.SHOTS || "", RUNS = +process.env.RUNS || 3;
const pw = await import("playwright"); const { chromium } = pw.default || pw;
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, 420000);
/* the invented files of one invented person: every kind the viewer must handle */
const fx = n => fs.readFileSync(path.join(FX, n));
const FILES = [
  { id: "a1a1b2b2c3c3d4d4", name: "deck12.pptx", type: "pptx", body: fx("deck12.pptx") },
  { id: "b1b1c2c2d3d3e4e4", name: "cv.pptx", type: "pptx", body: fx("cv.pptx") },
  { id: "c1c1d2d2e3e3f4f4", name: "shapes.pptx", type: "pptx", body: fx("shapes.pptx") },
  { id: "d1d1e2e2f3f3a4a4", name: "master.pptx", type: "pptx", body: fx("master.pptx") },
  { id: "e1e1f2f2a3a3b4b4", name: "broken.pptx", type: "pptx", body: fx("broken.pptx") },
  { id: "f1f1a2a2b3b3c4c4", name: "legacy.ppt", type: "ppt", body: fx("legacy.ppt") },
  { id: "a9a9b8b8c7c7d6d6", name: "cv.pdf", type: "pdf", body: tinyPdf() },
  { id: "b9b9c8c8d7d7e6e6", name: "cv.docx", type: "docx", body: fx("cv.docx") },
  { id: "c9c9d8d8e7e7f6f6", name: "legacy.doc", type: "doc", body: fx("legacy.doc") },
].map(f => ({ ...f, label: "CV", size: f.body.length, at: "2026-11-03" }));
/* viewer-safe: invented ATTACK files, built here from the invented fixtures (a .docx and a .pptx are zip files). Every outside host ends in .invalid;
   the steps below show that nothing is asked of them, that nothing of a file runs, that no style of a file reaches the app, and that a file over 8,000,000 bytes is drawn only on a click. */
const zipRead = buf => { const m = new Map(); let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--; if (e < 0) throw new Error("no zip end");
  let p = buf.readUInt32LE(e + 16); const cnt = buf.readUInt16LE(e + 10);
  for (let i = 0; i < cnt; i++) { const meth = buf.readUInt16LE(p + 10), cs = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), lo = buf.readUInt32LE(p + 42), name = buf.toString("utf8", p + 46, p + 46 + nl);
    const d0 = lo + 30 + buf.readUInt16LE(lo + 26) + buf.readUInt16LE(lo + 28), raw = buf.subarray(d0, d0 + cs); m.set(name, meth === 8 ? zlib.inflateRawSync(raw) : Buffer.from(raw)); p += 46 + nl + xl + cl; }
  return m; };
const zipWrite = m => { const loc = [], cen = []; let off = 0;
  for (const [name, data] of m) { const nb = Buffer.from(name, "utf8"), z = zlib.deflateRawSync(data), crc = zlib.crc32(data) >>> 0;
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0, 6); h.writeUInt16LE(8, 8); h.writeUInt32LE(0, 10); h.writeUInt32LE(crc, 14); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(nb.length, 26); h.writeUInt16LE(0, 28);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0, 8); c.writeUInt16LE(8, 10); c.writeUInt32LE(0, 12); c.writeUInt32LE(crc, 16); c.writeUInt32LE(z.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(nb.length, 28); c.writeUInt32LE(off, 42);
    loc.push(h, nb, z); cen.push(c, nb); off += 30 + nb.length + z.length; }
  const cb = Buffer.concat(cen), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(m.size, 8); end.writeUInt16LE(m.size, 10); end.writeUInt32LE(cb.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...loc, cb, end]); };
const edit = (src, edits, extra) => { const m = zipRead(fx(src)); for (const [k, fn] of Object.entries(edits)) { const a = m.get(k).toString("utf8"), b = fn(a); if (a === b) throw new Error("attack edit did nothing in " + src + " " + k); m.set(k, Buffer.from(b, "utf8")); } for (const [k, v] of Object.entries(extra || {})) m.set(k, v); return zipWrite(m); };
const rep = (x, a, b) => { if (!x.includes(a)) throw new Error("attack edit: not found " + a.slice(0, 40)); return x.replace(a, b); };
const REL = (id, type, target) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}" TargetMode="External"/>`;
const EVIL_TXT = '&lt;script&gt;window.__pwn_s=1&lt;/script&gt;&lt;img src=x onerror="window.__pwn_i=1"&gt;EVILTEXT';
const APPRULE = "body,.o01pn-main,.o01fl-ov,.ned-vh{color:rgb(1,2,3)!important;background-color:rgb(4,5,6)!important}"; /* a rule of the file that would restyle the app */
const evilDocx = () => edit("cv.docx", {
  "word/document.xml": x => { x = rep(x, "<w:t>Invented Works Lead</w:t>", "<w:t>" + EVIL_TXT + "</w:t>");
    x = rep(x, "<w:t>Invent City, Inventland. An invented summary of an invented person.</w:t></w:r>", '<w:t>Invent City, Inventland.</w:t></w:r><w:hyperlink r:id="rIdJs"><w:r><w:t>JSLINK</w:t></w:r></w:hyperlink> <w:hyperlink r:id="rIdHttp"><w:r><w:t>OUTLINK</w:t></w:r></w:hyperlink>'
      + '<w:r><w:rPr><w:rStyle w:val="Evil"/></w:rPr><w:t>STYLEINJ</w:t></w:r><w:r><w:rPr><w:rStyle w:val="EvilPage"/></w:rPr><w:t>PAGEINJ</w:t></w:r>');
    const i = x.indexOf("<w:drawing>"), j = x.indexOf("</w:drawing>") + 12, d = x.slice(i, j); return x.slice(0, j) + rep(d, 'r:embed="rId9"', 'r:embed="rIdExt"') + rep(d, 'r:embed="rId9"', 'r:link="rIdExt2"') + x.slice(j); },
  "word/_rels/document.xml.rels": x => rep(x, "</Relationships>", REL("rIdJs", "hyperlink", "javascript:window.__pwn_j=1") + REL("rIdHttp", "hyperlink", "http://outside-link.invalid/x") + REL("rIdExt", "image", "http://outside-img.invalid/d.png") + REL("rIdExt2", "image", "http://outside-img2.invalid/e.png") + "</Relationships>"),
  "word/styles.xml": x => rep(x, "</w:styles>", '<w:style w:type="character" w:styleId="Evil"><w:name w:val="Evil"/><w:rPr><w:color w:val="00FF00;background-image:url(http://outside-css5.invalid/j.png)"/></w:rPr></w:style>'
    + '<w:style w:type="character" w:styleId="EvilPage"><w:name w:val="EvilPage"/><w:rPr><w:color w:val="000000;}' + APPRULE + '.z{color:#000"/></w:rPr></w:style></w:styles>') });
const evilPptx = () => edit("cv.pptx", {
  "ppt/slides/slide1.xml": x => { x = rep(x, "<a:t>Invented Works Lead</a:t>", "<a:t>" + EVIL_TXT + "</a:t>");
    x = rep(x, '<a:rPr sz="1600" b="1"/><a:t>Contact</a:t>', '<a:rPr sz="1600" b="1"><a:latin typeface="Arial;background-image:url(http://outside-css.invalid/f.png)"/><a:hlinkClick r:id="rIdJs"/></a:rPr><a:t>JSLINK</a:t>');
    x = rep(x, "<a:t>Experience</a:t>", '<a:t>Experience</a:t></a:r><a:r><a:rPr sz="1400"><a:hlinkClick r:id="rIdHttp"/></a:rPr><a:t>OUTLINK</a:t>');
    const pic = (id, rel, how, xo) => `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="ExtPic${id}"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip ${how}="${rel}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${xo}" y="100000"/><a:ext cx="900000" cy="900000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
    return rep(x, "</p:spTree>", pic(90, "rIdExt", "r:link", 100000) + pic(91, "rIdExt2", "r:embed", 1100000) + "</p:spTree>"); },
  "ppt/slides/_rels/slide1.xml.rels": x => rep(x, "</Relationships>", REL("rIdJs", "hyperlink", "javascript:window.__pwn_j=1") + REL("rIdHttp", "hyperlink", "http://outside-link.invalid/x") + REL("rIdExt", "image", "http://outside-img.invalid/p.png") + REL("rIdExt2", "image", "//outside-img2.invalid/q.png") + "</Relationships>") });
/* a file over 8,000,000 bytes: the invented file plus 8.4 MB of invented bytes (a fixed sequence, so it does not shrink in the zip) */
const filler = () => { const b = Buffer.alloc(8400000); let s = 7; for (let i = 0; i < b.length; i++) { s = (Math.imul(s, 1103515245) + 12345) >>> 0; b[i] = s >>> 24; } return b; };
const bigOf = (src, media) => { const m = zipRead(fx(src)); m.set(media, filler()); return zipWrite(m); };
/* fix-batch S2: every way a style can name an outside address: a CSS escape of the word url (u\72l( and \75rl(), an image-set string (also
   -webkit-), an @import (plain, with a string, and escaped), in a style of the file and in a style value; evil3.docx is the reviewer's file (merge-next3/_review-next4b) */
const ESC1 = "u\\72l(http://outside-esc.invalid/a.png)", ESC2 = "\\75rl(http://outside-esc2.invalid/c.png)", ISET = "image-set(&quot;http://outside-iset.invalid/b.png&quot; 1x)", WISET = "-webkit-image-set(&quot;http://outside-iset2.invalid/g.png&quot; 1x)";
const evil4Docx = () => edit("cv.docx", {
  "word/styles.xml": x => rep(x, "</w:styles>", '<w:style w:type="character" w:styleId="Esc"><w:name w:val="Esc"/><w:rPr><w:color w:val="00FF00;background-image:' + ESC1 + '"/></w:rPr></w:style>'
    + '<w:style w:type="character" w:styleId="Esc2"><w:name w:val="Esc2"/><w:rPr><w:color w:val="00FF00;background-image:' + ESC2 + '"/></w:rPr></w:style>'
    + '<w:style w:type="character" w:styleId="Iset"><w:name w:val="Iset"/><w:rPr><w:color w:val="0000FF;background-image:' + ISET + ';border-image:' + WISET + '"/></w:rPr></w:style>'
    + '<w:style w:type="character" w:styleId="Imp"><w:name w:val="Imp"/><w:rPr><w:color w:val="FF0000}@import &quot;http://outside-imp.invalid/i.css&quot;;@import url(http://outside-imp2.invalid/j.css);@\\69mport &quot;http://outside-imp3.invalid/k.css&quot;;x{color:red"/></w:rPr></w:style></w:styles>'),
  "word/document.xml": x => rep(x, "<w:t>Invent City, Inventland. An invented summary of an invented person.</w:t></w:r>",
    '<w:t>Invent City, Inventland.</w:t></w:r><w:r><w:rPr><w:rStyle w:val="Esc"/></w:rPr><w:t>ESCINJ</w:t></w:r><w:r><w:rPr><w:rStyle w:val="Esc2"/></w:rPr><w:t>ESC2INJ</w:t></w:r><w:r><w:rPr><w:rStyle w:val="Iset"/></w:rPr><w:t>ISETINJ</w:t></w:r><w:r><w:rPr><w:rStyle w:val="Imp"/></w:rPr><w:t>IMPINJ</w:t></w:r>'
    + '<w:r><w:rPr><w:rFonts w:ascii="x;background-image:' + ESC2 + '" w:hAnsi="x;background-image:' + ESC2 + '"/></w:rPr><w:t>FONTESC</w:t></w:r><w:r><w:rPr><w:rFonts w:ascii="x;background-image:' + ISET + '" w:hAnsi="x;background-image:' + ISET + '"/></w:rPr><w:t>FONTISET</w:t></w:r>') });
const EVIL3 = "runs/night/lanes/v3/merge-next3/_review-next4b/files/evil3.docx";
const ATTACK = [
  { id: "d5d5e6e6f7f7a8a8", name: "evil3.docx", type: "docx", body: fs.readFileSync(EVIL3) },
  { id: "e5e5f6f6a7a7b8b8", name: "evil4.docx", type: "docx", body: evil4Docx() },
  { id: "e7e7f8f8a9a9b0b0", name: "evil.docx", type: "docx", body: evilDocx() },
  { id: "f7f7a8a8b9b9c0c0", name: "evil.pptx", type: "pptx", body: evilPptx() },
  { id: "a6a6b7b7c8c8d9d9", name: "big.docx", type: "docx", body: bigOf("cv.docx", "word/media/invented-big.bin") },
  { id: "b6b6c7c7d8d8e9e9", name: "big.pptx", type: "pptx", body: bigOf("cv.pptx", "ppt/media/invented-big.bin") },
  { id: "c6c6d7d7e8e8f9f9", name: "plain.docx", type: "docx", body: fx("cv.docx") },
].map(f => ({ ...f, label: "CV", size: f.body.length, at: "2026-11-03" }));
const F = Object.fromEntries([...FILES, ...ATTACK].map(f => [f.name, f]));
const LINE = { ppt: "This older PowerPoint form cannot be shown here. Download it to read it.", doc: "This older Word form cannot be shown here. Download it to read it.", broken: "This PowerPoint could not be shown here. Download it to read it." };
let bad = 0, n = 0; const errs = [];
const say = (ok, l, x) => { n++; if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + String(n).padStart(2) + " " + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 400))); };
const b = await chromium.launch({ headless: true });
async function page(w, h, files = FILES) {
  const pg = await b.newPage({ viewport: { width: w, height: h }, acceptDownloads: true }); pg.setDefaultTimeout(8000);
  const origin = new URL(BASE).origin; pg.__out = []; pg.__vendor = []; pg.__reqs = []; pg.__404 = []; pg.__popups = 0; pg.on("popup", () => pg.__popups++);
  pg.on("pageerror", e => errs.push(w + " PAGEERROR " + String(e).slice(0, 200)));
  pg.on("console", m => { if (m.type() === "error" && !/status of 40[49]/.test(m.text())) errs.push(w + " " + m.text().slice(0, 200)); });
  /* V5: every request that leaves the page's own origin is kept (and stopped) */
  pg.on("request", r => { const u = r.url(); pg.__reqs.push(u); /* viewer-safe: EVERY request of the page, in order */ if (!/^(data|blob):/.test(u) && !u.startsWith(origin)) pg.__out.push(u); if (/\/_vendor\/(pptx-renderer|docx-preview)\//.test(u)) pg.__vendor.push(u.replace(origin, "")); });
  pg.on("response", r => { if (r.status() === 404) pg.__404.push(r.url()); });
  await pg.route(u => !u.href.startsWith(origin), r => r.abort());
  await pg.route(/\/api\/app\/v3\/copy\/person\/files\?/, r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ files: files.map(({ body, ...f }) => f) }) }));
  await pg.route(/\/api\/app\/v3\/copy\/person\/file\?/, r => { const f = files.find(x => x.id === new URL(r.request().url()).searchParams.get("id")); if (!f) return r.fulfill({ status: 404, contentType: "application/json", body: "{}" });
    r.fulfill({ status: 200, headers: { "content-type": f.type === "pdf" ? "application/pdf" : "application/octet-stream", "content-disposition": `inline; filename="${f.name}"` }, body: f.body }); });
  await pg.route(/\/api\/app\/v3\/copy\/person\/cv\?/, r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ records: [] }) }));
  await pg.route(/\/api\/app\/v3\/copy\/person\/photo\?/, r => r.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: { code: "not-found" } }) }));
  await pg.route(/\/api\/app\/v3\/copy\/person\?/, r => { const id = new URL(r.request().url()).searchParams.get("id"), a = fakePerson(id, true, false); if (a.person) a.person.photo = null; r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(a) }); });
  return pg;
}
const ROWC = '.o01pp-page [data-t-row*=":"]:not(.o01pp-sk)';
async function toMain(pg) {
  await pg.goto(BASE + "?view=o01-people&chrome=0&real=1&nopdl=1", { waitUntil: "load" }); await pg.waitForSelector(ROWC, { timeout: 15000 }); await pg.waitForTimeout(300);
  await pg.locator(ROWC + " .who .t").nth(0).click(); await pg.waitForSelector("aside.o01pp-pn .o01pp-hi", { timeout: 8000 }); await pg.waitForTimeout(300);
  await pg.click("aside.o01pp-pn footer [data-pp-full]"); await pg.waitForFunction(() => /v-o01-person/.test((document.querySelector("#view .scr") || {}).className || ""), null, { timeout: 8000 });
  await pg.waitForSelector(".o01pn-main .o01fl-ln", { timeout: 8000 }); if (await pg.locator(".o01pn-main [data-fl-all]").count()) { await pg.click(".o01pn-main [data-fl-all]"); await pg.waitForTimeout(300); }
}
/* open one file from the Files block; the click time and the first drawn slide or page are taken in the page */
async function open(pg, name, wait) {
  await pg.evaluate(() => { window.__t0 = 0; window.__t1 = 0; document.addEventListener("pointerdown", () => { if (!window.__t0) window.__t0 = performance.now(); }, { capture: true, once: true });
    const mo = new MutationObserver(() => { if (!window.__t1 && document.querySelector(".o01fl-ov .ned-slide[data-rendered='1'] .ned-sli")) { window.__t1 = performance.now(); mo.disconnect(); } }); mo.observe(document.body, { subtree: true, childList: true, attributes: true }); });
  try { await pg.click(`.o01pn-main [data-fl-open="${F[name].id}"]`); } catch (e) { console.log("NOTE could not click " + name + ": " + String(e).slice(0, 80)); return; }
  try { await pg.waitForFunction(sel => { if (document.querySelector(sel)) return true; if (!sel.startsWith(".o01fl-ov ")) return false; const inner = sel.slice(10); return [...document.querySelectorAll(".o01fl-ov iframe")].some(f => { try { return !!(f.contentDocument && f.contentDocument.querySelector(inner)); } catch (e) { return false; } }); }, wait, { timeout: 12000 }); } catch (e) { /* red: read below */ }
  await pg.waitForTimeout(450);
}
const close = async pg => { await pg.keyboard.press("Escape"); await pg.waitForTimeout(450); if (await pg.locator(".o01fl-ov").count()) { await pg.keyboard.press("Escape"); await pg.waitForTimeout(400); } };
const st = pg => pg.evaluate(() => { const ov = document.querySelector(".o01fl-ov"); if (!ov) return { ov: false }; const fdocs = el => [...el.querySelectorAll("iframe")].map(f => { try { return f.contentDocument; } catch (e) { return null; } }).filter(Boolean); const v = ov.querySelector(".ned-v") || document.querySelector(".ned-v"), pe = v && v.querySelector(".ned-pages"), r = pe ? pe.getBoundingClientRect() : null;
  const sl = v ? [...v.querySelectorAll(".ned-slide")] : [], s1 = sl[0], s1r = s1 ? s1.getBoundingClientRect() : null;
  return { ov: true, slides: sl.length, drawn: sl.filter(s => s.dataset.rendered === "1").length, of: (v && v.querySelector("[data-pm]") || {}).textContent || "", pn: (v && v.querySelector("[data-pn]") || {}).value || "", zv: (v && v.querySelector(".ned-zv") || {}).textContent || "",
    s1text: s1 ? s1.innerText + fdocs(s1).map(d => d.body ? d.body.innerText : "").join("\n") : "", s1w: s1r ? Math.round(s1r.width) : 0, pagesW: r ? Math.round(r.width) : 0, s1in: !!(s1r && r && s1r.top < r.bottom && s1r.bottom > r.top),
    vm: (v && v.querySelector(".ned-vm") || {}).innerText || "", line: (v && v.querySelector(".ned-vm .ned-vline") || {}).textContent || "", dl: !!(v && v.querySelector(".ned-vm [data-vd]")), head: !!(v && v.querySelector(".ned-vh [data-vd]") && v.querySelector(".ned-vh [data-vx]")),
    thumbs: v ? v.querySelectorAll(".ned-ths:not([hidden]) .ned-th").length : 0, thDrawn: v ? v.querySelectorAll(".ned-ths:not([hidden]) .ned-th .ned-sth").length : 0, thOn: v ? [...v.querySelectorAll(".ned-th.on")].map(t => t.dataset.th) : [],
    pdf: v ? v.querySelectorAll(".ned-page[data-rendered='1'] canvas").length : 0, dx: v ? v.querySelectorAll("section.ned-dx").length + fdocs(v).reduce((a, d) => a + d.querySelectorAll("section.ned-dx").length, 0) : 0, ready: !!(v && v.dataset.ready) }; });
/* a text is on screen when the element that holds it (in the app page, or inside one of the viewer's frames, its box mapped to the page) meets the viewer's pages */
const visibleText = (pg, sel, text) => pg.evaluate(([sel, text]) => { const pe = document.querySelector(".o01fl-ov .ned-pages"), r = pe && pe.getBoundingClientRect(); if (!r) return false;
  const fd = f => { try { return f.contentDocument; } catch (e) { return null; } }, ftext = el => [...el.querySelectorAll("iframe")].map(f => { const d = fd(f); return d && d.body ? d.body.textContent : ""; }).join(" ");
  const boxes = [...document.querySelectorAll(".o01fl-ov " + sel)].filter(e => (e.textContent + ftext(e)).includes(text)).map(e => e.getBoundingClientRect());
  document.querySelectorAll(".o01fl-ov iframe").forEach(f => { const d = fd(f); if (!d) return; const fr = f.getBoundingClientRect(), sc = fr.width / (f.offsetWidth || 1); d.querySelectorAll(sel).forEach(e => { if (!e.textContent.includes(text)) return; const q = e.getBoundingClientRect(); boxes.push({ left: fr.left + q.left * sc, right: fr.left + q.right * sc, top: fr.top + q.top * sc, bottom: fr.top + q.bottom * sc, width: q.width * sc, height: q.height * sc }); }); });
  return boxes.some(q => q.width > 0 && q.height > 0 && q.top < r.bottom && q.bottom > r.top && q.left < r.right && q.right > r.left); }, [sel, text]);
const shot = async (pg, name) => { if (SH) await pg.screenshot({ path: path.join(SH, name) }); };
const speed = { cold: {}, first: {}, frame: {} };
for (const [w, h] of [[1440, 900], [1280, 800]]) {
  const pg = await page(w, h);
  try { await toMain(pg); } catch (e) { say(false, `${w}: the person's main page opens with the Files block`, String(e).slice(0, 160)); await pg.close(); continue; }
  const v0 = pg.__vendor.length;
  /* V4: a .pptx opens as its 12 slides, slide 1's text on screen, at the viewer's width */
  await open(pg, "deck12.pptx", ".o01fl-ov .ned-slide[data-rendered='1'] .ned-sli");
  speed.cold[w] = Math.round(await pg.evaluate(() => window.__t1 && window.__t0 ? window.__t1 - window.__t0 : -1)); /* the first PowerPoint of the page: the reader is loaded cold */
  let s = await st(pg); const t1 = await visibleText(pg, ".ned-slide[data-ned-page='1']", "Invented slide 1 of 12");
  say(s.ov && s.slides === 12 && s.of === "12" && s.pn === "1" && /Invented slide 1 of 12/.test(s.s1text) && t1 && s.s1in && Math.abs(s.s1w - (s.pagesW - 40)) <= 2 && s.head, `V4 ${w}: deck12.pptx opens in the viewer as 12 slides one under the other at the viewer's width, "Slide 1 of 12", slide 1's text "Invented slide 1 of 12" on screen; Download and full screen in the header`, s);
  await shot(pg, `pptx-open-${w}.png`);
  /* V6: slides far from the view are not drawn yet */
  say(s.drawn >= 1 && s.drawn < 12, `V6 ${w}: a 12-slide file draws the slides near the view first (drawn at open: ${s.drawn} of 12)`, s);
  /* next and previous */
  let nx = null; try { await pg.click(".o01fl-ov [data-sn]"); await pg.waitForTimeout(900); const a = await st(pg); await pg.click(".o01fl-ov [data-sn]"); await pg.waitForTimeout(900); const a2 = await st(pg); await pg.click(".o01fl-ov [data-sp]"); await pg.waitForTimeout(900); const c = await st(pg);
    nx = { next1: a.pn, next2: a2.pn, prev: c.pn, s3: await visibleText(pg, ".ned-slide[data-ned-page='3']", "Invented slide 3 of 12"), drawnAfter: c.drawn }; } catch (e) { nx = String(e).slice(0, 120); }
  say(!!nx && nx.next1 === "2" && nx.next2 === "3" && nx.prev === "2" && nx.s3, `V4 ${w}: next goes to slide 2 then 3 (slide 3's text on screen), previous back to 2`, nx);
  /* the thumbnails */
  let th = null; try { await pg.click(".o01fl-ov [data-th]"); await pg.waitForTimeout(700); const a = await st(pg); await shot(pg, `pptx-thumbs-${w}.png`); await pg.click(".o01fl-ov .ned-th[data-th='7']"); await pg.waitForTimeout(1000); const c = await st(pg);
    th = { n: a.thumbs, drawn: a.thDrawn, pn: c.pn, on: c.thOn, s7: await visibleText(pg, ".ned-slide[data-ned-page='7']", "Invented slide 7 of 12"), w: c.s1w, pagesW: c.pagesW }; await pg.click(".o01fl-ov [data-th]"); await pg.waitForTimeout(400); } catch (e) { th = String(e).slice(0, 120); }
  say(!!th && th.n === 12 && th.drawn >= 3 && th.pn === "7" && JSON.stringify(th.on) === '["7"]' && th.s7 && Math.abs(th.w - (th.pagesW - 40)) <= 2, `V4 ${w}: the thumbnails strip shows 12 drawn slides; a click on 7 brings slide 7 (its text on screen, thumbnail 7 marked); the slides refit beside the strip`, th);
  /* zoom and fit */
  let zm = null; try { const a = await st(pg); await pg.click(".o01fl-ov [data-zi]"); await pg.waitForTimeout(300); const c = await st(pg); await pg.click(".o01fl-ov [data-zf]"); await pg.waitForTimeout(300); const d = await st(pg); zm = { before: [a.zv, a.s1w], zin: [c.zv, c.s1w], fit: [d.zv, d.s1w] }; } catch (e) { zm = String(e).slice(0, 120); }
  say(!!zm && typeof zm === "object" && zm.zin[1] > zm.before[1] * 1.2 && parseInt(zm.zin[0]) > parseInt(zm.before[0]) && zm.fit[1] === zm.before[1], `V4 ${w}: zoom in makes the slides 1.25 times wider, Fit width brings them back`, zm);
  /* full screen and back */
  let fu = null; try { await pg.click(".o01fl-ov .ned-vh [data-vx]"); await pg.waitForTimeout(600); fu = await pg.evaluate(() => { const v = document.querySelector(".ned-v.ned-vfull"); return v ? { full: true, slides: v.querySelectorAll(".ned-slide").length, w: Math.round(v.getBoundingClientRect().width) } : { full: false }; }); await shot(pg, `pptx-full-${w}.png`); await pg.click(".ned-v .ned-vh [data-vx]"); await pg.waitForTimeout(500); fu.back = !(await pg.locator(".ned-v.ned-vfull").count()); } catch (e) { fu = String(e).slice(0, 120); }
  say(!!fu && fu.full && fu.slides === 12 && fu.back, `V4 ${w}: full screen shows the same 12 slides; the button brings it back`, fu);
  /* Download gives the file under its own name */
  let dl = null; try { const [d] = await Promise.all([pg.waitForEvent("download", { timeout: 5000 }), pg.click(".o01fl-ov .ned-vh [data-vd]")]); dl = d.suggestedFilename(); } catch (e) { dl = String(e).slice(0, 100); }
  say(dl === "deck12.pptx", `V4 ${w}: Download in the header hands over deck12.pptx`, dl);
  await close(pg);
  /* V3: the reader is loaded only when a PowerPoint is opened, once */
  await open(pg, "cv.pptx", ".o01fl-ov .ned-slide[data-rendered='1'] .ned-sli"); s = await st(pg);
  say(v0 === 0 && pg.__vendor.filter(u => /pptx-renderer\.min\.mjs/.test(u)).length === 1 && s.slides === 3 && /Invented Works Lead/.test(s.s1text), `V3 ${w}: the PowerPoint reader (/_vendor/pptx-renderer/) is not asked before a PowerPoint is opened and is asked once for two files; cv.pptx shows its 3 slides`, { v0, vendor: pg.__vendor, s });
  if (w === 1440) await shot(pg, `pptx-cv-${w}.png`);
  await close(pg);
  if (w === 1440) { for (const nm of ["shapes.pptx", "master.pptx"]) { await open(pg, nm, ".o01fl-ov .ned-slide[data-rendered='1'] .ned-sli"); await shot(pg, `pptx-${nm.replace(".pptx", "")}-${w}.png`); await close(pg); } }
  /* V2: a .docx opens as its pages, its first heading on screen */
  await open(pg, "cv.docx", ".o01fl-ov section.ned-dx"); s = await st(pg); const hd = await visibleText(pg, "section.ned-dx", "Invented Works Lead");
  say(s.ov && s.dx >= 1 && s.of === String(s.dx) && s.pn === "1" && hd && !s.vm, `V2/V4 ${w}: cv.docx opens as its ${s.dx} page(s) ("Page 1 of ${s.of}"), its first heading "Invented Works Lead" on screen`, s);
  await shot(pg, `docx-open-${w}.png`);
  let dz = null; try { await pg.click(".o01fl-ov [data-sn]"); await pg.waitForTimeout(900); dz = (await st(pg)).pn; } catch (e) { dz = String(e).slice(0, 100); }
  say(dz === "2", `V4 ${w}: in the Word file, next goes to page 2`, dz);
  await close(pg);
  /* V2: the old binary forms keep Download with their line */
  await open(pg, "legacy.ppt", ".o01fl-ov .ned-vm"); s = await st(pg);
  say(s.ov && s.line === LINE.ppt && s.dl && !/Preview comes/.test(s.vm), `V2 ${w}: legacy.ppt keeps Download with the line "${LINE.ppt}"`, s);
  await shot(pg, `legacy-ppt-${w}.png`); await close(pg);
  await open(pg, "legacy.doc", ".o01fl-ov .ned-vm"); s = await st(pg);
  say(s.ov && s.line === LINE.doc && s.dl, `V2 ${w}: legacy.doc keeps Download with the line "${LINE.doc}"`, s);
  await close(pg);
  /* V4: a broken .pptx shows one plain line and Download */
  await open(pg, "broken.pptx", ".o01fl-ov .ned-vm"); s = await st(pg);
  say(s.ov && s.line === LINE.broken && s.dl && !/error|zip|central directory|undefined/i.test(s.vm), `V4 ${w}: broken.pptx shows the plain line "${LINE.broken}" and Download, no error text`, s);
  await shot(pg, `broken-pptx-${w}.png`); await close(pg);
  /* V7: a PDF still opens */
  await open(pg, "cv.pdf", ".o01fl-ov .ned-page[data-rendered='1'] canvas"); s = await st(pg);
  say(s.ov && s.pdf >= 1 && s.of === "1", `V7 ${w}: a PDF still opens with page 1 drawn`, s);
  await close(pg);
  /* V6: the time from the click to the first slide, and the frames while the 12 slides scroll (RUNS runs) */
  speed.first[w] = []; speed.frame[w] = [];
  for (let k = 0; k < RUNS; k++) {
    await open(pg, "deck12.pptx", ".o01fl-ov .ned-slide[data-rendered='1'] .ned-sli");
    speed.first[w].push(Math.round(await pg.evaluate(() => window.__t1 && window.__t0 ? window.__t1 - window.__t0 : -1)));
    speed.frame[w].push(await pg.evaluate(() => new Promise(ok => { const pe = document.querySelector(".o01fl-ov .ned-pages"); if (!pe) return ok({ max: -1, frames: 0, drawn: 0, none: "no pages" });
      /* the viewer reopens a file where it was left: each run starts at slide 1, with only the slides near it drawn */
      pe.scrollTop = 0; const at0 = pe.querySelectorAll(".ned-slide[data-rendered='1']").length; let last = 0, max = 0, fr = 0;
      const step = () => { const now = performance.now(); max = Math.max(max, now - last); last = now; fr++; if (pe.scrollTop + pe.clientHeight >= pe.scrollHeight - 2 || fr > 400) return setTimeout(() => ok({ max: Math.round(max * 10) / 10, frames: fr, at0, drawn: pe.querySelectorAll(".ned-slide[data-rendered='1']").length }), 300); pe.scrollTop += 40; requestAnimationFrame(step); };
      requestAnimationFrame(() => requestAnimationFrame(() => { last = performance.now(); requestAnimationFrame(step); })); })));
    await close(pg);
  }
  const fOk = speed.first[w].filter(x => x >= 0 && x < 1500).length, sOk = speed.frame[w].filter(x => x.max <= 50 && x.drawn === 12).length;
  say(fOk === RUNS && speed.cold[w] >= 0 && speed.cold[w] < 1500, `V6 ${w}: the first slide of the 12-slide file shows under 1.5 s after the click, the reader loaded cold (ms: ${speed.cold[w]}) and in each later run (ms: ${speed.first[w].join(", ")})`, speed);
  say(sOk >= 2, `V6 ${w}: scrolling the 12 slides to the end has no frame over 50 ms in 2 of ${RUNS} runs (longest frame ms: ${speed.frame[w].map(x => x.max).join(", ")}; all 12 drawn by the end)`, speed.frame[w]);
  /* V5: nothing left the page's origin while the files were open */
  say(pg.__out.length === 0, `V5 ${w}: no request left the page's own origin while the files were open (${pg.__out.length})`, pg.__out.slice(0, 5));
  await pg.close();
}
/* ===== viewer-safe (P1 to P6): a PowerPoint or Word file can do nothing but be looked at. Attack files built above; every outside host ends in .invalid ===== */
const CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; font-src data: blob:";
const fmtSize = n => n < 1024 ? n + " B" : n < 1048576 ? Math.round(n / 1024) + " KB" : (n / 1048576).toFixed(1) + " MB";
const appStyle = pg => pg.evaluate(() => Object.fromEntries(["body", ".o01pn-main", ".o01fl-ov", ".ned-vh"].map(s => { const e = document.querySelector(s); if (!e) return [s, null]; const c = getComputedStyle(e); return [s, [c.color, c.backgroundColor, c.backgroundImage]]; })));
/* what the open file left in the app page and in the viewer's frames */
const look = pg => pg.evaluate(csp => { const v = document.querySelector(".o01fl-ov .ned-v") || document.querySelector(".ned-v"); if (!v) return { v: false };
  const frames = [...v.querySelectorAll("iframe")], docs = frames.map(f => { try { return f.contentDocument; } catch (e) { return null; } });
  const all = sel => [...v.querySelectorAll(sel), ...docs.filter(Boolean).flatMap(d => [...d.querySelectorAll(sel)])];
  return { v: true, frames: frames.length,
    frameOk: frames.length > 0 && frames.every((f, i) => { const d = docs[i], m = d && d.head && d.head.firstElementChild; return f.getAttribute("sandbox") === "allow-same-origin" && !!m && m.localName === "meta" && (m.getAttribute("http-equiv") || "").toLowerCase() === "content-security-policy" && m.getAttribute("content") === csp; }),
    sandbox: [...new Set(frames.map(f => f.getAttribute("sandbox")))], meta0: docs[0] && docs[0].head && docs[0].head.firstElementChild ? docs[0].head.firstElementChild.outerHTML.slice(0, 200) : null,
    inApp: v.querySelectorAll("section.ned-dx, .ned-sli > *:not(iframe)").length, fileStyleInApp: [...document.querySelectorAll("style")].filter(s => /ned-dx|outside-|rgb\(1, ?2, ?3\)/.test(s.textContent)).length,
    hrefs: all("a[href], area[href], a[*|href]").map(a => a.getAttribute("href") || a.getAttributeNS("http://www.w3.org/1999/xlink", "href")).filter(Boolean).slice(0, 8),
    words: ["JSLINK", "OUTLINK", "EVILTEXT"].filter(w => all("body, .ned-pages").some(e => e.textContent.includes(w))),
    badImgs: all("img, image").map(i => i.getAttribute("src") || i.getAttribute("href") || i.getAttributeNS("http://www.w3.org/1999/xlink", "href") || "(none)").filter(u => !/^(blob|data):/.test(u)),
    ran: [window.__pwn_j, window.__pwn_s, window.__pwn_i, ...frames.map(f => { try { return f.contentWindow.__pwn_j; } catch (e) { return null; } })].filter(x => x != null) }; }, CSP);
/* a real mouse click on the word, wherever it is drawn (in the app page or in a frame, its box mapped to the page) */
const clickWord = (pg, word) => pg.evaluate(word => { const find = d => { const w = d.createTreeWalker(d.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (n.nodeValue.includes(word)) return n.parentElement; return null; };
  const ov = document.querySelector(".o01fl-ov"); let e = ov && [...ov.querySelectorAll("*")].find(x => x.children.length === 0 && x.textContent.includes(word) && !x.closest("iframe")), off = { x: 0, y: 0, s: 1 };
  if (!e && ov) for (const f of ov.querySelectorAll("iframe")) { let d; try { d = f.contentDocument; } catch (er) { continue; } const t = d && d.body && find(d); if (t) { f.scrollIntoView({ block: "center" }); const fr = f.getBoundingClientRect(); off = { x: fr.left, y: fr.top, s: fr.width / (f.offsetWidth || 1) }; e = t; break; } }
  if (!e) return null; if (!off.x && !off.y) e.scrollIntoView({ block: "center" }); const q = e.getBoundingClientRect(); return { x: off.x + (q.left + Math.min(q.width, 30) / 2) * off.s, y: off.y + (q.top + q.height / 2) * off.s, tag: e.localName }; }, word).then(async p => { if (!p) return null; await pg.mouse.click(p.x, p.y); return p; });
for (const [w, h] of [[1440, 900], [1280, 800]]) {
  const pg = await page(w, h, ATTACK);
  try { await toMain(pg); } catch (e) { say(false, `${w}: the person's main page opens with the Files block (attack files)`, String(e).slice(0, 160)); await pg.close(); continue; }
  const origin = new URL(BASE).origin, inside = u => /\/api\/app\/v3\/copy\/person\/file\?/.test(u) || /\/_vendor\/(pptx-renderer|docx-preview)\//.test(u);
  /* the app's own look with a harmless Word file open: the reference for P1 (c) */
  await open(pg, "plain.docx", ".o01fl-ov section.ned-dx"); const ref = await appStyle(pg); await close(pg);
  /* a file that took the page over (a javascript: address that ran replaces the page) is not allowed to hide the next steps: the person's page is opened again first */
  const again = async () => { if (!(await pg.locator(".o01pn-main [data-fl-open]").count())) { try { await toMain(pg); } catch (e) { /* read by the next step */ } } };
  for (const nm of ["evil.docx", "evil.pptx"]) {
    await again(); const r0 = pg.__reqs.length, n0 = pg.__404.length, e0 = errs.length, url0 = pg.url();
    await open(pg, nm, nm.endsWith("docx") ? ".o01fl-ov section.ned-dx" : ".o01fl-ov .ned-slide[data-rendered='1'] .ned-sli"); await pg.waitForTimeout(1200);
    /* the app's own state store (/api/v3/state/) saves on its own clock and is not asked by the file: listed, not counted */
    const own = pg.__reqs.slice(r0).filter(u => /\/api\/app\/v3\/state\//.test(u)), reqs = pg.__reqs.slice(r0).filter(u => !/^(data|blob):/.test(u) && !/\/api\/app\/v3\/state\//.test(u)), hosts = [...new Set(reqs.map(u => { try { return new URL(u).origin; } catch (e) { return u.slice(0, 40); } }))];
    say(reqs.length > 0 && hosts.length === 1 && hosts[0] === origin && reqs.every(inside), `P1a/P6 ${w}: opening ${nm} (outside pictures and styles naming *.invalid) asks only the app's own origin, and there only the file and the vendored reader (hosts: ${hosts.join(" ")}; requests ${reqs.length}; app state calls not counted ${own.length})`, { other: reqs.filter(u => !inside(u)).slice(0, 6), all: reqs.map(u => u.replace(origin, "")).slice(0, 8) });
    const a = await look(pg), st1 = await appStyle(pg);
    say(a.v && a.frameOk && a.inApp === 0, `P1 ${w}: ${nm} is drawn inside its own closed frame (sandbox="allow-same-origin" only; first tag the policy meta "${CSP}"), nothing of it in the app's page (frames ${a.frames})`, a);
    if (nm === "evil.docx") say(JSON.stringify(st1.body) === JSON.stringify(ref.body) && JSON.stringify(st1[".o01pn-main"]) === JSON.stringify(ref[".o01pn-main"]) && JSON.stringify(st1[".o01fl-ov"]) === JSON.stringify(ref[".o01fl-ov"]) && JSON.stringify(st1[".ned-vh"]) === JSON.stringify(ref[".ned-vh"]) && a.fileStyleInApp === 0,
      `P1c ${w}: no rule of evil.docx's styles reaches the app (computed colour and background of body, the person page, the files overlay and the viewer header the same as with a harmless file; no style of the file in the app's page)`, { ref, now: st1, fileStyleInApp: a.fileStyleInApp });
    say(a.v && a.hrefs.length === 0 && a.words.includes("JSLINK") && a.words.includes("OUTLINK"), `P2 ${w}: every link of ${nm} is inert: its words JSLINK and OUTLINK are shown with no address to follow (hrefs ${a.hrefs.length})`, a);
    const c1 = await clickWord(pg, "JSLINK"); await pg.waitForTimeout(500); const c2 = await clickWord(pg, "OUTLINK"); await pg.waitForTimeout(800); const b2 = await look(pg);
    const outAsk = pg.__reqs.slice(r0).filter(u => /outside-link\.invalid/.test(u));
    say(!!c1 && !!c2 && b2.v && b2.ran.length === 0 && pg.url() === url0 && pg.__popups === 0 && outAsk.length === 0, `P1b ${w}: in ${nm}, a click on the former javascript: link runs nothing and a click on the former http link goes nowhere (page address kept, no new window, nothing asked of outside-link.invalid); the script and onerror text show as text`, { c1, c2, ran: b2.ran, url: pg.url() === url0, popups: pg.__popups, outAsk, words: b2.words });
    say(b2.v && b2.badImgs.length === 0 && pg.__404.length === n0 && errs.length === e0, `P3 ${w}: the outside pictures of ${nm} are not drawn and ask nothing: no picture with a null or outside address, no 404 in the app's origin, no console error`, { badImgs: b2.badImgs, n404: pg.__404.slice(n0), errs: errs.slice(e0) });
    await shot(pg, `attack-${nm.replace(".", "-")}-${w}.png`); await close(pg);
  }
  /* P4: a file over 8,000,000 bytes is drawn only on a click */
  for (const nm of ["big.docx", "big.pptx"]) {
    await again(); const isD = nm.endsWith("docx"), drawnSel = isD ? ".o01fl-ov section.ned-dx" : ".o01fl-ov .ned-slide[data-rendered='1'] .ned-sli", sz = fmtSize(F[nm].size);
    await open(pg, nm, ".o01fl-ov .ned-vm"); await pg.waitForTimeout(1200);
    const g = await pg.evaluate(() => { const v = document.querySelector(".o01fl-ov .ned-v"), vm = v && v.querySelector(".ned-vm"); const fr = v ? [...v.querySelectorAll("iframe")] : [];
      return { vm: vm ? vm.innerText : "", show: !!(vm && [...vm.querySelectorAll("button")].find(b => /^Show it here$/.test(b.textContent.trim()))), dl: !!(vm && [...vm.querySelectorAll("button")].find(b => /^Download$/.test(b.textContent.trim()))), drawn: (v ? v.querySelectorAll("section.ned-dx, .ned-slide[data-rendered='1']").length : 0) + fr.length }; });
    say(F[nm].size > 8000000 && g.show && g.dl && g.drawn === 0 && g.vm.includes(sz), `P4 ${w}: ${nm} (${F[nm].size} bytes) is not drawn by itself: the viewer shows its size "${sz}" with "Show it here" and "Download"`, g);
    await shot(pg, `big-${nm.replace(".", "-")}-${w}.png`);
    let dl = null; try { const [d] = await Promise.all([pg.waitForEvent("download", { timeout: 5000 }), pg.locator(".o01fl-ov .ned-vm button", { hasText: "Download" }).click()]); dl = d.suggestedFilename(); } catch (e) { dl = String(e).slice(0, 100); }
    let sh = null; try { await pg.evaluate(() => { window.__busy = ""; const mo = new MutationObserver(() => { const l = document.querySelector(".o01fl-ov .ned-v .ned-busy"); if (l && !window.__busy) { window.__busy = l.textContent; mo.disconnect(); } }); mo.observe(document.body, { subtree: true, childList: true, characterData: true }); });
      await pg.locator(".o01fl-ov .ned-vm button", { hasText: "Show it here" }).click({ timeout: 3000 }); await pg.waitForFunction(sel => { if (document.querySelector(sel)) return true; const inner = sel.slice(10); return [...document.querySelectorAll(".o01fl-ov iframe")].some(f => { try { return !!f.contentDocument.querySelector(inner); } catch (e) { return false; } }); }, drawnSel, { timeout: 20000 });
      sh = { busy: await pg.evaluate(() => window.__busy), s: await st(pg) }; } catch (e) { sh = String(e).slice(0, 120); }
    say(dl === nm && !!sh && typeof sh === "object" && /busy a few seconds/.test(sh.busy) && (isD ? sh.s.dx >= 1 : sh.s.drawn >= 1), `P4 ${w}: ${nm}: Download hands over the file; "Show it here" draws it with the loading line that says the page may be busy a few seconds`, { dl, sh });
    await close(pg);
  }
  /* fix-batch S2: before the frame is built its styles hold no url( in any escaped form (only data:, blob: and #), no image-set( and no @import; 0 console errors */
  for (const nm of ["evil3.docx", "evil4.docx"]) {
    await again(); const e0 = errs.length, r0 = pg.__reqs.length;
    await open(pg, nm, ".o01fl-ov section.ned-dx"); await pg.waitForTimeout(1200);
    const sx = await pg.evaluate(() => { const fr = [...document.querySelectorAll(".o01fl-ov iframe")].map(f => f.contentDocument).filter(Boolean);
      const texts = fr.flatMap(d => [...[...d.querySelectorAll("style")].map(e => e.textContent), ...[...d.querySelectorAll("[style]")].map(e => e.getAttribute("style"))]);
      const un = t => t.replace(/\\([0-9a-f]{1,6})\s?/gi, (m, h) => String.fromCodePoint(parseInt(h, 16) || 0xfffd)).replace(/\\(.)/g, "$1").toLowerCase(); /* CSS escapes read as the browser reads them */
      const hits = texts.flatMap(t => { const u = un(t), h = []; if (/\\/.test(t) && /url\(|image-set\(|@import/.test(u) && !/url\(|image-set\(|@import/.test(t.toLowerCase())) h.push("escaped"); for (const m of u.matchAll(/url\(\s*(['"]?)\s*([^'")\s]*)/g)) if (!/^(data:|blob:|#)/.test(m[2])) h.push("url(" + m[2].slice(0, 40)); if (/image-set\(/.test(u)) h.push("image-set"); if (/@import/.test(u)) h.push("@import"); if (/\.invalid/.test(u)) h.push(".invalid " + (u.match(/[^\s"'(]*\.invalid[^\s"')]*/) || [""])[0]); return h; });
      return { frames: fr.length, texts: texts.length, hits, words: fr.map(d => d.body.innerText).join(" ").match(/ESCINJ|ESC2INJ|ISETINJ|IMPINJ|FONTISET|FONTESC|BRKINJ/g) || [] }; });
    const out = pg.__reqs.slice(r0).filter(u => /\.invalid/.test(u)), ce = errs.slice(e0);
    say(sx.frames >= 1 && sx.words.length >= 3 && sx.hits.length === 0, `S2 ${w}: ${nm}: the frame's styles hold no url( in any escaped form (only data:, blob:, #), no image-set( and no @import, and no *.invalid address (frames ${sx.frames}, style texts ${sx.texts})`, sx);
    say(sx.frames >= 1 && ce.length === 0 && out.length === 0, `S2 ${w}: ${nm}: 0 console errors and nothing asked of *.invalid`, { errs: ce, out });
    await shot(pg, `s2-${nm.replace(".", "-")}-${w}.png`); await close(pg);
  }
  await pg.close();
}
say(errs.length === 0, "no page error", errs.slice(0, 6));
console.log("SPEED " + JSON.stringify(speed));
await b.close(); clearTimeout(kill);
console.log(`${bad ? "FAIL" : "PASS"} ${n - bad}/${n} steps OK`);
process.exit(bad ? 1 : 0);
