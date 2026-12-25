/* J21: Work one need on its page, design 6A.
   Written before the parts it needs exist: today it is red at J21#1 ("J21: expected: the need's document starts").
   Invented data only: the client and need are from the plan's cast and sample/invented-names.json; the files are made by the test.
   Sign-in (runner part L3) does not exist yet: as rule T4 says, the test opens the app as it is today.
   J21#2 needs runner part L8 (a tab with older page code) and begins with the assertion that says so.
   Locators come from the real Need page (screen-need.ts, need-doc.ts) and journeys/seed-drives/drive-need-6a.mjs, drive-need-doc.mjs, drive-file-viewer.mjs. */

import assert from "node:assert/strict";
import { test, expect, step } from "../lib/journey.ts";

/* L:start  locator table: name: [selector, view, source, flag, act]  (the probe reads it; "after: an empty need" = only the planted N4 is empty, the sample needs are not) */
const STAGES = ["Sourced", "Selected", "Contacted", "Replied", "Interviewed", "Submitted"]; // the six steps of the need's funnel, as the screens draw them (public/app/ui/screen-need.ts line 76)
const V = "o01-need&tab=brief";
const EMPTY = "after: an empty need (only the planted N4 is empty; the sample's needs are not)";
const L = {
  needsList: ["[data-hm-all]", "o01-home", "home/home.tsx"],
  needCard: [".o01nl-card", "o01-needs", "drive-need.mjs:36"],
  title: [".nd .ms-head h1", V, "drive-need.mjs:79"],
  tabBrief: ["role=tab[name=/^Brief/]", V, "drive-need-6a.mjs; the tab a person sees"],
  tabPeople: ["role=tab[name=/^People/]", V, "drive-need-6a.mjs; the tab a person sees"],
  tabSearches: ["role=tab[name=/^Searches/]", V, "drive-need-6a.mjs; the tab a person sees"],
  tabNotes: ["role=tab[name=/^Notes/]", V, "drive-need-6a.mjs; the tab a person sees"],
  startCrm: ['.ned-start[data-way="crm"]', V, "need-doc.ts:627", EMPTY],
  startPaste: ['.ned-start[data-way="paste"]', V, "need-doc.ts:627", EMPTY],
  startWrite: ['.ned-start[data-way="write"]', V, "need-doc.ts:627", EMPTY],
  editor: ["#view .ned-t[contenteditable]", V, "drive-need-6a.mjs", "after: the document is started (typing)"],
  critRow: [".ned-cr", V, "drive-need-doc.mjs:ned-cr"],
  critStep: [".ned-cr [data-ned-stp]", V, "drive-need-doc.mjs:ned-stp"],
  critAdd: ["[data-ned-first]", V, "need-doc.ts:746", EMPTY],
  critNew: ["[data-ned-newc]", V, "need-doc.ts:742", "after: Add a criterion is clicked", "[data-ned-first]"],
  newClient: ['[data-tp="brief"] [data-s-newclient]', V, "drive-need-6a.mjs", EMPTY],
  clientName: [
    "[data-s-ncl-name]",
    V,
    "screen-need.ts:1070",
    "after: New client is clicked",
    ['[data-tp="brief"] [data-s-newclient]']
  ],
  clientTeam: [
    "[data-s-ncl-team]",
    V,
    "screen-need.ts:1070",
    "after: New client is clicked",
    ['[data-tp="brief"] [data-s-newclient]']
  ],
  clientOk: [
    "[data-s-ncl-ok]",
    V,
    "screen-need.ts:1071",
    "after: New client is clicked",
    ['[data-tp="brief"] [data-s-newclient]']
  ],
  clientPop: [
    "[data-s-clpop]",
    V,
    "screen-need.ts:1106",
    "after: New client is clicked",
    ['[data-tp="brief"] [data-s-newclient]']
  ],
  searchBox: [
    '[data-tp="searches"] [data-s-run] textarea',
    V,
    "drive-need-6a.mjs:109",
    "after: the Searches tab is open",
    '[data-s-tab="searches"]'
  ],
  runSearch: [
    '[data-tp="searches"] [data-s-runsearch]',
    V,
    "drive-need-6a.mjs:108",
    "after: the Searches tab is open",
    '[data-s-tab="searches"]'
  ],
  readBox: ["[data-s-read]", V, "drive-need-6a.mjs:116", "after: Run search is clicked with a sentence"],
  funnelFold: ["[data-s-fold]", V, "drive-need-6a.mjs"],
  funnelStep: ["[data-s-funnel] [data-s-step]", V, "drive-need.mjs:42"],
  calibrate: [
    "[data-ned-cal]",
    V,
    "drive-need-doc.mjs:116",
    "after: the criteria part is drawn (needs people: off for an empty need)"
  ],
  card: [
    "[data-cal-card]",
    "o01-criteria",
    "calib-dock.ts:163; J13.spec.ts",
    "after: Calibrate is clicked",
    "[data-ned-cal]"
  ],
  row: ['[data-tp="people"] [data-t-row]', "o01-need&tab=people", "drive-need.mjs:20"],
  statusCell: ['[data-tp="people"] [data-t-row] [data-t-menu^="st:"]', "o01-need&tab=people", "drive-need.mjs:21"],
  viewBest: ['[data-t-view="best"]', "o01-need&tab=people", "drive-need.mjs:111"],
  noteIn: ["[data-s-notein]", "o01-need&tab=notes", "screen-need.ts:1063"],
  noteAdd: ["[data-s-noteadd]", "o01-need&tab=notes", "screen-need.ts:1171"],
  note: ["[data-s-note]", "o01-need&tab=notes", "screen-need.ts:848"],
  fileBlock: [".ned-file", V, "drive-need-doc.mjs:93", "after: a file is added"],
  viewer: [".ned-v", V, "drive-need-doc.mjs:91", "after: a file is clicked"],
  viewerPage: [".ned-page[data-rendered]", V, "drive-need-doc.mjs:94", "after: a PDF is open in the viewer"],
  viewerFull: ["[data-vx]", V, "need-doc.ts:875 (Expand to the full window)", "after: a file is clicked"],
  viewerClose: ["[data-vc]", V, "need-doc.ts:875 (Close)", "after: a file is clicked"],
  recBlock: [".ned-rec", V, "need-doc.ts:599", "after: /Recording is chosen"],
  recLink: ["[data-ned-link]", V, "need-doc.ts:599", "after: /Recording is chosen"],
  filled: ["[data-s-done]", V, "screen-need.ts:974", "after: the sixth stage is set on a person"],
  reopen: ["[data-s-reopen]", V, "screen-need.ts:1183", "after: the sixth stage is set on a person"]
};
/* L:end */
const sel = k => L[k][0];

// T14: an action waits inside an expect with the step's message, so a missing part shows that message, never a bare time-out.
const hit = async (loc, m, method, ...args) => {
  await (method === "setInputFiles" ? expect(loc, m).toBeAttached() : expect(loc, m).toBeVisible());
  await loc[method](...args);
};

/** A small valid PDF of two pages, made here (invented content). */
function twoPagePdf() {
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 5 0 R >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 6 0 R >>",
    "<< /Length 0 >>\nstream\n\nendstream",
    "<< /Length 0 >>\nstream\n\nendstream"
  ];
  let out = "%PDF-1.4\n% invented brief for journey J21\n";
  const at: number[] = [];
  objs.forEach((o, i) => {
    at.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map(n => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out);
}

test("J21: Work one need on its page, design 6A", async ({ page, app, ids, plant }) => {
  const people = plant.roster().people;
  const SENTENCE = "Engineer in Belgium, speaks Dutch"; // the search of J21#4: the sample people search finds the engineers who speak Dutch
  const worked = people.find(p => p.id === "roster-2"); // the person J21#7 moves to the sixth step: one the search of J21#4 finds (a site engineer who speaks Dutch)
  const n4 = ids.next();
  const needUid = `need-${n4}`;
  // N4: empty (real need record, screen-need.ts:118), two scored criteria (Retail sales 50, Negotiation 50) and the must-have "Drives"; no needdoc, no people, no search.
  // the choices of J21#6 follow the words of NEGO the person lists as skills (2, 1 or 0); no AI is connected, so nobody has a score
  const NEGO = ["reporting", "project data"];
  await plant.doc(
    "x.needs",
    await plant.criteria([
      {
        uid: needUid,
        need: "Field sales lead",
        client: "Kadenwyck Foods SA",
        clientTeam: "",
        own: ["Ilse Marvent"],
        closes: "",
        state: "searching",
        mine: true,
        found: 0,
        crit: [
          {
            id: "c1",
            name: "Retail sales",
            must: false,
            w: 50,
            def: "Sells to shops (invented)"
          },
          {
            id: "c2",
            name: "Negotiation",
            must: false,
            w: 50,
            def: "Negotiates prices and terms (invented)"
          },
          {
            id: "m1",
            name: "Drives",
            must: true,
            w: 0,
            def: "Holds a driving licence (invented)"
          }
        ],
        note: "invented record for journey J21"
      }
    ])
  ); // the criteria where the page stores them (plant.criteria, as J13)
  const brief = { name: "kadenwyck-brief.pdf", mimeType: "application/pdf", buffer: twoPagePdf() };
  const big = {
    name: "kadenwyck-big.bin",
    mimeType: "application/octet-stream",
    buffer: Buffer.alloc(6 * 1024 * 1024, 7)
  };
  const doc = async key => (await plant.sql("select value from app_state where key = $1", [key]))[0]?.value;
  const needsDoc = async () => {
    const v = await doc("x.needs");
    return (Array.isArray(v) ? v : (v?.d ?? [])).find(n => n.uid === needUid);
  };
  /* the key of the need's document as the page names it (need-doc.ts:74-77): "needdoc." + san(the need's id, else "<client>|<title>") */
  const pageHash = s => {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  };
  const san = s => {
    const t = String(s),
      c = t
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, "");
    return (c.length > 24 || /[^a-z0-9_-]/.test(t) ? c.slice(0, 20) + "-" + pageHash(t) : c) || "x";
  };
  const docId = n => san(n.id != null ? n.id : `${n.client}|${n.need}`);
  const needdoc = async () => {
    const n = await needsDoc();
    return JSON.stringify((n && (await doc(`needdoc.${docId(n)}`))) ?? null);
  };
  const card = () => page.locator(sel("needCard")).filter({ hasText: "Field sales lead" }).first();
  // status home: the people document `data`, the person's marks per need ("o01st"); never the table pipeline_entry.
  // A person the search found is kept there under the page's id of a found person: "pdl-" + the people search's id (searches/person.ts pdlPerson)
  const personHome = async p => {
    const d = (await plant.sql("select value from app_state where key = 'data'"))[0]?.value;
    const find = o => {
      if (o && typeof o === "object") {
        if (o.id === p.id || o.id === `pdl-${p.id}`) return o;
        for (const v of Object.values(o)) {
          const r = find(v);
          if (r) return r;
        }
      }
      return null;
    };
    return find(d);
  };
  const stepHome = async p => Object.values((await personHome(p))?.o01st ?? {}).filter(Number.isFinite);
  const dayHome = async (p, step: number) => {
    const [days] = Object.values<{ [step: number]: string }>((await personHome(p))?.o01on ?? {});
    return days?.[step]?.slice(0, 10);
  };
  const SIXTH = STAGES[5]; // the sixth step of the funnel ("Submitted"); the plan says "Placed"
  const hasFilter = async loc =>
    loc.evaluate(e => {
      const c = getComputedStyle(e),
        b = getComputedStyle(e, "::backdrop");
      return `${c.backdropFilter} ${"webkitBackdropFilter" in c ? c.webkitBackdropFilter : undefined} ${c.filter} ${b.backdropFilter} ${"webkitBackdropFilter" in b ? b.webkitBackdropFilter : undefined} ${b.backgroundColor}`;
    }); // the app's popup layer (.o01ov) is lifted into the top layer by shell.ts and blurs and darkens on its ::backdrop (screen.css), as J22 reads it

  // runner part L3: signed in as the cast account R1. Not called before the part exists, so the journey's planned red-first step stays the first failure today;
  // the assertion that asks for the part is the first line of step 2.
  if (typeof app.signIn === "function") await app.signIn(page, "R1");

  await step("J21#1", async () => {
    const m = "J21: expected: the need's document starts";
    await page.goto("/app/ui/index.html");
    await hit(page.locator(sel("needsList")), m, "click");
    await expect(card(), m).toBeVisible(); // the planted need N4
    await hit(card(), m, "click");
    await expect(page.locator(sel("title")), m).toContainText("Field sales lead");
    for (const t of ["tabBrief", "tabPeople", "tabSearches", "tabNotes"])
      await expect(page.locator(sel(t)), m + " (four tabs)").toBeVisible();
    await expect(page.locator("[data-s-funnel] [data-s-step]"), m + " (the funnel)").toHaveCount(6);
    for (const w of ["crm", "paste", "write"])
      await expect(
        page.locator(sel("start" + w[0].toUpperCase() + w.slice(1))),
        m + " (three ways to start)"
      ).toBeVisible();
    expect(await needdoc(), m + " (no needdoc before the pick)").toBe("null");
    await hit(page.locator(sel("startWrite")), m, "click"); // "typing"
    await expect(page.locator(sel("editor")).first(), m + " (the document opens ready to write)").toBeVisible();
    await expect.poll(needdoc, { message: m + " (needdoc.<N4> exists)" }).not.toBe("null");
  });

  await step("J21#2", async () => {
    expect(
      typeof app.signIn,
      "J21#2: needs the runner part L3: a page signed in as a cast account (app.signIn(page, account))"
    ).toBe("function");
    // runner part L8: a second tab that keeps older page code while the app serves newer code
    expect(
      typeof app.olderTab,
      "J21#2: needs the runner part L8: a second tab that keeps older page code while the app serves newer code (app.olderTab)"
    ).toBe("function");
    const m = "J21: expected: the document and the criteria saved";
    const paragraph =
      "Field sales lead for the north: calls on retail chains, owns the pipeline, reports to the sales director.";
    assert.ok(app.olderTab);
    const older = await app.olderTab("older"); // opened before the save; its page keeps the older page code
    await older.page.goto(page.url());
    await hit(page.locator(sel("editor")).first(), m, "click");
    await page.keyboard.type(paragraph);
    await page.keyboard.press("Enter");
    await page.keyboard.type("/");
    await expect(page.locator(".ned-sm"), m + " (the block menu opens on /)").toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByText("Has sold to retail chains"), m + " (the criterion is absent before)").toHaveCount(0);
    await hit(page.locator("[data-ned-edit]").first(), m, "click"); // the steps show while the criteria are edited (need-doc.ts:703, ed)
    for (let i = 0; i < 2; i++)
      await hit(
        page.locator(sel("critRow")).filter({ hasText: "Retail sales" }).locator('[data-ned-stp="5"]'),
        m,
        "click"
      ); // weight 50 to 60: the step is 5 (need-doc.ts:703, :751)
    await expect(page.locator(sel("critRow")).filter({ hasText: "Retail sales" }), m).toContainText("60");
    await expect
      .poll(
        async () =>
          (await page.locator("[data-ned-pc]").allInnerTexts()).reduce((a, t) => a + (parseInt(t, 10) || 0), 0),
        { message: m + " (the weights total 100%)" }
      )
      .toBe(100); // each scored criterion shows its share ([data-ned-pc], need-doc.ts:703); the head shows no total
    if (await page.locator(sel("critAdd")).count()) await hit(page.locator(sel("critAdd")), m, "click"); // "Add a criterion" shows only on a need with no criterion; while editing, the field is there already
    await hit(page.locator(sel("critNew")), m, "fill", "Has sold to retail chains");
    await page.keyboard.press("Enter");
    await expect(page.locator(sel("critRow")).filter({ hasText: "Has sold to retail chains" }), m).toHaveCount(1);
    await expect(page.locator(sel("editor")).first(), m).toContainText(paragraph);
    const share60 = (
      await page.locator(sel("critRow")).filter({ hasText: "Retail sales" }).locator("[data-ned-pc]").innerText()
    ).trim(); // weights always total 100%: the criterion added changes every share
    await page.reload();
    await expect(page.locator(sel("editor")).first(), m + " (reload: the text)").toContainText(paragraph);
    await expect(
      page.locator(sel("critRow")).filter({ hasText: "Has sold to retail chains" }),
      m + " (reload: the criterion)"
    ).toHaveCount(1);
    await expect(
      page.locator(sel("critRow")).filter({ hasText: "Retail sales" }),
      m + " (reload: the weight)"
    ).toContainText(share60); // the share kept: 60 of the weights, shown as its share once the third criterion was added
    await older.page.locator(sel("editor")).first().click(); // the older tab saves its stale document after the newer save
    await older.page.keyboard.type(" stale");
    await page.reload();
    await expect(
      page.locator(sel("editor")).first(),
      m + " (the older tab did not overwrite the newer text)"
    ).toContainText(paragraph);
    await expect(
      older.page.getByText(/your copy is old|older copy|out of date/i).first(),
      m + " (the older tab is told)"
    ).toBeVisible();
    expect(await needdoc(), m).toContain("calls on retail chains");
    const n = await needsDoc();
    // a need's criteria as the page stores them (journeys/lib/plant.ts criteria): n.cr { ids, so, S.w } on the need, each criterion whole in x.spec._add
    const added = ((await doc("x.spec"))?.d?._add ?? []).filter(c => (n.cr?.ids ?? []).includes(c.id));
    expect(JSON.stringify(added.map(c => c.name)), m + " (x.needs holds the new criterion)").toContain(
      "Has sold to retail chains"
    );
    expect(
      (n.cr?.so ?? []).reduce((a, id) => a + Number(n.cr.S?.w?.[id] ?? 0), 0),
      m + " (the weights total 100)"
    ).toBe(100);
  });

  const BRIEF_CLIENT = '[data-tp="brief"] [data-s-client]'; // the client card of the Brief tab (the Notes tab draws the same card in its rail: screen-need.ts:1035, :1097)
  await step("J21#3", async () => {
    const m = "J21: expected: the client card shows the new client";
    await expect(page.locator(BRIEF_CLIENT), m + " (the card said Kadenwyck Foods SA before)").toContainText(
      "Kadenwyck Foods SA"
    );
    await expect(page.locator(BRIEF_CLIENT), m).not.toContainText("Ostrelle SA");
    await hit(page.locator(sel("newClient")), m, "click");
    await expect(page.locator(sel("clientPop")), m).toBeVisible();
    expect(
      await hasFilter(page.locator(".o01ov, [data-s-clpop]").first()),
      m + " (the page behind is darkened and blurred)"
    ).toMatch(/blur/);
    await hit(page.locator(sel("clientName")), m, "fill", "Ostrelle SA");
    await hit(page.locator(sel("clientTeam")), m, "fill", "Retail");
    await hit(page.locator(sel("clientOk")), m, "click");
    await expect(page.locator(sel("clientPop")), m + " (the pop-up is gone)").toHaveCount(0);
    await expect(page.locator(BRIEF_CLIENT), m).toContainText("Ostrelle SA");
    await expect
      .poll(async () => (await needsDoc())?.client, {
        message: m + " (x.needs holds the new client; the store writes it grouped, about 0.4 s later)",
        timeout: 5000
      })
      .toBe("Ostrelle SA");
    const n = await needsDoc();
    expect(n.client, m + " (x.needs holds the new client)").toBe("Ostrelle SA");
    expect(n.clientTeam, m).toBe("Retail");
  });

  await step("J21#4", async () => {
    const m = "J21: expected: the search runs";
    expect(JSON.stringify((await doc("x.searches")) ?? null), m + " (no search for N4 before)").not.toContain(SENTENCE);
    await hit(page.locator(sel("tabSearches")), m, "click");
    await hit(page.locator(sel("searchBox")), m, "fill", SENTENCE);
    const before = (await plant.sql("select key from app_state where key ~ '^@server/people-run\\.[^.]+$'")).length;
    await hit(page.locator(sel("runSearch")), m, "click"); // real entry: Run search opens the read box with the sentence; the run is the next click
    await expect(page.locator(sel("readBox")), m).toContainText("Belgium");
    await hit(page.locator("[data-s-read] [data-s-go]"), m, "click"); // "Run the search" (drive-need-6a.mjs:116)
    await expect(page.getByText(/running/i).first(), m).toBeVisible();
    // the people arrive in the search's own table inside the tab (searches/one.tsx, drawn in the tab by need/searches.tsx)
    await expect(page.locator('[data-tp="searches"] [data-t-row]').first(), m + " (people arrive)").toBeVisible();
    expect(JSON.stringify(await doc("x.searches")), m + " (x.searches holds the sentence and the schedule)").toContain(
      "Belgium, speaks Dutch"
    );
    const after = (await plant.sql("select key from app_state where key ~ '^@server/people-run\\.[^.]+$'")).length;
    expect(after - before, m + " (one run for the one click)").toBe(1);
  });

  await step("J21#5", async () => {
    const m = "J21: expected: the fold is kept for the person";
    // the folded funnel is one line of 44 px that keeps its six counts readable (lane-need.css .o01flow.need.fold; drive-need-6a.mjs:318),
    // so the check is the line's height, not the count of its steps. A search open in the tab folds the funnel for as long as it is
    // open (screen-need.ts foldView, screen-need-search.ts fold); on the Brief tab the funnel has the form the person keeps.
    const flow = page.locator("[data-s-funnel]");
    const height = () => flow.evaluate(e => Math.round(e.getBoundingClientRect().height));
    await hit(page.locator(sel("tabBrief")), m, "click"); // the Brief tab: the funnel in the form the person keeps
    await expect(page.locator(sel("funnelStep")), m + " (the six steps)").toHaveCount(6);
    await expect(flow, m + " (the funnel is open before)").not.toHaveClass(/\bfold\b/);
    await expect.poll(height, { message: m + " (the funnel is open before: more than one line)" }).toBeGreaterThan(120);
    await page.keyboard.press("f"); // key F; the chevron is [data-s-fold]
    await expect(flow, m + " (the funnel is one line)").toHaveClass(/\bfold\b/);
    await expect.poll(height, { message: m + " (the funnel is one line: 44 px)" }).toBe(44);
    await expect(page.locator(sel("funnelFold")), m).toHaveAttribute("aria-pressed", "true");
    await expect
      .poll(async () => JSON.stringify(await doc("ui.needpage")), { message: m + " (ui.needpage holds the fold)" })
      .toMatch(/"fold":true/);
    await page.reload();
    await expect(flow, m + " (still folded after a reload)").toHaveClass(/\bfold\b/);
    await expect.poll(height, { message: m + " (still one line after a reload)" }).toBe(44);
    await hit(page.locator(sel("funnelFold")), m, "click"); // and back: the chevron opens it again for the next steps
    await expect(flow, m + " (open again)").not.toHaveClass(/\bfold\b/);
  });

  await step("J21#6", async () => {
    const m = "J21: expected: the weights move";
    await hit(page.locator(sel("tabBrief")), m, "click");
    // signed J21.6 (amended): "Calibrate" opens the calibration of J13, two real profiles side by side, pair after pair; driven as
    // journeys/specs/J13.spec.ts drives it (calib-dock.ts). The need's weights where the page keeps them: n.cr.S.w by criterion id.
    const weights = n => Object.fromEntries((n?.cr?.so ?? []).map(id => [id, Number(n.cr.S?.w?.[id] ?? 0)]));
    const before = weights(await needsDoc());
    await hit(page.locator(sel("calibrate")), m, "click");
    // the seven people J21#4's search finds: the engineers who speak Dutch (Ysolde Vantreck's title, Planning data engineer, is one)
    await expect(page.locator("[data-review-count]"), m).toHaveText("0 of 7 reviewed");
    await hit(page.locator('[data-review="compare"]'), m, "click");
    const cards = page.locator(sel("card"));
    await expect(cards, m + " (two full profiles side by side)").toHaveCount(2);
    await hit(page.locator("[data-cd-blind]"), m, "click"); // names hidden by default: the switch shows them
    const real = (await cards.locator("[data-pk-name]").allInnerTexts()).map(t => t.replace(/\s+/g, " ").trim());
    for (const t of real)
      expect(
        people.some(p => t.includes(p.name)),
        m + " (real profiles: people the search found, " + t + ")"
      ).toBe(true);
    // each pair: the profile whose skills list more of the words of NEGO, with "Negotiation" as the reason; the same count: about equal, no
    // particular reason (as J13). Answers that follow no criterion read as chance and keep the start weights (signed J13.3)
    const nego = async i => {
      const t = (await cards.nth(i).innerText()).toLowerCase();
      return NEGO.filter(w => t.includes(w)).length;
    };
    let pairs = 0;
    while (pairs < 40 && (await page.locator("[data-cd-end]").count()) === 0 && (await cards.count()) === 2) {
      const [a, b] = [await nego(0), await nego(1)];
      if (a === b) {
        await hit(page.locator('[data-cd-choose="equal"]'), m + " (about equal)", "click");
        await hit(page.locator("[data-cd-noreason]"), m + " (no particular reason)", "click");
      } else {
        await hit(page.locator(`[data-cd-choose="${a > b ? "a" : "b"}"]`), m + " (a pick)", "click");
        await hit(
          page.locator("[data-cd-reason]").filter({ hasText: "Negotiation" }),
          m + ` (the reason Negotiation, ${a} against ${b})`,
          "click"
        );
      }
      await hit(page.locator("[data-cd-confirm]"), m + " (Confirm)", "click");
      pairs += 1;
      await hit(page.locator("[data-cd-next]"), m + " (the next pair)", "click");
    }
    expect(pairs, m + " (pair after pair)").toBeGreaterThan(1);
    if ((await page.locator("[data-cd-end]").count()) === 0) await hit(page.locator("[data-cd-learned]"), m, "click"); // "What Moonshine learned"
    await expect(page.locator("[data-cd-end]"), m).toBeVisible();
    // Three pairs may be inconclusive. J13 tests accepting the pair engine's proposals.
    // Return to individual review without applying any changes from the comparison.
    await hit(page.locator("[data-one]"), m, "click");
    for (const verdict of ["no", "yes"]) {
      await expect(cards, m).toHaveCount(1);
      await hit(page.locator(`[data-review="${verdict}"]`), m, "click");
      await hit(page.locator("[data-reason]").filter({ hasText: "Negotiation" }), m, "click");
      await hit(page.locator('[data-review="save"]'), m, "click");
    }
    await hit(page.locator('[data-review="summary"]'), m, "click");
    await page.evaluate(() => window.moonshine.AppStore.flush());
    const reviewed = await needsDoc();
    expect(
      reviewed.reviews.map(r => r.verdict),
      m
    ).toEqual(["no", "yes"]);
    expect(weights(reviewed), m).toEqual(before);
    await hit(page.locator('[data-review="apply"]'), m, "click");
    await expect(page.getByText("Weights applied.", { exact: true }), m).toBeVisible();
    await page.evaluate(() => window.moonshine.AppStore.flush());
    await expect
      .poll(async () => JSON.stringify(weights(await needsDoc())), { message: m + " (the stored weights moved)" })
      .not.toBe(JSON.stringify(before));
    const after = weights(await needsDoc());
    expect(after.c2, m).toBe(before.c2 + 5);
    expect(
      Object.values(after).reduce((a, w) => a + w, 0),
      m + " (and still total 100)"
    ).toBe(100);
    if (await page.locator("[data-cr-calx]").count()) await page.locator("[data-cr-calx]").first().click(); // back to the criteria list
    await hit(page.locator('#top .tacts [data-go="o01-need"]').first(), m + " (People, back to the need)", "click"); // Criteria and calibration > "People" in the head (screen-criteria.ts acts), as J13.4
    await hit(page.locator(sel("tabBrief")), m, "click");
    const n = await needsDoc();
    const names = Object.fromEntries(
      ((await doc("x.spec"))?.d?._add ?? []).map(c => [c.id, c.name]).concat((n.crit ?? []).map(c => [c.id, c.name]))
    );
    const share = Object.fromEntries(
      Object.entries(after).map(([id, w]) => [
        id,
        Math.round((w / Object.values(after).reduce((a, x) => a + x, 0)) * 100)
      ])
    );
    for (const [id, pc] of Object.entries(share))
      if (names[id])
        await expect(
          page.locator(sel("critRow")).filter({ hasText: names[id] }).first(),
          m + " (the share shown follows the stored weight: " + names[id] + ")"
        ).toContainText(String(pc));
  });

  await step("J21#7", async () => {
    const m = "J21: expected: the status and the view kept";
    await hit(page.locator(sel("tabPeople")), m, "click");
    const first = page.locator(sel("row")).filter({ hasText: worked.name }).first();
    await expect(first, m).toBeVisible();
    await expect(first.locator('[data-t-menu^="st:"]'), m + " (not at " + SIXTH + " before)").not.toHaveText(SIXTH);
    await hit(first.locator('[data-t-menu^="st:"]'), m, "click");
    await hit(page.locator(`[data-t-cedit="status"][data-v="${SIXTH}"]`), m, "click");
    await hit(page.locator(sel("viewBest")), m, "click");
    const check = async () => {
      await expect(
        page.locator(sel("row")).filter({ hasText: worked.name }).locator('[data-t-menu^="st:"]'),
        m
      ).toHaveText(SIXTH);
      await expect(
        page.locator(`[data-s-step="5"] .num`).first(),
        m + " (compare: the funnel's count equals the rows at " + SIXTH + ")"
      ).toHaveText("1");
      await expect(page.locator(sel("viewBest")), m + " (the picked view)").toHaveClass(/on/);
    };
    await check();
    await page.reload();
    await check();
    expect(
      await stepHome(worked),
      m + " (status home: the people document holds the person at the sixth step, 5)"
    ).toContain(5);
    expect(await dayHome(worked, 5), m + " (and the day that step was reached)").toBe(
      new Date().toISOString().slice(0, 10)
    );
    expect(
      JSON.stringify((await plant.sql("select value from app_state where key like 'own/%/ui.table'"))[0]?.value),
      m + " (ui.table holds the picked view)"
    ).toContain("best");
  });

  await step("J21#8", async () => {
    const m = "J21: expected: the note signed with who and when";
    await hit(page.locator(sel("tabNotes")), m, "click");
    await expect(page.getByText("Client prefers a start in March"), m + " (no note before)").toHaveCount(0);
    await hit(page.locator(sel("noteIn")), m, "fill", "Client prefers a start in March");
    await hit(page.locator('[data-tp="notes"] [data-s-notecl]'), m, "click"); // marked "Client": the mark of the Notes tab's field (screen-need.ts, data-s-notecl)
    await expect(page.locator('[data-tp="notes"] [data-s-notecl]'), m + " (the mark is on)").toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await hit(page.locator(sel("noteAdd")), m, "click");
    const note = page.locator(sel("note")).filter({ hasText: "Client prefers a start in March" }).first();
    await expect(note, m).toBeVisible();
    await expect(note, m).toContainText("Ilse Marvent");
    await expect(note, m + " (with the time)").toContainText(/\d{1,2}:\d{2}|ago|today/i);
    await expect(note, m).toContainText("Client");
    await page.reload();
    await expect(note, m + " (the reload check)").toBeVisible();
    const d = await needdoc();
    expect(d, m + " (needdoc.<N4> holds the note, its author, time and mark)").toContain(
      "Client prefers a start in March"
    );
    expect(d, m).toContain("Ilse Marvent");
  });

  await step("J21#9", async () => {
    const m = "J21: expected: the file in the document";
    await hit(page.locator(sel("tabBrief")), m, "click");
    await expect(page.getByText("kadenwyck-brief.pdf"), m + " (no file before)").toHaveCount(0);
    await hit(page.locator(sel("editor")).first(), m, "click");
    await page.keyboard.type("/file"); // "/File" is the real entry (drive-need-doc.mjs:87)
    const [chooser] = await Promise.all([
      page.waitForEvent("filechooser", { timeout: 10_000 }).catch(() => null),
      page.keyboard.press("Enter")
    ]);
    expect(chooser, m + " (the file chooser opens)").not.toBeNull();
    if (!chooser) throw new Error(m + " (the file chooser opens)");
    await chooser.setFiles(brief);
    await expect(page.locator(sel("fileBlock")).filter({ hasText: "kadenwyck-brief.pdf" }), m).toHaveCount(1);
    await hit(page.locator(sel("fileBlock")).filter({ hasText: "kadenwyck-brief.pdf" }), m, "click");
    await expect(page.locator(sel("viewer")), m + " (opened beside the document)").toBeVisible();
    await expect(page.locator(sel("viewerPage")), m + " (2 pages)").toHaveCount(2);
    await hit(page.locator(sel("viewerFull")), m, "click");
    await expect(page.locator(".ned-v.ned-vfull"), m + " (the full window)").toBeVisible();
    await expect(page.locator(sel("viewerPage")), m + " (the full window shows 2 pages too)").toHaveCount(2);
    await page.keyboard.press("Escape"); // Escape steps back: the full window to beside the document, then closed (need-doc.ts:901)
    await expect(page.locator(".ned-v.ned-vfull"), m + " (Escape: back beside the document)").toHaveCount(0);
    await expect(page.locator(sel("viewer")), m + " (Escape: back beside the document)").toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(sel("viewer")), m + " (Escape closes the viewer)").toHaveCount(0);
    await hit(page.locator(sel("editor")).last(), m + " (back in the document)", "click"); // the last line of the document, where the next block goes
    await page.keyboard.press("End");
    await page.keyboard.type("/file");
    const [chooser2] = await Promise.all([
      page.waitForEvent("filechooser", { timeout: 10_000 }).catch(() => null),
      page.keyboard.press("Enter")
    ]);
    expect(chooser2, m).not.toBeNull();
    if (!chooser2) throw new Error(m);
    await chooser2.setFiles(big);
    await expect(page.getByText(/5 MB at most/).first(), m + " (the 6 MB file is refused)").toBeVisible();
    const pieces = await plant.sql("select key, value from app_state where key like $1 order by key", [
      `needdoc-f.${docId(await needsDoc())}.%`
    ]); // need-doc.ts:77, chunkKey
    expect(pieces.length, m + " (the pieces of the file are stored)").toBeGreaterThan(0);
    // a piece as the page's store keeps a document, { v, d }, around the piece the page writes, { d: <base64> } (need-doc.ts:593)
    const piece = v =>
      typeof v === "string" ? v : typeof v?.d === "string" ? v.d : typeof v?.d?.d === "string" ? v.d.d : "";
    const joined = pieces.map(p => piece(p.value)).join("");
    expect(Buffer.from(joined, "base64").length, m + " (their joined length equals the file's size)").toBe(
      brief.buffer.length
    );
    expect(await needdoc(), m + " (needdoc.<N4> lists the file)").toContain("kadenwyck-brief.pdf");
    // an old Word file, which the viewer cannot draw: Download under its name, and Expand from the keyboard
    await hit(page.locator(sel("editor")).last(), m, "click");
    await page.keyboard.press("End");
    await page.keyboard.type("/file");
    const [chooser3] = await Promise.all([page.waitForEvent("filechooser"), page.keyboard.press("Enter")]);
    await chooser3.setFiles({
      name: "kadenwyck-old.doc",
      mimeType: "application/msword",
      buffer: Buffer.from("invented old Word file")
    });
    await hit(page.locator(sel("fileBlock")).filter({ hasText: "kadenwyck-old.doc" }), m, "click");
    const downloads: string[] = [];
    page.on("download", d => downloads.push(d.suggestedFilename()));
    await hit(page.locator(".ned-vm [data-vd]"), m, "click");
    await expect.poll(() => downloads.length, m + " (the file is downloaded)").toBeGreaterThan(0);
    await page.waitForTimeout(500);
    expect(downloads, m + " (one click downloads once)").toEqual(["kadenwyck-old.doc"]);
    await page.locator(sel("viewerFull")).press("Enter");
    await expect(page.locator(".ned-v.ned-vfull"), m + " (Enter on Expand opens the full window)").toBeVisible();
    await page.locator(".ned-v.ned-vfull [data-vx]").press("Enter");
    await expect(page.locator(".ned-v.ned-vfull"), m + " (Enter again goes back beside the document)").toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.locator(sel("viewer")), m).toHaveCount(0);
  });

  await step("J21#10", async () => {
    const m = "J21: expected: the recording block in the document";
    await expect(
      page.getByText("recordings.example.com/kadenwyck-call"),
      m + " (no recording block before)"
    ).toHaveCount(0);
    await hit(page.locator(sel("editor")).first(), m, "click");
    await page.keyboard.type("/Recording");
    await page.keyboard.press("Enter");
    await hit(page.locator(sel("recLink")), m, "fill", "https://recordings.example.com/kadenwyck-call");
    await page.keyboard.press("Enter");
    await hit(page.locator('[data-ned-f="summary"]'), m, "fill", "The client wants a first lead before summer.");
    // the action points, filled by hand in this version: "Add an action point", its text, Enter for the next one (need-doc.ts:614, :628, :631)
    await hit(page.locator(sel("recBlock")).locator("[data-ned-addap]"), m + " (Add an action point)", "click");
    await page.keyboard.type("Send two profiles by Friday");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Book the second call");
    await hit(page.locator(sel("recBlock")).locator(".ned-td .ned-ck").first(), m, "click"); // the first to-do done
    await expect(page.locator(sel("recBlock")).locator(".ned-td").first(), m + " (the first to-do done)").toHaveClass(
      /\bdone\b/
    );
    const block = page.locator(sel("recBlock")).first();
    await expect(block, m).toContainText("recordings.example.com/kadenwyck-call");
    await expect(block.locator('[data-ned-f="summary"]'), m + " (the summary)").toHaveValue(
      "The client wants a first lead before summer."
    ); // a field: its value, not its text
    await expect(block.locator(".ned-td"), m + " (two to-dos)").toHaveCount(2);
    await page.evaluate(
      () => window.moonshine.AppStore && window.moonshine.AppStore.flush && window.moonshine.AppStore.flush()
    );
    await page.reload();
    await expect(page.locator(sel("recBlock")).first(), m + " (the reload check)").toBeVisible();
    await expect(
      page.locator(sel("recBlock")).first().locator(".ned-td"),
      m + " (the reload check: two to-dos)"
    ).toHaveCount(2);
    const d = await needdoc();
    expect(d, m + " (needdoc.<N4> holds the block and its to-dos)").toContain("kadenwyck-call");
    expect(d, m + " (needdoc.<N4> holds the to-dos)").toContain("Book the second call");
  });

  await step("J21#11", async () => {
    const m = "J21: expected: the need is filled";
    // the event is the sixth stage set on a person at J21#7, read on the same screen
    await expect(page.locator(sel("filled")), m).toContainText(/Filled/);
    await expect(page.locator(sel("filled")), m).toContainText("Reopen"); // signed J21.11: the banner "Filled." with "Reopen" and "New need" (screen-need.ts:974)
    await expect(page.locator(sel("filled")), m).toContainText("New need");
    await hit(page.locator(sel("tabSearches")), m, "click");
    await expect(
      page
        .locator('[data-tp="searches"]')
        .getByText(/stopped/i)
        .first(),
      m + " (the search is stopped)"
    ).toBeVisible();
    const n = await needsDoc();
    expect(JSON.stringify(n), m + " (x.needs holds N4 as filled)").toMatch(/filled/i);
    // N4's searches: none running (its state, its run's status and flag) and each one stopped; the key "running" of a stopped run is false
    const v = await doc("x.searches"),
      list = (Array.isArray(v) ? v : (v?.d ?? [])).filter(
        s => s && JSON.stringify(s).includes("Belgium, speaks Dutch")
      );
    expect(list.length, m + " (N4's search)").toBeGreaterThan(0);
    for (const s of list) {
      expect(
        /running/i.test(String(s.state ?? "")) ||
          s.run?.running === true ||
          /running/i.test(String(s.run?.status ?? "")),
        m + " (N4's search is not running)"
      ).toBe(false);
      expect(
        s.stop === true || /stopped/i.test(String(s.state ?? "")) || /stopped/i.test(String(s.run?.status ?? "")),
        m + " (N4's search is stopped)"
      ).toBe(true);
    }
  });
});
