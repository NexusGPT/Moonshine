/* J4 · Change a prompt and test it. Rows: docs/test-plan/tests-builders.md (J4#1 to J4#8).
   Invented data only: one invented line added to a prompt, an invented model name, the key invented-key-J4-5c1e.
   Runner parts this journey waits for (docs/TEST-PLAN.md, "What the runner lacks"):
     L2 start an app from a copy, L3 a signed-in person by cast account, L4 a stand-in AI provider on 127.0.0.1.
   J4#4 also needs L4: the stand-in's address and model name go into the copy's settings there.
   Written before the parts exist: a missing part shows as its own message, never as an exception. */

import { test, expect, step } from "../lib/journey.ts";
import { aiCasesStandIn } from "../lib/ai-cases-stand-in.ts";
import { existsSync, appendFileSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import path from "node:path";
import { parseEnv } from "node:util";

const L2 =
  "start an app from a repoCopy() with that copy's settings file and its own empty scratch database, give its address to the step and stop it at the end (app.startCopy)";
const L3 = "a signed-in person by cast account, through the app's own sign-in (app.signIn)";
const L4 = "a stand-in AI provider on 127.0.0.1 that speaks the common chat interface (app.standIn.ai)";
const KEY = "invented-key-J4-5c1e";
const LINE = "Invented line of the journey test J4: write the keywords in the language of the job text.";
const KEYWORDS = ["pipeline orchestration", "dutch speaking", "python services"];
const STEP_DIR = "ai-steps/write-keywords";
const CANNED_SAYS =
  "the canned runner replays the cases' own answers; set the Nexus or the direct runner to test a prompt";

const section = (md, headingRe) => {
  const lines = md.split("\n");
  const at = lines.findIndex(l => /^##\s+/.test(l) && headingRe.test(l.replace(/^##\s+/, "")));
  if (at < 0) return "";
  const out: string[] = [];
  for (let i = at + 1; i < lines.length && !/^##\s+/.test(lines[i]); i += 1) out.push(lines[i]);
  return out.join("\n");
};
const git = (cwd, args) =>
  spawnSync("git", ["-c", "user.name=Invented Builder", "-c", "user.email=builder@example.com", ...args], {
    cwd,
    encoding: "utf8"
  });
/* A command in its own process, awaited without blocking this one: the AI stand-in answers from this process. */
const run = (cwd, command, extraEnv = {}) =>
  new Promise<{ out: string; code: number | null }>(resolve => {
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/(KEY|TOKEN|SECRET)$/i.test(k)));
    const child = spawn("bash", ["-c", command], {
      cwd,
      env: { ...env, ...extraEnv },
      stdio: ["ignore", "pipe", "pipe"]
    });
    let out = "";
    child.stdout.on("data", c => {
      out += c;
    });
    child.stderr.on("data", c => {
      out += c;
    });
    const timer = setTimeout(() => child.kill("SIGTERM"), 80_000);
    child.once("close", code => {
      clearTimeout(timer);
      resolve({ out, code });
    });
  });

test("J4: change a prompt and test it", async ({ page, app, repoCopy }) => {
  const copy = repoCopy();
  const readme = () => readFileSync(path.join(copy, "README.md"), "utf8");
  const settingsFile = path.join(copy, "moonshine.settings.yaml");
  const promptFile = path.join(copy, STEP_DIR, "prompt.md");
  const st: {
    standIn: Awaited<ReturnType<typeof aiCasesStandIn>> | null;
    started: Awaited<ReturnType<typeof app.startCopy>> | null;
    keyVar: string;
    urlVar: string;
    casesRun: string;
  } = { standIn: null, started: null, keyVar: "", urlVar: "", casesRun: "" };
  const standInOf = () => {
    if (!st.standIn) throw new Error("J4: the stand-in is used before the step that started it");
    return st.standIn;
  };
  const startedOf = () => {
    if (!st.started) throw new Error("J4: the app is used before the step that started it");
    return st.started;
  };
  git(copy, ["init", "-q"]);
  git(copy, ["add", "-A"]);
  git(copy, ["commit", "-q", "-m", "the copy as cloned"]);
  /* the job text of the first case of the step read-need (the text J4#8 pastes) */
  const jobTextOf = () => {
    const casesDir = path.join(copy, "ai-steps", "read-need", "cases");
    const files = existsSync(casesDir) ? readdirSync(casesDir).sort() : [];
    if (!files.length) return "";
    const raw = readFileSync(path.join(casesDir, files[0]), "utf8");
    try {
      const doc = JSON.parse(raw);
      return (
        doc.input?.needText ??
        doc.input?.text ??
        doc.input?.jobText ??
        doc.text ??
        doc.jobText ??
        (typeof doc.input === "string" ? doc.input : raw)
      );
    } catch {
      return raw;
    } /* a plain text case */
  };
  const caseFiles = () =>
    existsSync(path.join(copy, STEP_DIR, "cases")) ? readdirSync(path.join(copy, STEP_DIR, "cases")).sort() : [];

  await step("J4#1", async () => {
    const msg = 'J4: expected: README "Where things are" lists "AI steps" with "write keywords"';
    const where = section(readme(), /^where things are$/i);
    expect(/AI steps/.test(where), msg).toBe(true);
    const steps = readdirSync(path.join(copy, "ai-steps"), { withFileTypes: true })
      .filter(d => d.isDirectory())
      .map(d => d.name);
    expect(steps.length, msg).toBe(9);
    expect(
      steps.every(n => where.includes(n) || where.toLowerCase().includes(n.replace(/-/g, " "))),
      msg
    ).toBe(true);
    const link = /\[[^\]]*write keywords[^\]]*\]\(([^)#]+)\)/i.exec(where);
    expect(link, msg).toBeTruthy();
    if (!link) throw new Error(msg);
    const target = path.resolve(copy, link[1]);
    expect(existsSync(target) && target.replace(/\/$/, "").endsWith(STEP_DIR), msg).toBe(true);
  });

  await step("J4#2", async () => {
    const msg = "J4: expected: folder ai-steps/write-keywords/ holds prompt.md, the two formats and cases/";
    const dir = path.join(copy, STEP_DIR);
    for (const f of ["prompt.md", "input.schema.json", "output.schema.json"])
      expect(existsSync(path.join(dir, f)), msg).toBe(true);
    expect(caseFiles().length, msg).toBeGreaterThan(0);
    expect(readFileSync(promptFile, "utf8").trim().length, msg).toBeGreaterThan(0);
  });

  await step("J4#3", async () => {
    const msg = "J4: expected: the changed prompt is saved";
    expect(git(copy, ["status", "--short"]).stdout.trim(), msg).toBe("");
    appendFileSync(promptFile, `\n${LINE}\n`);
    expect(
      git(copy, ["status", "--short"])
        .stdout.split("\n")
        .filter(Boolean)
        .map(l => l.slice(3)),
      msg
    ).toEqual([`${STEP_DIR}/prompt.md`]);
    expect(readFileSync(promptFile, "utf8").trimEnd().endsWith(LINE), msg).toBe(true);
  });

  await step("J4#4", async () => {
    const msg = "J4: expected: the settings name a real runner for the step";
    expect(typeof app.standIn?.ai, `J4#4: needs the runner part L4: ${L4}`).toBe("function");
    // the model a builder picks, played on 127.0.0.1: it answers each case of the step with that case's expected answer (a prompt that works), any other text with the invented keywords
    const cases = caseFiles().map(f => JSON.parse(readFileSync(path.join(copy, STEP_DIR, "cases", f), "utf8")));
    // any other text: an answer in the step's output format whose keywords are the test's; each "from" is copied letter for letter
    // from the job text J4#8 pastes (the route drops an entry whose "from" is not in the text), every other key empty
    const words = jobTextOf().split(/\s+/).filter(Boolean);
    const other = {
      plan: { reading: "Invented reading of the journey test J4.", mainFunction: null, objectOfWork: null },
      noSearch: false,
      location: [],
      languages: [],
      keywords: KEYWORDS.map((k, i) => ({
        concept: k,
        fr: [k],
        nl: [k],
        en: [k],
        from: words.slice(i * 2, i * 2 + 2).join(" ")
      })),
      pastCompanies: [],
      currentCompanies: [],
      schools: [],
      fieldsOfStudy: [],
      years: null,
      notes: []
    };
    st.standIn = await aiCasesStandIn({
      key: KEY,
      model: "invented-model-j4",
      cases: { "write-keywords": cases },
      answers: { "write-keywords": other }
    });
    // The head comment of prompt.md "Set a real runner in the settings file" does not exist today (ai-steps/write-keywords/prompt.md starts with the prompt itself; finding 17 of HANDOFF.md).
    const head = readFileSync(promptFile, "utf8").split("\n").slice(0, 12).join("\n");
    expect(/set a real runner in the settings file/i.test(head), msg).toBe(true);
    st.keyVar = (/\b[A-Z][A-Z0-9_]*_KEY\b/.exec(head) ?? [""])[0];
    // the head names the chat service's address variable (MOONSHINE_AI_DIRECT_ADDRESS, the direct runner's ENV.address)
    st.urlVar = (/\b[A-Z][A-Z0-9_]*_(?:URL|ADDRESS)\b/.exec(head) ?? [""])[0];
    expect(st.keyVar !== "", msg).toBe(true);
    expect(st.urlVar !== "", msg).toBe(true);
    const before = readFileSync(settingsFile, "utf8");
    expect(/write-keywords:\s*\{\s*runner:\s*canned/.test(before), msg).toBe(true);
    const after = before.replace(
      /(write-keywords:\s*\{\s*runner:\s*)canned[^}]*\}/,
      `$1direct, model: ${standInOf().model} }`
    );
    writeFileSync(settingsFile, after);
    // the address is the part before /chat/completions (connectors/ai-steps/direct/index.ts); the stand-in answers POST /v1/chat/completions
    writeFileSync(path.join(copy, ".env"), `${st.keyVar}=${KEY}\n${st.urlVar}=${standInOf().url}/v1\n`);
    const now = readFileSync(settingsFile, "utf8");
    expect(/write-keywords:\s*\{\s*runner:\s*direct/.test(now), msg).toBe(true);
    expect((now.match(/runner:\s*canned/g) ?? []).length, msg).toBe(
      (before.match(/runner:\s*canned/g) ?? []).length - 1
    );
    expect(now.includes(KEY), msg).toBe(false);
    expect(
      git(copy, ["status", "--short"])
        .stdout.split("\n")
        .some(l => l.includes(".env")),
      msg
    ).toBe(false);
  });

  await step("J4#5", async () => {
    const msg = 'J4: expected: pass or fail per case, then a total such as "18 of 18 pass"';
    expect(typeof app.standIn?.ai, `J4#5: needs the runner part L4: ${L4}`).toBe("function");
    // moonshine.settings.yaml line 5 today: "Run the cases of an AI step after you change its runner or model: pnpm run cases <step>". Real output (scripts/cases.ts:34-54): "pass  case <name>" or
    // "FAIL  case <name>: ..." per case, then "<n> of <m> pass"; the canned runner prints "case <name>: replayed, not run" and the sentence of server/ai/step.test.ts:33.
    const headLine =
      readFileSync(settingsFile, "utf8")
        .split("\n")
        .find(l => /run the cases/i.test(l)) ?? "";
    const found = /(pnpm run [^\n]*)/.exec(headLine);
    expect(found, msg).toBeTruthy();
    if (!found) throw new Error(msg);
    const command = found[1].replace(/<step>/g, "write-keywords").trim();
    const n = caseFiles().length;
    const real = await run(copy, command);
    st.casesRun = real.out;
    expect(real.out.split("\n").filter(l => /^(pass|FAIL)/i.test(l.trim())).length, msg).toBe(n);
    expect(real.out, msg).toContain(`${n} of ${n} pass`);
    expect(real.code, msg).toBe(0);
    // the same command with the runner set back to canned: it runs nothing and says so
    const direct = readFileSync(settingsFile, "utf8");
    writeFileSync(settingsFile, direct.replace(/(write-keywords:\s*\{\s*runner:\s*)direct[^}]*\}/, "$1canned }"));
    const canned = await run(copy, command);
    expect(canned.out, msg).toContain(CANNED_SAYS);
    expect(
      canned.out.split("\n").some(l => /^pass/i.test(l.trim())),
      msg
    ).toBe(false);
    writeFileSync(settingsFile, direct);
  });

  await step("J4#6", async () => {
    const msg = "J4: expected: the terminal prints the app's address";
    expect(typeof app.startCopy, `J4#6: needs the runner part L2: ${L2}`).toBe("function");
    // head comment of moonshine.settings.yaml line 3: "Restart to apply: ... (pnpm run up)"
    const head = readFileSync(settingsFile, "utf8")
      .split("\n")
      .filter(l => l.startsWith("#"))
      .join("\n");
    const start = /restart to apply[^(\n]*\(([^)]+)\)/i.exec(head);
    expect(start, msg).toBeTruthy();
    // pnpm run up hands the copy's .env to the app it starts (scripts/up.ts, --env-file .env); the runner's start reads .env.local only, so the step hands it the same names
    const dotEnv = parseEnv(readFileSync(path.join(copy, ".env"), "utf8"));
    expect(Object.keys(dotEnv).sort(), msg).toEqual([st.keyVar, st.urlVar].sort());
    // the sample agency is there: the step after next looks at its screens
    st.started = await app.startCopy(copy, {
      settings: path.join(copy, "moonshine.settings.yaml"),
      env: dotEnv,
      seed: true
    });
    expect(st.started.url ?? "", msg).toMatch(/http:\/\/127\.0\.0\.1:\d+/);
  });

  await step("J4#7", async () => {
    const msg = "J4: expected: New need opens";
    expect(typeof app.startCopy, `J4#7: needs the runner part L2: ${L2}`).toBe("function");
    expect(typeof app.signIn, `J4#7: needs the runner part L3: ${L3}`).toBe("function");
    // the app of the copy, started at J4#6 with the direct runner (not the runner's own app)
    await app.signIn(page, "A0", { url: startedOf().url });
    await expect(page.getByText("Noor Example", { exact: true }).first(), msg).toBeVisible();
    // "Create new" button [data-s-new] and its menu item "Need" a[data-go=o01-newneed]: public/app/ui/home/home.tsx; New need opens with the client search box [data-s-cq]: screen-newneed.ts:360.
    await expect(page.locator("[data-s-cq]"), msg).toHaveCount(0);
    await page.locator("[data-s-new]").click();
    await page.locator("[role=menuitem][data-go=o01-newneed]").click();
    await expect(page.locator("[data-s-cq]"), msg).toBeVisible();
  });

  await step("J4#8", async () => {
    const msg = 'J4: expected: the keywords the "write keywords" step wrote';
    expect(typeof app.standIn?.ai, `J4#8: needs the runner part L4: ${L4}`).toBe("function");
    expect(typeof app.startCopy, `J4#8: needs the runner part L2: ${L2}`).toBe("function");
    const jobText = jobTextOf();
    expect(jobText.trim().length > 0 && !jobText.trim().startsWith("{"), msg).toBe(true);
    await expect(page.getByText(KEYWORDS[0]), msg).toHaveCount(0);
    // NEW NEED (public/app/ui/screen-newneed.ts): "Next" is [data-s-next] (:344) and stays disabled until a client or "No client" is picked (:339): the row names no client, so the step picks
    // "No client" [data-s-pool] (:360, finding 14 of HANDOFF.md); tab Paste [data-s-tab="paste"] :402; job text box [data-s-jd] :406; the steps are Client, Job description, Criteria (STEPS :9).
    await page.locator("[data-s-pool]").click();
    await page.locator("[data-s-next]").click();
    await page.locator('[data-s-tab="paste"]').click();
    await page.locator("[data-s-jd]").fill(jobText);
    await page.locator("[data-s-next]").click();
    await expect(page.getByText("Criteria", { exact: true }).first(), msg).toBeVisible();
    for (const k of KEYWORDS) await expect(page.getByText(k).first(), msg).toBeVisible();
    // the search card [data-s-scard] holds what write-keywords wrote: the test's keywords, and no sample line of the canned runner
    // (public/app/ui/ai-badge.ts:11 starts "Sample answer:"); read-need stays on the canned runner (J4.4 sets one step), so the
    // Assessment criteria it drafted keep their own sample line
    const searchCard = page.locator("[data-s-scard]");
    for (const k of KEYWORDS) await expect(searchCard, msg).toContainText(k);
    await expect(searchCard.getByText(/Sample answer/), msg).toHaveCount(0);
    await standInOf().stop();
  });
});
