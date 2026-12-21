/* J13 · Calibrate the weights with ten choices (docs/JOURNEYS.md J13.1 to J13.4; rows: docs/test-plan/tests-criteria-people.md).
   Signed in: R1 (L3); current need N1 "Data engineer" at Brivane Group: weights "Data pipelines" 50, "Cloud platforms" 30, "Mentoring" 20.
   Planted at the head: P02 with Mentoring 10 and P01 with 1, so weights that favour Mentoring put P02 above P01;
   each criterion computed from the skills the person lists (WORDS below);
   profiles of P01 to P10 (the ten invented people of sample/roster.json, in order). Everything is invented.
   Red first today: J13#1, "J13: expected: the criteria behind the choice" (the page draws its own sample need).

   Entry that matches the plan: "Calibrate" on the Need page (screen-need.js:315, :439) opens the one calibration screen
   (screen-criteria.js calDock, :823; the dock calib-dock.js, the profiles calib-profile.js). Data home (Q7): the answers are stored
   only at "Use these weights" (the dock's Apply), in x.needs: the need's weights and calib.picks (screen-criteria.js:831-835).
   The steps follow the calibration: pair after pair until every person of the need was shown, the reasons of a pick to tick,
   then the proposals of "What Moonshine learned".

   The block between LOC-BEGIN and LOC-END is read by the locator probe (out/probe, not committed): entry =
   [kind, value, "<file>|<token>", screen, built]. built false = of a part not built yet. */

import { test, expect, step } from "../lib/journey.mjs";

/*LOC-BEGIN*/
const LOC = {
  sbNeed: [
    "css",
    '.side .o01cl-n:has-text("Data engineer")',
    "shell.js:104|the need line's title, as a person sees it",
    "home",
    true
  ],
  calibrate: ["css", '[data-go="o01-criteria"]', 'screen-need.js:315|data-go="o01-criteria"', "need", true],
  card: ["css", "[data-cd-col] .pk-profile", "calib-dock.js:163|data-cd-col", "criteria-calib", true],
  name: ["css", "[data-pk-name]", "calib-profile.js:36|data-pk-name", "criteria-calib", true],
  names: ["css", "[data-cd-blind]", "calib-dock.js:77|data-cd-blind", "criteria-calib", true],
  valuesSwitch: ["css", "[data-asm-row]", "calib-profile.js:29|data-asm-row", "criteria-calib", true],
  values: ["css", ".pk-asm-body:visible", "calib-profile.js:24|pk-asm-body", "criteria-calib", true],
  pickA: ["css", '[data-cd-choose="a"]', "calib-dock.js:84|data-cd-choose", "criteria-calib", true],
  pickB: ["css", '[data-cd-choose="b"]', "calib-dock.js:86|data-cd-choose", "criteria-calib", true],
  why: ["css", '[data-cd-dock][data-state="why"]', "calib-dock.js:163|data-state", "criteria-calib-why", true],
  liked: ["css", "[data-cd-reason]", "calib-dock.js:95|data-cd-reason", "criteria-calib-why", true],
  confirm: ["css", "[data-cd-confirm]", "calib-dock.js:100|data-cd-confirm", "criteria-calib-why", true],
  changed: ["css", "[data-cd-crit]", "calib-dock.js:106|data-cd-crit", "criteria-calib-changed", true],
  moves: ["css", "[data-cd-move]", "calib-dock.js:105|data-cd-move", "criteria-calib-changed", true],
  next: ["css", "[data-cd-next]", "calib-dock.js:110|data-cd-next", "criteria-calib-changed", true],
  round: ["css", "[data-cd-round]", "calib-dock.js:76|data-cd-round", "criteria-calib", true],
  learned: ["css", "[data-cd-learned]", "calib-dock.js:78|data-cd-learned", "criteria-calib", true],
  end: ["css", "[data-cd-end]", "calib-dock.js:143|data-cd-end", "criteria-calib-end", true],
  endRow: ["css", "[data-ce-crit]", "calib-dock.js:137|data-ce-crit", "criteria-calib-end", true],
  apply: ["css", "[data-ce-use]", "calib-dock.js:149|data-ce-use", "criteria-calib-end", true],
  back: ["css", "[data-cr-calx]", "screen-criteria.js:844|data-cr-calx", "criteria-calib", true],
  rowWeight: ["css", "[data-cr-row] td.nr b", 'screen-criteria.js:561|td class="nr"', "criteria-list", true],
  peopleButton: ["css", '[data-go="o01-need"]', 'screen-criteria.js:789|data-go="o01-need"', "criteria-list", true],
  needTabPeople: ["css", '[data-s-tab="people"]', "screen-need.js:236|data-s-tab", "need", true],
  needRow: ["css", ".o01tb.ppl [data-t-row]", "screen-need.js:357|data-t-row", "need-people", true],
  ringScore: ["css", ".o01tb.ppl [data-t-row] .ring b", "screen-need.js:14|ring", "need-people", true],
  sampleLine: ["text", "Sample answer", "ai-badge.js:11|Sample answer", "criteria-round", true]
};
/*LOC-END*/

const M = t => `J13: expected: ${t}`;
const NEED = "Data engineer",
  CLIENT = "Brivane Group";
const WEIGHTS = { "Data pipelines": 50, "Cloud platforms": 30, "Mentoring": 20 };
// The planted Mentoring of P01 to P10: P02 has 10, P01 has 1. Round 3: it no longer falls with the two other criteria, because the
// calibration's engine (calib-engine.js) splits the weight of criteria that move together ("cannot separate them") and Mentoring then stays.
const MENTORING = [1, 10, 2, 9, 3, 8, 4, 7, 5, 6];
// The planted values of the two other criteria: with 50/30/20, P01 is first (8.4) and P02 second (8.1).
const PIPELINES = [9, 8, 7, 7, 6, 6, 5, 5, 4, 3],
  CLOUD = [9, 7, 7, 6, 6, 5, 5, 4, 4, 3];
/* Each criterion is computed by the decision model (decide.js calc, measure "found"): the number of its ten skill words
   found in the person's skills is its value, 0 to 10. A person with value v lists the first v words. */
const WORDS = {
  c1: ["airflow", "dbt", "spark", "kafka", "flink", "beam", "dagster", "luigi", "nifi", "prefect"],
  c2: ["aws", "azure", "gcp", "terraform", "kubernetes", "docker", "lambda", "bigquery", "redshift", "snowflake"],
  c3: ["coach", "mentor", "tutor", "guide", "trainer", "buddy", "sponsor", "advisor", "teacher", "counsel"]
};
const ruleOf = id => ({
  parts: [
    {
      kind: "calc",
      measure: "found",
      secs: ["skills"],
      groups: WORDS[id].map(w => ({ words: [w] })),
      steps: Array.from({ length: 11 }, (_, s) => ({ at: s, s }))
    }
  ],
  gate: "all",
  mix: "avg",
  rules: []
});
const skillsOf = i => [
  ...WORDS.c1.slice(0, PIPELINES[i]),
  ...WORDS.c2.slice(0, CLOUD[i]),
  ...WORDS.c3.slice(0, MENTORING[i])
];

/* N1 with its criteria confirmed by R1 (critOK) and R1 on the need (n.own, the signed-in one marked me: data.js:55, :463):
   "Calibrate" opens the 10 choices only on a confirmed need (screen-need.js:440) */
async function plantHead({ plant, ids }) {
  const people = plant.roster().people.slice(0, 10);
  const n1 = ids.next();
  const crit = (id, name, w) => ({
    id,
    name,
    must: false,
    w,
    def: `${name} (invented definition)`,
    assess: [`Read ${name} (invented rule)`],
    keys: [],
    rule: ruleOf(id)
  });
  const need = {
    id: n1,
    need: NEED,
    client: CLIENT,
    clientTeam: "Data platform",
    invented: true,
    own: [{ n: "Ilse Marvent", i: "IM", me: true }],
    critOK: { at: "2026-12-01T09:00:00Z", by: "Ilse Marvent" },
    added: people.map(p => p.id),
    crit: [crit("c1", "Data pipelines", 50), crit("c2", "Cloud platforms", 30), crit("c3", "Mentoring", 20)],
    calib: { picks: [] }
  };
  await plant.doc("x.needs", await plant.criteria([need])); // the criteria where the page's writer stores them
  // A higher-scoring person in a different need must not enter this review.
  await plant.data({
    invented: true,
    people: [
      { id: "other-need-only", name: "Outside example", score: 99, stage: "Sourced", full: true },
      ...people.map((p, i) => ({
        id: p.id,
        name: p.name,
        headline: p.headline,
        email: p.email,
        skills: skillsOf(i),
        score: [91, 87, 84, 80, 76, 71, 65, 65, 52, 47][i],
        stage: "Sourced",
        full: true,
        judged: { [n1]: { c3: { v: MENTORING[i] } } }
      }))
    ]
  });
  return { n1, people };
}

test("J13: Calibrate the weights with ten choices", async ({ page, app, ids, plant }) => {
  const head = await plantHead({ plant, ids });
  const L = k => (LOC[k][0] === "css" ? page.locator(LOC[k][1]) : page.getByText(LOC[k][1]));
  const stored = async key => (await plant.sql("select value from app_state where key = $1", [key]))[0]?.value;
  const needOf = doc => (doc?.d ?? doc ?? []).find?.(n => n.id === head.n1);
  /* the need's own weights, where the page keeps them: n.cr.S.w by criterion id (data.js:246-248); the criteria's names from n.crit */
  const weightsOf = n =>
    Object.fromEntries((n?.crit ?? []).filter(c => !c.must).map(c => [c.name, n?.cr?.S?.w?.[c.id]]));
  const mentoringOf = name => {
    const i = head.people.findIndex(p => name.includes(p.name));
    return i < 0 ? -1 : MENTORING[i];
  };
  /* the two profiles' names (the switch "Names hidden" is off from J13#1 on) */
  const pair = async () =>
    (await L("card").locator(LOC.name[1]).allInnerTexts()).map(t => t.replace(/\s+/g, " ").trim());
  const tick = name => L("liked").filter({ hasText: name });
  let before0 = null,
    choices = 0;

  if (typeof app.signIn === "function") await app.signIn(page, "R1");
  await page.goto("/app/ui/index.html");

  await step("J13#1", async () => {
    const m = M("the criteria behind the choice");
    await expect(L("sbNeed"), m).toBeVisible();
    await L("sbNeed").click();
    await expect(L("calibrate").first(), m).toBeVisible();
    before0 = needOf(await stored("x.needs"));
    await L("calibrate").first().click();
    await expect(L("card"), m).toHaveCount(1);
    await expect(page.locator("[data-review-count]"), m).toHaveText("0 of 10 reviewed");
    await page.locator('[data-review="unsure"]').click();
    await page.locator('[data-review="save"]').click();
    await expect.poll(async () => needOf(await stored("x.needs")).reviews?.[0]?.verdict, { message: m }).toBe("unsure");
    await expect.poll(async () => weightsOf(needOf(await stored("x.needs"))), { message: m }).toEqual(WEIGHTS);
    await page.locator('[data-review="compare"]').click();
    await expect(L("card"), m).toHaveCount(2); // two full profiles side by side
    await L("names").click(); // names hidden by default ("Candidate A"): the switch shows them, so the test can tell the planted people apart
    const names = await pair();
    for (const t of names)
      expect(
        head.people.some(p => t.includes(p.name)),
        m
      ).toBe(true); // both are planted profiles
    await expect(L("values"), m).toHaveCount(0); // the app's values ("Current assessment") are hidden
    await L("valuesSwitch").first().click();
    await expect(L("values"), m).toHaveCount(1); // the switch shows them
    await L("valuesSwitch").first().click();
    await expect(L("values"), m).toHaveCount(0);
    await expect(L("why"), m).toHaveCount(0); // absent before the pick
    await page.keyboard.press("a");
    await expect(L("why"), m).toBeVisible(); // the criteria behind the choice
    await expect(tick("Mentoring"), m).toHaveCount(1);
  });

  await step("J13#2", async () => {
    const m = M("the next choice");
    await expect(L("round"), m).toContainText("Round 1");
    await tick("Mentoring").click(); // "Mentoring" ticked
    await tick("Cloud platforms").click(); // and one other
    await L("confirm").click();
    choices = 1;
    await expect(L("changed"), m).toHaveCount(3); // each weight after the answer
    const moved = (await L("moves").evaluateAll(els => els.map(e => Number(e.getAttribute("data-cd-move"))))).some(
      d => d !== 0
    );
    expect(moved, m + " (the weights move)").toBe(true);
    await expect(
      page.locator("#view [data-ai-sample]"),
      m + " (computed with no AI: no sample-answer line)"
    ).toHaveCount(0);
    await L("next").click();
    await expect(L("round"), m).toContainText("Round 2");
    await expect(L("card"), m).toHaveCount(2);
  });

  await step("J13#3", async () => {
    const m = M("the weights are applied");
    // the next pairs: each picks the profile with the higher planted Mentoring, with "Mentoring" as the reason, until the last pair
    while (choices < 40 && (await L("end").count()) === 0 && (await L("card").count()) === 2) {
      const [a, b] = (await pair()).map(t => Math.max(0, mentoringOf(t))); // a person not planted lists no mentoring word: 0
      if (a === b) {
        await page.locator('[data-cd-choose="equal"]').click();
        await page.locator("[data-cd-noreason]").click();
      } // the same Mentoring: about equal, no particular reason
      else {
        await (a > b ? L("pickA") : L("pickB")).click();
        await tick("Mentoring").click();
      }
      await L("confirm").click();
      choices += 1;
      await expect(L("next"), m).toBeVisible();
      await L("next").click();
    }
    expect(
      choices,
      m + " (the calibration goes pair after pair until every person of the need was shown)"
    ).toBeGreaterThan(1);
    if ((await L("end").count()) === 0) await L("learned").click(); // "What Moonshine learned": the end card while pairs are left
    await expect(L("end"), m).toBeVisible();
    const rows = await L("endRow").evaluateAll(els =>
      els.map(e => ({
        name: e.querySelector(".ce-cn")?.textContent.trim(),
        before: Number(e.querySelector("[data-ce-before]")?.getAttribute("data-ce-before")),
        after: Number(e.querySelector("[data-ce-after]")?.getAttribute("data-ce-after"))
      }))
    );
    const pairs = Object.fromEntries(rows.map(r => [r.name, [r.before, r.after]]));
    for (const n of Object.keys(WEIGHTS)) expect(pairs[n], m + ` (each weight before and after: ${n})`).toBeTruthy();
    for (const n of Object.keys(WEIGHTS)) expect(pairs[n][0], m + ` (the before weight of ${n})`).toBe(WEIGHTS[n]);
    expect(pairs["Mentoring"][1], m + " (Mentoring higher after)").toBeGreaterThan(pairs["Mentoring"][0]);
    // before "Use these weights": the stored weights and calib.picks are unchanged (read until it holds: a write of the page lands a moment after the change)
    await expect.poll(async () => weightsOf(needOf(await stored("x.needs"))), { message: m }).toEqual(WEIGHTS);
    await expect
      .poll(async () => needOf(await stored("x.needs")).calib?.picks ?? [], { message: m })
      .toEqual(before0.calib?.picks ?? []);
    /* the calibration proposes each learned weight; with answers it reads as near chance it keeps the start weights unless the
       recruiter accepts them ("Start weights kept: ..."): the recruiter accepts every weight, then applies */
    for (const b of await page.locator('[data-ce-kind="weight"] [data-ce-acc]').all()) await b.click();
    await expect(L("apply"), m).toHaveText(/Use these weights/); // the dock's Apply
    await L("apply").click();
    await expect(page.getByText("Saved with the need").first(), m).toBeVisible();
    await page.evaluate(() => window.moonshine.AppStore.flush()); // the page's writes are out (store.js groups them 0.4 s after the last change)
    await page.reload();
    const after = needOf(await stored("x.needs")); // data home: the need's own weights equal the after values; its calib.picks hold the choices
    expect(weightsOf(after), m).toEqual(Object.fromEntries(Object.keys(WEIGHTS).map(n => [n, pairs[n][1]])));
    expect(after.calib?.picks?.length, m + " (the choices kept in the need)").toBe(choices);
  });

  await step("J13#4", async () => {
    const m = M("the new order");
    if ((await L("back").count()) > 0) await L("back").first().click(); // back to the criteria list
    await expect(L("peopleButton").first(), m).toBeVisible(); // Criteria and calibration > "People"
    await L("peopleButton").first().click();
    await L("needTabPeople").click();
    await expect(L("ringScore").first(), m).toBeVisible();
    const scores = (await L("ringScore").allInnerTexts()).map(Number);
    for (let i = 1; i < scores.length; i++) expect(scores[i], m).toBeLessThanOrEqual(scores[i - 1]); // each score not above the one before
    const rows = await L("needRow").allInnerTexts();
    const at = name => rows.findIndex(t => t.includes(name));
    expect(at(head.people[1].name), m).toBeGreaterThanOrEqual(0);
    expect(at(head.people[1].name), m).toBeLessThan(at(head.people[0].name)); // P02 now above P01 (P01 was first at the head)
  });
});
