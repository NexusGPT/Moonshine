// node journeys/seed-drives/drive-service-names.mjs   (SN_PORT sets the port, default 4062)
// The names of the outside services on every screen that named one. The test serves this tree's public/ itself and
// answers the boot read (GET /api/v3/boot/app) itself with invented connector labels and channel names: a people search
// "Scoutbase", a messaging connector "Relaybox", the channels "Pigeon" (network) and "Inkwell" (email). Every other
// /api/ address answers 404, so the pages run on their own sample data and nothing leaves this machine. Headless, 1440x900.
// Pass 1, invented labels: no screen draws one of the real names (LinkedIn, Outlook, Unipile, Sales Navigator and the
// CRM product's name, read at run time from scripts/cut/words.mjs); each screen draws an invented label in the place
// named for it; no page error.
// Pass 2, no boot answer (404): the same places draw the neutral words of words.js, and no invented or real name.
// Pass 3, a boot answer with no connector label and no channel: the same as pass 2.
// Last line: RESULT all <n> checks OK | RESULT <k> of <n> checks BAD, then exit=<code>.
import "./lib/env.mjs";
import http from "node:http";
import { readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const TREE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PUBLIC = path.join(TREE, "public");
const PORT = Number(process.env.SN_PORT || 4062);
const pw = await import("playwright");
const { chromium } = pw.default || pw;
let crm = null;
try {
  const { crmWord } = await import(path.join(TREE, "scripts/cut/words.mjs"));
  crm = crmWord(TREE);
} catch {
  /* no plan file: the four names */
}

const INVENTED = { search: "Scoutbase", messaging: "Relaybox", network: "Pigeon", email: "Inkwell" };
/* the neutral words of public/app/ui/words.js when no label is given */
const PRODUCT = { search: "the people search", messaging: "messaging", network: "the network", email: "e-mail" };
const REAL = [
  "LinkedIn",
  "Outlook",
  "Microsoft",
  "Unipile",
  "Sales Navigator",
  "People Data Labs",
  "Nexus",
  "renidly",
  ...(crm ? [crm] : [])
];
const BOOT = {
  words: {
    roles: { recruiter: "Recruiter", lead: "Team lead" },
    stages: ["Sourced", "Selected", "Contacted", "Replied", "Interviewed", "Submitted"]
  },
  brand: { name: "Moonshine", logo: null, colour: "#5b4bdb", accent: null },
  connectors: {
    "people-search": { name: "invented", label: INVENTED.search },
    messaging: { name: "invented", label: INVENTED.messaging },
    crm: { name: "invented", label: "CRM" }
  },
  messaging: {
    channels: [
      { id: "network", label: INVENTED.network },
      { id: "email", label: INVENTED.email }
    ]
  }
};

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
let answer = null;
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

/* The screens that named a service, the place where a name is drawn and which label it draws there. */
const SCREENS = [
  { name: "Home", q: "view=o01-home", place: "#view", word: "search" },
  { name: "Need", q: "view=o01-need", place: "#view", word: "search" },
  { name: "Need table", q: "view=o01-need&tab=people", place: "#view", word: "search" },
  { name: "Need searches", q: "view=o01-need&tab=searches", place: "#view", word: "search" },
  { name: "People", q: "view=o01-people", place: "#view", word: "search" },
  { name: "Person", q: "view=o01-person", place: "#view", word: "search" },
  { name: "Profile", q: "view=o01-profile", place: "#view", word: "network" },
  { name: "Searches", q: "view=o01-searches", place: "#view", word: "search" },
  /* New need, Team and Dashboard draw no service name on opening (sample data): only "no real name" is checked there */
  { name: "New need", q: "view=o01-newneed", place: "#view", word: null },
  { name: "Criteria", q: "view=o01-criteria", place: "#view", word: "search" },
  { name: "Sequences", q: "view=o01-sequences", place: "#view", word: "email" },
  { name: "Inbox", q: "view=o01-inbox", place: "#view", word: "search" },
  { name: "Team", q: "view=o01-team", place: "#view", word: null },
  { name: "Dashboard", q: "view=o01-dash", place: "#view", word: null },
  /* Select manually: its tips are read too (the note of a field searched live is the "gap" text of lists.js), and the
     job title field's note is checked by itself */
  {
    name: "Select manually",
    q: "view=o01-search&state=manual",
    place: "#view",
    word: "search",
    tips: true,
    note: "titles"
  }
  /* Connections: stopped in this job (the boot answer has no label for the paid seat); not checked here.
     Searches draws the profile links of screen-searches-prof.js only on a person's page, not opened here */
];
const esc = s => s.replace(/[.*+?^$()|[\]\\]/g, "\\$&");
/* a proper-name hit: the name with its capital letter (a lower-case "linkedin" is an address or an icon, never drawn) */
const hit = (text, w) => new RegExp(`(^|[^A-Za-z])${esc(w)}([^A-Za-z]|$)`).test(text);
const around = (text, w) => {
  const m = new RegExp(`(^|[^A-Za-z])${esc(w)}([^A-Za-z]|$)`).exec(text);
  return m ? JSON.stringify(text.slice(Math.max(0, m.index - 40), m.index + w.length + 40)) : "";
};
const cap = w => w[0].toUpperCase() + w.slice(1);

let n = 0,
  bad = 0;
const check = (name, ok, why) => {
  n++;
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + name + (ok ? "" : " -> " + why));
};
const b = await chromium.launch({ headless: true });
/* Pass 3, a boot answer with no connector label and no channel: the neutral words, and no real service name */
const BARE = { words: BOOT.words, brand: BOOT.brand, connectors: {}, messaging: { channels: [] } };
const REALS = REAL.flatMap(w => (w === crm ? [cap(w), w.toUpperCase()] : [w]));
for (const pass of ["invented", "product", "nolabels"]) {
  answer = pass === "invented" ? BOOT : pass === "nolabels" ? BARE : null;
  const W = pass === "invented" ? INVENTED : PRODUCT;
  const other = pass === "product" ? [...Object.values(INVENTED), ...REALS] : REALS;
  for (const s of SCREENS) {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    const pg = await ctx.newPage();
    pg.setDefaultTimeout(8000);
    const errs = [];
    pg.on("pageerror", e => errs.push(String(e).slice(0, 200)));
    try {
      await pg.goto(`${BASE}?${s.q}&chrome=0&nostore=1&nopdl=1`, { waitUntil: "load" });
      await pg.waitForTimeout(900);
      /* "LinkedIn Recruiter" names the paid seat and its InMail channel: the boot answer has no label for them, so it
         stays, on the named list SERVICE_KEPT of scripts/check-policies.mjs (reason SEAT); left out of the count here */
      const tips = !s.tips
        ? ""
        : await pg.evaluate(() =>
            [...document.querySelectorAll("#view [data-tip]")].map(e => e.getAttribute("data-tip")).join(" | ")
          );
      const text = ((await pg.evaluate(() => document.body.innerText)) + (tips ? "\n" + tips : "")).replace(
        /LinkedIn Recruiter/g,
        ""
      );
      if (s.note) {
        /* the job title field's note: the tip of its "Searched in" tag, opened from the field list */
        await pg.locator(`#view [data-s-grp="${s.note}"]`).first().click();
        await pg.waitForTimeout(300);
        const note = await pg.evaluate(() => {
          const t = document.querySelector("#view .o01sl-tag.web");
          return t ? t.getAttribute("data-tip") : null;
        });
        const realIn = note == null ? [] : other.filter(w => hit(note, w));
        check(
          `${pass}: ${s.name}: the job title note is drawn and names no ${pass === "product" ? "invented or real service" : "real service"}`,
          note != null && /people search|Scoutbase/.test(note) && realIn.length === 0,
          `note ${JSON.stringify(note)}`
        );
      }
      const place = await pg.evaluate(
        q => [...document.querySelectorAll(q)].map(e => e.innerText).join(" | "),
        s.place
      );
      const wrong = other.filter(w => hit(text, w));
      check(
        `${pass}: ${s.name}: no ${pass === "product" ? "invented or real service" : "real service"} name is drawn`,
        wrong.length === 0,
        wrong
          .map(
            w =>
              `${w === crm || w === cap(crm || "") || w === (crm || "").toUpperCase() ? "$CRM_WORD" : w} ${crm ? around(text, w).replace(new RegExp(esc(crm), "gi"), "$CRM_WORD") : around(text, w)}`
          )
          .join("; ")
      );
      /* the neutral word in any of its forms ("the people search", "people search", "People search") */
      const bare = !s.word ? "" : pass === "invented" ? W[s.word] : W[s.word].replace(/^the /, "");
      const drawn =
        pass === "invented" ? hit(place, bare) : new RegExp(`(^|[^A-Za-z])${esc(bare)}([^A-Za-z]|$)`, "i").test(place);
      if (s.word)
        check(
          `${pass}: ${s.name}: "${bare}" is drawn in ${s.place}`,
          drawn,
          `not in ${JSON.stringify(place.slice(0, 120))}`
        );
      check(`${pass}: ${s.name}: no page error`, errs.length === 0, errs.join(" | "));
      if (process.env.SN_DUMP)
        await writeFile(
          path.join(process.env.SN_DUMP, `${pass}-${s.name.replace(/\s+/g, "-").toLowerCase()}.txt`),
          crm ? text.replace(new RegExp(esc(crm), "gi"), "$CRM_WORD") : text
        );
      if (process.env.SN_SHOTS)
        await pg.screenshot({
          path: path.join(process.env.SN_SHOTS, `${pass}-${s.name.replace(/\s+/g, "-").toLowerCase()}.png`)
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
