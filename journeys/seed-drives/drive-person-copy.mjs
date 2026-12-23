// node journeys/v3/drive-person-copy.mjs   The main page of a person of the copy of CRM (view o01-person), real mode (lane person-copy-screen, 6 Dec).
// The one-person answer of the copy (GET /api/v3/copy/person) is faked in the page with invented people; nothing leaves localhost.
// The page must read the copy and make no request to /api/v3/crm/. APP_BASE: the real-mode front (e.g. http://localhost:5190/app/ui/index.html).
// PCFILES=<folder>: screen-people.ts, screen-person.ts, lane-people.css, lane-person.css are served from that folder (e.g. the files of commit 67ca29f), to see a step red.
// SHOTS=<folder>: pictures of the page at 1440x900 and 1280x800.
import "./lib/env.mjs";
import path from "node:path";
import fs from "node:fs";
const BASE = (v => (/^https?:\/\/[^/]+\/?$/.test(v) ? v.replace(/\/?$/, "/app/ui/index.html") : v))(
  process.env.APP_BASE || "http://localhost:5190/app/ui/index.html"
); /* a bare origin gets the app path */
if (process.env.SAMPLE_BASE && /^https?:\/\/[^/]+\/?$/.test(process.env.SAMPLE_BASE))
  process.env.SAMPLE_BASE = process.env.SAMPLE_BASE.replace(
    /\/?$/,
    "/app/ui/index.html"
  ); /* the same for the sample address */ /* real mode: real=1 and the store on (no nostore), as drive-start */
import { pathToFileURL } from "node:url";
/* the invented answer: a person with five jobs (dates in each shape), five diplomas, a training text and three CV files; or a person with none */
export const fakePerson = (id, rich, html) => {
  /* a caller whose route also catches /copy/person/files (no id: drive-people-copy.mjs) gets an empty list of files */
  if (!id) return { files: [] };
  const long =
    "Led the rebuild of an invented harbour gate.\nWrote the method for the invented night shifts, trained a team of eight on it, and kept the invented budget within its line for three years in a row while the scope grew twice.\nThird line of the text.\nFourth line of the text.\nFifth line that must stay hidden until more is clicked.";
  const person = {
    id,
    kind: "candidate",
    name: rich ? "Orvella Quintabrisk" : "Tamsin Velloquard",
    short: rich ? "Orvella Q." : "Tamsin V.",
    title: rich ? "Invented Works Lead" : "Invented Helper",
    city: "Invent City",
    country: "Inventland",
    experience: { code: 4, label: "> 10 years" },
    skills: ["quentrix", "tixelon"],
    languages: ["invented-lang"],
    state: { code: 1, label: "Available" },
    doNotContact: false,
    availability: null,
    linkedin: null,
    since: "2024-01-18",
    owner: { id: "5", name: "Quomira Kannex" },
    updatedAt: "2026-06-28T12:55:44.000Z",
    removedAt: null,
    crmNumber: id.split(":").pop(),
    emails: [],
    phones: [],
    summary: rich ? "An invented summary of an invented person." : null,
    training: rich ? "Invented training in site safety, 2018.\nInvented course on night shifts." : null,
    diplomas: rich
      ? [
          "Invented Master of Gates",
          "Invented Bachelor of Bridges",
          "Invented Certificate of Cranes",
          "Invented Diploma of Docks",
          "Invented Award of Anchors"
        ]
      : [],
    languageLevels: [{ name: "invented-lang", level: "LIMITED_WORKING" }],
    positions: rich
      ? [
          {
            title: "Invented Works Lead",
            company: "Quellmark Harbour",
            from: "2024-05",
            to: null,
            location: "Port Invent",
            description: long
          },
          {
            title: "Invented Site Manager",
            company: "Brisant Works",
            from: "2021-03-15",
            to: "2023-06",
            location: "Sampleton",
            description: "Ran an invented site."
          },
          {
            title: "Invented Planner",
            company: "Velloq Group",
            from: "2019",
            to: "2021",
            location: "Nowhere Bay",
            description: ""
          },
          {
            title: "Invented Assistant",
            company: "Tixel Partners",
            from: "2016-09",
            to: "2018-12",
            location: null,
            description: null
          },
          {
            title: "Invented Trainee",
            company: "Mirath Docks",
            from: "2014",
            to: "2016",
            location: "Invent City",
            description: "Learnt the invented trade."
          }
        ]
      : [],
    sectors: [],
    mobility: [],
    source: "invented source",
    cvs: rich ? 3 : 0
  };
  const history = [
    {
      kind: "action",
      at: "2026-11-20T09:12:00.000Z",
      type: { id: 1, label: "Call" },
      text: rich ? long : "Short invented note.",
      by: { id: "5", name: "Quomira Kannex" },
      need: null,
      outcome: null,
      reason: null
    },
    {
      kind: "entered",
      at: "2024-01-18T07:44:00.000Z",
      type: null,
      text: null,
      by: null,
      need: null,
      outcome: null,
      reason: null
    }
  ];
  /* person-files r1, B6: a CRM action whose text holds HTML (the main page must show it as plain text) */
  if (html)
    history.unshift({
      kind: "action",
      at: "2026-11-28T10:00:00.000Z",
      type: { id: 2, label: "Email" },
      text: "<p>Sent the <b>invented</b> brief &amp; the dates.</p><p>Waiting for an answer.<br>Call on Monday.</p>",
      by: { id: "5", name: "Quomira Kannex" },
      need: null,
      outcome: null,
      reason: null
    });
  return {
    mode: "real",
    available: true,
    person,
    history,
    syncedAt: "2026-12-06T02:42:06.811Z",
    detailSyncedAt: "2026-12-06T02:42:02.082Z"
  };
};
/* person-files r1: invented files of invented people, and a one-page PDF made here (no real file) */
/* person-photos r1: an invented picture, a plain coloured square (PNG), made here */
export const pngSquare = (n = 64, rgb = [92, 124, 168]) => {
  const zlib = globalThis.__zlib;
  const crcT = [];
  for (let k = 0; k < 256; k++) {
    let c = k;
    for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcT[k] = c >>> 0;
  }
  const crc = b => {
    let c = 0xffffffff;
    for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (t, d) => {
    const l = Buffer.alloc(4);
    l.writeUInt32BE(d.length);
    const td = Buffer.concat([Buffer.from(t, "latin1"), d]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([l, td, c]);
  };
  const ih = Buffer.alloc(13);
  ih.writeUInt32BE(n, 0);
  ih.writeUInt32BE(n, 4);
  ih[8] = 8;
  ih[9] = 2;
  ih[10] = 0;
  ih[11] = 0;
  ih[12] = 0;
  const raw = Buffer.alloc((n * 3 + 1) * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) raw.set(rgb, y * (n * 3 + 1) + 1 + x * 3);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ih),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0))
  ]);
};
globalThis.__zlib = await import("node:zlib");
export const PHOTO_V = "ab12cd34";
/* person-cv r1: invented CV records (invented roles, employers, schools); REC1 reads from the file FILES3[0] (cv_10234_1.pdf) */
const LONGJOB =
  "Led the rebuild of an invented harbour gate with a crew of twelve.\nPlanned the invented night shifts and the cranes.\nWrote the method for the invented lock and trained the crew on it.\nKept the invented budget within its line for three years.\nFifth line that shows only after More.";
const job = (k, tag, extra = {}) => ({
  role: `${tag} role ${k}`,
  org: `Invented Works ${k}`,
  start: `${2024 - 2 * k}`,
  end: k === 0 ? "present" : `${2025 - 2 * k}`,
  place: k % 2 ? "Port Invent" : "",
  text: k === 0 ? LONGJOB : `Invented work ${k} of ${tag}.`,
  ...extra
});
export const CVREC = (file, name, tag, n = 7) => ({
  file,
  name,
  lang: "en",
  role: `${tag}: invented site lead for harbour works`,
  experiences: Array.from({ length: n }, (_, k) => job(k, tag)),
  degrees: [
    { title: "Invented Master of Gates", school: "Invented School of Locks", year: "2012" },
    { title: "Invented Bachelor of Bridges", school: "Invented College", year: "2009" }
  ],
  certifications: [{ title: "Invented crane licence" }, { title: "Invented safety course" }],
  languages: [
    { language: "French", level: "Native" },
    { language: "Dutch", level: "Fluent" },
    { language: "English", level: "" }
  ],
  tools: Array.from({ length: 15 }, (_, k) => ({ tool: "Invented tool " + (k + 1) }))
});
export const CV1 = CVREC("a1b2c3d4e5f60718", "cv_10234_1.pdf", "First");
export const CV3 = [
  CV1,
  CVREC("0f1e2d3c4b5a6978", "dc_10234_2.docx", "Second", 3),
  CVREC("7a7a8b8b9c9cadad", "doc_10234_3.pptx", "Third", 2)
];
export const CVBARE = {
  file: "a1b2c3d4e5f60718",
  name: "cv_10234_1.pdf",
  lang: "en",
  role: "Invented helper",
  experiences: [job(1, "Bare")],
  degrees: [],
  certifications: [],
  languages: [],
  tools: []
};
export const CVLONG = {
  ...CVREC("a1b2c3d4e5f60718", "cv_10234_1.pdf", "Long", 2),
  role: "Invented senior site lead for harbour works, locks, bridges and night shifts across the region",
  experiences: [job(0, "Long", { org: "Invented Harbour Gates and Locks Maintenance Partnership North" })]
};
/* the CV route, faked: pg.__cv[person] = records | a status number; every ask is counted in pg.__cvAsk[person] */
export async function cvRoute(pg) {
  pg.__cv = pg.__cv || {};
  pg.__cvAsk = {};
  pg.__cvDelay = 0;
  await pg.route(/\/api\/v3\/copy\/person\/cv\?/, async r => {
    const who = new URL(r.request().url()).searchParams.get("person");
    pg.__cvAsk[who] = (pg.__cvAsk[who] || 0) + 1;
    if (pg.__cvDelay) await new Promise(ok => setTimeout(ok, pg.__cvDelay));
    const v = pg.__cv[who];
    if (typeof v === "number")
      return r.fulfill({
        status: v,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: v === 404 ? "not-found" : "internal" } })
      });
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ records: v || [] }) });
  });
}
/* the picture route, faked: pg.__ph404 (a Set of persons) answers 404; pg.__phDelay holds the answer; every asked person goes in pg.__phAsk */
export async function photoRoute(pg) {
  pg.__ph404 = pg.__ph404 || new Set();
  pg.__phAsk = [];
  pg.__phDelay = 0;
  const png = pngSquare();
  await pg.route(/\/api\/v3\/copy\/person\/photo\?/, async r => {
    const who = new URL(r.request().url()).searchParams.get("person");
    pg.__phAsk.push(who);
    if (pg.__phDelay) await new Promise(ok => setTimeout(ok, pg.__phDelay));
    if (pg.__ph404.has(who))
      return r.fulfill({
        status: 404,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "not-found" } })
      });
    r.fulfill({
      status: 200,
      headers: { "content-type": "image/png", etag: PHOTO_V, "cache-control": "private, max-age=86400" },
      body: png
    });
  });
}
export const tinyPdf = () => {
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    null,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"
  ];
  const st = "BT /F1 28 Tf 72 760 Td (Invented CV of an invented person) Tj ET";
  objs[3] = `<< /Length ${st.length} >>\nstream\n${st}\nendstream`;
  let out = "%PDF-1.4\n";
  const off = [];
  objs.forEach((o, i) => {
    off.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const x = out.length;
  out +=
    `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` +
    off.map(o => String(o).padStart(10, "0") + " 00000 n \n").join("") +
    `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
};
/* one of each label (CV, Competence file, File) and one of each kind (PDF, Word, PowerPoint); the names are codes, as the real ones (invented here) */
export const FILES3 = [
  { id: "a1b2c3d4e5f60718", name: "cv_10234_1.pdf", type: "pdf", label: "CV", size: 188416, at: "2026-11-03" },
  {
    id: "0f1e2d3c4b5a6978",
    name: "dc_10234_2.docx",
    type: "docx",
    label: "Competence file",
    size: 1258291,
    at: "2025-06-14"
  },
  { id: "7a7a8b8b9c9cadad", name: "doc_10234_3.pptx", type: "pptx", label: "File", size: 3355443, at: "2024-03-08" }
];
export const FILES2 = FILES3.slice(0, 2);
/* person-download r1: the bytes a file answers (the same here and in the checks), and two files with 90-character names */
export const bytesOf = f => (f.type === "pdf" ? tinyPdf() : Buffer.from("invented " + f.type + " bytes of " + f.id));
const NAME90 = (k, ext) =>
  ("invented_competence_file_of_an_invented_person_for_an_invented_harbour_need_number_" + k)
    .padEnd(89 - ext.length, "x")
    .slice(0, 89 - ext.length) +
  "." +
  ext;
export const FILESLONG = [
  { id: "9a9a0b0b1c1c2d2d", name: NAME90("one", "pptx"), type: "pptx", label: "File", size: 2097152, at: "2026-10-01" },
  { id: "3e3e4f4f5a5a6b6b", name: NAME90("two", "pdf"), type: "pdf", label: "CV", size: 120000, at: "2026-09-01" }
];
export const FILES5 = FILES3.concat([
  { id: "1111aaaa2222bbbb", name: "cv_10234_4.pdf", type: "pdf", label: "CV", size: 92160, at: "2022-02-01" },
  { id: "5555eeee6666ffff", name: "cv_10234_5.doc", type: "doc", label: "CV", size: 51200, at: "2019-05-20" }
]);
/* run as a script (node drive-person-copy.mjs); drive-people-copy.mjs only imports fakePerson */
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) await main();
async function main() {
  const pw = await import("playwright");
  const { chromium } = pw.default || pw;
  const kill = setTimeout(() => {
    console.log("HARD TIMEOUT");
    process.exit(3);
  }, 280000);
  const b = await chromium.launch({ headless: true });
  const errs = [];
  let bad = 0,
    n = 0;
  const say = (ok, l, x) => {
    n++;
    if (!ok) bad++;
    console.log(
      (ok ? "OK  " : "BAD ") +
        String(n).padStart(2) +
        " " +
        l +
        (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 300))
    );
  };
  const OWN = ["screen-people.ts", "screen-person.ts", "lane-people.css", "lane-person.css"];
  async function page(w, h) {
    const pg = await b.newPage({ viewport: { width: w, height: h } });
    pg.setDefaultTimeout(6000);
    pg.on("pageerror", e => errs.push(w + " PAGEERROR " + String(e).slice(0, 200)));
    pg.on("console", m => {
      if (
        m.type() === "error" &&
        !/status of 40[49]/.test(m.text()) &&
        !(pg.__fails503 && /status of 503/.test(m.text()) && pg.__fails503--) &&
        !(pg.__cv500 && /status of 500/.test(m.text()) && pg.__cv500--) &&
        !(pg.__f500n && /status of 500/.test(m.text()) && pg.__f500n--)
      )
        errs.push(w + " " + m.text().slice(0, 200));
    });
    if (process.env.PCFILES)
      await pg.route(
        /\/app\/app\/ui\/(screen-people\.ts|screen-person\.ts|lane-people\.css|lane-person\.css)(\?|$)/,
        r => {
          const f = new URL(r.request().url()).pathname.split("/").pop();
          r.fulfill({
            body: fs.readFileSync(path.join(process.env.PCFILES, f), "utf8"),
            contentType: f.endsWith(".css") ? "text/css" : "text/javascript"
          });
        }
      );
    pg.__rich = new Set();
    pg.__req = [];
    pg.__files = {};
    pg.__html = false;
    pg.__delay = 0;
    pg.__fails = {};
    /* the two routes of the files, faked: a person's list (pg.__files[person]: a list, or "fail" for every answer, or a number of failed answers first) and a file's bytes */
    await pg.route(/\/api\/v3\/copy\/person\/files\?/, async r => {
      const who = new URL(r.request().url()).searchParams.get("person");
      if (pg.__delay) await new Promise(ok => setTimeout(ok, pg.__delay));
      if ((pg.__fails[who] || 0) > 0) {
        pg.__fails[who]--;
        return r.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ error: { code: "unavailable" } })
        });
      }
      r.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ files: pg.__files[who] || [] })
      });
    });
    pg.__f500 = new Set();
    pg.__fDelay = 0;
    pg.__fAsk = {};
    pg.__f500n = 0; /* person-download r1: a file id in pg.__f500 answers 500; pg.__fDelay holds every answer; pg.__fAsk counts the asks per id */
    await pg.route(/\/api\/v3\/copy\/person\/file\?/, async r => {
      const fid = new URL(r.request().url()).searchParams.get("id"),
        f = FILES5.concat(FILESLONG).find(x => x.id === fid);
      pg.__fAsk[fid] = (pg.__fAsk[fid] || 0) + 1;
      if (pg.__fDelay) await new Promise(ok => setTimeout(ok, pg.__fDelay));
      if (pg.__f500.has(fid))
        return r.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ error: { code: "internal" } })
        });
      if (!f)
        return r.fulfill({
          status: 404,
          contentType: "application/json",
          body: JSON.stringify({ error: { code: "not-found" } })
        });
      r.fulfill({
        status: 200,
        headers: {
          "content-type": f.type === "pdf" ? "application/pdf" : "application/octet-stream",
          "content-disposition": `inline; filename="${f.name}"`
        },
        body: bytesOf(f)
      });
    });
    await cvRoute(pg); /* person-cv r1 */
    pg.__ph = new Set();
    await photoRoute(pg); /* person-photos r1: a person in pg.__ph has photo set in the detail answer */
    await pg.route(/\/api\/v3\/copy\/person\?/, r => {
      const id = new URL(r.request().url()).searchParams.get("id"),
        a = fakePerson(id, pg.__rich.has(id), pg.__html);
      if (a.person) a.person.photo = pg.__ph.has(id) ? PHOTO_V : null;
      if (a.person && pg.__li) {
        delete a.person.linkedin;
        Object.assign(a.person, pg.__li);
      }
      r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(a) });
    });
    pg.__li =
      null; /* person-download r1: { linkedin, linkedinFrom } put on the person's answer (a key left out stays out) */
    pg.on("console", m => {
      if (m.type() === "error" && /status of 404/.test(m.text())) pg.__c404 = (pg.__c404 || 0) + 1;
    });
    pg.on("request", r => {
      const u = r.url();
      if (/\/api\/v3\//.test(u)) pg.__req.push(u.replace(/^https?:\/\/[^/]+/, ""));
    });
    return pg;
  }
  const ROWC = '.o01pp-page [data-t-row*=":"]:not(.o01pp-sk)';
  /* open the People page in real mode, open the person of line i in the panel, then the person's main page through "Full profile" */
  async function toMain(pg, i, rich) {
    await pg.goto(BASE + "?view=o01-people&chrome=0&real=1&nopdl=1", { waitUntil: "load" });
    await pg.waitForSelector(ROWC, { timeout: 12000 });
    const id = await pg.locator(ROWC).nth(i).getAttribute("data-t-row");
    if (rich) pg.__rich.add(id);
    await pg
      .locator(ROWC + " .who .t")
      .nth(i)
      .click();
    await pg.waitForSelector("aside.o01pp-pn .o01pp-hi, aside.o01pp-pn .o01pp-dnote", { timeout: 6000 });
    await pg.waitForTimeout(400);
    await pg.evaluate(() => window.moonshine.O01COPY.forget());
    pg.__req.length = 0;
    await pg.click("aside.o01pp-pn footer [data-pp-full]");
    await pg.waitForFunction(
      () => /v-o01-person/.test((document.querySelector("#view .scr") || {}).className || ""),
      null,
      { timeout: 6000 }
    );
    await pg.waitForTimeout(900);
    return id;
  }
  const card = (pg, t) =>
    pg.evaluate(t => {
      const s = [...document.querySelectorAll(".o01pn-main .o01pn-s")].find(
        x => (x.querySelector("h3") || {}).firstChild && x.querySelector("h3").firstChild.textContent.trim() === t
      );
      return s
        ? {
            text: s.innerText,
            rows: s.querySelectorAll(".o01pn-g").length,
            titles: [...s.querySelectorAll(".o01pn-g b")].map(x => x.textContent),
            smalls: [...s.querySelectorAll(".o01pc-job>small, .o01pn-g small")].map(x => x.textContent)
          }
        : null;
    }, t);
  for (const [w, h] of process.env.DLONLY === "1"
    ? []
    : [
        [1440, 900],
        [1280, 800]
      ]) {
    const pg = await page(w, h);
    let id;
    try {
      id = await toMain(pg, 0, true);
    } catch (e) {
      say(false, `${w}: the main page of a person of the copy opens from the panel`, String(e).slice(0, 160));
      await pg.close();
      continue;
    }
    const rq = pg.__req.slice();
    say(
      rq.some(u => u.startsWith("/api/v3/copy/person?id=")) && !rq.some(u => u.startsWith("/api/v3/crm/")),
      `5 ${w}: the main page asks the copy (/api/v3/copy/person?id=) and makes NO request to /api/v3/crm/`,
      rq
    );
    const ex = await card(pg, "Experience");
    say(
      !!ex &&
        ex.rows === 5 &&
        JSON.stringify(ex.titles.slice(0, 5)) ===
          JSON.stringify([
            "Invented Works Lead",
            "Invented Site Manager",
            "Invented Planner",
            "Invented Assistant",
            "Invented Trainee"
          ]),
      `5 ${w}: Experience lists every job, newest first`,
      ex
    );
    const cl = await pg.evaluate(() => {
      const c = document.querySelector('.o01pn-main .o01pc-cl[data-pc-key$=":j0"]');
      if (!c) return null;
      const p = c.querySelector(".o01pc-tx"),
        lh = parseFloat(getComputedStyle(p).lineHeight),
        b = c.querySelector("[data-pc-more]");
      return {
        lines: Math.round(p.clientHeight / lh),
        cut: p.scrollHeight > p.clientHeight + 1,
        more: !!b && !b.hidden && b.textContent
      };
    });
    let open = null;
    if (cl && cl.more) {
      await pg.click('.o01pn-main .o01pc-cl[data-pc-key$=":j0"] [data-pc-more]');
      await pg.waitForTimeout(400);
      open = await pg.evaluate(() => {
        const p = document.querySelector('.o01pn-main .o01pc-cl[data-pc-key$=":j0"] .o01pc-tx');
        return {
          cut: p.scrollHeight > p.clientHeight + 1,
          last: p.getBoundingClientRect().height,
          btn: document.querySelector('.o01pn-main .o01pc-cl[data-pc-key$=":j0"] [data-pc-more]').textContent
        };
      });
    }
    say(
      !!cl && cl.lines === 4 && cl.cut && cl.more === "more" && !!open && !open.cut && open.btn === "less",
      `5 ${w}: a job's description is cut at four lines with "more", which unfolds the whole text`,
      { cl, open }
    );
    const ed = await card(pg, "Education");
    say(
      !!ed &&
        ed.rows === 5 &&
        /Invented Master of Gates/.test(ed.text) &&
        /Invented Award of Anchors/.test(ed.text) &&
        /Invented training in site safety/.test(ed.text),
      `5 ${w}: Education lists the diplomas and the training text`,
      ed
    );
    const fl = await card(pg, "Files"),
      order = await pg.evaluate(() =>
        [...document.querySelectorAll(".o01pn-main .o01pn-s h3")].map(x => x.firstChild.textContent.trim())
      );
    say(
      !!fl && /3 CV files in the CRM/.test(fl.text) && order.indexOf("Files") === order.indexOf("Experience") + 1,
      `5 ${w}: the Files card, right under Experience, says "3 CV files in the CRM" (person-files r1: was after Education)`,
      { fl, order }
    );
    const sm = ((ex && ex.smalls) || []).join(" | ");
    say(
      /March 2021 to June 2023/.test(sm) &&
        /2019 to 2021/.test(sm) &&
        /Since May 2024/.test(sm) &&
        /September 2016 to December 2018/.test(sm),
      `6 ${w}: dates read "March 2021 to June 2023", "2019 to 2021", "Since May 2024"`,
      sm
    );
    if (process.env.SHOTS) {
      await pg.evaluate(() => {
        document.querySelector("#view .scr").scrollTop = 0;
      });
      await pg.waitForTimeout(300);
      await pg.screenshot({ path: path.join(process.env.SHOTS, `main-${w}.png`) });
      const y = await pg.evaluate(() => {
        const s = [...document.querySelectorAll(".o01pn-main .o01pn-s h3")].find(x => /Education/.test(x.textContent));
        s.scrollIntoView({ block: "start" });
        return 1;
      });
      await pg.waitForTimeout(300);
      await pg.screenshot({ path: path.join(process.env.SHOTS, `main-${w}-education.png`) });
    }
    /* a person with no job */
    try {
      await toMain(pg, 1, false);
      const e0 = await card(pg, "Experience");
      say(
        !!e0 && e0.rows === 0 && /Not stated/.test(e0.text),
        `5 ${w}: a person with no job shows "Not stated" in Experience`,
        e0
      );
    } catch (e) {
      say(false, `5 ${w}: a person with no job shows "Not stated" in Experience`, String(e).slice(0, 160));
    }
    await pg.close();
  }
  /* ===== person-files r1 (lane person-files, 6 Dec): the Files block on the main page and the side panel, the two routes faked (FILES2, FILES5, tinyPdf) ===== */
  const SH = process.env.SHOTS;
  async function people(pg) {
    await pg.goto(BASE + "?view=o01-people&chrome=0&real=1&nopdl=1", { waitUntil: "load" });
    await pg.waitForSelector(ROWC, { timeout: 12000 });
    await pg.waitForTimeout(300);
  }
  async function toMainF(pg, i, files) {
    await people(pg);
    const id = await pg.locator(ROWC).nth(i).getAttribute("data-t-row");
    pg.__rich.add(id);
    pg.__files[id] = files;
    await pg
      .locator(ROWC + " .who .t")
      .nth(i)
      .click();
    await pg.waitForSelector("aside.o01pp-pn .o01pp-hi", { timeout: 6000 });
    await pg.waitForTimeout(300);
    await pg.click("aside.o01pp-pn footer [data-pp-full]");
    await pg.waitForFunction(
      () => /v-o01-person/.test((document.querySelector("#view .scr") || {}).className || ""),
      null,
      { timeout: 6000 }
    );
    return id;
  }
  const lines = (pg, scope) =>
    pg.evaluate(
      sc =>
        [...document.querySelectorAll(sc + " .o01fl-ln")].map(l => ({
          id: l.dataset.flOpen,
          name: l.title,
          lab: (l.querySelector(".o01fl-lb") || {}).textContent || "",
          nameOp: l.querySelector(".o01fl-nm") ? +getComputedStyle(l.querySelector(".o01fl-nm")).opacity : -1,
          meta: (l.querySelector("small") || {}).textContent,
          endIn: (() => {
            const b = l.querySelector(".o01fl-nm .b"),
              r = l.getBoundingClientRect();
            if (!b) return false;
            const q = b.getBoundingClientRect();
            return q.right <= r.right + 0.5 && q.width > 0;
          })()
        })),
      scope
    );
  /* person-download r1: PowerPoint first, then PDF, then Word; a PowerPoint file reads "Competence file" (FILES3 in the route's order: PDF, Word, PowerPoint) */
  const META = {
    pdf: "PDF · 184 KB · 3 Nov 2026",
    docx: "Word · 1.2 MB · 14 Jun 2025",
    pptx: "PowerPoint · 3.2 MB · 8 Mar 2024"
  };
  const SORTED3 = [FILES3[2], FILES3[0], FILES3[1]];
  const same = (L, F, labs) =>
    L.length === F.length &&
    F.every((f, i) => L[i].name === f.name && L[i].meta === META[f.type] && L[i].lab === labs[i] && L[i].endIn);
  const two = L => same(L, FILES2, ["CV", "Competence file"]),
    three = L => same(L, SORTED3, ["Competence file", "CV", "Competence file 2"]);
  const viewerState = pg =>
    pg.evaluate(() => {
      const ov = document.querySelector(".o01fl-ov");
      if (!ov) return { ov: false };
      const r = ov.getBoundingClientRect(),
        bd = getComputedStyle(ov, "::backdrop"),
        pgs = ov.querySelectorAll(".ned-page[data-rendered='1'] canvas").length;
      return {
        ov: true,
        open: ov.matches(":popover-open") || ov.classList.contains("o01fl-ovf"),
        cover:
          Math.round(r.left) <= 0 &&
          Math.round(r.top) <= 0 &&
          Math.round(r.right) >= innerWidth &&
          Math.round(r.bottom) >= innerHeight,
        blur: /blur/.test(bd.backdropFilter || bd.webkitBackdropFilter || getComputedStyle(ov).backdropFilter || ""),
        dark: /rgba\(15, 17, 21, 0\.5\)|rgba\(\d+, \d+, \d+, 0\.[1-9]/.test(
          bd.backgroundColor || getComputedStyle(ov).backgroundColor
        ),
        pages: pgs,
        of: (ov.querySelector("[data-pm]") || {}).textContent || "",
        vm: (ov.querySelector(".ned-vm") || {}).innerText || "",
        dl: !!ov.querySelector(".ned-vm [data-vd]")
      };
    });
  for (const [w, h] of [
    [1440, 900],
    [1280, 800]
  ]) {
    const pg = await page(w, h);
    /* B1, B3, B6: the main page of a person with 2 files (the history holds one HTML text) */
    let id = null;
    pg.__html = true;
    try {
      id = await toMainF(pg, 0, FILES3);
      await pg.waitForSelector(".o01pn-main .o01fl-ln", { timeout: 5000 });
    } catch (e) {
      /* red: no block */
    }
    const L1 = await lines(pg, ".o01pn-main"),
      ord = await pg.evaluate(() =>
        [...document.querySelectorAll(".o01pn-main .o01pn-s h3")].map(x => x.firstChild.textContent.trim())
      ),
      cn = await pg.evaluate(() => {
        const c = document.querySelector(".o01pn-main [data-fl-sec] h3 .cntb");
        return c && !c.hidden ? c.textContent : "";
      });
    let hov = null;
    try {
      await pg.hover(`.o01pn-main [data-fl-open="${FILES3[1].id}"]`);
      await pg.waitForTimeout(300);
      hov = (await lines(pg, ".o01pn-main")).map(x => x.nameOp);
      await pg.mouse.move(5, 5);
      await pg.waitForTimeout(250);
    } catch (e) {
      hov = String(e).slice(0, 80);
    }
    say(
      three(L1) &&
        L1.every(x => x.nameOp === 0) &&
        Array.isArray(hov) &&
        hov[2] === 1 &&
        hov[0] === 0 &&
        ord.indexOf("Files") === ord.indexOf("Experience") + 1 &&
        cn === "3",
      `B1 ${w}: the main page lists 3 files under Experience, PowerPoint first (person-download r1): the label as main text (Competence file, CV, Competence file 2), kind (PDF, Word, PowerPoint), size, date; the file name shows only on hover`,
      { L1, hov, ord, cn }
    );
    if (SH) {
      await pg.evaluate(() => {
        const s = document.querySelector(".o01pn-main [data-fl-sec]");
        if (s) s.scrollIntoView({ block: "center" });
      });
      await pg.waitForTimeout(300);
      await pg.screenshot({ path: path.join(SH, `files-main-${w}.png`) });
    }
    let v1 = null,
      v2 = null,
      v3 = null,
      foc = null;
    try {
      await pg.click(`.o01pn-main [data-fl-open="${FILES2[0].id}"]`);
      await pg.waitForSelector(".o01fl-ov .ned-page[data-rendered='1'] canvas", { timeout: 8000 });
      await pg.waitForTimeout(250);
      v1 = await viewerState(pg);
      if (SH) await pg.screenshot({ path: path.join(SH, `files-viewer-pdf-${w}.png`) });
      await pg.keyboard.press("Escape");
      await pg.waitForTimeout(450);
      v2 = await viewerState(pg);
      foc = await pg.evaluate(
        () =>
          (document.activeElement && document.activeElement.dataset && document.activeElement.dataset.flOpen) ||
          (document.activeElement || {}).tagName
      );
      await pg.click(`.o01pn-main [data-fl-open="${FILES2[1].id}"]`);
      await pg.waitForSelector(".o01fl-ov .ned-vm", { timeout: 6000 });
      await pg.waitForTimeout(600); /* the viewer's own entry motion ends first */
      v3 = await viewerState(pg);
      if (SH) await pg.screenshot({ path: path.join(SH, `files-viewer-word-${w}.png`) });
      await pg.keyboard.press("Escape");
      await pg.waitForTimeout(400);
    } catch (e) {
      v1 = v1 || String(e).slice(0, 120);
    }
    const scr = await pg.evaluate(() => (document.querySelector("#view .scr") || {}).className || "");
    say(
      !!v1 &&
        v1.ov &&
        v1.open &&
        v1.cover &&
        v1.blur &&
        v1.dark &&
        v1.pages >= 1 &&
        v1.of === "1" &&
        !!v2 &&
        !v2.ov &&
        foc === FILES2[0].id &&
        /v-o01-person/.test(scr),
      `B3 ${w}: a PDF line opens the app's viewer with page 1 drawn over a darkened, blurred backdrop on the whole window; Escape closes it and the focus is back on the line`,
      { v1, v2, foc }
    );
    let v4 = null;
    try {
      await pg.click(`.o01pn-main [data-fl-open="${FILES3[2].id}"]`);
      await pg.waitForSelector(".o01fl-ov .ned-vm", { timeout: 6000 });
      await pg.waitForTimeout(600);
      v4 = await viewerState(pg);
      if (SH) await pg.screenshot({ path: path.join(SH, `files-viewer-pptx-${w}.png`) });
      await pg.keyboard.press("Escape");
      await pg.waitForTimeout(400);
    } catch (e) {
      v4 = String(e).slice(0, 100);
    }
    say(
      !!v4 && v4.ov && /This PowerPoint could not be shown here\. Download it to read it\./.test(v4.vm) && v4.dl,
      `B3 ${w}: a PowerPoint line whose bytes are not a real file shows the viewer's line "This PowerPoint could not be shown here. Download it to read it." with Download`,
      v4
    );
    say(
      !!v3 &&
        v3.ov &&
        /This Word file could not be shown here\. Download it to read it\./.test(v3.vm) &&
        v3.dl &&
        /v-o01-person/.test(await pg.evaluate(() => (document.querySelector("#view .scr") || {}).className || "")),
      `B3 ${w}: a Word line whose bytes are not a real file shows the viewer's line "This Word file could not be shown here. Download it to read it." with Download`,
      v3
    );
    let hx = null;
    try {
      await pg.click('[data-pn-tab="conv"]');
      await pg.waitForTimeout(400);
      hx = await pg.evaluate(() => {
        const p = [...document.querySelectorAll(".o01pn-main .o01pn-msg p")].find(x => /invented/.test(x.textContent));
        return p ? { t: p.innerText, tags: p.children.length } : null;
      });
    } catch (e) {
      hx = String(e).slice(0, 100);
    }
    say(
      !!hx &&
        hx.tags === 0 &&
        !/[<>]|&amp;/.test(hx.t) &&
        hx.t === "Sent the invented brief & the dates.\nWaiting for an answer.\nCall on Monday.",
      `B6 ${w}: on the main page a CRM history line shows plain text, its lines kept, no tag`,
      hx
    );
    /* B5: the list arrives 900 ms after the page: the block holds its place, nothing under it moves */
    pg.__html = false;
    pg.__delay = 900;
    let ls = null;
    try {
      await toMainF(pg, 0, FILES2);
      await pg.waitForSelector(".o01pn-main .o01fl-sk", { timeout: 3000 });
      const y0 = await pg.evaluate(() => {
        window.__ls = 0;
        new PerformanceObserver(l =>
          l.getEntries().forEach(e => {
            if (!e.hadRecentInput) window.__ls += e.value;
          })
        ).observe({ type: "layout-shift" });
        const e = [...document.querySelectorAll(".o01pn-main .o01pn-s h3")].find(x => /Education/.test(x.textContent));
        return Math.round(e.getBoundingClientRect().top * 10) / 10;
      });
      if (SH) await pg.screenshot({ path: path.join(SH, `files-loading-${w}.png`) });
      await pg.waitForSelector(".o01pn-main .o01fl-ln", { timeout: 4000 });
      await pg.waitForTimeout(300);
      ls = await pg.evaluate(y0 => {
        const e = [...document.querySelectorAll(".o01pn-main .o01pn-s h3")].find(x => /Education/.test(x.textContent));
        return {
          y0,
          y1: Math.round(e.getBoundingClientRect().top * 10) / 10,
          cls: Math.round(window.__ls * 1000) / 1000
        };
      }, y0);
    } catch (e) {
      ls = String(e).slice(0, 120);
    }
    say(
      !!ls && ls.y0 === ls.y1 && ls.cls === 0,
      `B5 ${w}: while the list loads two skeleton lines hold the block's place; when it arrives the card under it does not move (layout shift 0)`,
      ls
    );
    pg.__delay = 0;
    /* B2: the side panel, 2 files then 5 files; a PDF opened from the panel closes with Escape and the panel stays */
    await people(pg);
    const idA = await pg.locator(ROWC).nth(0).getAttribute("data-t-row"),
      idB = await pg.locator(ROWC).nth(1).getAttribute("data-t-row"),
      idC = await pg.locator(ROWC).nth(2).getAttribute("data-t-row"),
      idD = await pg.locator(ROWC).nth(3).getAttribute("data-t-row");
    [idA, idB, idC, idD].forEach(x => pg.__rich.add(x));
    pg.__files[idA] = FILES3;
    pg.__files[idB] = FILES5;
    pg.__files[idC] = [];
    pg.__files[idD] = FILES2;
    pg.__fails[idD] = 1;
    pg.__fails503 = 1; /* the one 503 is the test's own answer */
    const openRow = async i => {
      await pg
        .locator(ROWC + " .who .t")
        .nth(i)
        .click();
      await pg.waitForSelector("aside.o01pp-pn .o01pp-hi", { timeout: 6000 });
      await pg.waitForTimeout(600);
    };
    const labs = () =>
      pg.evaluate(() =>
        [...document.querySelectorAll("aside.o01pp-pn .o01lab")].map(x => x.firstChild.textContent.trim())
      );
    await openRow(0);
    const P2 = await lines(pg, "aside.o01pp-pn"),
      lb = await labs();
    say(
      three(P2) && lb.indexOf("Files") === lb.indexOf("CRM") + 1,
      `B2 ${w}: the side panel lists the 3 files (PowerPoint first) after the CRM record: label, kind, size, date`,
      { P2, lb }
    );
    if (SH) {
      await pg.evaluate(() => {
        const b = document.querySelector("aside.o01pp-pn [data-fl-panel]");
        if (b) b.scrollIntoView({ block: "center" });
      });
      await pg.waitForTimeout(250);
      await pg.screenshot({ path: path.join(SH, `files-panel-${w}.png`) });
    }
    let pv = null;
    try {
      await pg.click(`aside.o01pp-pn [data-fl-open="${FILES2[0].id}"]`);
      await pg.waitForSelector(".o01fl-ov .ned-page[data-rendered='1'] canvas", { timeout: 8000 });
      const a = await viewerState(pg);
      await pg.keyboard.press("Escape");
      await pg.waitForTimeout(450);
      pv = {
        a: a.ov && a.cover && a.pages >= 1,
        gone: !(await viewerState(pg)).ov,
        panel: await pg.locator("aside.o01pp-pn").count(),
        foc: await pg.evaluate(
          () =>
            (document.activeElement && document.activeElement.dataset && document.activeElement.dataset.flOpen) || ""
        )
      };
    } catch (e) {
      pv = String(e).slice(0, 120);
    }
    say(
      !!pv && pv.a && pv.gone && pv.panel === 1 && pv.foc === FILES2[0].id,
      `B2/B3 ${w}: from the panel a PDF opens in the viewer; Escape closes only the viewer (the panel stays) and the focus is back on the line`,
      pv
    );
    await openRow(1);
    const P5 = await lines(pg, "aside.o01pp-pn"),
      all = await pg.evaluate(() => (document.querySelector("aside.o01pp-pn [data-fl-all]") || {}).textContent || "");
    let P5b = [];
    try {
      await pg.click("aside.o01pp-pn [data-fl-all]");
      await pg.waitForTimeout(350);
      P5b = await lines(pg, "aside.o01pp-pn");
    } catch (e) {
      /* red */
    }
    say(
      P5.length === 3 &&
        all.trim() === "Show all 5" &&
        P5b.length === 5 &&
        P5b[4].name === FILES5[4].name &&
        JSON.stringify(P5b.map(x => x.lab)) ===
          JSON.stringify(["Competence file", "CV", "CV 2", "Competence file 2", "CV 3"]),
      `B2 ${w}: 5 files show 3 and "Show all 5", which unfolds the 5 in place (PowerPoint, PDF, Word); two files of one label are numbered (CV, CV 2, CV 3)`,
      { n: P5.length, all, after: P5b.map(x => x.lab) }
    );
    /* B4: no file; a failed read, then Try again */
    await openRow(2);
    const none = await pg.evaluate(() => {
      const e = document.querySelector("aside.o01pp-pn .o01fl .o01fl-none");
      return e ? e.innerText + (document.querySelector("aside.o01pp-pn .o01fl-ln") ? " +lines" : "") : "";
    });
    if (SH) {
      await pg.evaluate(() => {
        const b = document.querySelector("aside.o01pp-pn [data-fl-panel]");
        if (b) b.scrollIntoView({ block: "center" });
      });
      await pg.waitForTimeout(250);
      await pg.screenshot({ path: path.join(SH, `files-empty-${w}.png`) });
    }
    say(
      /^No file for this person yet\.$/.test(none.trim()),
      `B4 ${w}: a person with no file shows the muted line "No file for this person yet."`,
      none
    );
    await openRow(3);
    const fail = await pg.evaluate(() => (document.querySelector("aside.o01pp-pn .o01fl") || {}).innerText || "");
    if (SH) {
      await pg.evaluate(() => {
        const b = document.querySelector("aside.o01pp-pn [data-fl-panel]");
        if (b) b.scrollIntoView({ block: "center" });
      });
      await pg.waitForTimeout(250);
      await pg.screenshot({ path: path.join(SH, `files-failed-${w}.png`) });
    }
    let after = [];
    try {
      await pg.click("aside.o01pp-pn [data-fl-retry]");
      await pg.waitForSelector("aside.o01pp-pn .o01fl-ln", { timeout: 4000 });
      after = await lines(pg, "aside.o01pp-pn");
    } catch (e) {
      /* red */
    }
    say(
      /Files could not be read\./.test(fail) && /Try again/.test(fail) && two(after),
      `B4 ${w}: a failed read shows "Files could not be read." with Try again, which works on the second answer`,
      { fail, after: after.length }
    );
    await pg.close();
  }
  /* ===== person-photos r1 (lane person-photos, 6 Dec): the picture in the circle of the main page's header ===== */
  const circ = pg =>
    pg.evaluate(() => {
      const c = document.querySelector(".o01pn-id > .av");
      if (!c) return null;
      const i = c.querySelector("img"),
        r = c.getBoundingClientRect();
      return {
        img: !!i,
        src: i ? i.getAttribute("src") || "" : "",
        on: !!i && i.classList.contains("on") && i.complete && i.naturalWidth > 0,
        letters: [...c.childNodes]
          .filter(n => n.nodeType === 3)
          .map(n => n.textContent)
          .join("")
          .trim(),
        box: [Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10, Math.round(r.left), Math.round(r.top)],
        fit: i ? getComputedStyle(i).objectFit + " " + getComputedStyle(i).objectPosition : "",
        alt: i ? i.getAttribute("alt") : null,
        broken: !!i && i.complete && i.naturalWidth === 0
      };
    });
  for (const [w, h] of [
    [1440, 900],
    [1280, 800]
  ]) {
    const pg = await page(w, h);
    const go = async (i, photo) => {
      await people(pg);
      const id = await pg.locator(ROWC).nth(i).getAttribute("data-t-row");
      pg.__rich.add(id);
      if (photo) pg.__ph.add(id);
      await pg
        .locator(ROWC + " .who .t")
        .nth(i)
        .click();
      await pg.waitForSelector("aside.o01pp-pn .o01pp-hi", { timeout: 6000 });
      await pg.waitForTimeout(300);
      await pg.click("aside.o01pp-pn footer [data-pp-full]");
      await pg.waitForFunction(
        () => /v-o01-person/.test((document.querySelector("#view .scr") || {}).className || ""),
        null,
        { timeout: 6000 }
      );
      return id;
    };
    /* B3 + B5: with a picture; the answer is held 700 ms so the circle can be read before and after it arrives */
    let a = null,
      b0 = null,
      id = null;
    try {
      pg.__phDelay = 700;
      id = await go(0, true);
      await pg.waitForSelector(".o01pn-id > .av img", { timeout: 4000 });
      b0 = await circ(pg);
      await pg.waitForFunction(
        () => {
          const i = document.querySelector(".o01pn-id > .av img");
          return i && i.classList.contains("on");
        },
        null,
        { timeout: 4000 }
      );
      await pg.waitForTimeout(250);
      a = await circ(pg);
    } catch (e) {
      a = a || String(e).slice(0, 120);
    }
    pg.__phDelay = 0;
    const want = "/api/v3/copy/person/photo?person=" + encodeURIComponent(id || "") + "&v=" + PHOTO_V;
    say(
      !!a &&
        a.img &&
        a.on &&
        a.src === want &&
        a.alt === "" &&
        /cover/.test(a.fit) &&
        /50% 30%/.test(a.fit) &&
        !!a.letters,
      `PH-B3 ${w}: main page, a person with a picture: an image in the header circle at "${want.replace(/person=[^&]+/, "person=<id>")}", cover, centred high, empty alt, the letters under it`,
      a
    );
    say(
      !!b0 &&
        !!a &&
        typeof a === "object" &&
        !b0.on &&
        JSON.stringify(b0.box) === JSON.stringify(a.box) &&
        !!b0.letters,
      `PH-B5 ${w}: main page, the circle's box is the same before and after the picture arrives (letters shown meanwhile)`,
      { b0, a }
    );
    if (SH) {
      await pg.evaluate(() => {
        document.querySelector("#view .scr").scrollTop = 0;
      });
      await pg.waitForTimeout(200);
      await pg.screenshot({
        path: path.join(SH, `photo-main-with-${w}.png`),
        clip: { x: 0, y: 0, width: w, height: 300 }
      });
    }
    let n0 = null;
    try {
      await go(1, false);
      await pg.waitForTimeout(400);
      n0 = await circ(pg);
    } catch (e) {
      n0 = String(e).slice(0, 120);
    }
    say(
      !!n0 && !n0.img && !!n0.letters,
      `PH-B3 ${w}: main page, a person without a picture: the letters and no image element`,
      n0
    );
    if (SH)
      await pg.screenshot({
        path: path.join(SH, `photo-main-without-${w}.png`),
        clip: { x: 0, y: 0, width: w, height: 300 }
      });
    /* B4: the picture answers 404 */
    let f = null;
    try {
      const id3 = await people(pg).then(() => pg.locator(ROWC).nth(2).getAttribute("data-t-row"));
      pg.__ph404.add(id3);
      await go(2, true);
      await pg.waitForTimeout(900);
      f = await circ(pg);
      f.asked = pg.__phAsk.includes(id3);
    } catch (e) {
      f = String(e).slice(0, 120);
    }
    say(
      !!f && f.asked && !f.img && !f.broken && !!f.letters,
      `PH-B4 ${w}: a picture that answers 404 leaves the letters and no image (no broken mark)`,
      f
    );
    await pg.close();
  }
  /* ===== person-cv r1 (lane person-cv, 6 Dec): the block "CV" on the main page, right above "Files" ===== */
  const cvSee = pg =>
    pg.evaluate(() => {
      const sec = document.querySelector(".o01pn-main .o01cv"),
        hs = [...document.querySelectorAll(".o01pn-main .o01pn-s h3")].map(h => h.firstChild.textContent.trim());
      if (!sec)
        return {
          sec: false,
          hs,
          sk: document.querySelectorAll(".o01cv-sk").length,
          files: !!document.querySelector(".o01pn-main [data-fl-sec]")
        };
      const t = s => [...sec.querySelectorAll(s)].map(e => e.textContent.trim());
      return {
        sec: true,
        hs,
        role: (sec.querySelector(".o01cv-role") || {}).textContent || "",
        heads: [...sec.querySelectorAll(".o01cv-h")].map(h => h.firstChild.textContent.trim()),
        langs: t(".o01cv-part:has(> .o01cv-h) .o01cv-chips .chip:not(.o01cv-plus)").slice(0, 3),
        chips: [...sec.querySelectorAll(".o01cv-part")].map(p => p.querySelectorAll(".chip:not(.o01cv-plus)").length),
        plus: t(".o01cv-plus"),
        jobs: t(".o01cv-job > b"),
        all: t(".o01cv-all"),
        edu: sec.querySelectorAll(".o01cv-part")[sec.querySelectorAll(".o01cv-part").length - 2] ? 0 : 0,
        lines: [...sec.querySelectorAll(".o01cv-lines")].map(l => l.querySelectorAll("p").length),
        of: t("[data-cv-of]"),
        from: t(".o01cv-from"),
        sk: document.querySelectorAll(".o01cv-sk").length
      };
    });
  for (const [w, h] of [
    [1440, 900],
    [1280, 800]
  ]) {
    const pg = await page(w, h);
    const goCv = async (i, recs, files) => {
      await people(pg);
      const id = await pg.locator(ROWC).nth(i).getAttribute("data-t-row");
      pg.__rich.add(id);
      pg.__files[id] = files || FILES3;
      pg.__cv[id] = recs;
      await pg
        .locator(ROWC + " .who .t")
        .nth(i)
        .click();
      await pg.waitForSelector("aside.o01pp-pn .o01pp-hi", { timeout: 6000 });
      await pg.waitForTimeout(300);
      await pg.click("aside.o01pp-pn footer [data-pp-full]");
      await pg.waitForFunction(
        () => /v-o01-person/.test((document.querySelector("#view .scr") || {}).className || ""),
        null,
        { timeout: 6000 }
      );
      await pg.waitForTimeout(700);
      return id;
    };
    /* B1 */
    let id1 = null,
      a = null;
    try {
      id1 = await goCv(0, [CV1]);
      a = await cvSee(pg);
    } catch (e) {
      a = String(e).slice(0, 120);
    }
    const order = a && a.hs ? a.hs.indexOf("Files") - a.hs.indexOf("CV") : null;
    say(
      !!a &&
        a.sec &&
        order === 1 &&
        /First: invented site lead/.test(a.role) &&
        JSON.stringify(a.langs) === '["French · Native","Dutch · Fluent","English"]' &&
        a.chips.includes(12) &&
        JSON.stringify(a.plus) === '["+3"]' &&
        a.jobs.length === 5 &&
        JSON.stringify(a.all) === '["Show all 7"]' &&
        JSON.stringify(a.lines) === "[2,2]" &&
        a.of.length === 0 &&
        /Read from cv_10234_1\.pdf/.test(a.from[0] || ""),
      `CV-B1 ${w}: one record: the block "CV" right above Files: role, language chips "French · Native", 12 tool chips and "+3", 5 jobs and "Show all 7", education and certifications; no switch`,
      a
    );
    if (SH) {
      await pg.evaluate(() => {
        const s = document.querySelector(".o01pn-main .o01cv");
        if (s) s.scrollIntoView({ block: "start" });
      });
      await pg.waitForTimeout(250);
      await pg.screenshot({ path: path.join(SH, `cv-one-${w}.png`) });
    }
    /* B2: More, then Show all, the clicked line kept in place; and +3 opens the other tools */
    let m = null;
    try {
      const y = sel => pg.evaluate(s => Math.round(document.querySelector(s).getBoundingClientRect().top), sel);
      await pg.evaluate(() =>
        document.querySelector('.o01cv-job[data-cv-job="0"]').scrollIntoView({ block: "center" })
      );
      await pg.waitForTimeout(150); /* in view first: a click on a line out of view scrolls the page by itself */
      const y0 = await y('.o01cv-job[data-cv-job="0"] > b');
      await pg.click('.o01cv-job[data-cv-job="0"] [data-pc-more]');
      await pg.waitForTimeout(400);
      const y1 = await y('.o01cv-job[data-cv-job="0"] > b');
      const open = await pg.evaluate(() => {
        const p = document.querySelector('.o01cv-job[data-cv-job="0"] .o01pc-tx'),
          b = document.querySelector('.o01cv-job[data-cv-job="0"] [data-pc-more]');
        return { cut: p.scrollHeight > p.clientHeight + 1, last: /Fifth line/.test(p.innerText), btn: b.textContent };
      });
      if (SH) await pg.screenshot({ path: path.join(SH, `cv-more-${w}.png`) });
      await pg.locator(".o01cv-all").scrollIntoViewIfNeeded();
      await pg.waitForTimeout(150);
      const y2 = await y('.o01cv-job[data-cv-job="4"] > b');
      await pg.click(".o01cv-all");
      await pg.waitForTimeout(400);
      const y3 = await y('.o01cv-job[data-cv-job="4"] > b'),
        n7 = await pg.locator(".o01cv-job").count();
      await pg.click(".o01cv-plus");
      await pg.waitForTimeout(300);
      const tools = await pg.evaluate(() =>
        [...document.querySelectorAll(".o01cv-part")].map(p => p.querySelectorAll(".chip").length).find(n => n >= 12)
      );
      m = { y0, y1, open, y2, y3, n7, tools };
    } catch (e) {
      m = String(e).slice(0, 140);
    }
    say(
      !!m &&
        typeof m === "object" &&
        m.y0 === m.y1 &&
        !m.open.cut &&
        m.open.last &&
        m.open.btn === "Less" &&
        m.y2 === m.y3 &&
        m.n7 === 7 &&
        m.tools === 15,
      `CV-B2 ${w}: "More" opens a description in place and "Show all 7" the other jobs, each clicked line at the same height; "+3" shows the 15 tools`,
      m
    );
    /* B6: "Read from" opens that file in the viewer, as a Files line does */
    let v = null;
    try {
      await pg.click(".o01cv-from");
      await pg.waitForSelector(".o01fl-ov .ned-page[data-rendered='1'] canvas", { timeout: 8000 });
      v = { open: await pg.evaluate(() => (document.querySelector(".o01fl-ov .ned-vt b") || {}).textContent || "") };
      await pg.keyboard.press("Escape");
      await pg.waitForTimeout(400);
      v.gone = (await pg.locator(".o01fl-ov").count()) === 0;
    } catch (e) {
      v = String(e).slice(0, 120);
    }
    say(
      !!v && v.open === "cv_10234_1.pdf" && v.gone,
      `CV-B6 ${w}: "Read from cv_10234_1.pdf" opens that file in the viewer (page drawn); Escape closes it`,
      v
    );
    /* B8: asked once for the person in this visit, after tab switches and redraws */
    try {
      await pg.click('[data-pn-tab="record"]');
      await pg.waitForTimeout(200);
      await pg.click('[data-pn-tab="profile"]');
      await pg.waitForTimeout(300);
    } catch (e) {
      /* counted below */
    }
    say(
      pg.__cvAsk[id1] === 1 && (await pg.locator(".o01pn-main .o01cv").count()) === 1,
      `CV-B8 ${w}: the CV route was asked once for the person in this visit (a tab switch and back draw it from memory)`,
      { asked: pg.__cvAsk[id1] }
    );
    /* B3: three records */
    let s3 = null;
    try {
      await goCv(1, CV3);
      const r0 = await cvSee(pg);
      if (SH) {
        await pg.evaluate(() => {
          const s = document.querySelector(".o01pn-main .o01cv");
          if (s) s.scrollIntoView({ block: "start" });
        });
        await pg.waitForTimeout(250);
        await pg.screenshot({ path: path.join(SH, `cv-three-${w}.png`) });
      }
      await pg.click('.o01cv [data-cv-step="1"]');
      await pg.waitForTimeout(300);
      const r1 = await cvSee(pg);
      await pg.click('.o01cv [data-cv-step="-1"]');
      await pg.waitForTimeout(300);
      const r2 = await cvSee(pg);
      s3 = { a: [r0.of, r0.jobs[0]], b: [r1.of, r1.jobs[0], r1.jobs.length, r1.from], c: [r2.of, r2.jobs[0]] };
    } catch (e) {
      s3 = String(e).slice(0, 120);
    }
    say(
      !!s3 &&
        typeof s3 === "object" &&
        s3.a[0][0] === "CV 1 of 3" &&
        /^First role 0/.test(s3.a[1]) &&
        s3.b[0][0] === "CV 2 of 3" &&
        /^Second role 0/.test(s3.b[1]) &&
        s3.b[2] === 3 &&
        /dc_10234_2\.docx/.test(s3.b[3][0] || "") &&
        s3.c[0][0] === "CV 1 of 3" &&
        /^First role 0/.test(s3.c[1]),
      `CV-B3 ${w}: three records: "CV 1 of 3"; next shows the second record's own jobs and file; previous comes back`,
      s3
    );
    /* B4: no record, 500, 404 */
    for (const [k, rec] of [
      ["no record", []],
      ["500", 500],
      ["404", 404]
    ]) {
      let r = null;
      if (rec === 500) pg.__cv500 = 1; /* the one 500 is the test's own answer */
      pg.__cvDelay = 400; /* past the 150 ms of the skeleton: it must show, then leave nothing */
      try {
        await goCv(2, rec);
        r = await cvSee(pg);
      } catch (e) {
        r = String(e).slice(0, 120);
      }
      pg.__cvDelay = 0;
      say(
        !!r && typeof r === "object" && !r.sec && !r.hs.includes("CV") && r.sk === 0 && r.files,
        `CV-B4 ${w}: ${k}: no block, no heading, no skeleton left; the Files block as today`,
        r
      );
    }
    /* B5: parts with nothing draw no heading */
    {
      let r = null;
      try {
        await goCv(3, [CVBARE]);
        r = await cvSee(pg);
      } catch (e) {
        r = String(e).slice(0, 120);
      }
      say(
        !!r && r.sec && JSON.stringify(r.heads) === '["Experience"]' && r.plus.length === 0,
        `CV-B5 ${w}: a record with no languages, tools, education or certifications draws only its Experience heading`,
        r && r.heads
      );
    }
    /* B9: a 90-character role and a 60-character employer: no line of the block leaves its box */
    {
      let r = null;
      try {
        await goCv(4, [CVLONG]);
        r = await pg.evaluate(() => {
          const sec = document.querySelector(".o01pn-main .o01cv"),
            S = sec.getBoundingClientRect(),
            out = [];
          sec.querySelectorAll("*").forEach(e => {
            const b = e.getBoundingClientRect();
            if (
              b.width &&
              (b.right > S.right + 0.5 ||
                (e.scrollWidth > e.clientWidth + 1 &&
                  getComputedStyle(e).overflowX === "visible" &&
                  e.children.length === 0))
            )
              out.push((e.className || e.tagName).toString().slice(0, 30));
          });
          return {
            role: (sec.querySelector(".o01cv-role") || {}).textContent.length,
            org: (sec.querySelector(".o01cv-job > b") || {}).textContent,
            out
          };
        });
      } catch (e) {
        r = String(e).slice(0, 120);
      }
      say(
        !!r && r.role >= 90 && r.out.length === 0,
        `CV-B9 ${w}: a ${r && r.role}-character role and a 60-character employer: no line of the block overflows its box`,
        r
      );
    }
    await pg.close();
  }
  /* Real mode, the routes faked (invented files, invented bytes). ===== */
  const dlRows = (pg, sc) =>
    pg.evaluate(
      sc =>
        [...document.querySelectorAll(sc + " .o01fl-row")].map(r => {
          const l = r.querySelector(".o01fl-ln"),
            d = r.querySelector("[data-fl-dl]"),
            R = r.getBoundingClientRect(),
            D = d ? d.getBoundingClientRect() : null;
          return {
            id: l && l.dataset.flOpen,
            name: l && l.title,
            lab: (r.querySelector(".o01fl-lb") || {}).textContent || "",
            meta: (r.querySelector("small") || {}).textContent || "",
            dl: !!d && d.dataset.flDl === (l && l.dataset.flOpen),
            aria: d ? d.getAttribute("aria-label") : "",
            tip: d ? d.getAttribute("data-tip") : "",
            inRow: !!D && D.width > 0 && D.right <= R.right + 0.5 && D.left >= R.left,
            ic: !!d && !!d.querySelector(".o01dl-a svg")
          };
        }),
      sc
    );
  const grab = async (pg, act) => {
    const [d] = await Promise.all([pg.waitForEvent("download", { timeout: 6000 }), act()]);
    const p = await d.path();
    return { name: d.suggestedFilename(), bytes: fs.readFileSync(p) };
  };
  const sameBytes = (got, f) => !!got && Buffer.compare(got.bytes, bytesOf(f)) === 0 && got.name === f.name;
  const ovN = pg => pg.locator(".o01fl-ov").count();
  for (const [w, h] of [
    [1440, 900],
    [1280, 800]
  ]) {
    const pg = await page(w, h);
    /* D3 + D1: three files given PDF, Word, PowerPoint: the PowerPoint first, "Competence file"; every line has the button; each click downloads that file, no viewer */
    let R = null;
    try {
      await toMainF(pg, 0, FILES3);
      await pg.waitForSelector(".o01pn-main .o01fl-ln", { timeout: 5000 });
      await pg.waitForTimeout(300);
      R = await dlRows(pg, ".o01pn-main");
    } catch (e) {
      R = String(e).slice(0, 120);
    }
    say(
      Array.isArray(R) &&
        R.length === 3 &&
        JSON.stringify(R.map(x => x.name)) === JSON.stringify(SORTED3.map(f => f.name)) &&
        R[0].lab === "Competence file" &&
        /^PowerPoint/.test(R[0].meta) &&
        /^PDF/.test(R[1].meta) &&
        /^Word/.test(R[2].meta),
      `DL-D3 ${w}: files given PDF, Word, PowerPoint show the PowerPoint first, labelled "Competence file", then PDF, then Word`,
      R
    );
    if (SH) {
      await pg.evaluate(() => {
        const s = document.querySelector(".o01pn-main [data-fl-sec]");
        if (s) s.scrollIntoView({ block: "center" });
      });
      await pg.waitForTimeout(300);
      await pg.screenshot({ path: path.join(SH, `dl-files-${w}.png`) });
      await pg.hover(`.o01pn-main [data-fl-dl="${FILES3[2].id}"]`);
      await pg.waitForTimeout(700);
      await pg.screenshot({ path: path.join(SH, `dl-files-hover-${w}.png`) });
      await pg.mouse.move(5, 5);
    }
    let got = [];
    try {
      for (const f of SORTED3) {
        got.push(await grab(pg, () => pg.click(`.o01pn-main [data-fl-dl="${f.id}"]`)));
        await pg.waitForTimeout(150);
      }
    } catch (e) {
      got.push(String(e).slice(0, 100));
    }
    const ov1 = await ovN(pg);
    say(
      Array.isArray(R) &&
        R.length === 3 &&
        R.every(x => x.dl && x.inRow && x.ic && x.tip === "Download") &&
        got.length === 3 &&
        SORTED3.every((f, i) => sameBytes(got[i], f)) &&
        ov1 === 0,
      `DL-D1 ${w}: every Files line has the Download button (hint "Download"); a click downloads that file under its own name with its own bytes, and the viewer does not open`,
      {
        R: Array.isArray(R) && R.map(x => [x.dl, x.inRow, x.ic, x.tip]),
        got: got.map(g => (g && g.name ? [g.name, g.bytes.length] : g)),
        ov1
      }
    );
    /* D2: a click on the rest of the line still opens the viewer */
    let v = null;
    try {
      await pg.click(`.o01pn-main [data-fl-open="${FILES3[2].id}"] .o01fl-lb`);
      await pg.waitForSelector(".o01fl-ov .ned-vm", { timeout: 6000 });
      await pg.waitForTimeout(500);
      v = { t: await pg.evaluate(() => (document.querySelector(".o01fl-ov .ned-vt b") || {}).textContent || "") };
      await pg.keyboard.press("Escape");
      await pg.waitForTimeout(450);
      v.gone = (await ovN(pg)) === 0;
    } catch (e) {
      v = String(e).slice(0, 120);
    }
    say(
      !!v && v.t === FILES3[2].name && v.gone,
      `DL-D2 ${w}: a click elsewhere on a line still opens the viewer on that file; Escape closes it`,
      v
    );
    /* D8: the button has its screen-reader name, Tab from the line reaches it, Enter downloads */
    let k = null;
    try {
      await pg.focus(`.o01pn-main [data-fl-open="${FILES3[0].id}"]`);
      await pg.keyboard.press("Tab");
      const a = await pg.evaluate(() => ({
        dl: (document.activeElement || {}).dataset ? document.activeElement.dataset.flDl : null,
        aria: document.activeElement.getAttribute("aria-label"),
        ring: getComputedStyle(document.activeElement).outlineStyle
      }));
      const g = await grab(pg, () => pg.keyboard.press("Enter"));
      k = { ...a, ok: sameBytes(g, FILES3[0]), ov: await ovN(pg) };
    } catch (e) {
      k = String(e).slice(0, 120);
    }
    say(
      !!k &&
        k.dl === FILES3[0].id &&
        k.aria === "Download " + FILES3[0].name &&
        k.ring !== "none" &&
        k.ok &&
        k.ov === 0,
      `DL-D8 ${w}: Tab from a line reaches its Download button, named "Download cv_10234_1.pdf" for a screen reader, with a focus ring; Enter downloads the file`,
      k
    );
    /* D6: the file answers 500: the app's error message, the button comes back; a second click while one is on its way starts nothing */
    let e6 = null;
    try {
      pg.__f500.add(FILES3[1].id);
      pg.__f500n = 1;
      pg.__fDelay = 700;
      const n0 = pg.__fAsk[FILES3[1].id] || 0;
      const sel = `.o01pn-main [data-fl-dl="${FILES3[1].id}"]`;
      await pg.click(sel);
      await pg.waitForTimeout(120);
      const mid = await pg.evaluate(s => {
        const b = document.querySelector(s),
          sp = b.querySelector(".o01dl-s");
        return {
          on: b.classList.contains("on"),
          busy: b.getAttribute("aria-busy"),
          spin: getComputedStyle(sp).display !== "none" && sp.getBoundingClientRect().width > 0,
          arrow: getComputedStyle(b.querySelector(".o01dl-a")).display
        };
      }, sel);
      if (SH) await pg.screenshot({ path: path.join(SH, `dl-busy-${w}.png`) });
      await pg.click(sel);
      await pg.waitForSelector("#toast.on", { timeout: 4000 });
      const toast = await pg.evaluate(() => document.querySelector("#toast").innerText);
      await pg.waitForTimeout(300);
      const after = await pg.evaluate(s => {
        const b = document.querySelector(s);
        return {
          on: b.classList.contains("on"),
          busy: b.getAttribute("aria-busy"),
          arrow: getComputedStyle(b.querySelector(".o01dl-a")).display !== "none"
        };
      }, sel);
      if (SH) await pg.screenshot({ path: path.join(SH, `dl-failed-${w}.png`) });
      e6 = { mid, asks: (pg.__fAsk[FILES3[1].id] || 0) - n0, toast, after };
      pg.__f500.delete(FILES3[1].id);
      pg.__fDelay = 0;
      /* a second click while on its way, on a file that answers: one ask, one download */
      let dn = 0;
      const cnt = () => dn++;
      pg.on("download", cnt);
      pg.__fDelay = 600;
      const n1 = pg.__fAsk[FILES3[2].id] || 0;
      const s2 = `.o01pn-main [data-fl-dl="${FILES3[2].id}"]`;
      await pg.click(s2);
      await pg.waitForTimeout(100);
      await pg.click(s2);
      await pg.waitForTimeout(1300);
      pg.off("download", cnt);
      pg.__fDelay = 0;
      e6.twice = { asks: (pg.__fAsk[FILES3[2].id] || 0) - n1, downloads: dn };
    } catch (e) {
      e6 = String(e).slice(0, 140);
      pg.__fDelay = 0;
    }
    say(
      !!e6 &&
        typeof e6 === "object" &&
        e6.mid.on &&
        e6.mid.busy === "true" &&
        e6.mid.spin &&
        e6.mid.arrow === "none" &&
        e6.asks === 1 &&
        /dc_10234_2\.docx could not be downloaded\. Try again\./.test(e6.toast) &&
        !e6.after.on &&
        e6.after.busy === null &&
        e6.after.arrow &&
        e6.twice.asks === 1 &&
        e6.twice.downloads === 1,
      `DL-D6 ${w}: while on its way the button shows the spinner (aria-busy); a file that answers 500 shows the app's message "<file> could not be downloaded. Try again." and the button comes back; a second click while one is on its way starts nothing (1 ask, 1 download)`,
      e6
    );
    /* D4: the CV block's head has the Download button for the file it was read from, and follows the record switch */
    let c4 = null;
    try {
      await people(pg);
      const id = await pg.locator(ROWC).nth(1).getAttribute("data-t-row");
      pg.__rich.add(id);
      pg.__files[id] = FILES3;
      pg.__cv[id] = CV3;
      await pg
        .locator(ROWC + " .who .t")
        .nth(1)
        .click();
      await pg.waitForSelector("aside.o01pp-pn .o01pp-hi", { timeout: 6000 });
      await pg.waitForTimeout(300);
      await pg.click("aside.o01pp-pn footer [data-pp-full]");
      await pg.waitForSelector(".o01pn-main .o01cv .o01cv-dl", { timeout: 6000 });
      await pg.waitForTimeout(400);
      const head = () =>
        pg.evaluate(() => {
          const s = document.querySelector(".o01pn-main .o01cv"),
            d = s.querySelector("h3 .o01cv-dl"),
            f = s.querySelector("h3 .o01cv-from"),
            S = s.getBoundingClientRect(),
            D = d.getBoundingClientRect(),
            F = f.getBoundingClientRect();
          return {
            dl: d.dataset.flDl,
            aria: d.getAttribute("aria-label"),
            tip: d.getAttribute("data-tip"),
            next: Math.round(D.left - F.right),
            mid: Math.abs(D.top + D.height / 2 - (F.top + F.height / 2)) <= 2,
            inBox: D.right <= S.right + 0.5
          };
        });
      const h0 = await head();
      if (SH) {
        await pg.evaluate(() => document.querySelector(".o01pn-main .o01cv").scrollIntoView({ block: "start" }));
        await pg.waitForTimeout(250);
        await pg.screenshot({ path: path.join(SH, `dl-cv-head-${w}.png`) });
      }
      const g0 = await grab(pg, () => pg.click(".o01pn-main .o01cv .o01cv-dl"));
      const ov = await ovN(pg);
      await pg.click('.o01cv [data-cv-step="1"]');
      await pg.waitForTimeout(350);
      const h1 = await head();
      const g1 = await grab(pg, () => pg.click(".o01pn-main .o01cv .o01cv-dl"));
      c4 = { h0, h1, g0: sameBytes(g0, FILES3[0]), g1: sameBytes(g1, FILES3[1]), ov };
    } catch (e) {
      c4 = String(e).slice(0, 140);
    }
    say(
      !!c4 &&
        typeof c4 === "object" &&
        c4.h0.dl === CV3[0].file &&
        c4.h0.aria === "Download " + CV3[0].name &&
        c4.h0.tip === "Download" &&
        c4.h0.next >= 0 &&
        c4.h0.next <= 8 &&
        c4.h0.mid &&
        c4.h0.inBox &&
        c4.g0 &&
        c4.ov === 0 &&
        c4.h1.dl === CV3[1].file &&
        c4.h1.aria === "Download " + CV3[1].name &&
        c4.g1,
      `DL-D4 ${w}: the CV block's head has the Download button right after "Read from <file>" for that file; with three records it follows the switch (CV 2 downloads dc_10234_2.docx)`,
      c4
    );
    /* D7: the LinkedIn hint */
    const LI = "https://www.linkedin.com/in/invented-person-qx";
    for (const [from, want, row] of [
      ["file", "From their CV", 2],
      ["crm", "From CRM", 3],
      [undefined, null, 4]
    ]) {
      let r = null;
      try {
        pg.__li = from === undefined ? { linkedin: LI } : { linkedin: LI, linkedinFrom: from };
        await toMainF(pg, row, []);
        await pg.waitForSelector(".o01pn-head .o01pn-li", { timeout: 5000 });
        await pg.waitForTimeout(300);
        r = {
          tip: await pg.evaluate(() => {
            const a = document.querySelector(".o01pn-head .o01pn-li");
            return a.getAttribute("data-tip");
          }),
          href: await pg.evaluate(() => document.querySelector(".o01pn-head .o01pn-li").getAttribute("href"))
        };
        await pg.hover(".o01pn-head .o01pn-li");
        await pg.waitForTimeout(700);
        r.shown = await pg.evaluate(() => {
          const t = [...document.querySelectorAll("#atl-tip")].find(x => x.classList.contains("on"));
          return t ? t.innerText.trim() : "";
        });
        if (SH && from)
          await pg.screenshot({
            path: path.join(SH, `dl-linkedin-${from}-${w}.png`),
            clip: { x: 0, y: 0, width: w, height: 320 }
          });
        await pg.mouse.move(5, 5);
      } catch (e) {
        r = String(e).slice(0, 120);
      }
      pg.__li = null;
      say(
        !!r && typeof r === "object" && r.href === LI && r.tip === want && (want ? r.shown === want : !r.shown),
        `DL-D7 ${w}: linkedinFrom ${from === undefined ? "absent" : '"' + from + '"'}: the LinkedIn link's hint is ${want ? '"' + want + '"' : "none"}`,
        r
      );
    }
    /* D9: two files with 90-character names: no line overflows, the button stays inside its line */
    let r9 = null;
    try {
      await toMainF(pg, 5, FILESLONG);
      await pg.waitForSelector(".o01pn-main .o01fl-ln", { timeout: 5000 });
      await pg.waitForTimeout(300);
      r9 = await pg.evaluate(() => {
        const sec = document.querySelector(".o01pn-main [data-fl-sec]"),
          S = sec.getBoundingClientRect(),
          out = [];
        sec.querySelectorAll(".o01fl-row, .o01fl-row *").forEach(e => {
          const b = e.getBoundingClientRect();
          if (b.width && b.right > S.right + 0.5)
            out.push(
              (e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className || e.tagName)
                .toString()
                .slice(0, 30)
            );
        });
        const rows = [...sec.querySelectorAll(".o01fl-row")].map(r => {
          const R = r.getBoundingClientRect(),
            l = r.querySelector(".o01fl-ln"),
            d = r.querySelector(".o01dl").getBoundingClientRect(),
            t = r.querySelector(".o01fl-t").getBoundingClientRect();
          return {
            h: Math.round(R.height),
            fit: l.scrollWidth <= l.clientWidth + 1,
            clear: t.right <= d.left + 0.5,
            len: l.title.length
          };
        });
        return { out, rows };
      });
      if (SH) {
        await pg.evaluate(() =>
          document.querySelector(".o01pn-main [data-fl-sec]").scrollIntoView({ block: "center" })
        );
        await pg.hover(".o01pn-main .o01fl-row");
        await pg.waitForTimeout(300);
        await pg.screenshot({ path: path.join(SH, `dl-long-${w}.png`) });
      }
    } catch (e) {
      r9 = String(e).slice(0, 140);
    }
    say(
      !!r9 &&
        typeof r9 === "object" &&
        r9.out.length === 0 &&
        r9.rows.length === 2 &&
        r9.rows.every(x => x.fit && x.clear && x.h === 48 && x.len === 90),
      `DL-D9 ${w}: two 90-character file names: no line overflows its card, the text ends before the button, each line keeps its 48 px`,
      r9
    );
    await pg.close();
  }
  /* B9 reduced motion: the block arrives with no animation */
  {
    const pg = await b.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    pg.setDefaultTimeout(6000);
    pg.__rich = new Set();
    pg.__files = {};
    pg.__fails = {};
    pg.__html = false;
    pg.__delay = 0;
    if (process.env.PCFILES)
      await pg.route(
        /\/app\/app\/ui\/(screen-people\.ts|screen-person\.ts|lane-people\.css|lane-person\.css)(\?|$)/,
        r => {
          const f = new URL(r.request().url()).pathname.split("/").pop();
          r.fulfill({
            body: fs.readFileSync(path.join(process.env.PCFILES, f), "utf8"),
            contentType: f.endsWith(".css") ? "text/css" : "text/javascript"
          });
        }
      );
    await cvRoute(pg);
    await pg.route(/\/api\/v3\/copy\/person\?/, r => {
      const id = new URL(r.request().url()).searchParams.get("id");
      r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(fakePerson(id, true)) });
    });
    let r = null;
    try {
      await people(pg);
      const id = await pg.locator(ROWC).nth(0).getAttribute("data-t-row");
      pg.__cv[id] = [CV1];
      pg.__cvDelay = 400;
      await pg
        .locator(ROWC + " .who .t")
        .nth(0)
        .click();
      await pg.waitForSelector("aside.o01pp-pn .o01pp-hi", { timeout: 6000 });
      await pg.click("aside.o01pp-pn footer [data-pp-full]");
      await pg.waitForSelector(".o01pn-main .o01cv", { timeout: 6000 });
      r = await pg.evaluate(() => {
        const s = document.querySelector(".o01pn-main .o01cv");
        return { anim: getComputedStyle(s).animationName, running: s.getAnimations().length };
      });
    } catch (e) {
      r = String(e).slice(0, 120);
    }
    say(!!r && r.anim === "none" && r.running === 0, "CV-B9 reduced motion: the block arrives with no animation", r);
    await pg.close();
  }
  /* sample mode: the person's page is unchanged (no Files card, no request for the copy's person from the main page) */
  {
    const SB = process.env.SAMPLE_BASE;
    if (SB) {
      const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
      pg.on("pageerror", e => errs.push("sample PAGEERROR " + String(e).slice(0, 200)));
      if (process.env.PCFILES)
        await pg.route(
          /\/app\/app\/ui\/(screen-people\.ts|screen-person\.ts|lane-people\.css|lane-person\.css)(\?|$)/,
          r => {
            const f = new URL(r.request().url()).pathname.split("/").pop();
            r.fulfill({
              body: fs.readFileSync(path.join(process.env.PCFILES, f), "utf8"),
              contentType: f.endsWith(".css") ? "text/css" : "text/javascript"
            });
          }
        ); /* person-cv r1: the sample step too */
      const phs = [],
        cvs = [];
      pg.on("request", r => {
        if (/\/copy\/person\/photo/.test(r.url())) phs.push(r.url());
        if (/\/copy\/person\/cv/.test(r.url())) cvs.push(r.url());
      });
      await pg.goto(SB + "?view=o01-person&chrome=0&nostore=1&nopdl=1&p=0", { waitUntil: "load" });
      await pg.waitForTimeout(900);
      say(
        phs.length === 0 && (await pg.locator(".o01pn-id img.o01ph-i").count()) === 0,
        "PH-B6 sample mode: the person's page asks the picture route nothing",
        phs
      );
      say(
        cvs.length === 0 && (await pg.locator(".o01cv").count()) === 0,
        "CV-B8 sample mode: the person's page asks the CV route nothing and draws no CV block",
        cvs
      );
      const r = await pg.evaluate(() => ({
        files: !!document.querySelector(".o01pc-files"),
        exp: !!document.querySelector(".o01pn-main .o01pn-s"),
        pc: document.querySelectorAll(".o01pc-job").length
      }));
      say(
        !r.files && r.exp && r.pc === 0,
        "8 sample mode: the person's page is as before (its own cards, no Files card)",
        r
      );
      await pg.close();
    }
  }
  console.log("ERRORS " + errs.length + (errs.length ? " " + JSON.stringify(errs.slice(0, 4)) : ""));
  console.log(
    "RESULT " +
      (bad ? bad + " of " + n + " checks BAD" : "all " + n + " checks OK") +
      ", " +
      errs.length +
      " page errors"
  );
  clearTimeout(kill);
  await b.close();
  process.exit(bad || errs.length ? 1 : 0);
}
