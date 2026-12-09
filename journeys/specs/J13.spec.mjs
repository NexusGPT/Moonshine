/* J13 · Calibrate the weights with ten choices (docs/JOURNEYS.md J13.1 to J13.4; rows: docs/test-plan/tests-criteria-people.md).
   Signed in: R1 (L3); current need N1 "Data engineer" at Brivane Group: weights "Data pipelines" 50, "Cloud platforms" 30, "Mentoring" 20.
   Planted at the head: P02 with Mentoring 10 and the rest lower than P01's, so weights that favour Mentoring put P02 above P01;
   each criterion computed from the skills the person lists (WORDS below);
   profiles of P01 to P10 (the ten invented people of sample/roster.json, in order). Everything is invented.
   Red first today: J13#1, "J13: expected: the criteria behind the choice" (the page draws its own sample need).

   Entry that matches the plan: "Calibrate" on the Need page (screen-need.js:1199, the top bar button) opens the 10 choices
   (screen-criteria.js, round()). Data home (Q7): the answers are stored only at "Apply", in x.needs: the need's weights and calib.picks.

   The block between LOC-BEGIN and LOC-END is read by the locator probe (out/probe, not committed): entry =
   [kind, value, "<file>|<token>", screen, built]. built false = of a part not built yet. */

import { test, expect, step } from "../lib/journey.mjs";

/*LOC-BEGIN*/
const LOC = {
  sbNeed: ["css", '.side .o01cl-n:has-text("Data engineer")', "shell.js:104|the need line's title, as a person sees it", "home", true],
  calibrate: ["css", '[data-go="o01-criteria"]', "screen-need.js:314|data-go=\"o01-criteria\"", "need", true],
  card: ["css", ".o01lp", "screen-criteria.js:853|o01lp", "criteria-round", true],
  progress: ["css", ".o01yprog", "screen-criteria.js:889|o01yprog", "criteria-round", true],
  valuesSwitch: ["css", "[data-s-vals]", "screen-criteria.js:868|data-s-vals", "criteria-round", true],
  values: ["css", ".o01lpv", "screen-criteria.js:857|o01lpv", "criteria-round", true],
  pickA: ["css", '[data-s-pick="a"]', "screen-criteria.js:880|data-s-pick", "criteria-round", true],
  pickB: ["css", '[data-s-pick="b"]', "screen-criteria.js:880|data-s-pick", "criteria-round", true],
  why: ["css", ".o01cwy", "screen-criteria.js:876|o01cwy", "criteria-round-why", true],
  liked: ["css", "[data-s-why]", "screen-criteria.js:876|data-s-why", "criteria-round-why", true],
  reason: ["css", "[data-s-txt]", "screen-criteria.js:878|data-s-txt", "criteria-round-why", true],
  disliked: ["css", "[data-s-no]", "screen-criteria.js:877|data-s-no", "criteria-round-why", true],
  next: ["css", "[data-s-next]", "screen-criteria.js:882|data-s-next", "criteria-round", true],
  bar: ["css", ".o01wbar.cal strong", "screen-criteria.js:277|o01wbar", "criteria-round", true],
  noAi: ["css", ".o01noai", "screen-criteria.js:870|o01noai", "criteria-round", true],
  apply: ["css", "[data-s-apply]", "screen-criteria.js:894|data-s-apply", "criteria-result", true],
  fromChoice: ["text", "From your choice", "screen-criteria.js:17|From your choice", "criteria-result", true],
  rowWeight: ["css", "[data-cr-row] td.nr b", "screen-criteria.js:561|td class=\"nr\"", "criteria-list", true],
  peopleButton: ["css", '[data-go="o01-need"]', "screen-criteria.js:789|data-go=\"o01-need\"", "criteria-list", true],
  needTabPeople: ["css", '[data-s-tab="people"]', "screen-need.js:236|data-s-tab", "need", true],
  needRow: ["css", ".o01tb.ppl [data-t-row]", "screen-need.js:357|data-t-row", "need-people", true],
  ringScore: ["css", ".o01tb.ppl [data-t-row] .ring b", "screen-need.js:14|ring", "need-people", true],
  sampleLine: ["text", "Sample answer", "ai-badge.js:11|Sample answer", "criteria-round", true],
};
/*LOC-END*/

const M = (t) => `J13: expected: ${t}`;
const NEED = "Data engineer", CLIENT = "Brivane Group";
const WEIGHTS = { "Data pipelines": 50, "Cloud platforms": 30, "Mentoring": 20 };
// The planted Mentoring of P01 to P10 (P02 has 10, every other person has less than P01's 6).
const MENTORING = [6, 10, 5, 5, 4, 4, 3, 3, 2, 1];
// The planted values of the two other criteria: with 50/30/20, P01 is first (8.4) and P02 second (8.1).
const PIPELINES = [9, 8, 7, 7, 6, 6, 5, 5, 4, 3], CLOUD = [9, 7, 7, 6, 6, 5, 5, 4, 4, 3];
/* Each criterion is computed by the decision model (decide.js calc, measure "found"): the number of its ten skill words
   found in the person's skills is its value, 0 to 10. A person with value v lists the first v words. */
const WORDS = { c1: ["airflow", "dbt", "spark", "kafka", "flink", "beam", "dagster", "luigi", "nifi", "prefect"],
  c2: ["aws", "azure", "gcp", "terraform", "kubernetes", "docker", "lambda", "bigquery", "redshift", "snowflake"],
  c3: ["coach", "mentor", "tutor", "guide", "trainer", "buddy", "sponsor", "advisor", "teacher", "counsel"] };
const ruleOf = (id) => ({ parts: [{ kind: "calc", measure: "found", secs: ["skills"], groups: WORDS[id].map((w) => ({ words: [w] })),
  steps: Array.from({ length: 11 }, (_, s) => ({ at: s, s })) }], gate: "all", mix: "avg", rules: [] });
const skillsOf = (i) => [...WORDS.c1.slice(0, PIPELINES[i]), ...WORDS.c2.slice(0, CLOUD[i]), ...WORDS.c3.slice(0, MENTORING[i])];

/* N1 with its criteria confirmed by R1 (critOK) and R1 on the need (n.own, the signed-in one marked me: data.js:55, :463):
   "Calibrate" opens the 10 choices only on a confirmed need (screen-need.js:440) */
async function plantHead({ plant, ids }) {
  const people = plant.roster().people.slice(0, 10);
  const n1 = ids.next();
  const crit = (id, name, w) => ({ id, name, must: false, w, def: `${name} (invented definition)`, assess: [`Read ${name} (invented rule)`], keys: [], rule: ruleOf(id) });
  const need = { id: n1, need: NEED, client: CLIENT, clientTeam: "Data platform", invented: true, own: [{ n: "Ilse Marvent", i: "IM", me: true }], critOK: { at: "2026-12-01T09:00:00Z", by: "Ilse Marvent" }, added: people.map((p) => p.id),
    crit: [crit("c1", "Data pipelines", 50), crit("c2", "Cloud platforms", 30), crit("c3", "Mentoring", 20)], calib: { picks: [] } };
  await plant.doc("x.needs", await plant.criteria([need])); // the criteria where the page's writer stores them
  await plant.data({ invented: true, people: people.map((p, i) => ({ id: p.id, name: p.name, headline: p.headline, email: p.email, skills: skillsOf(i),
    score: [91, 87, 84, 80, 76, 71, 65, 65, 52, 47][i], stage: "Sourced", full: true, judged: { [n1]: { c3: { v: MENTORING[i] } } } })) });
  return { n1, people };
}

test("J13: Calibrate the weights with ten choices", async ({ page, app, ids, plant }) => {
  const head = await plantHead({ plant, ids });
  const L = (k) => (LOC[k][0] === "css" ? page.locator(LOC[k][1]) : page.getByText(LOC[k][1]));
  const stored = async (key) => (await plant.sql("select value from app_state where key = $1", [key]))[0]?.value;
  const needOf = (doc) => (doc?.d ?? doc ?? []).find?.((n) => n.id === head.n1);
  /* the need's own weights, where the page keeps them: n.cr.S.w by criterion id (data.js:246-248); the criteria's names from n.crit */
  const weightsOf = (n) => Object.fromEntries((n?.crit ?? []).filter((c) => !c.must).map((c) => [c.name, n?.cr?.S?.w?.[c.id]]));
  const mentoringOf = (name) => { const i = head.people.findIndex((p) => name.includes(p.name)); return i < 0 ? -1 : MENTORING[i]; };
  let before0 = null;

  if (typeof app.signIn === "function") await app.signIn(page, "R1");
  await page.goto("/app/ui/index.html");

  await step("J13#1", async () => {
    const m = M("the criteria behind the choice");
    await expect(L("sbNeed"), m).toBeVisible();
    await L("sbNeed").click();
    await expect(L("calibrate").first(), m).toBeVisible();
    before0 = needOf(await stored("x.needs"));
    await L("calibrate").first().click();
    await expect(L("card"), m).toHaveCount(2); // two full profiles side by side
    const names = (await L("card").allInnerTexts()).map((t) => t.replace(/\s+/g, " "));
    for (const t of names) expect(head.people.some((p) => t.includes(p.name)), m).toBe(true); // both are planted profiles
    await expect(L("values"), m).toHaveCount(0); // the app's values are hidden
    await L("valuesSwitch").click();
    await expect(L("values"), m).toHaveCount(2); // the switch shows them
    await L("valuesSwitch").click();
    await expect(L("why"), m).toHaveCount(0); // absent before the pick
    await page.keyboard.press("a");
    await expect(L("why"), m).toBeVisible(); // the criteria behind the choice, liked and disliked
  });

  await step("J13#2", async () => {
    const m = M("the next choice");
    const barBefore = await L("bar").allInnerTexts();
    await L("liked").filter({ hasText: "Mentoring" }).click(); // "Mentoring" ticked liked
    await L("disliked").filter({ hasText: "Cloud platforms" }).click(); // one other ticked disliked
    await expect(L("progress"), m).toContainText("Choice 1 of 10");
    await L("next").click();
    await expect(L("progress"), m).toContainText("Choice 2 of 10");
    const barAfter = await L("bar").allInnerTexts();
    expect(barAfter.join("|"), m).not.toBe(barBefore.join("|")); // the weights line moved
    await expect(L("noAi").first(), m).toBeVisible(); // "Weights computed, no AI"
    await expect(L("sampleLine"), m).toHaveCount(0); // no "Sample answer" line: no AI
  });

  await step("J13#3", async () => {
    const m = M("the weights are applied");
    // choices 2 to 10: each picks the profile with the higher planted Mentoring
    for (let q = 2; q <= 10; q++) {
      const cards = (await L("card").allInnerTexts()).map((t) => t.replace(/\s+/g, " "));
      const a = mentoringOf(cards[0]), b = mentoringOf(cards[1]);
      await (a >= b ? L("pickA") : L("pickB")).click();
      await L("liked").filter({ hasText: "Mentoring" }).click();
      await L("reason").fill("Mentoring matters more for this need (invented reason)"); // a reason in the person's words: the definitions are rewritten from it
      if (q < 10) { await L("next").click(); await expect(L("progress"), m).toContainText(`Choice ${q + 1} of 10`); }
    }
    await L("next").click(); // after the tenth choice: the result
    await expect(L("apply"), m).toBeVisible();
    const text = (await page.locator("#view").innerText()).replace(/\s+/g, " ");
    const read = (name) => { const r = new RegExp(`${name} (\\d+)% (\\d+)%`).exec(text); return r ? [Number(r[1]), Number(r[2])] : null; };
    const pairs = Object.fromEntries(Object.keys(WEIGHTS).map((n) => [n, read(n)]));
    for (const n of Object.keys(WEIGHTS)) expect(pairs[n], m).not.toBeNull();
    expect(pairs["Mentoring"][1], m).toBeGreaterThan(pairs["Mentoring"][0]); // "Mentoring" higher after
    await expect(L("fromChoice").first(), m).toBeVisible();
    const stillBefore = needOf(await stored("x.needs")); // before "Apply": the stored weights and calib.picks are unchanged
    expect(weightsOf(stillBefore), m).toEqual(WEIGHTS);
    expect(stillBefore.calib?.picks ?? [], m).toEqual(before0.calib?.picks ?? []);
    await L("apply").click();
    await expect(L("rowWeight").first(), m).toBeVisible();
    const sum = (await L("rowWeight").allInnerTexts()).map(Number);
    expect(sum.reduce((x, y) => x + y, 0), m).toBe(100);
    expect(sum, m).toEqual(Object.keys(WEIGHTS).map((n) => pairs[n][1]));
    await page.evaluate(() => window.AppStore.flush()); // the page's writes are out (store.js groups them 0.4 s after the last change)
    await page.reload();
    const after = needOf(await stored("x.needs")); // data home: the need's own weights equal the after values; its calib.picks hold the ten choices
    expect(Object.values(weightsOf(after)), m).toEqual(Object.keys(WEIGHTS).map((n) => pairs[n][1]));
    expect(after.calib.picks.length, m).toBe(10);
  });

  await step("J13#4", async () => {
    const m = M("the new order");
    await expect(L("peopleButton").first(), m).toBeVisible(); // Criteria and calibration > "People"
    await L("peopleButton").first().click();
    await L("needTabPeople").click();
    const scores = (await L("ringScore").allInnerTexts()).map(Number);
    for (let i = 1; i < scores.length; i++) expect(scores[i], m).toBeLessThanOrEqual(scores[i - 1]); // each score not above the one before
    const rows = await L("needRow").allInnerTexts();
    const at = (name) => rows.findIndex((t) => t.includes(name));
    expect(at(head.people[1].name), m).toBeGreaterThanOrEqual(0);
    expect(at(head.people[1].name), m).toBeLessThan(at(head.people[0].name)); // P02 now above P01 (P01 was first at the head)
  });
});
