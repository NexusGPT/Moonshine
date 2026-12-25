/* J2 · Run it on my agency's CRM.
   Invented data only: the agency Talmerei Systems, three invented people, the key invented-key-J2-7f3a.
   Runner parts this journey waits for:
     L2 start an app from a copy, L3 a signed-in person by cast account, L5 a stand-in of the agency's CRM on 127.0.0.1.
   Written before the parts exist: a missing part shows as its own message, never as an exception. */

import { test, expect, step } from "../lib/journey.ts";
import { plantFor } from "../lib/plant.ts";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import path from "node:path";

const L2 =
  "start an app from a repoCopy() with that copy's settings file and its own empty scratch database, give its address to the step and stop it at the end (app.startCopy)";
const L3 = "a signed-in person by cast account, through the app's own sign-in (app.signIn)";
const L5 = "a stand-in of the agency's CRM on 127.0.0.1 that answers only with its key (app.standIn.service)";
const KEY = "invented-key-J2-7f3a";
const NOTE = "Invented call: free from January.";
const PEOPLE = [
  {
    id: "p21",
    name: "Ines Vandaal",
    headline: "Planner",
    email: "ines.vandaal@example.com",
    location: "Ghent",
    skills: ["planning"],
    positions: [],
    history: []
  },
  {
    id: "p22",
    name: "Quillon Varga",
    headline: "Site engineer",
    email: "quillon.varga@example.com",
    location: "Leuven",
    skills: ["sites"],
    positions: [],
    history: []
  },
  {
    id: "p23",
    name: "Quillon Feltrane",
    headline: "Cost engineer",
    email: "quillon.feltrane@example.com",
    location: "Brussels",
    skills: ["costs"],
    positions: [],
    history: []
  }
];

const NEEDS = [
  {
    id: "n21",
    title: "Site engineer",
    client: { id: "c1", name: "Talmerei Systems" },
    state: "open",
    openedOn: null,
    owner: null,
    description: null
  }
];

function section(md, headingRe) {
  const lines = md.split("\n");
  const at = lines.findIndex(l => /^#{2,3}\s+/.test(l) && headingRe.test(l.replace(/^#+\s+/, "")));
  if (at < 0) return "";
  const heading = /^#+/.exec(lines[at]);
  if (!heading) throw new Error("section: the heading found has no # marks");
  const level = heading[0].length;
  const out: string[] = [];
  for (let i = at + 1; i < lines.length; i += 1) {
    const m = /^(#+)\s+/.exec(lines[i]);
    if (m && m[1].length <= level) break;
    out.push(lines[i]);
  }
  return out.join("\n");
}
const firstCommand = text => {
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
};
/* A command in its own process, awaited without blocking this one: the CRM stand-in answers from this process. */
const runAsync = (cmd, args, { cwd, env, timeout = 120_000 }) =>
  new Promise<{ out: string; stdout: string; code: number | null }>(resolve => {
    const child = spawn(cmd, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
    let out = "",
      stdout = "";
    child.stdout.on("data", c => {
      out += c;
      stdout += c;
    });
    child.stderr.on("data", c => {
      out += c;
    });
    const timer = setTimeout(() => child.kill("SIGTERM"), timeout);
    child.once("close", code => {
      clearTimeout(timer);
      resolve({ out, stdout, code });
    });
  });
const run = (cwd, command, extraEnv = {}) => {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/(KEY|TOKEN|SECRET)$/i.test(k)));
  return runAsync("bash", ["-c", command], { cwd, env: { ...env, ...extraEnv } });
};
const git = (cwd, args) =>
  spawnSync("git", ["-c", "user.name=Invented Builder", "-c", "user.email=builder@example.com", ...args], {
    cwd,
    encoding: "utf8"
  });

/** The source of the agency's connector folder, as the CRM guide says: create({ env, key }) answers the connector, the key comes
    from create's key, the environment variable keyVar or connect.test({ key }); with a key the five functions read the stand-in,
    with none they answer from the recorded replies of the folder (recorded/replies.json) and call nothing, as the contract tests
    load it (docs/guides/write-a-connector.md, "With no key, no outside call"). wrongShape: listPeople answers a bare list. */
function connectorSource(url, wrongShape, keyVar) {
  return [
    `// Invented connector of the agency Talmerei Systems (journey test J2). Reads the stand-in at ${url}.`,
    `import { readFileSync } from "node:fs";`,
    `import { ConnectorError } from "../../../server/connectors/errors.ts";`,
    `const base = ${JSON.stringify(url)};`,
    `const recorded = JSON.parse(readFileSync(new URL("./recorded/replies.json", import.meta.url), "utf8"));`,
    `export default function create({ env = process.env, key: given = null } = {}) {`,
    `let key = given ?? env.${keyVar} ?? "";`,
    `const call = async (p, k = key) => { if (!k) return recorded[p]; const r = await fetch(base + p, { headers: { authorization: k } }); if (r.status === 404) throw new ConnectorError("not-found"); if (!r.ok) throw new ConnectorError("refused"); return r.json(); };`,
    `return {`,
    `  label: "talmerei",`,
    `  connect: { needsKey: true, test: async ({ key: typed } = {}) => { if (!(typed ?? key)) return { state: "failed", reason: "no key" }; try { await call("/people", typed ?? key); if (typed) key = typed; return { state: "connected" }; } catch (e) { return { state: "failed", reason: String(e.message) }; } } },`,
    `  listNeeds: async () => ({ items: (await call("/needs")).items, next: null }),`,
    `  getNeed: async ({ id }) => { const n = (await call("/needs")).items.find((x) => x.id === id); if (!n) throw new ConnectorError("not-found"); return n; },`,
    wrongShape
      ? `  listPeople: async () => (await call("/people")).items,`
      : `  listPeople: async () => ({ items: (await call("/people")).items, next: null }), // as every CRM: no history in a list`,
    `  getPerson: async ({ id }) => { const p = (await call("/people")).items.find((x) => x.id === id); if (!p) throw new ConnectorError("not-found"); return { ...p, history: [{ at: "2026-11-12T09:30:00Z", kind: "note", text: ${JSON.stringify(NOTE)} }] }; },`,
    `  listClients: async () => ({ items: [{ id: "c1", name: "Talmerei Systems", site: null, own: true }], next: null }),`,
    `};`,
    `}`,
    ``
  ].join("\n");
}

test("J2: run it on my agency's CRM", async ({ page, app, ids, repoCopy }) => {
  const copy = repoCopy();
  const readme = () => readFileSync(path.join(copy, "README.md"), "utf8");
  const folder = path.join(copy, "connectors", "crm", "talmerei");
  // the CRM product's word is found at run time: the connector folders under connectors/crm other than the sample
  const productWords = readdirSync(path.join(copy, "connectors", "crm"))
    .filter(n => n !== "sample")
    .map(n => n.toLowerCase());
  const st: {
    guide: string;
    standIn: Awaited<ReturnType<typeof app.standIn.service>> | null;
    keyVar: string;
    started: Awaited<ReturnType<typeof app.startCopy>> | null;
    db: ReturnType<typeof plantFor> | null;
    cardTime: string;
    settingsBefore: string;
    productWords: string[];
  } = {
    guide: "",
    standIn: null,
    keyVar: "",
    started: null,
    db: null,
    cardTime: "",
    settingsBefore: "",
    productWords
  };
  const dbOf = () => {
    if (!st.db) throw new Error("J2: the copy's database is read before the step that started the copy");
    return st.db;
  };
  const standInOf = () => {
    if (!st.standIn) throw new Error("J2: the CRM stand-in is used before the step that started it");
    return st.standIn;
  };
  // "her own copy": a clone stand-in, so that git can say what changed (the runner's copy carries no .git)
  git(copy, ["init", "-q"]);
  git(copy, ["add", "-A"]);
  git(copy, ["commit", "-q", "-m", "the copy as cloned"]);

  await step("J2#1", async () => {
    const msg = "J2: expected: README holds 'Where things are' with 'Write a connector' › 'CRM'";
    const where = section(readme(), /^where things are$/i);
    const kinds = readdirSync(path.join(copy, "connectors"), { withFileTypes: true })
      .filter(d => d.isDirectory() && !d.name.startsWith("_"))
      .map(d => d.name);
    expect(where !== "" && kinds.every(k => where.includes(`connectors/${k}`)), msg).toBe(true);
    const lines = where.split("\n");
    const from = lines.findIndex(l => /write a connector/i.test(l));
    expect(from >= 0, msg).toBe(true);
    const link = lines
      .slice(from)
      .join("\n")
      .match(/\[([^\]]*CRM[^\]]*)\]\(([^)#]+)(#[^)]*)?\)/i);
    expect(link, msg).toBeTruthy();
    if (!link) throw new Error(msg);
    const target = path.resolve(copy, link[2]);
    expect(existsSync(target) && path.basename(target) === "crm.md", msg).toBe(true);
    st.guide = readFileSync(target, "utf8");
  });

  await step("J2#2", async () => {
    const msg = "J2: expected: a new folder connectors/crm/talmerei";
    const names = ["listNeeds", "getNeed", "listPeople", "getPerson", "listClients"];
    expect(names.every(n => st.guide.includes(n)) && /contract test|test:connector/i.test(st.guide), msg).toBe(true);
    expect(existsSync(folder), msg).toBe(false);
    cpSync(path.join(copy, "connectors", "crm", "sample"), folder, { recursive: true });
    expect(existsSync(folder), msg).toBe(true);
    const list = d => readdirSync(d, { recursive: true }).map(String).sort();
    expect(list(folder), msg).toEqual(list(path.join(copy, "connectors", "crm", "sample")));
  });

  await step("J2#3", async () => {
    const msg = "J2: expected: the five functions call the agency's CRM; the key file is ignored by git";
    expect(typeof app.standIn?.service, `J2#3: needs the runner part L5: ${L5}`).toBe("function");
    st.standIn = await app.standIn.service("crm", { key: KEY, people: PEOPLE, needs: NEEDS });
    // the guide names the key's variable as a form, for example `MOONSHINE_KEY_CRM_<NAME>`: <NAME> is the folder's name in upper case
    const form = /`([A-Z][A-Z0-9_]*)<NAME>`/.exec(st.guide);
    st.keyVar = form ? `${form[1]}TALMEREI` : "";
    expect(st.keyVar !== "", msg).toBe(true);
    writeFileSync(path.join(folder, "index.ts"), connectorSource(standInOf().url, false, st.keyVar));
    // the recorded replies, in the CRM's own shape and keyed by request, that the connector answers from when it has no key
    mkdirSync(path.join(folder, "recorded"), { recursive: true });
    writeFileSync(
      path.join(folder, "recorded", "replies.json"),
      `${JSON.stringify({ "/needs": { items: NEEDS }, "/people": { items: PEOPLE } }, null, 2)}\n`
    );
    // the row reads the key from an environment variable; it writes no key: the key arrives at J2#8 through the key box of Connections
    const script =
      "const m=(await import(process.argv[1])).default; const c=typeof m==='function'?m({settings:{},env:process.env,db:null}):m; console.log(JSON.stringify(await c.listPeople({})))";
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== st.keyVar));
    const callsBefore = standInOf().calls().length;
    const r = await runAsync("node", ["--input-type=module", "-e", script, path.join(folder, "index.ts")], {
      cwd: copy,
      env: { ...env, [st.keyVar]: KEY }
    });
    const names = (() => {
      try {
        return JSON.parse(r.stdout).items.map(p => p.name);
      } catch {
        return [];
      }
    })();
    expect(names, msg).toEqual(PEOPLE.map(p => p.name));
    expect(
      st.standIn
        .calls()
        .slice(callsBefore)
        .some(c => c.path === "/people" && c.status === 200),
      msg
    ).toBe(true);
    expect(existsSync(path.join(copy, ".env")), msg).toBe(false);
    const files = readdirSync(folder, { recursive: true, withFileTypes: true })
      .filter(d => d.isFile())
      .map(d => path.join(d.parentPath ?? d.path, d.name));
    expect(
      files.some(f => readFileSync(f, "utf8").includes(KEY)),
      msg
    ).toBe(false);
  });

  await step("J2#4", async () => {
    const msg = 'J2: expected: pass or fail per contract test, then "all pass" and the settings key to set';
    expect(typeof app.standIn?.service, `J2#4: needs the runner part L5: ${L5}`).toBe("function");
    // The command is read from connectors/crm/talmerei/README.md > "Test it" (the row); that file is made by the builder of the connector folder, not by the sample copy.
    // The real command: package.json scripts["test:connector"] = node scripts/test-connector.ts; it prints "pass  <test>" or "FAIL  <test>: <detail>" per test, then "all pass" and
    // "set in moonshine.settings.yaml, under connectors:   crm: talmerei", exit 0, or "<n> of <m> fail", exit 1 (scripts/test-connector.ts:19-24).
    const readmeOfFolder = path.join(folder, "README.md");
    expect(existsSync(readmeOfFolder), msg).toBe(true);
    // the README was copied from the sample's folder: its command names the sample; the builder types the agency's folder
    const command = firstCommand(section(readFileSync(readmeOfFolder, "utf8"), /test it/i)).replace(
      /\bcrm sample\b/,
      "crm talmerei"
    );
    expect(command, msg).toMatch(/crm talmerei/);
    const good = await run(copy, command, { [st.keyVar]: KEY });
    expect(good.out, msg).toMatch(/pass/i);
    expect(good.out, msg).toMatch(/all pass/);
    expect(good.out, msg).toMatch(/crm:\s*talmerei/);
    expect(good.code, msg).toBe(0);
    // a second copy of the folder whose list function answers a wrong shape
    const wrong = path.join(copy, "connectors", "crm", "talmerei-wrong");
    cpSync(folder, wrong, { recursive: true });
    writeFileSync(path.join(wrong, "index.ts"), connectorSource(standInOf().url, true, st.keyVar));
    const bad = await run(copy, command.replace(/talmerei/g, "talmerei-wrong"), { [st.keyVar]: KEY });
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
    const msg =
      "J2: expected: git lists only connectors/crm/talmerei/ and the settings file; the terminal prints the app's address";
    expect(typeof app.startCopy, `J2#6: needs the runner part L2: ${L2}`).toBe("function");
    const status = git(copy, ["status", "--short"])
      .stdout.split("\n")
      .filter(Boolean)
      .map(l => l.slice(3))
      .sort();
    expect(status, msg).toEqual(["connectors/crm/talmerei/", "moonshine.settings.yaml"]);
    // head comment of moonshine.settings.yaml line 3: "Restart to apply: the app reads this file when it starts (pnpm run up)." (package.json scripts.up)
    const head = /restart to apply[^(\n]*\(([^)]+)\)/i.exec(
      st.settingsBefore
        .split("\n")
        .filter(l => l.startsWith("#"))
        .join("\n")
    );
    expect(head, msg).toBeTruthy();
    st.started = await app.startCopy(copy, { settings: path.join(copy, "moonshine.settings.yaml") });
    expect(st.started.url ?? "", msg).toMatch(/http:\/\/127\.0\.0\.1:\d+/);
    st.db = plantFor(st.started.databaseUrl);
  });

  await step("J2#7", async () => {
    const msg = "J2: expected: Connections opens";
    expect(typeof app.startCopy, `J2#7: needs the runner part L2: ${L2}`).toBe("function");
    expect(typeof app.signIn, `J2#7: needs the runner part L3: ${L3}`).toBe("function");
    // the app of the copy, started at J2#6 (not the runner's own app); the person chip [data-me-menu] shows a signed-in Home
    await app.signIn(page, "A0", { url: st.started?.url });
    await expect(page.locator("[data-me-menu]"), msg).toBeVisible();
    // side menu: group "Setup" with the items Connections and Team (public/app/_kit/routes.ts:14, a[data-go="o01-connections"]); the Connections screen draws one row [data-cc-row] per provider
    // (public/app/ui/screen-connections.ts:394), so no row is on Home and rows are on the screen.
    // the Connections screen draws one tile [data-cx-tile] per connector of the settings (public/app/ui/screen-connections.ts, strip())
    await expect(page.locator("[data-cx-tile]"), msg).toHaveCount(0);
    await page.locator('.side a[data-go="o01-connections"]').click();
    await expect(page.locator("[data-cx-tile]").first(), msg).toBeVisible();
  });

  await step("J2#8", async () => {
    const msg = 'J2: expected: the key box shows only the key\'s last 4 characters; the CRM card says "connected"';
    expect(typeof app.standIn?.service, `J2#8: needs the runner part L5: ${L5}`).toBe("function");
    expect(typeof app.startCopy, `J2#8: needs the runner part L2: ${L2}`).toBe("function");
    // the connector is one row [data-cx-tile="crm/talmerei"]: its name, its state in words, and one button [data-cx-open] that opens the
    // connector's own window [data-ck-veil] (public/app/ui/connector-row.ts, connector-window.ts), where the key is typed and tested
    const row = page.locator('[data-cx-tile="crm/talmerei"]'),
      open = page.locator('[data-cx-open="crm/talmerei"]'),
      win = page.locator("[data-ck-veil]");
    await expect(row, msg).toHaveAttribute("aria-label", "Your CRM: Waiting for its key");
    // a connector that waits for its key was never connected: it is under "Not connected"
    await expect(
      page.locator("section", { has: page.getByRole("heading", { name: "Not connected" }) }).locator(row),
      msg
    ).toBeVisible();
    // a key the CRM refuses: the window says the connector's own reason and stays open, and nothing is connected
    await open.click();
    await win.locator(".ck-key").fill("wrong-key-of-J2");
    await win.locator(".ck-test").click();
    await expect(win, `${msg} (a refused key says why)`).toContainText(
      "Not connected: the outside service refused the key or the request. Nothing has changed."
    );
    await expect(row, `${msg} (a refused key connects nothing)`).toHaveAttribute(
      "aria-label",
      /: Waiting for its key$/
    );
    const bodies: Promise<string>[] = [];
    page.on("response", r => {
      bodies.push(r.text().catch(() => ""));
    });
    await win.locator(".ck-key").fill(KEY);
    await win.locator(".ck-test").click();
    await expect(win, `${msg} (the window closes by itself)`).toHaveCount(0);
    await expect(row, msg).toHaveAttribute("aria-label", /: Connected$/);
    // opened again, the window shows the last 4 characters of the kept key only
    await open.click();
    const shown = `${await win.textContent()} ${await win.locator(".ck-key").getAttribute("placeholder")}`;
    expect(shown.includes("7f3a") && !shown.includes("invented"), msg).toBe(true);
    expect(
      (await Promise.all(bodies)).some(b => b.includes(KEY)),
      msg
    ).toBe(false);
    // the row's and the window's own words; the window's list of services names every connector of the installation, the example one too
    const list = (await win.locator(".ck-services").textContent()) ?? "",
      own = `${await row.textContent()} ${((await win.textContent()) ?? "").replace(list, "")}`.toLowerCase();
    for (const word of st.productWords) expect(own, msg).not.toContain(word);
    await page.keyboard.press("Escape");
    await expect(win, msg).toHaveCount(0);
    await page.reload();
    await expect(row, msg).toHaveAttribute("aria-label", /: Connected$/);
    // each read of what the clicks saved is repeated until it holds (expect.poll): the write may land a moment after the page moves on
    const keysText = async () =>
      JSON.stringify(
        (await dbOf().sql("select value from app_state where key = '@server/connector-keys'"))[0]?.value ?? {}
      );
    await expect
      .poll(
        async () => {
          const text = await keysText();
          return text.includes("talmerei") && !text.includes(KEY);
        },
        { message: msg }
      )
      .toBe(true);
    await expect
      .poll(
        async () => {
          const text = await keysText();
          return /noor/i.test(text) && /20\d\d/.test(text);
        },
        { message: msg }
      )
      .toBe(true);
    // x.connections is the person's own document, one row per person: "own/<user id>/x.connections" (server/app/routes/v3/state.ts PERSONAL)
    const connsText = async () =>
      JSON.stringify(
        (
          await dbOf().sql(
            "select value from app_state where key = 'own/' || (select id from \"user\" where lower(email) = 'noor@example.com') || '/x.connections'"
          )
        )[0]?.value ?? {}
      );
    await expect.poll(connsText, { message: msg }).toMatch(/talmerei/);
    await expect.poll(connsText, { message: msg }).toMatch(/connected/);
  });

  await step("J2#9", async () => {
    const msg = "J2: expected: the CRM card says the copy is whole, and the History holds its counts";
    expect(typeof app.standIn?.service, `J2#9: needs the runner part L5: ${L5}`).toBe("function");
    expect(typeof app.startCopy, `J2#9: needs the runner part L2: ${L2}`).toBe("function");
    const before = (await dbOf().sql("select count(*)::int as n from crm_sync_run"))[0].n;
    expect(before, msg).toBe(0);
    // "Copy now" [data-cx-copy] is under the row of the connected CRM (public/app/ui/connections/card.tsx)
    const card = page.locator('[data-cx-tile="crm/talmerei"]');
    await card.locator("[data-cx-copy] button").click();
    // waits for the end: "Copied" stands only over a whole copy; how many lines it read, and when, is one line of the History
    await expect(card.locator("[data-cx-copy]"), msg).toContainText("Copied", { timeout: 30_000 });
    const line = page.locator("[data-cx-ev]", { hasText: "Your CRM: copied" });
    await line.click();
    await expect(page.locator("[data-cx-ev-open]"), msg).toContainText("People: 3 read, 3 written, 0 failed.");
    st.cardTime = ((await line.textContent()) ?? "").match(/\d{1,2}[:h.]\d{2}/)?.[0] ?? "";
    expect(st.cardTime !== "", msg).toBe(true);
    // the run's record may land a moment after the card says so: read until it holds (expect.poll), then read it once more
    await expect.poll(async () => (await dbOf().sql("select * from crm_sync_run")).length, { message: msg }).toBe(1);
    await expect
      .poll(async () => (await dbOf().sql("select * from crm_sync_run"))[0]?.state, { message: msg })
      .toBe("done");
    const runs = await dbOf().sql("select * from crm_sync_run");
    // the run's record holds, per object, read, written and failed in its progress (server/app/crm-copy/contract-copy.ts)
    const people = runs[0].progress?.objects?.people ?? {};
    expect([people.read, people.written, people.failed].map(Number), msg).toEqual([3, 3, 0]);
    expect(JSON.stringify(runs[0]), msg).toMatch(/noor/i);
    const persons = () => dbOf().sql("select * from crm_person where removed_at is null"); // the lines the lists show
    await expect.poll(async () => (await persons()).length, { message: msg }).toBe(3);
    for (const p of PEOPLE)
      await expect.poll(async () => JSON.stringify(await persons()), { message: msg }).toContain(p.name);
  });

  await step("J2#10", async () => {
    const msg = "J2: expected: the person opens beside the list";
    expect(typeof app.startCopy, `J2#10: needs the runner part L2: ${L2}`).toBe("function");
    // side menu group "Sourcing" > "People": a[data-go="o01-people"] (public/app/_kit/app.ts, PAGES). The people table is drawn with div rows [data-t-row] inside #view
    // (public/app/ui/screen-table.ts:246); the person panel is aside.pp-side (public/app/ui/people/panel.tsx).
    await page.locator('a[data-go="o01-people"]').click();
    const table = page.locator("#view");
    for (const p of PEOPLE) await expect(table, msg).toContainText(p.name);
    const roster = JSON.parse(readFileSync(path.join(copy, "sample", "roster.json"), "utf8")).people;
    for (const p of roster) await expect(table, msg).not.toContainText(p.name);
    await expect(page.getByText(st.cardTime).first(), msg).toBeVisible();
    await expect(page.locator("aside.pp-side"), msg).toHaveCount(0);
    await page.locator("[data-t-row]").first().click();
    await expect(page.locator("aside.pp-side").first(), msg).toContainText(PEOPLE[0].name);
    await expect(page.locator("aside.pp-side").first(), "J2: expected: the note the CRM holds").toContainText(NOTE);
    await dbOf().close();
    await standInOf().stop();
  });
});
