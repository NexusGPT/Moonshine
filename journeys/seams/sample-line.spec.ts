/* Seam: an AI step's runner and the screens (the sample-answer line, public/app/ui/ai-sample-line.ts; its words, one copy, in
   public/app/ui/ai-badge.ts SAMPLE_LINE). With the default settings the AI steps run on the canned runner: every answer a
   screen shows is a sample, and the line "Sample answer: ..." shows beside it, once. With a runner that is not the canned one
   (the direct runner of connectors/ai-steps/direct, answered by the runner's own AI stand-in, journeys/lib/stand-ins.ts) the
   same places show the answer and no line.
   One visit per app, the same for both: sign in (runner part L3), New need with an invented job text, the need it creates
   (its Brief tab, then its document's "Draft again from the job text"), and the New search box.
   Each click or fill of the walk has 20 s; a control not found stops the walk with the place (P1 to P6) named.
   Places it checks (5):
     P1 New need, the job text's reading            public/app/ui/newneed/jd.tsx ([data-s-found])
     P2 New need, the drafted assessment criteria   public/app/ui/newneed/criteria.tsx ([data-s-assess])
     P3 New need, the search written from the text  public/app/ui/newneed/search-card.tsx ([data-s-scard])
     P4 the need document's redraft dialog          public/app/ui/need-doc.ts:674
     P6 New search, the reading of a sentence       public/app/ui/screen.ts:761
   Places of the line it does not reach in one visit ( git grep "AiSampleLine" in public/app/ui):
     need-doc.ts:794 and :801 (the reasons card: five choices with reasons first), reason.ts:151 (the reason menu: a choice on a person),
     screen.ts:336 (a pasted job description's checks),
     screen-inbox.ts:316 and :393 (a reply draft and a reading of a conversation), screen-profile.ts:228 (a message draft), screen-sequences.ts:324 (a step's message written by the AI).
   Every name and text here is invented. */

import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { test, expect, step } from "../lib/journey.ts";
import { REPO } from "../lib/repo-copy.ts";

const LINE = "[data-ai-sample]";
const JOB =
  "Invented agency note: we look for a planner for a bridge project near Ghent, French and Dutch, five years at least.";
const SENTENCE = "Data engineer in Ghent with Python and Airflow";

/* each AI step's first case answer, for the stand-in: a model's answer in the step's own output format (ai-steps/<step>/cases) */
function caseAnswers() {
  const dir = path.join(REPO, "ai-steps"),
    out = {};
  for (const s of readdirSync(dir)) {
    const cdir = path.join(dir, s, "cases");
    if (!existsSync(cdir)) continue;
    const first = readdirSync(cdir)
      .filter(f => f.endsWith(".json"))
      .sort()[0];
    if (first) out[`"step":"${s}"`] = JSON.parse(readFileSync(path.join(cdir, first), "utf8")).expected; // the user message holds {"step":"<name>",...}
  }
  return out;
}

/* a control of the walk: clicked or filled within 20 s, else the walk stops with the place and the control named */
const FAST = 20000;
async function act(place, locator, what, fill?) {
  try {
    if (fill === undefined) await locator.click({ timeout: FAST });
    else await locator.fill(fill, { timeout: FAST });
  } catch (e) {
    throw new Error(
      `sample-line ${place}: ${what} not found within ${FAST / 1000} s (${String(e.message).split("\n")[0]})`
    );
  }
}
/* an answer the walk waits for: visible within ms, else the walk stops with the place named */
async function shows(place, locator, what, ms) {
  await expect(locator, `sample-line ${place}: ${what} does not show within ${ms / 1000} s`).toBeVisible({
    timeout: ms
  });
}

type Visit = {
  readNeed?: { status: number; sample?: boolean };
  words?: string;
  P1?: number;
  P2?: number;
  P3?: number;
  P4?: number;
  P6?: number;
};

/* one visit; returns the number of lines at each place */
async function visit(page, base, signIn) {
  const at: Visit = {};
  const count = sel => page.locator(sel).count();
  await signIn();
  await page.goto(base + "/app/ui/index.html?view=o01-newneed", { waitUntil: "load" });
  if (!(await page.locator("[data-s-jd]").count())) {
    await act("P1", page.getByText("No client", { exact: true }).first(), 'New need: the choice "No client"');
    await act("P1", page.locator("[data-s-next]"), "New need: Next");
  }
  await act("P1", page.locator("[data-s-jd]"), "New need: the job text box", JOB);
  const read = page.waitForResponse(r => /\/api\/v3\/ai\/read-need$/.test(r.url()), { timeout: 30000 });
  await act("P1", page.locator("[data-s-read]:not([disabled])"), "New need: Read the job text");
  const ans = await read;
  at.readNeed = { status: ans.status(), sample: (await ans.json().catch(() => ({}))).sample };
  await shows("P1", page.locator("#view [data-s-said]"), "New need: the job text's reading", 15000);
  await page.waitForTimeout(2500); // the writer's scene hands over to the cards
  at.P1 = await count(`#view [data-s-found] ${LINE}`);
  await act("P2", page.locator("[data-s-next]"), "New need: Next after the reading");
  await shows("P3", page.locator("#view [data-s-scard]"), "New need: the search written from the text", 15000);
  await page.waitForTimeout(1500);
  at.P2 = await page.locator("#view [data-s-assess]").locator(LINE).count();
  at.P3 = await count(`#view [data-s-scard] ${LINE}`);
  if (at.readNeed?.sample) {
    // Canned criteria belong to another job. Confirm an excerpt before editing the saved brief.
    await expect(page.locator("[data-s-w]")).toHaveCount(0);
    await page.getByRole("combobox", { name: /French and Dutch/ }).click();
    await page.getByRole("option", { name: "Important", exact: true }).click();
    await expect(page.locator("[data-s-w]")).toHaveCount(1);
    await expect(page.locator("[data-brief-answer]")).toHaveCount(0);
  } else {
    const first = page.locator("[data-brief-answer]").first();
    await first.fill("A later start is possible.");
    await page.reload();
    await expect(first).toHaveValue("A later start is possible.");
  }
  for (
    let i = 0;
    i < 4 && /o01-newneed/.test(page.url()) && (await page.locator("[data-s-next]:not([disabled])").count());
    i++
  ) {
    await act("P3", page.locator("[data-s-next]"), "New need: Next to the end");
    await page.waitForTimeout(1500);
  }
  await page.goto(base + "/app/ui/index.html?view=o01-need", { waitUntil: "load" });
  await act("P4", page.locator('#view [role=tab][data-s-tab="brief"]'), "the need page: the Brief tab"); // a need with people opens on People
  if (!at.readNeed?.sample) await expect(page.getByText("A later start is possible.", { exact: false })).toBeVisible();
  await act("P4", page.locator("[data-ned-edit]").first(), "the need page: Edit of the document");
  await act("P4", page.locator("[data-o01cc-redraft]").first(), 'the need page: "Draft again from the job text"');
  await shows("P4", page.locator(".o01cc-dlg"), "the need document's redraft dialog", 30000);
  at.P4 = await count(`.o01cc-dlg ${LINE}`);
  await act("P4", page.locator("[data-o01cc-keep]"), "the redraft dialog: Keep");
  await page.goto(base + "/app/ui/index.html?view=o01-search", { waitUntil: "load" });
  await act("P6", page.locator("[data-s-q]"), "New search: the sentence box", SENTENCE);
  await act("P6", page.locator("#view [data-s-run]"), "New search: Run");
  await shows("P6", page.locator("[data-s-read]"), "New search: the reading of the sentence", 30000);
  at.P6 = await count(`#view ${LINE}`);
  at.words = (await count(`${LINE} span`)) ? (await page.locator(`${LINE} span`).first().textContent()) || "" : ""; // no line (a model): nothing to read, no wait on a missing element
  return at;
}

test("sample-line: the sample-answer line beside every AI answer of the canned runner, and none with a model", async ({
  page,
  app,
  repoCopy
}) => {
  test.setTimeout(480000); // the second app (a copy of the repository on its own database) takes minutes to start
  expect(typeof app.signIn, "sample-line: needs the runner part L3 (app.signIn)").toBe("function");
  expect(typeof app.startCopy, "sample-line: needs the runner part L2 (app.startCopy)").toBe("function");
  const PLACES = ["P1", "P2", "P3", "P4", "P6"] as const;

  await step("sample-line#1", "the canned runner (the default settings): the line once at each place", async () => {
    const at = await visit(page, "", () => app.signIn(page, "R1"));
    console.log("sample-line canned " + JSON.stringify(at));
    expect(at.readNeed?.sample, "the canned runner answers read-need with sample: true").toBe(true);
    for (const p of PLACES) expect(at[p], `sample-line: the line once at ${p} (canned)`).toBe(1);
    expect(at.words, "the line's words, the one copy of ai-badge.ts").toMatch(/^Sample answer/);
  });

  await step(
    "sample-line#2",
    "a model (the direct runner on the AI stand-in): the answer at each place and no line",
    async () => {
      const t0 = Date.now();
      const ai = await app.standIn.ai({
        key: "invented-stand-in-key",
        model: "invented-model",
        answers: caseAnswers()
      });
      const root = repoCopy();
      const settings = path.join(root, "settings-direct.yaml");
      writeFileSync(
        settings,
        readFileSync(path.join(REPO, "moonshine.settings.yaml"), "utf8")
          .replace(/^(\s*ai-steps:\s*)canned/m, "$1direct")
          .replace(/\{ runner: canned \}/g, "{ runner: direct }")
      );
      const other = await app.startCopy(root, {
        settings,
        seed: true,
        env: {
          MOONSHINE_AI_DIRECT_ADDRESS: ai.url + "/v1",
          MOONSHINE_AI_DIRECT_KEY: "invented-stand-in-key",
          MOONSHINE_AI_DIRECT_MODEL: "invented-model"
        }
      });
      const t1 = Date.now();
      const at = await visit(page, other.url, () => app.signIn(page, "R1", { url: other.url }));
      console.log(
        `sample-line direct: the copy started in ${Math.round((t1 - t0) / 1000)} s, the visit took ${Math.round((Date.now() - t1) / 1000)} s`
      );
      console.log(
        "sample-line direct " +
          JSON.stringify(at) +
          " stand-in calls " +
          JSON.stringify(ai.calls().map(c => c.step ?? c.note?.step ?? null))
      );
      expect(at.readNeed?.status, "a model answered read-need").toBe(200);
      expect(at.readNeed?.sample, "a model's answer is not a sample").toBe(false);
      for (const p of PLACES) expect(at[p], `sample-line: no line at ${p} (direct)`).toBe(0);
    }
  );
});
