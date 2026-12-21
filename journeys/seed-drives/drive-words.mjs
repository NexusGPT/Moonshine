// node journeys/seed-drives/drive-words.mjs   (WORDS_PORT sets the port, default 4062)
// The role and stage words of the settings on every screen that draws one. The test serves this tree's public/ itself
// and answers the boot read (GET /api/v3/boot/app) itself with invented words; every other /api/ address answers 404,
// so the pages run on their own sample data and nothing leaves this machine. Headless, 1440x900.
// Pass 1, invented words: no screen draws one of the ten product words (the two role words and their two old names,
// the six stage names); each screen draws an invented word in the place named for it; no page error.
// Pass 2, no boot answer (404): the same places draw the product's own words, and no invented word is drawn.
// Last line: RESULT all <n> checks OK | RESULT <k> of <n> checks BAD, then exit=<code>.
import "./lib/env.mjs";
import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PUBLIC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../public");
const PORT = Number(process.env.WORDS_PORT || 4062);
const pw = await import("playwright");
const { chromium } = pw.default || pw;

/* invented words, as an agency would write them in its settings */
const INVENTED = {
  roles: { recruiter: "Scout", lead: "Squad lead" },
  stages: ["Found", "Picked", "Written to", "Answered", "Met", "Sent on"]
};
const PRODUCT = {
  roles: { recruiter: "Recruiter", lead: "Team lead" },
  stages: ["Sourced", "Selected", "Contacted", "Replied", "Interviewed", "Submitted"]
};
const PRODUCT_WORDS = ["Recruiter", "Team lead", "Member", "Senior member", ...PRODUCT.stages];
/* Taken out before the count, as they are not role or stage words: "LinkedIn Recruiter" and "Recruiter seat" name an
   outside service's account; "Found by" opens the sentence that names the search that found a person; "Contacted by
   the firm" heads the Inbox profile's list of the people who wrote to the person (a verb, not the stage). */
const OUTSIDE = [/LinkedIn Recruiter/g, /Recruiter seat/g, /Found by /g, /Contacted by the firm/g];

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".woff2": "font/woff2"
};
let answer = null; /* the boot answer of the pass: null answers 404 */
const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://127.0.0.1");
  if (u.pathname === "/api/v3/boot/app" && answer) {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify(answer));
    return;
  }
  if (u.pathname.startsWith("/api/")) {
    res.writeHead(404, { "content-type": "application/json" });
    res.end('{"error":"not-found"}');
    return;
  }
  let f = path.join(PUBLIC, decodeURIComponent(u.pathname));
  if (!f.startsWith(PUBLIC)) {
    res.writeHead(403);
    res.end();
    return;
  }
  try {
    if ((await stat(f)).isDirectory()) f = path.join(f, "index.html");
    const b = await readFile(f);
    res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" });
    res.end(b);
  } catch {
    res.writeHead(404);
    res.end("not found");
  }
});
await new Promise(ok => server.listen(PORT, "127.0.0.1", ok));
const BASE = `http://127.0.0.1:${PORT}/app/ui/index.html`;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  console.log("RESULT time limit");
  console.log("exit=3");
  process.exit(3);
}, 280000);

/* The screens that draw a role or a stage word. place: the part of the screen where a role or stage word is drawn,
   word: which word of the settings it draws there (role key or stage index). */
const SCREENS = [
  { name: "Home", q: "view=o01-home", place: "#view", word: { stage: 3 } },
  { name: "Needs", q: "view=o01-needs", place: "#view", word: { stage: 0 } },
  { name: "Need funnel", q: "view=o01-need", place: "#view", word: { stage: 4 } },
  { name: "Need table", q: "view=o01-need&tab=people", place: "#view", word: { stage: 2 } },
  /* People, Searches and Inbox draw no role or stage word in their own part on opening (sample data): the place named
     there is the side menu's role line, drawn on that screen */
  { name: "People", q: "view=o01-people", place: ".side", word: { role: "recruiter" } },
  { name: "Person", q: "view=o01-person", place: "#view", word: { stage: 5 } },
  { name: "Profile", q: "view=o01-profile", place: "#view", word: { stage: 3 } },
  { name: "Searches", q: "view=o01-searches", place: ".side", word: { role: "recruiter" } },
  { name: "Sequences", q: "view=o01-sequences", place: "#view", word: { stage: 3 } },
  { name: "Inbox", q: "view=o01-inbox", place: ".side", word: { role: "recruiter" } },
  /* the profile beside the first thread: its need block draws the person's stage (screen-inbox.js) */
  {
    name: "Inbox profile",
    q: "view=o01-inbox",
    click: "[data-s-prof] >> nth=0",
    place: ".o01ib-nd",
    word: { stage: 3 }
  },
  { name: "Team", q: "view=o01-team", place: ".o01tm-tr .pill", word: { role: "lead" } },
  { name: "Team invite", q: "view=o01-team", key: "i", place: ".o01tm-inv .o01tm-roles", word: { role: "recruiter" } },
  { name: "Dashboard", q: "view=o01-dash", place: "#view", word: { stage: 2 } },
  { name: "Side menu", q: "view=o01-home", place: ".side", word: { role: "recruiter" } }
];
const wordOf = (W, w) => (w.role ? W.roles[w.role] : W.stages[w.stage]);
const esc = s => s.replace(/[.*+?^$()|[\]\\]/g, "\\$&");
const has = (text, word) => new RegExp(`(^|[^A-Za-z])${esc(word)}([^A-Za-z]|$)`).test(text);
const around = (text, word) => {
  const m = new RegExp(`(^|[^A-Za-z])${esc(word)}([^A-Za-z]|$)`).exec(text);
  return m ? JSON.stringify(text.slice(Math.max(0, m.index - 40), m.index + word.length + 40)) : "";
};

let n = 0,
  bad = 0;
const check = (name, ok, why) => {
  n++;
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + name + (ok ? "" : " -> " + why));
};

const b = await chromium.launch({ headless: true });
for (const pass of ["invented", "product"]) {
  answer =
    pass === "invented"
      ? { words: INVENTED, brand: { name: "Moonshine", logo: null, colour: "#5b4bdb", accent: null } }
      : null;
  const W = pass === "invented" ? INVENTED : PRODUCT;
  const other =
    pass === "invented" ? PRODUCT_WORDS : [INVENTED.roles.recruiter, INVENTED.roles.lead, ...INVENTED.stages];
  for (const s of SCREENS) {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    const pg = await ctx.newPage();
    pg.setDefaultTimeout(8000);
    const errs = [];
    pg.on("pageerror", e => errs.push(String(e).slice(0, 200)));
    try {
      await pg.goto(`${BASE}?${s.q}&chrome=0&nostore=1&nopdl=1`, { waitUntil: "load" });
      await pg.waitForTimeout(900);
      if (s.key) {
        await pg.keyboard.press(s.key);
        await pg.waitForTimeout(400);
      }
      if (s.click) {
        await pg.click(s.click);
        await pg.waitForTimeout(500);
      }
      /* the column heads "Member" over the people of a team (the lead among them) are the plain word, not a role: left out */
      let text = await pg.evaluate(() => {
        const hs = [
          ...document.querySelectorAll(
            ".o01tm-tr.o01tm-th > span:first-child, .o01ds-mr.th > span:first-child, .o01cn-trw.th > span:first-child"
          )
        ].filter(e => e.textContent === "Member");
        hs.forEach(e => {
          e.textContent = "";
        });
        const t = document.body.innerText;
        hs.forEach(e => {
          e.textContent = "Member";
        });
        return t;
      });
      for (const r of OUTSIDE) text = text.replace(r, "");
      const place = await pg.evaluate(
        q => [...document.querySelectorAll(q)].map(e => e.innerText).join(" | "),
        s.place
      );
      const wrong = other.filter(w => has(text, w));
      check(
        `${pass}: ${s.name}: no ${pass === "invented" ? "product" : "invented"} word is drawn`,
        wrong.length === 0,
        wrong.map(w => `${w} ${around(text, w)}`).join("; ")
      );
      const want = wordOf(W, s.word);
      check(
        `${pass}: ${s.name}: "${want}" is drawn in ${s.place}`,
        has(place, want),
        `not in ${JSON.stringify(place.slice(0, 160))}`
      );
      check(`${pass}: ${s.name}: no page error`, errs.length === 0, errs.join(" | "));
      if (process.env.WORDS_DUMP)
        (await import("node:fs")).writeFileSync(
          path.join(process.env.WORDS_DUMP, `${pass}-${s.name.replace(/\s+/g, "-").toLowerCase()}.txt`),
          text
        );
      if (process.env.WORDS_SHOTS)
        await pg.screenshot({
          path: path.join(process.env.WORDS_SHOTS, `${pass}-${s.name.replace(/\s+/g, "-").toLowerCase()}.png`)
        });
    } catch (e) {
      check(`${pass}: ${s.name}: the screen opens`, false, String(e).slice(0, 200));
    }
    await ctx.close();
  }
}
await b.close();
server.close();
clearTimeout(kill);
console.log(bad ? `RESULT ${bad} of ${n} checks BAD` : `RESULT all ${n} checks OK`);
console.log(`exit=${bad ? 1 : 0}`);
process.exit(bad ? 1 : 0);
