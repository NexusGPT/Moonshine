// colon line (an address and a signature stay text), the title as a title (13.5 px, 600, the text colour, sentence case), the column up to 96 characters,
// the fold on drawn lines, a paste that keeps its lines, and the owner's SHAPE (invented words: OWNER below) measured in the fixture and in the app.
// U  unit checks of the pure function window.moonshine.O01NEEDDOC.shape on 10 invented texts (French, Dutch, English; with and without titles and lists; texts that
//    must stay plain), each also read back from the drawn page (fixtures/need-doc.html with jobtext=...): the kinds the page shows must be the expected ones.
// M  the page MEASURED at 1440x900 and 1280x800: a title has the page's label style, list items have the bullet and hang, the widest line is 80 characters
//    or less, the gaps of B2 (20 above a title, 8 under it, 12 between paragraphs, 6 under an intro and between items), the column at the block's left inset.
// F  a long text folds after 24 lines behind "Show the whole job text" ("Show less" after), .2 s height change, none with reduce motion; the word count shows.
// E  editing: a click on a list item opens that block at that place, typing changes that block only, leaving draws the view again; the stored document
//    is equal before and after an open (no write on an open).
// A  in the app (APP_BASE sample mode, APP_REAL real mode; both optional, said when not run) at both sizes: an invented need with a French job text, opened on its Brief
//    the title has the style of the label "Who do you look for" (.o01nt-lab); pictures in OUT.
// Invented texts and names only. The store routes are faked in this process (no write to any server); a request to a host that is not this computer is
// aborted. Every address carries nopdl=1. One line per step: OK or BAD; exit 1 on any BAD.
//   APP_PUBLIC=<folder>  serve another copy of public/app (the red run on commit 3ee8f5ce)     OUT=<folder>  pictures
import "./lib/env.mjs";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url)),
  REPO = path.resolve(HERE, "../.."),
  PUB = process.env.APP_PUBLIC || path.join(REPO, "public/app");
const OUT = process.env.OUT || "";
if (OUT) fs.mkdirSync(OUT, { recursive: true });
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
  res.writeHead(200, {
    "content-type": MIME[path.extname(f)] || "application/octet-stream",
    "cache-control": "no-store"
  });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => srv.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${srv.address().port}`;
const b = await chromium.launch({ headless: true });
let bad = 0;
const errs = [],
  outside = [],
  store = new Map(),
  puts = [];
const notRun = [];
const say = (ok, name, why) => {
  if (!ok) bad++;
  console.log(
    (ok ? "OK  " : "BAD ") +
      name +
      (ok ? (why ? "  " + why : "") : " -> " + (typeof why === "string" ? why : JSON.stringify(why)))
  );
};
async function step(name, fn) {
  try {
    const r = await fn();
    say(r === true || (r && r.ok === true), name, r && r.ok === true ? r.note : r && r.why !== undefined ? r.why : r);
  } catch (e) {
    say(false, name, String(e).split("\n")[0].slice(0, 240));
  }
}
const wait = ms => new Promise(r => setTimeout(r, ms));
async function newPage(o = {}) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, ...o }),
    pg = await ctx.newPage();
  pg.setDefaultTimeout(8000);
  pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
  await pg.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => {
      outside.push(r.request().url());
      r.abort();
    }
  );
  await pg.route("**/api/v3/**", async r => {
    const req = r.request(),
      u = new URL(req.url()),
      p = u.pathname.replace(/^.*\/api\/app\/v3\//, ""),
      m = req.method(),
      json = (o2, s = 200) => r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(o2) });
    if (p === "boot" && m === "GET") return r.fulfill({ status: 404, body: "" });
    if (p === "state" && m === "GET") {
      const docs = {},
        at = {};
      for (const [k, v] of store) {
        docs[k] = v.value;
        at[k] = v.at;
      }
      return json({ docs, at, me: { userId: "u-ines", email: "ines@example.test" } });
    }
    if (p.startsWith("state/") && m === "GET") {
      const k = decodeURIComponent(p.slice(6));
      return store.has(k)
        ? json({ value: store.get(k).value.d, at: store.get(k).at })
        : r.fulfill({ status: 404, body: "" });
    }
    if (p.startsWith("state/") && m === "PUT") {
      const k = decodeURIComponent(p.slice(6)),
        body = JSON.parse(req.postData() || "{}");
      puts.push(k);
      const at = String(Date.now());
      store.set(k, { value: body.value, at });
      return json({ ok: true, at });
    }
    return json({ available: false });
  });
  return pg;
}
const fx = q => `${BASE}/fixtures/need-doc.html?nopdl=1&real=1&${q}`;

/* ---------------------------------------------------------------- invented texts */
const FR = `Northvale Grid recrute un responsable des contrats pour ses chantiers de postes électriques en Belgique. Le poste est basé à Anvers, avec quatre jours par semaine sur site.

Missions recherchées
Le candidat doit être capable de :
Gérer les contrats de deux lots de travaux
Préparer et défendre les réclamations auprès du client, en lien avec le directeur de projet et le service juridique de la société
Suivre les avenants et les décomptes mensuels
Former deux jeunes ingénieurs contrats

Le démarrage est prévu en janvier. La mission dure au moins dix-huit mois, avec une prolongation possible selon l'avancement des travaux et le budget du client.

Profil idéal
Le candidat possède :
- un master en droit, en ingénierie ou équivalent
- cinq ans d'expérience en gestion de contrats ou de réclamations
- une bonne maîtrise du français et du néerlandais
- une expérience des contrats FIDIC

Une première réclamation de plus d'un million d'euros défendue avec succès est un vrai atout.`;
const PLAIN = `Northvale Grid needs a contract and claims manager for its grid projects in Belgium. The person runs the contracts of two substation work packages, prepares and defends the claims, and coaches two junior contract engineers.\n\nStart in January, four days a week on site in Antwerp. The client wants someone who has already defended a claim above one million euro.`;
const OWNER = `Halvard Energie construit et entretient des réseaux de chaleur pour les villes moyennes du nord du pays. L'équipe technique compte quarante personnes réparties sur trois sites. Elle cherche une personne pour piloter les contrats des nouveaux chantiers.

Le poste dépend du directeur technique et travaille chaque jour avec les chefs de chantier, les acheteurs et le service financier. Les chantiers durent de six à dix-huit mois et réunissent souvent plusieurs sous-traitants. La personne suit chaque contrat depuis l'offre jusqu'à la réception finale des travaux. Elle prépare les comités mensuels et tient à jour le tableau des risques. Une partie du travail se fait sur les sites, deux jours par semaine en moyenne. Le reste du temps se passe au bureau de Lunebourg, avec une journée de travail à distance possible.

MISSIONS PRINCIPALES
Au quotidien, la personne retenue devra notamment :

Rédiger les contrats de sous-traitance des nouveaux chantiers.
Vérifier les situations de travaux présentées chaque mois par les entreprises.
Négocier les avenants avec les sous-traitants lorsque le périmètre change, en accord avec le chef de chantier et le directeur financier du groupe.
Suivre les délais et les pénalités prévues dans chaque marché.
Préparer les dossiers de réclamation et les défendre devant le client.
Tenir à jour le registre des risques contractuels de chaque chantier ouvert, et présenter chaque mois les écarts au comité de direction avec une proposition d'action.
Former les chefs de chantier aux règles des contrats.
Contrôler les garanties bancaires et les assurances des entreprises.
Rendre compte chaque semaine au directeur technique.`;
const OWNER_KINDS = ["p", "p", "title", "intro", "list9"];
const SHAPE17 =
  "Brightwell Thermique con\u00e7oit et entretient les r\u00e9seaux de chaleur de douze villes moyennes, avec une \u00e9quipe de quarante techniciens r\u00e9partis sur trois d\u00e9p\u00f4ts du nord du pays.\n\nLe service des contrats suit chaque chantier depuis l'offre jusqu'\u00e0 la r\u00e9ception des travaux, en lien \u00e9troit avec les chefs de chantier, les acheteurs et la direction financi\u00e8re du groupe, et il pr\u00e9pare chaque mois un \u00e9tat des risques pour le comit\u00e9 de direction, qui d\u00e9cide des priorit\u00e9s, des avenants \u00e0 n\u00e9gocier et des r\u00e9clamations \u00e0 d\u00e9fendre, sur la base des chiffres, des plans et des comptes rendus de visite fournis par les \u00e9quipes.\n\nLe poste en d\u00e9tail\n\nVotre travail au quotidien sera de :\n\nR\u00e9diger les contrats de sous-traitance des nouveaux lots.\nV\u00e9rifier les situations de travaux chaque fin de mois.\nN\u00e9gocier les avenants lorsque le p\u00e9rim\u00e8tre d'un chantier change en cours.\nSuivre les d\u00e9lais et les p\u00e9nalit\u00e9s de chaque march\u00e9.\nPr\u00e9parer les dossiers de r\u00e9clamation.\nTenir \u00e0 jour le registre des risques ouverts.\nPr\u00e9senter les \u00e9carts de co\u00fbts au comit\u00e9 de direction avec une proposition d'action.\nFormer les chefs de chantier aux r\u00e8gles des contrats et aux bonnes pratiques de suivi des sous-traitants.\nVotre profil\n\nVous avez au minimum :\n\nUn dipl\u00f4me de master en droit, en ing\u00e9nierie ou dans un domaine \u00e9quivalent.\nCinq ans d'exp\u00e9rience en gestion de contrats de construction.\nUne bonne connaissance des march\u00e9s publics et des contrats de construction FIDIC.\nUne pratique courante du fran\u00e7ais et de l'anglais, \u00e0 l'\u00e9crit comme \u00e0 l'oral, en r\u00e9union.\nLe go\u00fbt du terrain et des grands chantiers.\nCe que nous vous offrons\n\nBrightwell Thermique propose un contrat \u00e0 dur\u00e9e ind\u00e9termin\u00e9e, une voiture de service et des avantages, en particulier :\n\nUn salaire fixe net\nUn treizi\u00e8me mois brut\nUne prime annuelle\nDes ch\u00e8ques d\u00e9jeuner\nUne assurance groupe pro\nUn plan pension\nUne voiture de service\nUn ordinateur et un t\u00e9l\u00e9phone\nTrente jours de cong\u00e9 par an\n\nVous travaillez dans un cadre qui permet de :\n\nchoisir deux jours de travail depuis la maison,\nsuivre des formations,\nrejoindre une \u00e9quipe soud\u00e9e et ouverte,\n\u00e9voluer vers la direction.\n\nLe poste est bas\u00e9 \u00e0 Lunebourg, avec des visites sur les sites.\n\nNotre fa\u00e7on de recruter\n\nLes \u00e9tapes sont :\n\nUn premier appel de vingt minutes avec notre \u00e9quipe RH.\nUn entretien avec le directeur technique du groupe.\nUne \u00e9tude de cas sur un contrat r\u00e9el de sous-traitance, pr\u00e9par\u00e9e en une heure.\nUne rencontre avec deux chefs de chantier sur un site ouvert.\nUne r\u00e9ponse \u00e9crite sous dix jours apr\u00e8s le dernier entretien.\n\nMerci de joindre :\n\nVotre curriculum vitae \u00e0 jour, avec vos chantiers principaux et la valeur des contrats que vous avez suivis.\nUne courte lettre de motivation.\nLe nom de deux personnes de r\u00e9f\u00e9rence avec qui nous pouvons parler de votre travail sur vos chantiers r\u00e9cents de construction.";
const SHAPE17_KINDS = [
  "p",
  "p",
  "title",
  "intro",
  "list8",
  "title",
  "intro",
  "list5",
  "title",
  "intro",
  "list9",
  "intro",
  "list4",
  "p",
  "title",
  "intro",
  "list5",
  "intro",
  "list3"
];
const SHAPE17_TITLES = ["Le poste en détail", "Votre profil", "Ce que nous vous offrons", "Notre façon de recruter"];
const CASES = [
  [
    "FR two titles, two intros, two lists, three paragraphs",
    FR,
    ["p", "title", "intro", "list4", "p", "title", "intro", "list4", "p"]
  ],
  [
    "EN titles over dash lists",
    "Responsibilities\n- Run the contracts of two work packages\n- Prepare and defend claims\n- Coach two junior engineers\n\nRequirements\n- A master's degree in law or engineering\n- Five years in contract management\n\nWe offer a permanent contract in Ghent.",
    ["title", "list3", "title", "list2", "p"]
  ],
  [
    "NL a title over an intro list; a short line before a sentence stays text",
    "Over de functie\nJe beheert de contracten van een groot infrastructuurproject in Mechelen. Je werkt nauw samen met de projectleider.\n\nVereisten\nJe beschikt over:\neen masterdiploma\nvijf jaar ervaring met contractbeheer\ngoede kennis van het Nederlands en het Frans\n\nWij bieden een vast contract en een bedrijfswagen.",
    ["p", "title", "intro", "list3", "p"]
  ],
  ["EN plain, two paragraphs (must stay plain)", PLAIN, ["p", "p"]],
  [
    "FR plain, one line with colons inside (must stay plain)",
    "Le poste : responsable des contrats. Lieu : Anvers. Démarrage en janvier.",
    ["p"]
  ],
  [
    "EN numbered list under an intro",
    "Your tasks:\n1. Draft the contracts\n2. Check the invoices\n3. Report to the director",
    ["intro", "list3"]
  ],
  [
    "EN a colon line with one line under it is no list (must stay plain)",
    "Location:\nAntwerp, four days a week on site.",
    ["p"]
  ],
  ["NL bullet signs, no intro", "• Contractbeheer\n• Claims opvolgen\n• Rapportering aan de directie", ["list3"]],
  [
    "EN short lines that do not stand alone are no title (must stay plain)",
    "Start in January\nFour days a week on site\n\nThe client wants a claim above one million euro.",
    ["p", "p"]
  ],
  [
    "NL a title alone before a paragraph",
    "Wat wij bieden\n\nEen vast contract, een bedrijfswagen en twintig vakantiedagen.",
    ["title", "p"]
  ],
  ["T1 FR the owner's shape (invented words): a list after a colon line and ONE blank line", OWNER, OWNER_KINDS],
  [
    "T1 EN a list of sentence lines with no colon line",
    "We offer a permanent contract in Ghent.\nYou get a company car and a laptop.\nYou work two days a week from home.\nYou join a team of twelve engineers.",
    ["list4"]
  ],
  [
    "T1 NL a colon line, one blank line, then sentence lines",
    "Wat je doet:\n\nJe beheert de contracten van twee projecten.\nJe bereidt de claims voor.\nJe rapporteert aan de directeur.",
    ["intro", "list3"]
  ],
  [
    "T1 FR a postal address of three short lines (must stay plain)",
    "Rue des Tilleuls 14\n2000 Anvers\nBelgique",
    ["p"]
  ],
  ["T1 EN a signature (must stay plain)", "Kind regards,\nMarta Lindqvist\nTalent partner, Halvard Energie", ["p"]],
  ["V4 FR the 17 blocks of the owner's stored text (invented words)", SHAPE17, SHAPE17_KINDS],
  [
    "V1 EN a title glued under three sentence lines, before a colon line",
    "We build heat networks.\nWe run three depots.\nWe hire in spring.\nWhat you do\n\nYour tasks:\nDraft contracts.\nCheck invoices.",
    ["list3", "title", "intro", "list2"]
  ],
  [
    "V2 EN short phrases with no end mark under a colon line",
    "We offer:\nA company car\nA laptop\nThirty days off",
    ["intro", "list3"]
  ],
  [
    "V2 FR items in lower case ending with commas, the last with a full stop",
    "Vous pourrez :\nchoisir vos jours de travail à distance,\nsuivre des formations,\névoluer vers la direction.",
    ["intro", "list3"]
  ],
  [
    "V2 EN items of two sentences under a colon line are still items",
    "Your tasks:\nDraft the contracts. Check them twice.\nSend the invoices. Keep a copy.\nReport each month.",
    ["intro", "list3"]
  ],
  [
    "V3 EN a colon line of 180 characters is an intro",
    "In this role you take charge of the contracts of every new work package of the northern region, from the first offer up to the final acceptance of the works by the client, which means:\nDrafting the contracts.\nChecking the invoices.",
    ["intro", "list2"]
  ],
  [
    "T1 EN two ordinary paragraphs separated by a blank line (must stay plain)",
    "The team builds heat networks for mid-sized towns. It works on three sites in the north.\n\nThe role reports to the technical director. It starts in March and is based in Lunebourg.",
    ["p", "p"]
  ]
];
const kindsOf = sh => sh.map(x => (x.k === "list" ? "list" + x.items.length : x.k));
const words = t =>
  String(t)
    .replace(/^\s*([-–—•*·▪●◦‣]|\d{1,2}[.)])\s+/gm, "")
    .split(/\s+/)
    .filter(Boolean);

/* ---------------------------------------------------------------- U: the pure function, and what the page draws */
const pu = await newPage();
const drawnKinds = pg =>
  pg.evaluate(() => {
    const v = document.querySelector("[data-o01bt]");
    if (v && v.offsetParent)
      return [...v.children]
        .filter(e => e.matches(".o01bt-h,.o01bt-in,.o01bt-ul,.o01bt-p") && !e.matches(".o01bt-off"))
        .map(e =>
          e.matches(".o01bt-h")
            ? "title"
            : e.matches(".o01bt-in")
              ? "intro"
              : e.matches(".o01bt-ul")
                ? "list" + e.querySelectorAll(".o01bt-li").length
                : "p"
        );
    const rows = [...document.querySelectorAll(".ned-list > .ned-b")],
      i = rows.findIndex(r => r.dataset.t === "job"),
      out = [];
    for (let k = i; k < rows.length && (k === i || rows[k].dataset.t === "p"); k++) {
      const t = (rows[k].querySelector(".ned-t") || {}).textContent || "";
      if (t.trim()) out.push("p");
    }
    return out;
  });
for (const [name, text, want] of CASES) {
  await step(`U ${name}: ${want.join(",")}`, async () => {
    await pu.goto(
      fx(
        "nostore=1&need=u-" +
          Math.random().toString(36).slice(2, 7) +
          "&title=Contract%20lead&jobtext=" +
          encodeURIComponent(text)
      )
    );
    await pu.waitForFunction(() => window.__ready);
    await wait(80);
    const sh = await pu.evaluate(
      t =>
        window.moonshine.O01NEEDDOC && typeof window.moonshine.O01NEEDDOC.shape === "function"
          ? window.moonshine.O01NEEDDOC.shape(t)
          : null,
      text
    );
    const got = sh ? kindsOf(sh) : null,
      drawn = await drawnKinds(pu);
    const shWords = sh ? sh.flatMap(x => (x.k === "list" ? x.items.flatMap(words) : words(x.x))) : null,
      marks = sh
        ? sh
            .filter(x => x.k === "list")
            .flatMap(x => x.items)
            .filter(x => /^\s*([-–—•*·]|\d{1,2}[.)])\s/.test(x))
        : [];
    const ok =
      !!sh &&
      got.join() === want.join() &&
      drawn.join() === want.join() &&
      shWords.join(" ") === words(text).join(" ") &&
      !marks.length;
    return ok
      ? { ok, note: `function ${got.join(",")}; page ${drawn.join(",")}; ${shWords.length} words kept` }
      : {
          why: {
            function: got,
            page: drawn,
            want,
            wordsKept: shWords ? shWords.join(" ") === words(text).join(" ") : null,
            marksShown: marks
          }
        };
  });
}

/* ---------------------------------------------------------------- M: the page measured, both sizes */
const LAB = (() => {
  const css = fs.readFileSync(path.join(PUB, "ui/lane-need.css"), "utf8"),
    m = /\.o01nt-lab\{([^}]*)\}/.exec(css);
  return m ? m[1] : "";
})();
const measure = pg =>
  pg.evaluate(() => {
    const v = document.querySelector("[data-o01bt]");
    if (!v || !v.offsetParent) return { view: false };
    const R = e => e.getBoundingClientRect(),
      cs = e => getComputedStyle(e),
      kids = [...v.children].filter(
        e => e.matches(".o01bt-h,.o01bt-in,.o01bt-ul,.o01bt-p") && !e.matches(".o01bt-off")
      );
    const gap = (a, b2) => Math.round((R(b2).top - R(a).bottom) * 10) / 10;
    const gaps = { aboveTitle: [], underTitle: [], betweenP: [], underIntro: [], betweenItems: [] };
    kids.forEach((e, i) => {
      const n = kids[i + 1];
      if (!n) return;
      if (n.matches(".o01bt-h")) gaps.aboveTitle.push(gap(e, n));
      if (e.matches(".o01bt-h")) gaps.underTitle.push(gap(e, n));
      if (e.matches(".o01bt-p") && n.matches(".o01bt-p")) gaps.betweenP.push(gap(e, n));
      if (e.matches(".o01bt-in")) gaps.underIntro.push(gap(e, n));
    });
    v.querySelectorAll(".o01bt-li+.o01bt-li").forEach(li => gaps.betweenItems.push(gap(li.previousElementSibling, li)));
    const lineChars = el => {
      const out = [];
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let n,
        top = null,
        c = 0;
      const rg = document.createRange();
      while ((n = w.nextNode())) {
        if (n.parentElement.closest(".o01bt-mk")) continue;
        for (let i = 0; i < n.length; i++) {
          if (n.data[i] === "\n") {
            out.push(c);
            c = 0;
            top = null;
            continue;
          }
          rg.setStart(n, i);
          rg.setEnd(n, i + 1);
          const r = rg.getClientRects()[0];
          if (!r) continue;
          if (top !== null && Math.abs(r.top - top) > 3) {
            out.push(c);
            c = 0;
          }
          top = r.top;
          c++;
        }
      }
      out.push(c);
      return out;
    };
    const widest = Math.max(
      ...kids.flatMap(e => [...(e.matches(".o01bt-ul") ? e.querySelectorAll(".o01bt-lt") : [e])].flatMap(lineChars))
    );
    const t = v.querySelector(".o01bt-h"),
      ts = t ? cs(t) : null;
    const items = [...v.querySelectorAll(".o01bt-li")].map(li => {
      const mk = li.querySelector(".o01bt-mk"),
        lt = li.querySelector(".o01bt-lt"),
        rg = document.createRange();
      rg.selectNodeContents(lt);
      const rs = [...rg.getClientRects()];
      return {
        bullet: mk ? mk.textContent : "",
        bulletLeft: mk ? R(mk).left : null,
        textLeft: R(lt).left,
        lines: new Set(rs.map(r => Math.round(r.top))).size,
        minLineLeft: Math.min(...rs.map(r => r.left))
      };
    });
    const bc = v.closest(".ned-bc"),
      ph = bc.querySelector(".ned-ph span"),
      bcs = cs(bc),
      pEl = v.querySelector(".o01bt-p"),
      ps = pEl ? cs(pEl) : null,
      phs = ph ? cs(bc.querySelector(".ned-ph")) : null;
    let hs = false;
    for (let e = v; e; e = e.parentElement)
      if (e.scrollWidth > e.clientWidth + 1 && /auto|scroll/.test(cs(e).overflowX)) hs = true;
    if (document.scrollingElement.scrollWidth > document.scrollingElement.clientWidth + 1) hs = true;
    const extra = {
      titleText: t ? t.textContent : null,
      titleStored: t ? t.closest("[data-o01bt]") && t.dataset.o01btO : null,
      textColor: cs(document.documentElement).getPropertyValue("--text").trim(),
      inkColor: cs(document.documentElement).getPropertyValue("--ink").trim(),
      pFont: ps ? ps.fontSize + "/" + ps.lineHeight : null,
      jobLab: phs ? { size: parseFloat(phs.fontSize), weight: +phs.fontWeight, color: phs.color } : null,
      cut: [v, ...v.querySelectorAll("*")].filter(
        e => /hidden|clip/.test(cs(e).overflowX) && e.scrollWidth > e.clientWidth + 1
      ).length,
      right: R(v).right,
      cardRight: R(bc).right - parseFloat(bcs.paddingRight),
      hscroll: hs,
      bullets: v.querySelectorAll(".o01bt-li .o01bt-mk").length,
      perList: [...v.querySelectorAll(":scope > .o01bt-ul:not(.o01bt-off)")].map(
        u => u.querySelectorAll(".o01bt-mk").length
      ),
      titleSize: ts ? parseFloat(ts.fontSize) : null,
      titleWeight: ts ? +ts.fontWeight : null
    };
    return {
      ...extra,
      view: true,
      gaps,
      widest,
      title: ts
        ? { font: ts.fontSize + " " + ts.fontWeight, tt: ts.textTransform, ls: ts.letterSpacing, color: ts.color }
        : null,
      items,
      left: R(v).left,
      blockLeft: R(bc).left,
      headLeft: ph ? R(ph).left : null,
      faint: getComputedStyle(document.documentElement).getPropertyValue("--faint").trim()
    };
  });
const near = (a, w, tol = 1) => a.length > 0 && a.every(x => Math.abs(x - w) <= tol);
const toRgb = hex => {
  const h = hex.replace("#", "");
  return `rgb(${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4, 6), 16)})`;
};
const T2 = m => {
  const t = m.title,
    ok =
      !!t &&
      m.titleSize === 14.5 &&
      m.titleWeight === 650 &&
      t.tt === "none" &&
      t.color === toRgb(m.inkColor) &&
      near(m.gaps.aboveTitle, 26) &&
      near(m.gaps.underTitle, 8);
  return ok
    ? {
        ok,
        note: `${m.titleSize}px ${m.titleWeight} ${t.color} "${m.titleText}"; above ${m.gaps.aboveTitle} under ${m.gaps.underTitle}`
      }
    : { why: { title: t, size: m.titleSize, weight: m.titleWeight, ink: m.inkColor, gaps: m.gaps } };
};
const T3 = (m, w) => {
  const ok = m.pFont === "13.5px/22.275px" && !m.hscroll && Math.abs(m.right - m.cardRight) <= 1 && m.cut === 0;
  return ok
    ? {
        ok,
        note: `widest ${m.widest}; cut ${m.cut}; text ${m.pFont}; column right ${Math.round(m.right)} <= card ${Math.round(m.cardRight)}`
      }
    : { why: { widest: m.widest, pFont: m.pFont, right: m.right, card: m.cardRight, hscroll: m.hscroll, cut: m.cut } };
};
const T6 = (k, m) => {
  const it = m.items || [],
    wrapped = it.filter(x => x.lines > 1),
    ok =
      k.join() === OWNER_KINDS.join() &&
      m.bullets === 9 &&
      it.every(x => x.bullet === "•") &&
      wrapped.length >= 1 /* job-width: one item wraps at the full width (two did in the 96-character column) */ &&
      wrapped.every(x => x.minLineLeft >= x.textLeft - 0.5 && x.textLeft - x.bulletLeft >= 10) &&
      m.titleText === "Missions principales";
  return ok
    ? { ok, note: `${k.join(",")}; ${m.bullets} bullets; ${wrapped.length} wrapped items hang; title "${m.titleText}"` }
    : { why: { kinds: k, bullets: m.bullets, wrapped: wrapped.length, title: m.titleText } };
};
for (const [w, h] of [
  [1440, 900],
  [1280, 800]
]) {
  const pm = await newPage({ viewport: { width: w, height: h } });
  await pm.goto(fx("nostore=1&need=m-" + w + "&title=Contract%20lead&jobtext=" + encodeURIComponent(FR)));
  await pm.waitForFunction(() => window.__ready);
  await wait(150);
  const m = await measure(pm);
  await step(`M ${w}x${h} the view is drawn for a text with titles and lists`, async () =>
    m.view ? { ok: true } : { why: m }
  );
  await step(
    `M ${w}x${h} every list item has the bullet (or its number) and hangs: a wrapped line starts under the text, not under the bullet`,
    async () => {
      const it = m.items || [],
        ok =
          it.length === 8 &&
          it.every(x => x.bullet === "•" && x.textLeft - x.bulletLeft >= 10 && x.minLineLeft >= x.textLeft - 0.5);
      return ok
        ? {
            ok,
            note: `${it.length} items, ${it.filter(x => x.lines > 1).length} wrapped, text ${Math.round(it[0].textLeft - it[0].bulletLeft)} px right of the bullet`
          }
        : { why: it };
    }
  );
  await step(
    `M ${w}x${h} the gaps: 26 above a title (V5), 8 under it, 12 between paragraphs, 6 under an intro, 6 between items`,
    async () => {
      const g = m.gaps || {},
        ok =
          near(g.aboveTitle, 26) &&
          near(g.underTitle, 8) &&
          near(g.underIntro, 6) &&
          near(g.betweenItems, 6) &&
          (g.betweenP || []).every(x => Math.abs(x - 12) <= 1);
      return ok ? { ok, note: JSON.stringify(g) } : { why: g };
    }
  );
  await step(`M ${w}x${h} the column starts at the block's left inset (the Job title's text)`, async () =>
    m.view && Math.abs(m.left - m.headLeft) <= 26 && m.left >= m.blockLeft - 0.5
      ? { ok: true, note: `view ${m.left}, block ${m.blockLeft}` }
      : { why: { left: m.left, block: m.blockLeft, head: m.headLeft } }
  );
  if (OUT) await pm.screenshot({ path: path.join(OUT, `fixture-${w}.png`), fullPage: true });
  await pm.goto(fx("nostore=1&need=o-" + w + "&title=Contract%20lead&jobtext=" + encodeURIComponent(OWNER)));
  await pm.waitForFunction(() => window.__ready);
  await wait(200);
  const mo = await measure(pm),
    ko = await drawnKinds(pm);
  await step(
    `T6 ${w}x${h} fixture: the owner's shape draws p, p, title, intro, a list of 9 with 9 bullets, its long items wrapped (one at the full width) and hanging`,
    async () => (mo.view ? T6(ko, mo) : { why: { view: false, kinds: ko } })
  );
  await step(
    `V5 ${w}x${h} fixture: the title is seen at a glance: 14.5 px, 650, the strongest text colour, sentence case, 26 above and 8 under`,
    async () => (mo.view ? T2(mo) : { why: { view: false } })
  );
  await step(
    `T3 ${w}x${h} fixture: the text is 13.5 px on 1.65 and uses its card: the text box ends on the card's right inset (within 1 px), no sideways scroll, nothing cut`,
    async () => (mo.view ? T3(mo, w) : { why: { view: false, widest: mo.widest } })
  );
  if (OUT) await pm.screenshot({ path: path.join(OUT, `fixture-owner-shape-${w}.png`), fullPage: true });
  await pm.context().close();
}
/* the paragraph gap needs two paragraphs in a row: a text with a title over two paragraphs */
await step("M two paragraphs in a row under a title are 12 px apart", async () => {
  const pg = await newPage();
  await pg.goto(
    fx(
      "nostore=1&need=m-pp&title=Contract%20lead&jobtext=" +
        encodeURIComponent(
          "Over de functie\n\nJe beheert de contracten van een groot project.\n\nJe werkt samen met de projectleider.\n\nTaken:\n- contracten\n- claims"
        )
    )
  );
  await pg.waitForFunction(() => window.__ready);
  await wait(100);
  const m = await measure(pg);
  await pg.context().close();
  return m.view && near(m.gaps.betweenP, 12)
    ? { ok: true, note: JSON.stringify(m.gaps.betweenP) }
    : { why: m.gaps || m };
});

/* ---------------------------------------------------------------- F: the fold */
/* job-width: invented sentences added so the long text still runs over 24 drawn lines at the full width of the card, at 1440 and 1280 */
const LONGMORE = [
  "Le chantier de Lunebourg comprend la pose de deux transformateurs, la reprise des fondations et le raccordement au réseau existant pendant les week-ends.",
  "Chaque avenant est préparé avec le bureau d'études, chiffré avec l'acheteur et défendu devant le client lors du comité mensuel de pilotage.",
  "Les sous-traitants envoient leurs situations de travaux le vingt du mois ; le responsable les contrôle avant le paiement et note chaque écart.",
  "Un registre des réclamations est tenu à jour avec les dates, les montants demandés, les pièces fournies et la position de chaque partie.",
  "Les réunions de chantier ont lieu le mardi matin, en français et en néerlandais, avec un compte rendu diffusé le jour même à toutes les équipes.",
  "La personne forme deux jeunes ingénieurs contrats à la lecture des conditions générales, aux délais de notification et à la tenue des preuves."
].join("\n\n");
const LONG =
  FR +
  "\n\n" +
  LONGMORE +
  "\n\n" +
  [
    "Les chantiers concernent trois postes électriques situés dans la région d'Anvers et un quatrième près de Gand, avec des équipes de génie civil et d'électromécanique.",
    "Le responsable travaille avec un acheteur, deux chefs de projet et un juriste, et rend compte chaque mois au directeur des opérations sur l'état des contrats.",
    "Les réclamations ouvertes portent sur des retards de livraison, des modifications de plans et des travaux supplémentaires demandés par le client final.",
    "Le poste demande des déplacements réguliers entre les chantiers, une voiture de société est prévue et le télétravail est possible un jour par semaine."
  ].join("\n\n");
for (const reduce of [false, true]) {
  await step(
    `F ${reduce ? "reduce motion" : "motion"}: over 24 lines the text folds with a fade and "Show the whole job text"; a click opens it ("Show less"), ${reduce ? "with no" : "with a .2 s"} height change; the word count shows`,
    async () => {
      const pg = await newPage(reduce ? { reducedMotion: "reduce" } : {});
      await pg.goto(fx("nostore=1&need=f-" + +reduce + "&title=Contract%20lead&jobtext=" + encodeURIComponent(LONG)));
      await pg.waitForFunction(() => window.__ready);
      await wait(120);
      const r0 = await pg.evaluate(() => {
        const v = document.querySelector("[data-o01bt]"),
          bt = document.querySelector("[data-o01bt-more]"),
          wc = document.querySelector("[data-o01bt-wc]");
        if (!v || !bt) return { none: true, v: !!v, bt: !!bt };
        const cs = getComputedStyle(v);
        return {
          h: v.getBoundingClientRect().height,
          full: v.scrollHeight,
          lh: parseFloat(cs.lineHeight),
          mask: cs.maskImage || cs.webkitMaskImage,
          label: bt.textContent,
          wc: wc && wc.textContent,
          td: cs.transitionDuration,
          tp: cs.transitionProperty
        };
      });
      if (r0.none) return { why: r0 };
      if (OUT && !reduce) await pg.screenshot({ path: path.join(OUT, "fixture-fold-closed.png"), fullPage: true });
      await pg.click("[data-o01bt-more]");
      await wait(reduce ? 30 : 60);
      const mid = await pg.evaluate(() => document.querySelector("[data-o01bt]").getBoundingClientRect().height);
      await wait(400);
      const r1 = await pg.evaluate(() => {
        const v = document.querySelector("[data-o01bt]"),
          cs = getComputedStyle(v);
        return {
          h: v.getBoundingClientRect().height,
          full: v.scrollHeight,
          mask: cs.maskImage || cs.webkitMaskImage,
          label: document.querySelector("[data-o01bt-more]").textContent
        };
      });
      await pg.click("[data-o01bt-more]");
      await wait(400);
      const r2 = await pg.evaluate(() => ({
        h: document.querySelector("[data-o01bt]").getBoundingClientRect().height,
        label: document.querySelector("[data-o01bt-more]").textContent
      }));
      const nw = LONG.replace(/^\s*-\s+/gm, "")
        .split(/\s+/)
        .filter(Boolean).length;
      const ok =
        r0.full > r0.h + 50 &&
        Math.round(r0.h / r0.lh) === 24 &&
        /gradient/.test(r0.mask) &&
        r0.label === "Show the whole job text" &&
        r0.wc === nw + " words" &&
        (reduce
          ? r0.td === "0s" && Math.abs(mid - r1.h) <= 1
          : r0.td === "0.2s" && /max-height/.test(r0.tp) && mid > r0.h + 1 && mid < r1.h - 1) &&
        Math.abs(r1.h - r1.full) <= 1 &&
        r1.label === "Show less" &&
        !/gradient/.test(r1.mask) &&
        Math.abs(r2.h - r0.h) <= 1 &&
        r2.label === "Show the whole job text";
      await pg.context().close();
      return ok
        ? {
            ok,
            note: `folded ${Math.round(r0.h)} px (${Math.round(r0.h / r0.lh)} lines) of ${r0.full}; mid ${Math.round(mid)}; open ${Math.round(r1.h)}; ${r0.wc}; ${r0.td}`
          }
        : { why: { r0, mid, r1, r2, nw } };
    }
  );
}

/* V4: the 17-block shape in the test page, both sizes */
const v4check = (k, m, hs) => {
  const ok =
    k.join() === SHAPE17_KINDS.join() &&
    JSON.stringify(m.perList) === "[8,5,9,4,5,3]" &&
    JSON.stringify(hs) === JSON.stringify(SHAPE17_TITLES);
  return ok
    ? { ok, note: `${k.join(",")}; bullets ${m.perList.join(",")}; titles ${hs.join(" / ")}` }
    : { why: { kinds: k, perList: m.perList, titles: hs } };
};
const heads = pg =>
  pg.evaluate(() => [...document.querySelectorAll("[data-o01bt] > .o01bt-h:not(.o01bt-off)")].map(e => e.textContent));
for (const [w, h] of [
  [1440, 900],
  [1280, 800]
]) {
  await step(
    `V4 ${w}x${h} fixture: the 17 blocks draw p, p, title, intro, list 8, title, intro, list 5, title, intro, list 9, intro, list 4, p, title, intro, list 5, intro, list 3; bullets 8, 5, 9, 4, 5, 3; the four titles`,
    async () => {
      const pg = await newPage({ viewport: { width: w, height: h } });
      await pg.goto(fx("nostore=1&need=v4-" + w + "&title=Contract%20lead&jobtext=" + encodeURIComponent(SHAPE17)));
      await pg.waitForFunction(() => window.__ready);
      await wait(200);
      const k = await drawnKinds(pg),
        m = await measure(pg),
        hs = await heads(pg);
      if (OUT) await pg.screenshot({ path: path.join(OUT, `fixture-shape17-${w}.png`), fullPage: true });
      await pg.context().close();
      return m.view ? v4check(k, m, hs) : { why: { view: false, kinds: k } };
    }
  );
}
/* V6: a click opens ONLY the clicked block, in place; every other block stays drawn; typing changes that block only; leaving draws it again */
await step(
  "V6 fixture 1440: a click in the second paragraph opens only that block in place (same column and type); the 4 titles and 34 bullets of the other blocks stay drawn; a typed word is stored in that block only; leaving draws the whole view again",
  async () => {
    const pg = await newPage();
    const sc = "v6" + (Date.now() % 100000);
    await pg.goto(fx(`store=${sc}&need=v6-need&title=Contract%20lead&jobtext=` + encodeURIComponent(SHAPE17)));
    await pg.waitForFunction(() => window.__ready);
    await wait(1500);
    const key = [...store.keys()].find(k => /^needdoc\./.test(k) && /v6-need/.test(k));
    if (!key) return { why: "no stored document" };
    const b0 = JSON.parse(JSON.stringify(store.get(key).value.d.blocks.filter(x => x.t === "job" || x.t === "p")));
    const ps = pg.locator("[data-o01bt] > .o01bt-p");
    const p2 = ps.nth(1);
    const r0 = await p2.boundingBox();
    const col0 = await pg.evaluate(() => {
      const p = document.querySelectorAll("[data-o01bt] > .o01bt-p")[1],
        s = getComputedStyle(p);
      return {
        left: p.getBoundingClientRect().left,
        top: p.getBoundingClientRect().top,
        font: s.fontSize + "/" + s.lineHeight
      };
    });
    await pg.mouse.click(r0.x + 40, r0.y + 5);
    await wait(200);
    const st = await pg.evaluate(() => {
      const a = document.activeElement,
        v = document.querySelector("[data-o01bt]"),
        s = a && getComputedStyle(a),
        r = a && a.getBoundingClientRect();
      return {
        editing: !!(a && a.matches(".ned-t") && a.closest("[data-o01bt-slot]")),
        view: !!(v && v.offsetParent),
        titles: v ? v.querySelectorAll(":scope > .o01bt-h:not(.o01bt-off)").length : 0,
        bullets: v
          ? [...v.querySelectorAll(":scope > .o01bt-ul:not(.o01bt-off) .o01bt-mk")].filter(e => e.offsetParent).length
          : 0,
        left: r && r.left,
        top: r && r.top,
        font: s && s.fontSize + "/" + s.lineHeight,
        caret: getSelection().anchorOffset,
        opened: a && a.closest(".ned-b") && a.closest(".ned-b").dataset.id
      };
    });
    if (OUT) await pg.screenshot({ path: path.join(OUT, "fixture-shape17-open-1440.png"), fullPage: true });
    await pg.keyboard.type("Zq ");
    await wait(800);
    const b1 = store.get(key).value.d.blocks.filter(x => x.t === "job" || x.t === "p"),
      changed = b1.map((x, i) => (x.x !== b0[i].x ? i : -1)).filter(i => i >= 0);
    await pg.mouse.click(5, 5);
    await wait(300);
    const back = await pg.evaluate(() => {
      const v = document.querySelector("[data-o01bt]");
      return {
        slot: !!document.querySelector("[data-o01bt-slot]"),
        bullets: v ? v.querySelectorAll(".o01bt-mk").length : 0,
        has: !!v && [...v.querySelectorAll(":scope > .o01bt-p")].some(e => e.textContent.includes("Zq "))
      };
    });
    const k = await drawnKinds(pg);
    await pg.context().close();
    const ok =
      st.editing &&
      st.view &&
      st.titles === 4 &&
      st.bullets === 34 &&
      Math.abs(st.left - col0.left) <= 1 &&
      Math.abs(st.top - col0.top) <= 1 &&
      st.font === col0.font &&
      changed.join() === "1" &&
      b1[1].x.includes("Zq ") &&
      !back.slot &&
      back.bullets === 34 &&
      back.has &&
      k.join() === SHAPE17_KINDS.join();
    return ok
      ? {
          ok,
          note: `open block ${st.opened} at caret ${st.caret}, left ${Math.round(st.left)} = ${Math.round(col0.left)}, ${st.font}; still drawn: ${st.titles} titles, ${st.bullets} bullets; stored change in block index ${changed.join()} only; after leaving: ${back.bullets} bullets, kinds whole`
        }
      : { why: { st, col0, changed, back, kinds: k } };
  }
);

/* T4: the fold counts drawn lines.*/
const SHORT14 = Array.from({ length: 14 }, (_, i) =>
  `Paragraphe ${String(i + 1).padStart(2, "0")} : la personne suit les contrats de sous-traitance du chantier de Lunebourg.`.slice(
    0,
    84
  )
).join("\n\n");
await step(
  "T4 fixture 1440: a text of 14 drawn lines (28 when counted from the text) does not fold; the long text still folds over 24 drawn lines",
  async () => {
    const pg = await newPage();
    await pg.goto(fx("nostore=1&need=t4&title=Contract%20lead&jobtext=" + encodeURIComponent(SHORT14)));
    await pg.waitForFunction(() => window.__ready);
    await wait(200);
    const a = await pg.evaluate(() => {
      const v = document.querySelector("[data-o01bt]");
      return {
        view: !!v,
        fold: !!document.querySelector(".o01bt-fold"),
        button: !!document.querySelector("[data-o01bt-more]"),
        lines: v
          ? [...v.querySelectorAll(".o01bt-p")].reduce(
              (n, e) => n + Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)),
              0
            )
          : null
      };
    });
    await pg.goto(fx("nostore=1&need=t4b&title=Contract%20lead&jobtext=" + encodeURIComponent(LONG)));
    await pg.waitForFunction(() => window.__ready);
    await wait(200);
    const b2 = await pg.evaluate(() => ({
      fold: !!document.querySelector(".o01bt-fold"),
      button: (document.querySelector("[data-o01bt-more]") || {}).textContent || "",
      wc: (document.querySelector("[data-o01bt-wc]") || {}).textContent || ""
    }));
    await pg.context().close();
    const ok = !a.fold && !a.button && b2.fold && b2.button === "Show the whole job text" && /^\d+ words$/.test(b2.wc);
    return ok
      ? { ok, note: `short: view ${a.view}, ${a.lines} drawn lines, no fold; long: folded, "${b2.button}", ${b2.wc}` }
      : { why: { a, b2 } };
  }
);

/* T5: a paste into the Job keeps the clipboard's line breaks in the stored text; Undo works; the view draws the titles and lists */
await step(
  "T5 fixture: a job text pasted in an empty Job is stored with its line breaks, Undo takes it back, and the view draws p, p, title, intro, list of 9",
  async () => {
    const pg = await newPage();
    const sc = "t5" + (Date.now() % 100000);
    await pg.goto(fx(`store=${sc}&need=t5-need&title=Contract%20lead`));
    await pg.waitForFunction(() => window.__ready);
    await wait(300);
    const key = () => [...store.keys()].find(k => /^needdoc\./.test(k) && /t5-need/.test(k)),
      jobX = () => {
        const k = key();
        const d = k && store.get(k).value.d;
        const j = d && d.blocks.find(x => x.t === "job");
        return j ? j.x : null;
      };
    await pg.click(".ned-job");
    const paste = () =>
      pg.evaluate(t => {
        const dt = new DataTransfer();
        dt.setData("text/plain", t);
        document.activeElement.dispatchEvent(
          new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true })
        );
      }, OWNER);
    await paste();
    await wait(900);
    const x1 = jobX();
    await pg.keyboard.press(process.platform === "darwin" ? "Meta+Z" : "Control+Z");
    await wait(900);
    const x2 = jobX();
    await paste();
    await wait(900);
    const x3 = jobX();
    await pg.evaluate(() => document.activeElement && document.activeElement.blur());
    await wait(400);
    const k = await drawnKinds(pg);
    await pg.context().close();
    const ok = x1 === OWNER && x2 === "" && x3 === OWNER && k.join() === OWNER_KINDS.join();
    return ok
      ? {
          ok,
          note: `stored ${x1.split("\n").length} lines = the clipboard's; Undo stored "${x2}"; view ${k.join(",")}`
        }
      : {
          why: {
            sameAsClipboard: x1 === OWNER,
            lines: x1 && x1.split("\n").length,
            want: OWNER.split("\n").length,
            start: x1 && x1.slice(0, 120),
            undo: x2 && x2.slice(0, 60),
            again: x3 === OWNER,
            kinds: k
          }
        };
  }
);

/* ---------------------------------------------------------------- E: editing still works, and an open writes nothing */
const SCOPE = "bt" + (Date.now() % 100000);
const pe = await newPage();
await pe.goto(fx(`store=${SCOPE}&need=e-1&title=Contract%20lead&jobtext=` + encodeURIComponent(FR)));
await pe.waitForFunction(() => window.__ready);
await wait(1500);
const docKey = () => [...store.keys()].find(k => /^needdoc\./.test(k) && /e-1/.test(k));
await step(
  "E the stored document is equal before and after an open (a reload writes nothing, no word of the job text changes)",
  async () => {
    const k = docKey();
    if (!k) return { why: "no stored document after the first open (the seed is saved once)" };
    const before = JSON.stringify(store.get(k).value.d),
      p0 = puts.length;
    await pe.reload();
    await pe.waitForFunction(() => window.__ready);
    await wait(1500);
    const after = JSON.stringify(store.get(k).value.d),
      joined = store
        .get(k)
        .value.d.blocks.filter(x => x.t === "job" || x.t === "p")
        .map(x => x.x)
        .join("\n\n");
    const ok =
      before === after &&
      puts.length === p0 &&
      joined ===
        FR.split(/\n\s*\n/)
          .map(x => x.trim())
          .join("\n\n");
    return ok
      ? { ok, note: `${before.length} characters, equal; ${puts.length - p0} writes on the second open` }
      : { why: { equal: before === after, writes: puts.length - p0 } };
  }
);
await step(
  "E a click on a list item opens its block at that place; typing changes that block only; leaving draws the view again with the new words",
  async () => {
    const k = docKey(),
      v0 = JSON.parse(JSON.stringify(store.get(k).value.d.blocks.filter(x => x.t === "job" || x.t === "p")));
    const li = pe.locator(".o01bt-lt", { hasText: "Suivre les avenants" });
    if (!(await li.count())) return { why: "no drawn list item" };
    const bx = await li.boundingBox();
    await pe.mouse.click(bx.x + 3, bx.y + bx.height / 2);
    await wait(120);
    const st = await pe.evaluate(() => {
      const a = document.activeElement;
      return {
        editing: !!(a && a.matches(".ned-t")),
        view: !!document.querySelector("[data-o01bt]") && !!document.querySelector("[data-o01bt]").offsetParent,
        caret: getSelection().anchorOffset,
        row: a && a.closest(".ned-b") && a.closest(".ned-b").dataset.t,
        text: a && a.textContent
      };
    });
    await pe.keyboard.type("Zq ");
    await wait(700);
    const v1 = store.get(k).value.d.blocks.filter(x => x.t === "job" || x.t === "p"),
      changed = v1.filter((x, i) => x.x !== v0[i].x);
    await pe.mouse.click(5, 5);
    await wait(200);
    const back = await pe.evaluate(() => {
      const v = document.querySelector("[data-o01bt]");
      return {
        view: !!v && !!v.offsetParent,
        has:
          !!v &&
          [...v.querySelectorAll(".o01bt-lt")].some(
            e => e.textContent === "Zq Suivre les avenants et les décomptes mensuels"
          )
      };
    });
    const ok =
      st.editing &&
      st.view &&
      changed.length === 1 &&
      changed[0].x.includes("\nZq Suivre les avenants") &&
      back.view &&
      back.has;
    return ok
      ? { ok, note: `editing in the ${st.row} block, caret ${st.caret}; one block changed; the view drew it again` }
      : { why: { st, changed: changed.map(x => x.x.slice(0, 80)), back } };
  }
);
await step("E the Job block keeps its grip (drag and the block menu) while the view shows", async () => {
  await pe.hover(".ned-b[data-t=job] .o01bt-v");
  await wait(150);
  const g = await pe.evaluate(() => {
    const g = document.querySelector('.ned-b[data-t="job"] > .ned-grip');
    return g ? { op: getComputedStyle(g).opacity, w: g.getBoundingClientRect().width } : null;
  });
  return g && g.w > 0 && +g.op > 0 ? { ok: true, note: JSON.stringify(g) } : { why: g };
});
await step("E read only (a closed need): the view draws the same shape and a click opens nothing", async () => {
  const pr = await newPage();
  await pr.goto(fx("nostore=1&ro=1&need=e-ro&title=Contract%20lead&jobtext=" + encodeURIComponent(FR)));
  await pr.waitForFunction(() => window.__ready);
  await wait(100);
  const k = await drawnKinds(pr);
  const li = pr.locator(".o01bt-lt").first();
  if (await li.count()) await li.click();
  await wait(100);
  const ed = await pr.evaluate(() => !!(document.activeElement && document.activeElement.isContentEditable));
  await pr.context().close();
  return k.join() === CASES[0][2].join() && !ed ? { ok: true, note: k.join(",") } : { why: { kinds: k, editing: ed } };
});

/* ---------------------------------------------------------------- A: in the app, sample and real mode, both sizes */
async function appRun(mode, base) {
  for (const [w, h] of [
    [1440, 900],
    [1280, 800]
  ]) {
    const pa = await newPage({ viewport: { width: w, height: h } });
    if (mode === "sample")
      await pa.unroute(
        "**/api/v3/**"
      ); /* sample mode: the app's own answers through its front (nostore=1 keeps nothing) */
    else {
      await pa.unroute("**/api/v3/**");
      await pa.route("**/api/v3/state/**", r =>
        r.request().method() === "GET"
          ? r.continue()
          : r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' })
      );
    } /* real mode: reads go to the invented database, writes stop here */
    const addr =
      base + (base.includes("?") ? "&" : "?") + "view=o01-need&nopdl=1" + (mode === "sample" ? "&nostore=1" : "");
    await step(
      `T6 A ${mode} ${w}x${h}: an invented need whose job text (need.jobText, as a CRM request brings it) has the owner's shape: kinds, 9 bullets, wrapped items hang, the title of T2, the widths of T3`,
      async () => {
        await pa.goto(addr, { waitUntil: "load" });
        {
          /* the same in both modes (a paste into the Job loses its line breaks at 3ee8f5ce already, see the lane's HANDOFF): the invented database holds no need for this person: an invented need with a job text, as a CRM request brings it (need.jobText), is put in the page's memory only (no write: the store's writes stop at this test) */
          await pa.waitForFunction(
            () => window.moonshine.O01X && window.moonshine.APP && typeof window.moonshine.APP.go === "function",
            null,
            {
              timeout: 12000
            }
          );
          await wait(800);
          await pa.evaluate(t => {
            const X = window.moonshine.O01X,
              n = {
                id: "bt-need-" + Date.now(),
                need: "Responsable des contrats",
                client: "Northvale Grid",
                jobText: t,
                started: true,
                people: []
              };
            X.needs.push(n);
            X.ui.open = X.needs.length - 1;
            X.open = n;
            window.moonshine.APP.go("o01-need");
          }, OWNER);
          await pa.waitForSelector('.ned-b[data-t="job"] .ned-t', {
            timeout: 12000,
            state: "attached"
          }); /* the Job's own text is hidden while the view draws it */
          await wait(600);
        }
        const k = await drawnKinds(pa),
          m = await measure(pa),
          lab = await pa.evaluate(() => {
            const l = document.querySelector(".o01nt-lab"),
              e = l || Object.assign(document.createElement("span"), { className: "o01nt-lab", textContent: "x" });
            if (!l) document.body.appendChild(e);
            const s = getComputedStyle(e),
              r = {
                font: s.fontSize + " " + s.fontWeight,
                tt: s.textTransform,
                ls: s.letterSpacing,
                color: s.color,
                onPage: !!l
              };
            if (!l) e.remove();
            return r;
          });
        await pa.evaluate(() => {
          const v = document.querySelector('.ned-b[data-t="job"]');
          if (v) v.scrollIntoView({ block: "start" });
        });
        await wait(250);
        if (OUT) await pa.screenshot({ path: path.join(OUT, `app-${mode}-${w}.png`) });
        if (!m.view) return { why: { view: false, kinds: k, label: lab } };
        const r6 = T6(k, m),
          r2 = T2(m),
          r3 = T3(m, w),
          ok = r6.ok && r2.ok && r3.ok;
        return ok
          ? { ok, note: [r6.note, r2.note, r3.note].join(" | ") }
          : { why: { T6: r6.why || "ok", T2: r2.why || "ok", T3: r3.why || "ok" } };
      }
    );
    await step(
      `V4 A ${mode} ${w}x${h}: an invented need with the 17-block shape draws its kinds, bullets 8, 5, 9, 4, 5, 3 and four titles of V5; a click in the second paragraph opens only that block`,
      async () => {
        await pa.evaluate(t => {
          const X = window.moonshine.O01X,
            n = {
              id: "bt17-" + Date.now(),
              need: "Responsable des contrats 17",
              client: "Northvale Grid",
              jobText: t,
              started: true,
              people: []
            };
          X.needs.push(n);
          X.ui.open = X.needs.length - 1;
          X.open = n;
          window.moonshine.APP.go("o01-need");
        }, SHAPE17);
        await pa.waitForSelector('.ned-b[data-t="job"] .ned-t', { timeout: 12000, state: "attached" });
        await wait(700);
        const k = await drawnKinds(pa),
          m = await measure(pa),
          hs = await heads(pa);
        await pa.evaluate(() => {
          const v = document.querySelector('.ned-b[data-t="job"]');
          if (v) v.scrollIntoView({ block: "start" });
        });
        await wait(250);
        if (OUT && w === 1440) await pa.screenshot({ path: path.join(OUT, `app-${mode}-shape17-1440-rest.png`) });
        if (!m.view) return { why: { view: false, kinds: k } };
        const r4 = v4check(k, m, hs),
          r5 = T2(m);
        const p2 = pa.locator("[data-o01bt] > .o01bt-p").nth(1),
          bx = await p2.boundingBox();
        await pa.mouse.click(bx.x + 40, bx.y + 5);
        await wait(250);
        const st = await pa.evaluate(() => {
          const a = document.activeElement,
            v = document.querySelector("[data-o01bt]");
          return {
            editing: !!(a && a.matches(".ned-t") && a.closest("[data-o01bt-slot]")),
            titles: v ? v.querySelectorAll(":scope > .o01bt-h:not(.o01bt-off)").length : 0,
            bullets: v
              ? [...v.querySelectorAll(":scope > .o01bt-ul:not(.o01bt-off) .o01bt-mk")].filter(e => e.offsetParent)
                  .length
              : 0
          };
        });
        if (OUT && w === 1440) await pa.screenshot({ path: path.join(OUT, `app-${mode}-shape17-1440-open.png`) });
        const r6 = st.editing && st.titles === 4 && st.bullets === 34,
          ok = r4.ok && r5.ok && r6;
        return ok
          ? {
              ok,
              note: [r4.note, r5.note, `open: 1 block, ${st.titles} titles and ${st.bullets} bullets still drawn`].join(
                " | "
              )
            }
          : { why: { V4: r4.why || "ok", V5: r5.why || "ok", V6: st } };
      }
    );
    await pa.context().close();
  }
}
if (process.env.APP_BASE) await appRun("sample", process.env.APP_BASE);
else notRun.push("A sample mode in the app (APP_BASE not set)");
if (process.env.APP_REAL) {
  if (/:4000\b/.test(process.env.APP_REAL)) notRun.push("A real mode: APP_REAL points at port 4000, refused");
  else await appRun("real", process.env.APP_REAL);
} else notRun.push("A real mode in the app (APP_REAL not set)");

say(errs.length === 0, "no page error", errs.slice(0, 4));
say(outside.length === 0, "no request left this computer", outside.slice(0, 4));
notRun.forEach(n => console.log("NOT RUN " + n));
await b.close();
srv.close();
clearTimeout(kill);
console.log(`brief-type: ${bad ? bad + " BAD" : "all OK"}`);
process.exit(bad ? 1 : 0);
