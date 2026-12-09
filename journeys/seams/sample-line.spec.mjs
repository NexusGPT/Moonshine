/* Seam: an AI step's runner and the screens (the sample-answer line, public/app/ui/ai-sample-line.js; its words, one copy, in
   public/app/ui/ai-badge.js SAMPLE_LINE). With the default settings the AI steps run on the canned runner: every answer a
   screen shows is a sample, and the line "Sample answer: ..." shows beside it, once. With a runner that is not the canned one
   (the direct runner of connectors/ai-steps/direct, answered by the runner's own AI stand-in, journeys/lib/stand-ins.mjs) the
   same places show the answer and no line.
   One visit per app, the same for both: sign in (runner part L3), New need with an invented job text, the need it creates,
   its document's "Draft again from the job text", Criteria's rule builder, and the New search box. Places it checks (6):
     P1 New need, the job text's reading            public/app/ui/screen-newneed.js:403 (sline after .o01nn-rd2)
     P2 New need, the drafted assessment criteria   public/app/ui/screen-newneed.js:519
     P3 New need, the search written from the text  public/app/ui/screen-newneed.js:705 ([data-s-scard])
     P4 the need document's redraft dialog          public/app/ui/need-doc.js:674
     P5 Criteria's rule builder ("nothing found")   public/app/ui/screen-criteria.js:718, :724
     P6 New search, the reading of a sentence       public/app/ui/screen.js:761
   Places of the line it does not reach in one visit (13 more, 19 in all; git grep "AiSampleLine" in public/app/ui):
     need-doc.js:708 (a criterion added from a sample rule: the canned rule for an invented text proposes nothing),
     need-doc.js:794 and :801 (the reasons card: five choices with reasons first), reason.js:151 (the reason menu: a choice on a person),
     screen-criteria.js:270 (a criterion of the add window drafted by read-need), :538 (a criterion's formula written by the AI),
     screen.js:296 (the criteria proposed from a sentence on the search page), :336 (a pasted job description's checks),
     screen-inbox.js:316 and :393 (a reply draft and a reading of a conversation), screen-person.js:549 and :552 (the judged
     readings of a person), screen-profile.js:228 (a message draft), screen-sequences.js:324 (a step's message written by the AI).
   Every name and text here is invented. */

import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { test, expect, step } from "../lib/journey.mjs";
import { REPO } from "../lib/repo-copy.mjs";

const LINE = "[data-ai-sample]";
const JOB = "Invented agency note: we look for a planner for a bridge project near Ghent, French and Dutch, five years at least.";
const RULE = "Invented ask: has led bridge works near a river";
const SENTENCE = "Data engineer in Ghent with Python and Airflow";

/* each AI step's first case answer, for the stand-in: a model's answer in the step's own output format (ai-steps/<step>/cases) */
function caseAnswers() {
  const dir = path.join(REPO, "ai-steps"), out = {};
  for (const s of readdirSync(dir)) {
    const cdir = path.join(dir, s, "cases");
    if (!existsSync(cdir)) continue;
    const first = readdirSync(cdir).filter((f) => f.endsWith(".json")).sort()[0];
    if (first) out[`"step":"${s}"`] = JSON.parse(readFileSync(path.join(cdir, first), "utf8")).expected; // the user message holds {"step":"<name>",...}
  }
  return out;
}

/* one visit; returns the number of lines at each place */
async function visit(page, base, signIn) {
  const at = {};
  const count = (sel) => page.locator(sel).count();
  await signIn();
  await page.goto(base + "/app/ui/index.html?view=o01-newneed", { waitUntil: "load" });
  if (!(await page.locator("[data-s-jd]").count())) { await page.getByText("No client", { exact: true }).first().click(); await page.locator("[data-s-next]").click(); }
  await page.locator("[data-s-jd]").fill(JOB);
  const read = page.waitForResponse((r) => /\/api\/v3\/ai\/read-need$/.test(r.url()), { timeout: 30000 });
  await page.locator("[data-s-read]:not([disabled])").click();
  const ans = await read; at.readNeed = { status: ans.status(), sample: (await ans.json().catch(() => ({}))).sample };
  await expect(page.locator("#view .o01nn-rd2")).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(2500); // the writer's scene hands over to the cards
  at.P1 = await count(`#view .o01nn-rd2 + ${LINE}`);
  await page.locator("[data-s-next]").click();
  await expect(page.locator("#view [data-s-scard]")).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(1500);
  at.P2 = await page.locator("#view section.card").filter({ hasText: "Assessment criteria" }).locator(LINE).count();
  at.P3 = await count(`#view [data-s-scard] ${LINE}`);
  for (let i = 0; i < 4 && /o01-newneed/.test(page.url()) && (await page.locator("[data-s-next]:not([disabled])").count()); i++) { await page.locator("[data-s-next]").click(); await page.waitForTimeout(1500); }
  await page.goto(base + "/app/ui/index.html?view=o01-need", { waitUntil: "load" });
  await page.locator("[data-ned-edit]").first().click();
  await page.locator("[data-o01cc-redraft]").first().click();
  await expect(page.locator(".o01cc-dlg")).toBeVisible({ timeout: 30000 });
  at.P4 = await count(`.o01cc-dlg ${LINE}`);
  await page.locator("[data-o01cc-keep]").click();
  await page.goto(base + "/app/ui/index.html?view=o01-criteria&cwq=" + encodeURIComponent(RULE), { waitUntil: "load" });
  await page.locator("[data-rb-propose]").click();
  await expect(page.locator("[data-rb-win]:not([data-state=working])")).toBeVisible({ timeout: 30000 });
  at.rb = await page.locator("[data-rb-win]").getAttribute("data-state");
  at.P5 = await count(`[data-rb-win] ${LINE}`);
  await page.goto(base + "/app/ui/index.html?view=o01-search", { waitUntil: "load" });
  const box = page.locator("[data-s-q]");
  await box.fill(SENTENCE);
  await page.locator(".o01bx [data-s-run]").click();
  await expect(page.locator(".o01box.read")).toBeVisible({ timeout: 30000 });
  at.P6 = await count(`#view ${LINE}`);
  at.words = (await count(`${LINE} span`)) ? (await page.locator(`${LINE} span`).first().textContent()) || "" : ""; // no line (a model): nothing to read, no wait on a missing element
  return at;
}

test("sample-line: the sample-answer line beside every AI answer of the canned runner, and none with a model", async ({ page, app, repoCopy }) => {
  test.setTimeout(480000); // the second app (a copy of the repository on its own database) takes minutes to start
  expect(typeof app.signIn, "sample-line: needs the runner part L3 (app.signIn)").toBe("function");
  expect(typeof app.startCopy, "sample-line: needs the runner part L2 (app.startCopy)").toBe("function");
  const PLACES = ["P1", "P2", "P3", "P4", "P5", "P6"];

  await step("sample-line#1", "the canned runner (the default settings): the line once at each place", async () => {
    const at = await visit(page, "", () => app.signIn(page, "R1"));
    console.log("sample-line canned " + JSON.stringify(at));
    expect(at.readNeed.sample, "the canned runner answers read-need with sample: true").toBe(true);
    for (const p of PLACES) expect(at[p], `sample-line: the line once at ${p} (canned)`).toBe(1);
    expect(at.words, "the line's words, the one copy of ai-badge.js").toMatch(/^Sample answer/);
  });

  await step("sample-line#2", "a model (the direct runner on the AI stand-in): the answer at each place and no line", async () => {
    const t0 = Date.now();
    const ai = await app.standIn.ai({ key: "invented-stand-in-key", model: "invented-model", answers: caseAnswers() });
    const root = repoCopy();
    const settings = path.join(root, "settings-direct.yaml");
    writeFileSync(settings, readFileSync(path.join(REPO, "moonshine.settings.yaml"), "utf8").replace(/^(\s*ai-steps:\s*)canned/m, "$1direct").replace(/\{ runner: canned \}/g, "{ runner: direct }"));
    const other = await app.startCopy(root, { settings, env: { MOONSHINE_AI_DIRECT_ADDRESS: ai.url + "/v1", MOONSHINE_AI_DIRECT_KEY: "invented-stand-in-key", MOONSHINE_AI_DIRECT_MODEL: "invented-model" } });
    const t1 = Date.now();
    const at = await visit(page, other.url, () => app.signIn(page, "R1", { url: other.url }));
    console.log(`sample-line direct: the copy started in ${Math.round((t1 - t0) / 1000)} s, the visit took ${Math.round((Date.now() - t1) / 1000)} s`);
    console.log("sample-line direct " + JSON.stringify(at) + " stand-in calls " + JSON.stringify(ai.calls().map((c) => c.step ?? c.note?.step ?? null)));
    expect(at.readNeed.status, "a model answered read-need").toBe(200);
    expect(at.readNeed.sample, "a model's answer is not a sample").toBe(false);
    for (const p of PLACES) expect(at[p], `sample-line: no line at ${p} (direct)`).toBe(0);
  });
});
