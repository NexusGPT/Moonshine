// its item lines as bullet blocks; each stays editable in place; the stored text stays plain text and changes only by typing.
// It serves the repo's public/app and journeys/v3/fixtures (fixtures/need-doc.html, the page context drive-need-doc.mjs uses) on a port of its own; the
// store routes are faked by a map in this process, so a reload reads what was saved. No outside address is called.
// node drive-job-blocks.mjs   One line per step: OK or BAD; exit 1 on any BAD or page error.
//   APP_PUBLIC=<folder>   serve another copy of public/app (the red run uses the unchanged copy)
//   JB_SHOTS=<folder>       (optional) save invented text 1 in the editor at 1440x900 and 1280x800
import "./lib/env.mjs";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url)),
  REPO = path.resolve(HERE, "../.."),
  PUB = process.env.APP_PUBLIC || path.join(REPO, "public/app");
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 300000);
const MIME = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2"
};
const srv = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  let f = null;
  if (u.pathname.startsWith("/app/")) f = path.join(PUB, decodeURIComponent(u.pathname.slice(7)));
  else if (u.pathname.startsWith("/fixtures/"))
    f = path.join(HERE, "fixtures", decodeURIComponent(u.pathname.slice(10)));
  if (!f || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    res.writeHead(404);
    return res.end("not found");
  }
  res.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => srv.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${srv.address().port}`;
const store = new Map(),
  errs = [];
let bad = 0,
  n = 0;
const say = (ok, name, info) => {
  n++;
  if (!ok) bad++;
  console.log(
    (ok ? "OK  " : "BAD ") +
      String(n).padStart(2) +
      " " +
      name +
      (ok ? "" : " -> " + JSON.stringify(info).slice(0, 400))
  );
};
const b = await chromium.launch({ headless: true });
async function page() {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }),
    pg = await ctx.newPage();
  pg.setDefaultTimeout(8000);
  pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
  await pg.route("**/api/v3/**", async r => {
    const req = r.request(),
      u = new URL(req.url()),
      p = u.pathname.replace(/^.*\/api\/app\/v3\//, ""),
      m = req.method();
    const json = (o, s = 200) => r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(o) });
    if (p === "boot" && m === "GET") return r.fulfill({ status: 404, body: "" });
    if (p === "state" && m === "GET") {
      const docs = {},
        at = {};
      for (const [k, v] of store) {
        docs[k] = v.value;
        at[k] = v.at;
      }
      return json({ docs, at, me: { userId: "u-lena", email: "lena@example.test" } });
    }
    if (p.startsWith("state/") && m === "GET") {
      const k = decodeURIComponent(p.slice(6));
      return store.has(k)
        ? json({ value: store.get(k).value, at: store.get(k).at })
        : r.fulfill({ status: 404, body: "" });
    }
    if (p.startsWith("state/") && m === "PUT") {
      const k = decodeURIComponent(p.slice(6)),
        body = JSON.parse(req.postData() || "{}");
      const at = String(Date.now());
      store.set(k, { value: body.value, at });
      return json({ ok: true, at });
    }
    return json({ available: false });
  });
  return { pg, ctx };
}
/* four invented job texts (no real client, person or job), French, Dutch and English between them */
const T = {
  1: `Notre client, un acteur fictif du secteur de l'énergie, recherche un chef de projet data pour piloter la refonte de sa plateforme de reporting. Vous rejoignez une équipe de huit personnes et travaillez avec les métiers finance et opérations.
1. Contexte de la mission
Refonte du reporting mensuel des sites de production
Migration de trois entrepôts de données vers un seul
Équipe mixte interne et externe
Calendrier serré sur deux trimestres
Sponsor au niveau de la direction financière
2. Responsabilités
Piloter le planning et le budget du projet
Animer les comités hebdomadaires avec les métiers
Rédiger les cahiers des charges fonctionnels
Suivre les fournisseurs et valider leurs livrables
Gérer les risques et les arbitrages de périmètre
Préparer la reprise par les équipes de support
Présenter l'avancement à la direction chaque mois
3. Profil recherché
Diplôme d'ingénieur ou master en informatique
Au moins sept ans en gestion de projets data
Expérience d'un entrepôt de données dans le cloud
Bonne connaissance des outils de visualisation
Capacité à vulgariser auprès des métiers
4. Langues
Français courant
Néerlandais professionnel
Anglais technique
Une troisième langue est un atout
Les réunions se tiennent en français et en néerlandais
5. Conditions
Démarrage en février
Mission de douze mois renouvelable
Trois jours par semaine sur site à Namur
Deux jours de télétravail
Tarif journalier selon profil
Ordinateur portable fourni par le client`,
  2: `Voor een fictieve klant in de logistiek zoeken we een ervaren testcoördinator.
Wat ga je doen:
- Je stelt het testplan op voor de nieuwe magazijnsoftware
- Je coördineert vier testers verspreid over twee sites
- Je rapporteert wekelijks aan de projectleider
- Je bewaakt de kwaliteit van de releases
De klant vervangt in de loop van volgend jaar zijn volledige magazijnbeheersysteem, en het programma loopt over drie golven: eerst de centrale opslag, daarna de regionale depots en tot slot de koppeling met de transporteurs. Elke golf heeft een eigen testcampagne met een acceptatiefase bij de gebruikers, en de testcoördinator is de vaste schakel tussen de leverancier, de interne IT-afdeling en de magazijnverantwoordelijken die de nieuwe werkwijze in de praktijk moeten brengen.
Wat vragen we:
- Vijf jaar ervaring als testcoördinator of testmanager
- Kennis van een testbeheertool
- Vlot in het Nederlands, goede kennis van het Engels
Wat bieden we:
- Een opdracht van negen maanden
- Start in maart
- Twee dagen per week thuiswerk`,
  3: `We are looking for a finance business partner for an invented retail group based in Ghent.
The role supports the regional directors with monthly forecasts and the yearly budget.
You will build simple models that operations managers can read without help.
Most of the work happens with store managers, who expect quick and clear answers.
The team is small, so you will also take part in the month end closing.
Experience in retail or consumer goods is welcome but not required.
English is the working language, and some Dutch helps in the stores.
The assignment starts in April and runs for at least eight months.
Two days a week can be worked from home once the first month is over.`,
  4: `Invented need for a payroll specialist in Leuven.
Start next month, for six months, full time.
French and Dutch are both needed every day.`
};
/* the words as compared: spaces folded; a list mark alone is no word (the editor draws "-" as a bullet sign) */
const words = s =>
  String(s || "")
    .split(/\s+/)
    .filter(Boolean)
    .filter(w => !/^[-•*–·]$/.test(w));
const url = (t, need) =>
  `${BASE}/fixtures/need-doc.html?nopdl=1&real=1&store=jb&need=${need}&jobtext=${encodeURIComponent(T[t])}`;
const drawn = pg =>
  pg.evaluate(() => {
    const v = document.querySelector("[data-o01bt]"),
      j = document.querySelector(".ned-job");
    const src = v && v.offsetParent ? v : j;
    if (!src) return null;
    const ws = [];
    src.querySelectorAll(".o01bt-h,.o01bt-p,.o01bt-in,.o01bt-lt").forEach(e => ws.push(e.textContent));
    const rows = [...document.querySelectorAll(".ned-list > .ned-b:not(.ned-out):not(.o01bt-hide)")]
      .filter(r => r.dataset.t === "p" && r.querySelector(".ned-t"))
      .map(r => r.querySelector(".ned-t").textContent);
    return {
      view: !!(v && v.offsetParent),
      heads: [...(v ? v.querySelectorAll(".o01bt-h") : [])].map(e => e.textContent),
      items: v ? v.querySelectorAll(".o01bt-li").length : 0,
      text: v && v.offsetParent ? ws.join(" ") : [j.textContent, ...rows].join(" ")
    };
  });
const EXP = {
  1: {
    heads: ["1. Contexte de la mission", "2. Responsabilités", "3. Profil recherché", "4. Langues", "5. Conditions"],
    items: 28
  },
  2: {
    heads: [],
    items: 10
  } /* a line ending with ":" stays the intro line over its list, as drive-brief-type.mjs requires (OWNER_KINDS, V2) */,
  3: { heads: [] },
  4: { heads: [] }
};
for (const t of [1, 2, 3, 4]) {
  const { pg, ctx } = await page();
  await pg.goto(url(t, "jb-" + t));
  await pg.waitForSelector(".ned-job", { state: "attached" });
  await pg.waitForTimeout(900);
  const r = await drawn(pg);
  if (!r) {
    say(false, `text ${t}: the Job is drawn`, r);
    await ctx.close();
    continue;
  }
  const e = EXP[t],
    hOK = JSON.stringify(r.heads) === JSON.stringify(e.heads),
    iOK = e.items == null || r.items === e.items;
  say(
    hOK && iOK,
    `text ${t}: its titles show as heading blocks (${e.heads.length}) and its item lines as bullet blocks${e.items != null ? " (" + e.items + ")" : ""}`,
    { heads: r.heads, items: r.items }
  );
  say(
    words(r.text).join(" ") === words(T[t]).join(" "),
    `text ${t}: the shown words are the stored words, same order (spaces folded)`,
    { shown: (r.text || "").slice(0, 160) }
  );
  await ctx.close();
}
/* typing in a heading and in a bullet, then a reload, keeps what was typed; the stored text stays plain text */
{
  const { pg, ctx } = await page();
  await pg.goto(url(1, "jb-edit"));
  await pg.waitForSelector(".ned-job", { state: "attached" });
  await pg.waitForTimeout(900);
  const typeAtEnd = async (sel, add) => {
    const el = pg.locator(sel).first(),
      bx = await el.boundingBox();
    await pg.mouse.click(bx.x + bx.width - 1, bx.y + bx.height / 2);
    await pg.waitForTimeout(250);
    await pg.keyboard.press("End");
    await pg.keyboard.type(add);
    await pg.waitForTimeout(150);
    await pg.mouse.click(1400, 880);
    await pg.waitForTimeout(700);
  };
  let ok1 = true;
  try {
    await typeAtEnd(".o01bt-h >> nth=1", " clés");
  } catch (e) {
    ok1 = String(e).slice(0, 160);
  }
  const a = ok1 === true ? await drawn(pg) : null;
  say(
    ok1 === true && a && a.heads[1] === "2. Responsabilités clés",
    "a click on a heading opens it for typing in place; what is typed shows in the heading once the text is left",
    { ok1, heads: a && a.heads }
  );
  let ok2 = true;
  try {
    await typeAtEnd(".o01bt-lt >> nth=0", " mensuel");
  } catch (e) {
    ok2 = String(e).slice(0, 160);
  }
  const c =
    ok2 === true ? await pg.evaluate(() => [...document.querySelectorAll(".o01bt-lt")].map(e => e.textContent)) : null;
  say(
    ok2 === true && c && c[0] === "Refonte du reporting mensuel des sites de production mensuel",
    "a click on a bullet opens it for typing in place; what is typed shows in the bullet",
    { ok2, first: c && c[0] }
  );
  await pg.waitForTimeout(900);
  const saved = [...store.entries()]
    .filter(([k]) => k.startsWith("needdoc."))
    .map(([, v]) => (v.value && v.value.d ? v.value.d : v.value))
    .find(
      v => v && Array.isArray(v.blocks) && v.blocks.some(x => x.t === "job" && /Responsabilités clés/.test(x.x || ""))
    );
  const job = saved && saved.blocks.find(x => x.t === "job").x;
  say(
    !!job &&
      job.includes("\n2. Responsabilités clés\n") &&
      job.includes("\nRefonte du reporting mensuel des sites de production mensuel\n") &&
      words(job).length === words(T[1]).length + 2,
    "the store holds plain text: the heading is its line, the bullet its line, the two typed words added and nothing else",
    { job: job && job.slice(240, 420) }
  );
  await pg.reload();
  await pg.waitForSelector(".ned-job", { state: "attached" });
  await pg.waitForTimeout(1000);
  const d = await drawn(pg),
    it = await pg.evaluate(() => (document.querySelector(".o01bt-lt") || {}).textContent);
  say(
    d &&
      d.heads[1] === "2. Responsabilités clés" &&
      it === "Refonte du reporting mensuel des sites de production mensuel",
    "after a reload the heading and the bullet keep what was typed",
    { heads: d && d.heads, it }
  );
  await ctx.close();
}
if (process.env.JB_SHOTS) {
  fs.mkdirSync(process.env.JB_SHOTS, { recursive: true });
  for (const [w, h] of [
    [1440, 900],
    [1280, 800]
  ]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } }),
      pg = await ctx.newPage();
    await pg.goto(url(1, "jb-shot-" + w));
    await pg.waitForSelector(".ned-job", { state: "attached" });
    await pg.waitForTimeout(900);
    const f = path.join(process.env.JB_SHOTS, `text1-${w}x${h}.png`);
    await pg.screenshot({ path: f });
    console.log("SHOT " + f);
    await ctx.close();
  }
}
await b.close();
srv.close();
clearTimeout(kill);
errs.forEach(e => console.log("ERR " + e));
if (errs.length) bad++;
console.log(`${bad ? "BAD" : "OK"} drive-job-blocks: ${n} steps, ${bad} bad, ${errs.length} page errors`);
process.exit(bad ? 1 : 0);
