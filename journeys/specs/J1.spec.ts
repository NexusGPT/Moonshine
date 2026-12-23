/* J1 · Start it alone on my machine. Rows: docs/test-plan/tests-builders.md (J1#1 to J1#7).
   Invented data only: account Noor Example at example.com, the sample the start command makes.
   Runner parts this journey waits for (docs/TEST-PLAN.md, "What the runner lacks"): L2 (start an app from a copy).
   Written before the parts exist: a missing part shows as its own message, never as an exception. */

import { test, expect, step } from "../lib/journey.ts";
import { plantFor } from "../lib/plant.ts";
import { productName } from "../lib/product-name.ts";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const L2_WORDS =
  "start an app from a repoCopy() with that copy's settings file and its own empty scratch database, give its address to the step and stop it at the end (app.startCopy)";

/** The text under a "## heading" of a README, up to the next "## ". Empty when there is no such heading. */
function section(md, headingRe) {
  const lines = md.split("\n");
  const at = lines.findIndex(l => /^##\s+/.test(l) && headingRe.test(l.replace(/^##\s+/, "")));
  if (at < 0) return "";
  const out: string[] = [];
  for (let i = at + 1; i < lines.length && !/^##\s+/.test(lines[i]); i += 1) out.push(lines[i]);
  return out.join("\n");
}

/** The first command written in a section: a line of a code fence, else the first inline code span. */
function firstCommand(text) {
  const fence = /```[a-z]*\n([^`]+?)```/s.exec(text);
  if (fence)
    return (
      fence[1]
        .split("\n")
        .map(l => l.replace(/^\$\s*/, "").trim())
        .find(l => l && !l.startsWith("#")) ?? ""
    );
  const span = /`([^`\n]+)`/.exec(text);
  return span ? span[1].trim() : "";
}

test("J1: start it alone on my machine", async ({ page, app, ids, repoCopy }) => {
  const copy = repoCopy(); // "the copy of the repository on the machine"
  const readme = () =>
    existsSync(path.join(copy, "README.md")) ? readFileSync(path.join(copy, "README.md"), "utf8") : "";
  const password = `invented-pass-${ids.next()}`;
  const account = { name: "Noor Example", email: "noor@example.com" };
  const state: {
    started: Awaited<ReturnType<typeof app.startCopy>> | null;
    command: string;
    db: ReturnType<typeof plantFor> | null;
    needName: string;
    keyBoxes: number;
    countsAtStart: { people: number; needs: number; clients: number; sequences: number } | null;
  } = { started: null, command: "", db: null, needName: "", keyBoxes: 0, countsAtStart: null };
  const dbOf = () => {
    if (!state.db) throw new Error("J1: the copy's database is read before J1#2 started the copy");
    return state.db;
  };

  const keyBoxCount = async () => page.locator("input[data-cc-key], input[aria-label^='API key of']").count();

  await step("J1#1", async () => {
    const md = readme();
    const heads = [
      /what is it|what it is/i,
      /^run it$/i,
      /^prove it$/i,
      /^where things are$/i,
      /does not do|NOT do/i,
      /not built/i
    ];
    const found = heads.map(re =>
      md.split("\n").some(l => /^##\s+/.test(l) && re.test(l.replace(/^##\s+/, "").trim()))
    );
    const runText = section(md, /^run it$/i);
    const oneCommand = firstCommand(runText);
    const oneTool = /container runtime|docker|podman/i.test(runText);
    expect(
      found.every(Boolean) && /^(pnpm|node|bash|sh|make|docker|podman)\b/.test(oneCommand) && oneTool,
      "J1: expected: the README answers what it is, how to run it, how to prove it, where things are, what it does not do, what is not built"
    ).toBe(true);
    state.command = oneCommand;
  });

  await step("J1#2", async () => {
    expect(typeof app.startCopy, `J1#2: needs the runner part L2: ${L2_WORDS}`).toBe("function");
    // The command is read from README > "Run it" (rule T13). The real start command exists today: package.json scripts.up = "node server/server.ts" (pnpm run up); the README of ce4503f
    // does not name it (finding 1 of HANDOFF.md), so the step reads nothing and fails with the row's message until the README does.
    const command = firstCommand(section(readme(), /^run it$/i));
    // before the command: no address answers (T6)
    expect(command !== "", "J1: expected: terminal prints the app's address (the cut tree has no start command)").toBe(
      true
    );
    const started = await app.startCopy(copy, { settings: path.join(copy, "moonshine.settings.yaml") });
    state.started = started;
    state.command = command;
    expect(
      started.url ?? "",
      "J1: expected: terminal prints the app's address (the cut tree has no start command)"
    ).toMatch(/http:\/\/127\.0\.0\.1:\d+/);
    state.db = plantFor(started.databaseUrl);
    await page.goto(started.url);
    await expect(
      page.getByRole("button", { name: "Create the first account" }),
      "J1: expected: terminal prints the app's address (the cut tree has no start command)"
    ).toBeVisible();

    const counts = async () => ({
      people: (await dbOf().sql("select value from app_state where key = 'data'"))[0]?.value,
      needs: (await dbOf().sql("select value from app_state where key = 'x.needs'"))[0]?.value,
      clients: (await dbOf().sql("select count(*)::int as n from crm_company"))[0].n,
      contacts: (await dbOf().sql("select count(*)::int as n from crm_contact"))[0].n,
      sequences: (await dbOf().sql("select value from app_state where key = 'x.sequences'"))[0]?.value
    });
    // a page document is stored in the envelope the page reads, { v, d } (public/app/ui/store.ts get); the sequences document is { list, ... }
    const listOf = v => {
      const d = v && typeof v === "object" && "d" in v ? v.d : v;
      return Array.isArray(d) ? d : (d?.people ?? d?.needs ?? d?.list ?? d?.items ?? []);
    };
    const c = await counts();
    const people = listOf(c.people);
    expect(people.length, "J1: expected: terminal prints the app's address (the cut tree has no start command)").toBe(
      10
    );
    expect(
      people.every(p => p && (p.sample === true || p.isSample === true || p.sampleMark)),
      "J1: expected: terminal prints the app's address (the cut tree has no start command)"
    ).toBe(true);
    expect(
      listOf(c.needs).length,
      "J1: expected: terminal prints the app's address (the cut tree has no start command)"
    ).toBe(1);
    // the signed step: "invented clients with contacts" in the database
    expect(
      c.clients,
      "J1: expected: terminal prints the app's address (the cut tree has no start command)"
    ).toBeGreaterThan(0);
    expect(
      c.contacts,
      "J1: expected: terminal prints the app's address (the cut tree has no start command)"
    ).toBeGreaterThan(0);
    expect(
      listOf(c.sequences).length,
      "J1: expected: terminal prints the app's address (the cut tree has no start command)"
    ).toBe(1);
    state.countsAtStart = {
      people: people.length,
      needs: listOf(c.needs).length,
      clients: c.clients,
      sequences: listOf(c.sequences).length
    };

    // restart check (M32): the same command a second time on the same copy, then after a stop; the counts do not move
    const second = await app.startCopy(copy, {
      settings: path.join(copy, "moonshine.settings.yaml"),
      databaseUrl: started.databaseUrl
    });
    expect(
      second.url ?? "",
      "J1: expected: terminal prints the app's address (the cut tree has no start command)"
    ).toMatch(/http:\/\/127\.0\.0\.1:\d+/);
    await second.stop();
    const third = await app.startCopy(copy, {
      settings: path.join(copy, "moonshine.settings.yaml"),
      databaseUrl: started.databaseUrl
    });
    expect(
      third.url ?? "",
      "J1: expected: terminal prints the app's address (the cut tree has no start command)"
    ).toMatch(/http:\/\/127\.0\.0\.1:\d+/);
    const again = await counts();
    expect(
      {
        people: listOf(again.people).length,
        needs: listOf(again.needs).length,
        clients: again.clients,
        sequences: listOf(again.sequences).length
      },
      "J1: expected: terminal prints the app's address (the cut tree has no start command)"
    ).toEqual(state.countsAtStart);
    state.started = third;
  });

  await step("J1#3", async () => {
    expect(typeof app.startCopy, `J1#3: needs the runner part L2: ${L2_WORDS}`).toBe("function");
    const copyStarted = state.started;
    if (!copyStarted) throw new Error("J1: J1#3 needs the copy that J1#2 started");
    await page.goto(copyStarted.url);
    // WELCOME. Real screen today: public/app/ui/screen-welcome.js:60-96 is the Nexus first sign-in (fields [data-w-name] and a unit, button [data-w-create]); it has no
    // e-mail box, no password box and no "Create the first account" (local accounts: a part not built yet). The row's words are kept; finding 12 of HANDOFF.md.
    // before the act: any app address leads back to Welcome (T6)
    await expect(
      page.getByRole("button", { name: "Create the first account" }),
      "J1: expected: Home opens, signed in as the administrator"
    ).toBeVisible();
    await expect(
      page.getByText(account.name, { exact: true }),
      "J1: expected: Home opens, signed in as the administrator"
    ).toHaveCount(0);
    for (const [name, file] of [
      ["MIT licence", "LICENSE"],
      ["README", "README.md"],
      ["Made to be forked", "docs/guides/fork-for-your-agency.md"]
    ])
      await expect(
        page.getByRole("link", { name }).first(),
        `J1: expected: "${name}" at the foot of Welcome opens the page it names`
      ).toHaveAttribute("href", new RegExp(`^https://github\\.com/.+/${file.replaceAll(".", "\\.")}$`));
    await page.getByLabel(/name/i).first().fill(account.name);
    await page.getByLabel(/e-?mail/i).fill(account.email);
    await page
      .getByLabel(/password/i)
      .first()
      .fill(password);
    await page.getByRole("button", { name: "Create the first account" }).click();
    // WELCOME (public/app/welcome/welcome.ts): after "Create the first account" the state "Name your team" (field team, button "Open <product>"), then Home opens.
    await page.locator("input[name=team]").fill("Noor Example team");
    await page.getByRole("button", { name: "Open " + productName() }).click();
    await expect(
      page.getByText(account.name, { exact: true }).first(),
      "J1: expected: Home opens, signed in as the administrator"
    ).toBeVisible();
    await expect(page.getByText("Setup"), "J1: expected: Home opens, signed in as the administrator").toBeVisible();
    state.keyBoxes += await keyBoxCount();
    await page.reload();
    await expect(
      page.getByText(account.name, { exact: true }).first(),
      "J1: expected: Home opens, signed in as the administrator"
    ).toBeVisible();
    // the account: the sign-in library's "user" row (migration 0008), the administrator; the password is kept only as the library's hash in "account"
    // each read of what the clicks saved is repeated until it holds (expect.poll): the write may land a moment after the page moves on
    const usersOf = () => dbOf().sql('select id, administrator from "user" where email = $1', [account.email]);
    await expect
      .poll(async () => (await usersOf()).length, {
        message: "J1: expected: Home opens, signed in as the administrator"
      })
      .toBe(1);
    const users = await usersOf();
    expect(users[0].administrator, "J1: expected: Home opens, signed in as the administrator").toBe(true);
    await expect
      .poll(
        async () => {
          const kept = await dbOf().sql('select password from "account" where "userId" = $1', [users[0].id]);
          return kept.length > 0 && kept.every(k => !String(k.password ?? "").includes(password));
        },
        { message: "J1: expected: Home opens, signed in as the administrator" }
      )
      .toBe(true);
    // the team: the person is a member of the first team (tables member, team, membership)
    await expect
      .poll(
        async () =>
          (
            await dbOf().sql(
              "select t.name from membership ms join member m on m.id = ms.member_id join team t on t.id = ms.team_id where m.name = $1 and not m.sample",
              [account.name]
            )
          ).map(t => t.name),
        { message: "J1: expected: Home opens, signed in as the administrator" }
      )
      .toEqual(["Noor Example team"]);
  });

  await step("J1#4", async () => {
    expect(typeof app.startCopy, `J1#4: needs the runner part L2: ${L2_WORDS}`).toBe("function");
    // HOME words: "Open needs" and "People to review" tiles: public/app/ui/screen.ts:28-29; "Replies waiting": public/app/_kit/app.ts:157; "Recent needs": screen.ts:90.
    const tile = page.getByText("Open needs", { exact: true }).locator("xpath=..");
    // the tile draws its label and its number side by side ("Open needs" then "1"): the number right after the label, and no other digit
    await expect(tile, "J1: expected: New need opens").toContainText(/^\s*Open needs\s*1(?!\d)/);
    // the words are read on Home's own page (the head of the page, banner, and what follows it), not in the side menu, which shows the need and its replies too
    const home = page.getByRole("banner").locator("xpath=..");
    await expect(home.getByText(/people to review/i), "J1: expected: New need opens").toBeVisible();
    await expect(home.getByText(/replies waiting/i), "J1: expected: New need opens").toBeVisible();
    await expect(home.getByText("Recent needs"), "J1: expected: New need opens").toBeVisible();
    // the sample need under "Recent needs": the box of that heading (the heading's row, then its box)
    await expect(
      home
        .getByRole("heading", { name: "Recent needs" })
        .locator("xpath=../..")
        .getByText(/Data engineer/),
      "J1: expected: New need opens"
    ).toBeVisible();
    // "Create new" button [data-s-new] and its menu item "Need" (a[data-go=o01-newneed]): public/app/ui/screen.ts:51 and 86. New need opens with the client search box [data-s-cq]: screen-newneed.ts:360.
    await expect(page.locator("[data-s-cq]"), "J1: expected: New need opens").toHaveCount(0);
    await page.locator("[data-s-new]").click();
    await page.locator("a[data-go=o01-newneed]").click();
    await expect(page.locator("[data-s-cq]"), "J1: expected: New need opens").toBeVisible();
    state.keyBoxes += await keyBoxCount();
  });

  await step("J1#5", async () => {
    expect(typeof app.startCopy, `J1#5: needs the runner part L2: ${L2_WORDS}`).toBe("function");
    const casesDir = path.join(copy, "ai-steps", "read-need", "cases");
    const files = existsSync(casesDir) ? readdirSync(casesDir).sort() : [];
    expect(files.length > 0, "J1: expected: the found fields marked in the text; the name of the need filled").toBe(
      true
    );
    const raw = readFileSync(path.join(casesDir, files[0]), "utf8");
    let jobText = raw;
    try {
      const doc = JSON.parse(raw);
      jobText =
        doc.input?.needText ??
        doc.input?.text ??
        doc.input?.jobText ??
        doc.text ??
        doc.jobText ??
        (typeof doc.input === "string" ? doc.input : raw);
    } catch {
      /* a plain text case */
    }
    // NEW NEED (public/app/ui/screen-newneed.ts): client card [data-s-client="<name>"] :350; "Next" button [data-s-next] labelled "Next: job description" :344; tab Paste [data-s-tab="paste"] :402;
    // job text box [data-s-jd] :406; found fields are <mark> inside [data-s-hl] :284 and :406; name box [data-s-title] ("Name of the need") :404.
    // The sample clients of today's sample mode are the seed's (probe: out/probe-results.json), not the invented names: the card "Brivane Group" waits for the sample data lane.
    const card = page.locator('[data-s-client="Brivane Group"]');
    await expect(card, "J1: expected: the found fields marked in the text; the name of the need filled").toBeVisible();
    await expect(
      page.locator("[data-s-hl] mark"),
      "J1: expected: the found fields marked in the text; the name of the need filled"
    ).toHaveCount(0);
    // the open requests of the sample CRM (sample/crm/requests.json, written by the start into the CRM copy): one line [data-s-req] each (screen-newneed.ts reqRows)
    for (const title of ["Data engineer", "Site works manager"]) {
      await expect(
        page.locator("[data-s-req]").filter({ hasText: title }),
        "J1: expected: the found fields marked in the text; the name of the need filled"
      ).toBeVisible();
    }
    await card.click();
    await page.locator("[data-s-next]").click();
    await page.locator('[data-s-tab="paste"]').click();
    await page.locator("[data-s-jd]").fill(jobText);
    await expect(
      page.locator("[data-s-hl] mark").first(),
      "J1: expected: the found fields marked in the text; the name of the need filled"
    ).toBeVisible();
    const nameBox = page.locator("[data-s-title]");
    await expect(
      nameBox,
      "J1: expected: the found fields marked in the text; the name of the need filled"
    ).not.toHaveValue("");
    state.needName = await nameBox.inputValue();
    expect(
      jobText.toLowerCase(),
      "J1: expected: the found fields marked in the text; the name of the need filled"
    ).toContain(state.needName.toLowerCase());
    state.keyBoxes += await keyBoxCount();
  });

  await step("J1#6", async () => {
    expect(typeof app.startCopy, `J1#6: needs the runner part L2: ${L2_WORDS}`).toBe("function");
    const needsNow = async () => (await dbOf().sql("select value from app_state where key = 'x.needs'"))[0]?.value;
    const listOf = v => {
      const d = v && typeof v === "object" && "d" in v ? v.d : v;
      return Array.isArray(d) ? d : (d?.needs ?? d?.items ?? []);
    };
    await expect
      .poll(async () => listOf(await needsNow()).length, {
        message: `J1: expected: "The need is created"; the first search runs on the sample people search`
      })
      .toBe(1);
    const needsBefore = await needsNow();
    // a run is the key RUN_KEY_RE of server/app/routes/v3/people-run.ts; its people documents (<run>.p0, ...) are not runs
    const runsBefore = (
      await dbOf().sql("select count(*)::int as n from app_state where key ~ '^@server/people-run\\.[a-z0-9-]+$'")
    )[0].n;
    // Criteria step: "Next" [data-s-next] (screen-newneed.ts:344). The sample line today reads "Sample answer: no AI model is set for this step. ..." (public/app/ui/ai-badge.ts:11);
    // The row and this test take the screen's words since the signature. Weights are the range inputs input[data-s-w] (screen-newneed.ts:678), their total in [data-s-wsum] (:693).
    // Criteria are drawn once "Read the text" is clicked (the signed step starts with it).
    // J1.6: "Read the text" first ([data-s-reread], screen-newneed.ts:535), then "Next"; the sample line in the screen's words (ai-badge.ts:11)
    await page.getByRole("button", { name: "Read the text" }).click();
    await page.locator("[data-s-next]").click();
    await expect(
      page.getByText(/^Sample answer/).first(),
      `J1: expected: "The need is created"; the first search runs on the sample people search`
    ).toBeVisible();
    // Canned answers describe a different job. Choose the criteria as a recruiter would.
    await expect(page.locator("[data-s-w]")).toHaveCount(0);
    for (const [text, how] of [
      ["Project delivery", "important"],
      ["Mentoring colleagues", "nice"],
      ["Notice period", "callMust"]
    ]) {
      await page.locator("[data-clarify-name]").fill(text);
      await page.locator('[data-clarify="new"]').selectOption(how);
    }
    await expect(page.locator("[data-s-w]")).toHaveCount(2);
    const weights = await page
      .locator("input[data-s-w]")
      .evaluateAll(els => els.map(e => ("value" in e ? Number(e.value) : NaN)));
    expect(
      weights.reduce((a, b) => a + b, 0),
      `J1: expected: "The need is created"; the first search runs on the sample people search`
    ).toBe(100);
    // calibrate "Later": the button "Calibrate later" [data-cal-later] (public/app/ui/calib-dock.ts:76); the last step's button reads "Create the need and run the search" [data-s-next] (screen-newneed.ts:344).
    await page.locator("[data-s-next]").click();
    await page.locator("[data-cal-later]").click(); // "Calibrate later"
    await page.locator("[data-s-next]").filter({ hasText: "Create the need and run the search" }).click();
    await expect(
      page.getByText("The need is created"),
      `J1: expected: "The need is created"; the first search runs on the sample people search`
    ).toBeVisible();
    await expect(
      page.getByText(/sample people search/i),
      `J1: expected: "The need is created"; the first search runs on the sample people search`
    ).toBeVisible();
    state.keyBoxes += await keyBoxCount();
    await page.reload();
    await expect
      .poll(async () => listOf(await needsNow()).length, {
        message: `J1: expected: "The need is created"; the first search runs on the sample people search`
      })
      .toBe(2); // the page's store writes a moment after the change: read until it has
    const after = listOf(await needsNow());
    // a need of x.needs keeps its name in "need" and its criteria in "cr": { ids, so (the scored ones), S: { w: weight by id } } (sample/state/x.needs.json)
    // "Read the text" gives the need the title of the reading when the person typed none (screen-newneed.ts readJd): the new need is the one not there before
    const had = new Set(listOf(needsBefore).map(n => n.uid ?? n.need));
    const mine = after.find(n => !had.has(n.uid ?? n.need));
    expect(mine, `J1: expected: "The need is created"; the first search runs on the sample people search`).toBeTruthy();
    state.needName = mine.need ?? mine.name ?? mine.title;
    expect(mine.callQuestions).toEqual(["Must-have · Notice period"]);
    const crit = mine.criteria ?? mine.spec?.criteria ?? [];
    const w = mine.cr?.S?.w ?? {};
    const total = crit.length
      ? crit.reduce((a, c) => a + Number(c.weight ?? 0), 0)
      : (mine.cr?.so ?? Object.keys(w)).reduce((a, id) => a + Number(w[id] ?? 0), 0);
    expect(total, `J1: expected: "The need is created"; the first search runs on the sample people search`).toBe(100);
    await expect
      .poll(
        async () =>
          JSON.stringify((await dbOf().sql("select value from app_state where key = 'x.searches'"))[0]?.value ?? {}),
        { message: `J1: expected: "The need is created"; the first search runs on the sample people search` }
      )
      .toContain(state.needName);
    await expect
      .poll(
        async () =>
          (
            await dbOf().sql("select count(*)::int as n from app_state where key ~ '^@server/people-run\\.[a-z0-9-]+$'")
          )[0].n,
        { message: `J1: expected: "The need is created"; the first search runs on the sample people search` }
      )
      .toBe(runsBefore + 1);
  });

  await step("J1#7", async () => {
    expect(typeof app.startCopy, `J1#7: needs the runner part L2: ${L2_WORDS}`).toBe("function");
    const msg = "J1: expected: the people of the new need, not scored without an AI; no step asked for a key";
    // "Open the need" button [data-go=o01-need] (screen-newneed.ts:926). The Need page draws its table with div rows: header row .o01tr.th, one row [data-t-row] per person,
    // cells .bc (public/app/ui/screen-table.ts:242 and 246); the funnel text "Sourced / Selected / Contacted" is drawn above it (probe: out/probe-dumps/o01-need.json).
    await expect(page.locator("[data-t-row]"), msg).toHaveCount(0);
    await page.locator("button[data-go=o01-need]").click();
    await expect(page.getByText(state.needName).first(), msg).toBeVisible();
    await expect(page.getByText(/Sourced/).first(), msg).toBeVisible();
    await expect(page.locator("[data-t-row]").first(), msg).toBeVisible();
    const heads = await page.locator(".o01tr.th:not(.grp)").first().locator(".bc").allTextContents();
    const col = heads.findIndex(h => /score/i.test(h));
    expect(col >= 0, msg).toBe(true);
    // a new installation has no AI connected: nobody has a score, and the cell says why; no number is made up
    const cells = await page.locator(`[data-t-row] > .bc:nth-child(${col + 1})`).allTextContents();
    expect(cells.length > 0 && cells.every(c => c.trim() === "–"), msg).toBe(true);
    await expect(page.locator("[data-t-row] [data-noscore]").first(), msg).toHaveAttribute("data-tip", /Connect one/);
    state.keyBoxes += await keyBoxCount();
    expect(state.keyBoxes, msg).toBe(0);
    // the Searches page counts the people the first run put in the need: the search's own line, the same number as the need's table
    const inTable = await page.locator("[data-t-row]").count();
    await page.goto(new URL("/app/ui/index.html?view=o01-searches", page.url()).href);
    await expect(
      page.locator(".o01sr-row").filter({ hasText: state.needName }).locator(".o01sr-fd b"),
      "J1: expected: the need's search counts its people"
    ).toHaveText(String(inTable));
    await dbOf().close();
  });
});
