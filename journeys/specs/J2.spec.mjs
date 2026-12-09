/* J2 · Run it on my agency's CRM. Rows: docs/test-plan/tests-builders.md (J2#1 to J2#10).
   Invented data only: the agency Talmerei Systems, three invented people, the key invented-key-J2-7f3a.
   Runner parts this journey waits for (docs/TEST-PLAN.md, "What the runner lacks"):
     L2 start an app from a copy, L3 a signed-in person by cast account, L5 a stand-in of the agency's CRM on 127.0.0.1.
   Written before the parts exist: a missing part shows as its own message, never as an exception. */

import { test, expect, step } from "../lib/journey.mjs";
import { plantFor } from "../lib/plant.mjs";
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

const L2 = "start an app from a repoCopy() with that copy's settings file and its own empty scratch database, give its address to the step and stop it at the end (app.startCopy)";
const L3 = "a signed-in person by cast account, through the app's own sign-in (app.signIn)";
const L5 = "a stand-in of the agency's CRM on 127.0.0.1 that answers only with its key (app.standIn.service)";
const KEY = "invented-key-J2-7f3a";
const PEOPLE = [
  { id: "p21", name: "Ines Vandaal", headline: "Planner", email: "ines.vandaal@example.com", location: "Ghent", skills: ["planning"], positions: [], history: [] },
  { id: "p22", name: "Quillon Varga", headline: "Site engineer", email: "quillon.varga@example.com", location: "Leuven", skills: ["sites"], positions: [], history: [] },
  { id: "p23", name: "Quillon Feltrane", headline: "Cost engineer", email: "quillon.feltrane@example.com", location: "Brussels", skills: ["costs"], positions: [], history: [] },
];

function section(md, headingRe) {
  const lines = md.split("\n");
  const at = lines.findIndex((l) => /^#{2,3}\s+/.test(l) && headingRe.test(l.replace(/^#+\s+/, "")));
  if (at < 0) return "";
  const level = /^#+/.exec(lines[at])[0].length;
  const out = [];
  for (let i = at + 1; i < lines.length; i += 1) {
    const m = /^(#+)\s+/.exec(lines[i]);
    if (m && m[1].length <= level) break;
    out.push(lines[i]);
  }
  return out.join("\n");
}
const firstCommand = (text) => {
  const fence = /```[a-z]*\n([^`]+?)```/s.exec(text);
  if (fence) return fence[1].split("\n").map((l) => l.replace(/^\$\s*/, "").trim()).find((l) => l && !l.startsWith("#")) ?? "";
  const span = /`([^`\n]+)`/.exec(text);
  return span ? span[1].trim() : "";
};
const run = (cwd, command, extraEnv = {}) => {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/(KEY|TOKEN|SECRET)$/i.test(k)));
  const r = spawnSync("bash", ["-c", command], { cwd, env: { ...env, ...extraEnv }, encoding: "utf8", timeout: 120_000 });
  return { out: `${r.stdout ?? ""}${r.stderr ?? ""}`, code: r.status };
};
const git = (cwd, args) => spawnSync("git", ["-c", "user.name=Invented Builder", "-c", "user.email=builder@example.com", ...args], { cwd, encoding: "utf8" });

/** The source of the agency's connector folder: the five functions read the stand-in. wrongShape: listPeople answers a bare list. */
function connectorSource(url, wrongShape) {
  return [
    `// Invented connector of the agency Talmerei Systems (journey test J2). Reads the stand-in at ${url}.`,
    `const base = ${JSON.stringify(url)};`,
    `const call = async (p) => { const r = await fetch(base + p, { headers: { authorization: process.env.TALMEREI_CRM_KEY ?? "" } }); if (!r.ok) throw Object.assign(new Error("refused"), { code: "refused" }); return r.json(); };`,
    `export default {`,
    `  label: "talmerei",`,
    `  connect: { test: async () => { try { await call("/people"); return { state: "connected" }; } catch (e) { return { state: "failed", reason: String(e.message) }; } } },`,
    `  listNeeds: async () => ({ items: [], next: null }),`,
    `  getNeed: async () => { throw Object.assign(new Error("not-found"), { code: "not-found" }); },`,
    wrongShape ? `  listPeople: async () => (await call("/people")).items,` : `  listPeople: async () => ({ items: (await call("/people")).items, next: null }),`,
    `  getPerson: async ({ id }) => (await call("/people")).items.find((p) => p.id === id),`,
    `  listClients: async () => ({ items: [{ id: "c1", name: "Talmerei Systems", site: null, own: true }], next: null }),`,
    `};`,
    ``,
  ].join("\n");
}

test("J2: run it on my agency's CRM", async ({ page, app, ids, repoCopy }) => {
  const copy = repoCopy();
  const readme = () => readFileSync(path.join(copy, "README.md"), "utf8");
  const folder = path.join(copy, "connectors", "crm", "talmerei");
  // the CRM product's word is found at run time: the connector folders under connectors/crm other than the sample
  const productWords = readdirSync(path.join(copy, "connectors", "crm")).filter((n) => n !== "sample").map((n) => n.toLowerCase());
  const st = { guide: "", standIn: null, keyVar: "", started: null, db: null, cardTime: "", settingsBefore: "", productWords };
  // "her own copy": a clone stand-in, so that git can say what changed (the runner's copy carries no .git)
  git(copy, ["init", "-q"]);
  git(copy, ["add", "-A"]);
  git(copy, ["commit", "-q", "-m", "the copy as cloned"]);

  await step("J2#1", async () => {
    const msg = "J2: expected: README holds 'Where things are' with 'Write a connector' › 'CRM'";
    const where = section(readme(), /^where things are$/i);
    const kinds = readdirSync(path.join(copy, "connectors"), { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith("_")).map((d) => d.name);
    expect(where !== "" && kinds.every((k) => where.includes(`connectors/${k}`)), msg).toBe(true);
    const lines = where.split("\n");
    const from = lines.findIndex((l) => /write a connector/i.test(l));
    expect(from >= 0, msg).toBe(true);
    const link = lines.slice(from).join("\n").match(/\[([^\]]*CRM[^\]]*)\]\(([^)#]+)(#[^)]*)?\)/i);
    expect(link, msg).toBeTruthy();
    const target = path.resolve(copy, link[2]);
    expect(existsSync(target) && path.basename(target) === "crm.md", msg).toBe(true);
    st.guide = readFileSync(target, "utf8");
  });

  await step("J2#2", async () => {
    const msg = "J2: expected: a new folder connectors/crm/talmerei";
    const names = ["listNeeds", "getNeed", "listPeople", "getPerson", "listClients"];
    expect(names.every((n) => st.guide.includes(n)) && /contract test|test:connector/i.test(st.guide), msg).toBe(true);
    expect(existsSync(folder), msg).toBe(false);
    cpSync(path.join(copy, "connectors", "crm", "sample"), folder, { recursive: true });
    expect(existsSync(folder), msg).toBe(true);
    const list = (d) => readdirSync(d, { recursive: true }).map(String).sort();
    expect(list(folder), msg).toEqual(list(path.join(copy, "connectors", "crm", "sample")));
  });

  await step("J2#3", async () => {
    const msg = "J2: expected: the five functions call the agency's CRM; the key file is ignored by git";
    expect(typeof app.standIn?.service, `J2#3: needs the runner part L5: ${L5}`).toBe("function");
    st.standIn = await app.standIn.service("crm", { key: KEY, people: PEOPLE });
    st.keyVar = (/\b[A-Z][A-Z0-9_]*_KEY\b/.exec(st.guide) ?? [""])[0];
    expect(st.keyVar !== "", msg).toBe(true);
    writeFileSync(path.join(folder, "index.mjs"), connectorSource(st.standIn.url, false));
    writeFileSync(path.join(copy, ".env"), `${st.keyVar}=${KEY}\n`);
    const script = "const m=(await import(process.argv[1])).default; const c=typeof m==='function'?m({settings:{},env:process.env,db:null}):m; console.log(JSON.stringify(await c.listPeople({})))";
    const r = spawnSync("node", ["--env-file=.env", "--input-type=module", "-e", script, path.join(folder, "index.mjs")], { cwd: copy, encoding: "utf8", env: { ...process.env, TALMEREI_CRM_KEY: KEY } });
    const names = (() => { try { return JSON.parse(r.stdout).items.map((p) => p.name); } catch { return []; } })();
    expect(names, msg).toEqual(PEOPLE.map((p) => p.name));
    const status = git(copy, ["status", "--short"]).stdout;
    expect(status.split("\n").some((l) => l.includes(".env")), msg).toBe(false);
  });

  await step("J2#4", async () => {
    const msg = "J2: expected: pass or fail per contract test, then \"all pass\" and the settings key to set";
    expect(typeof app.standIn?.service, `J2#4: needs the runner part L5: ${L5}`).toBe("function");
    // The command is read from connectors/crm/talmerei/README.md > "Test it" (the row); that file is made by the builder of the connector folder, not by the sample copy (finding 16 of HANDOFF.md).
    // The real command: package.json scripts["test:connector"] = node scripts/test-connector.mjs; it prints "pass  <test>" or "FAIL  <test>: <detail>" per test, then "all pass" and
    // "set in moonshine.settings.yaml, under connectors:   crm: talmerei", exit 0, or "<n> of <m> fail", exit 1 (scripts/test-connector.mjs:19-24).
    const readmeOfFolder = path.join(folder, "README.md");
    expect(existsSync(readmeOfFolder), msg).toBe(true);
    const command = firstCommand(section(readFileSync(readmeOfFolder, "utf8"), /test it/i));
    expect(command !== "", msg).toBe(true);
    const good = run(copy, command, { [st.keyVar]: KEY });
    expect(good.out, msg).toMatch(/pass/i);
    expect(good.out, msg).toMatch(/all pass/);
    expect(good.out, msg).toMatch(/crm:\s*talmerei/);
    expect(good.code, msg).toBe(0);
    // a second copy of the folder whose list function answers a wrong shape
    const wrong = path.join(copy, "connectors", "crm", "talmerei-wrong");
    cpSync(folder, wrong, { recursive: true });
    writeFileSync(path.join(wrong, "index.mjs"), connectorSource(st.standIn.url, true));
    const bad = run(copy, command.replace(/talmerei/g, "talmerei-wrong"), { [st.keyVar]: KEY });
    expect(bad.out, msg).toMatch(/FAIL[^\n]*listPeople/);
    expect(bad.code, msg).not.toBe(0);
    rmSync(wrong, { recursive: true, force: true });
  });

  await step("J2#5", async () => {
    const msg = "J2: expected: the settings name the new connector";
    const file = path.join(copy, "moonshine.settings.yaml");
    st.settingsBefore = readFileSync(file, "utf8");
    expect(/^\s*crm:\s*sample\b/m.test(st.settingsBefore), msg).toBe(true);
    const after = st.settingsBefore.replace(/^(\s*crm:\s*)sample\b/m, "$1talmerei");
    writeFileSync(file, after);
    const now = readFileSync(file, "utf8");
    expect(/^\s*crm:\s*talmerei\b/m.test(now), msg).toBe(true);
    const a = st.settingsBefore.split("\n");
    const b = now.split("\n");
    expect(b.length === a.length && a.filter((l, i) => l !== b[i]).length === 1, msg).toBe(true);
  });

  await step("J2#6", async () => {
    const msg = "J2: expected: git lists only connectors/crm/talmerei/ and the settings file; the terminal prints the app's address";
    expect(typeof app.startCopy, `J2#6: needs the runner part L2: ${L2}`).toBe("function");
    const status = git(copy, ["status", "--short"]).stdout.split("\n").filter(Boolean).map((l) => l.slice(3)).sort();
    expect(status, msg).toEqual(["connectors/crm/talmerei/", "moonshine.settings.yaml"]);
    // head comment of moonshine.settings.yaml line 3: "Restart to apply: the app reads this file when it starts (npm run up)." (package.json scripts.up)
    const head = /restart to apply[^(\n]*\(([^)]+)\)/i.exec(st.settingsBefore.split("\n").filter((l) => l.startsWith("#")).join("\n"));
    expect(head, msg).toBeTruthy();
    st.started = await app.startCopy(copy, { settings: path.join(copy, "moonshine.settings.yaml") });
    expect(st.started.url ?? "", msg).toMatch(/http:\/\/127\.0\.0\.1:\d+/);
    st.db = plantFor(st.started.databaseUrl);
  });

  await step("J2#7", async () => {
    const msg = "J2: expected: Connections opens";
    expect(typeof app.startCopy, `J2#7: needs the runner part L2: ${L2}`).toBe("function");
    expect(typeof app.signIn, `J2#7: needs the runner part L3: ${L3}`).toBe("function");
    await app.signIn(page, "A0");
    await expect(page.getByText("Noor Example", { exact: true }).first(), msg).toBeVisible();
    // side menu: group "Setup" with the items Connections and Team (public/app/_kit/routes.js:14, a[data-go="o01-connections"]); the Connections screen draws one row [data-cc-row] per provider
    // (public/app/ui/screen-connections.js:394), so no row is on Home and rows are on the screen.
    await expect(page.locator("[data-cc-row]"), msg).toHaveCount(0);
    await page.locator('a[data-go="o01-connections"]').click();
    await expect(page.locator("[data-cc-row]").first(), msg).toBeVisible();
  });

  await step("J2#8", async () => {
    const msg = "J2: expected: the key box shows only the key's last 4 characters; the CRM card says \"connected\"";
    expect(typeof app.standIn?.service, `J2#8: needs the runner part L5: ${L5}`).toBe("function");
    expect(typeof app.startCopy, `J2#8: needs the runner part L2: ${L2}`).toBe("function");
    // CARD = the row [data-cc-row] of the provider (screen-connections.js:394, state word in [data-cc-state]); key box input[data-cc-key] aria-label "API key of <name>" with button [data-cc-save] (:392),
    // test button [data-cc-test] (:388, :421). Today the rows are a fixed list of providers (probe: out/probe-results.json); a row named by the settings ("talmerei") and the words
    // "waits for its key" are a part not built yet (finding 15 of HANDOFF.md): the row's words are kept.
    const card = page.locator("[data-cc-row]").filter({ hasText: "talmerei" });
    await expect(card, msg).toContainText("waits for its key");
    await expect(card, msg).toContainText("CRM");
    const bodies = [];
    page.on("response", (r) => { bodies.push(r.text().catch(() => "")); });
    await card.locator("[data-cc-key]").fill(KEY);
    await card.locator("[data-cc-save]").click();
    await card.locator("[data-cc-test]").click();
    await expect(card, msg).toContainText("connected");
    await expect(card, msg).not.toContainText("waits for its key");
    const shown = await card.locator("[data-cc-key]").inputValue().catch(async () => (await card.textContent()) ?? "");
    expect(shown.includes("7f3a") && !shown.includes("invented"), msg).toBe(true);
    expect((await Promise.all(bodies)).some((b) => b.includes(KEY)), msg).toBe(false);
    for (const word of st.productWords) expect(((await card.textContent()) ?? "").toLowerCase(), msg).not.toContain(word);
    await page.reload();
    await expect(card, msg).toContainText("connected");
    const keys = (await st.db.sql("select value from app_state where key = '@server/connector-keys'"))[0]?.value;
    const text = JSON.stringify(keys ?? {});
    expect(text.includes("talmerei") && !text.includes(KEY), msg).toBe(true);
    expect(/noor/i.test(text) && /20\d\d/.test(text), msg).toBe(true);
    const conns = (await st.db.sql("select value from app_state where key = 'x.connections'"))[0]?.value;
    expect(JSON.stringify(conns ?? {}), msg).toMatch(/talmerei/);
    expect(JSON.stringify(conns ?? {}), msg).toMatch(/connected/);
  });

  await step("J2#9", async () => {
    const msg = "J2: expected: the CRM card shows the counts of the last copy";
    expect(typeof app.standIn?.service, `J2#9: needs the runner part L5: ${L5}`).toBe("function");
    expect(typeof app.startCopy, `J2#9: needs the runner part L2: ${L2}`).toBe("function");
    const before = (await st.db.sql("select count(*)::int as n from crm_sync_run"))[0].n;
    expect(before, msg).toBe(0);
    // "Copy now" is not drawn by today's Connections screen (probe: 0 found): a part not built yet, finding 15 of HANDOFF.md
    const card = page.locator("[data-cc-row]").filter({ hasText: "talmerei" });
    await card.getByRole("button", { name: /copy now/i }).click();
    await expect(card, msg).toContainText(/read[^0-9]*3/i);
    await expect(card, msg).toContainText(/written[^0-9]*3/i);
    await expect(card, msg).toContainText(/failed[^0-9]*0/i);
    st.cardTime = ((await card.textContent()) ?? "").match(/\d{1,2}[:h.]\d{2}/)?.[0] ?? "";
    expect(st.cardTime !== "", msg).toBe(true);
    const runs = await st.db.sql("select * from crm_sync_run");
    expect(runs.length, msg).toBe(1);
    const pick = (o, re) => Object.entries(o).find(([k]) => re.test(k))?.[1];
    const num = (v) => (v && typeof v === "object" ? Number(v.people ?? 0) : Number(v));
    expect([num(pick(runs[0], /read/i)), num(pick(runs[0], /written/i)), num(pick(runs[0], /failed/i))], msg).toEqual([3, 3, 0]);
    expect(JSON.stringify(runs[0]), msg).toMatch(/noor/i);
    const persons = await st.db.sql("select * from crm_person");
    expect(persons.length, msg).toBe(3);
    for (const p of PEOPLE) expect(JSON.stringify(persons), msg).toContain(p.name);
  });

  await step("J2#10", async () => {
    const msg = "J2: expected: the person opens beside the list";
    expect(typeof app.startCopy, `J2#10: needs the runner part L2: ${L2}`).toBe("function");
    // side menu group "Sourcing" > "People": a[data-go="o01-people"] (public/app/_kit/routes.js:11). The people table is drawn with div rows [data-t-row] inside #view
    // (public/app/ui/screen-table.js:246); the person panel is aside.o01pp-pn (public/app/ui/screen-people.js:533).
    await page.locator('a[data-go="o01-people"]').click();
    const table = page.locator("#view");
    for (const p of PEOPLE) await expect(table, msg).toContainText(p.name);
    const roster = JSON.parse(readFileSync(path.join(copy, "sample", "roster.json"), "utf8")).people;
    for (const p of roster) await expect(table, msg).not.toContainText(p.name);
    await expect(page.getByText(st.cardTime).first(), msg).toBeVisible();
    await expect(page.locator("aside.o01pp-pn"), msg).toHaveCount(0);
    await page.locator("[data-t-row]").first().click();
    await expect(page.locator("aside.o01pp-pn").first(), msg).toContainText(PEOPLE[0].name);
    await st.db.close();
    await st.standIn.stop();
  });
});
