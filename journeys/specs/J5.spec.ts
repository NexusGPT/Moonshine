/* J5 · Make my agency's own copy by settings. Rows: docs/test-plan/tests-builders.md (J5#1 to J5#8).
   Invented data only: the agency Lumenhal Talent, account Rhea Example at example.com, an invented plain logo,
   invented keys "invented-key-J5-" plus 4 digits.
   Runner parts this journey waits for (docs/TEST-PLAN.md, "What the runner lacks"):
     L2 start an app from a copy (its own empty database), L5 stand-in services for the connectors the settings name.
   Written before the parts exist: a missing part shows as its own message, never as an exception. */

import { test, expect, step } from "../lib/journey.ts";
import { plantFor } from "../lib/plant.ts";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { parseDocument } from "yaml";

const L2 =
  "start an app from a repoCopy() with that copy's settings file and its own empty scratch database, give its address to the step and stop it at the end (app.startCopy)";
const L5 = "stand-in outside services on 127.0.0.1 for the connectors the settings name (app.standIn.service)";
const WANT = {
  name: "Lumenhal Talent",
  colour: "#2f6f4e",
  logo: "brand/lumenhal-logo.svg",
  recruiter: "Sourcer",
  lead: "Desk lead",
  days: 9
};
const LOGO_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" rx="12" fill="#2f6f4e"/></svg>\n';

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

test("J5: make my agency's own copy by settings", async ({ page, app, ids, repoCopy }) => {
  const copy = repoCopy();
  const settingsFile = path.join(copy, "moonshine.settings.yaml");
  const password = `invented-pass-${ids.next()}`;
  const account = { name: "Rhea Example", email: "rhea@example.com" };
  const st: {
    started: Awaited<ReturnType<typeof app.startCopy>> | null;
    db: ReturnType<typeof plantFor> | null;
    typedKeys: { kind: string; key: string }[];
  } = { started: null, db: null, typedKeys: [] };
  const dbOf = () => {
    if (!st.db) throw new Error("J5: the copy's database is read before the step that started the copy");
    return st.db;
  };
  git(copy, ["init", "-q"]);
  git(copy, ["add", "-A"]);
  git(copy, ["commit", "-q", "-m", "the copy as cloned"]);

  await step("J5#1", async () => {
    const msg = "J5: expected: README holds 'Make it yours'";
    const md = readFileSync(path.join(copy, "README.md"), "utf8");
    const body = section(md, /make it yours/i);
    expect(body !== "", msg).toBe(true);
    const link = /\[[^\]]*settings file[^\]]*\]\(([^)#]+)(#[^)]*)?\)/i.exec(body);
    expect(link, msg).toBeTruthy();
    if (!link) throw new Error(msg);
    expect(existsSync(path.resolve(copy, link[1])), msg).toBe(true);
    expect(/brand/i.test(body), msg).toBe(true);
  });

  await step("J5#2", async () => {
    const msg = "J5: expected: the settings are saved";
    const doc = parseDocument(readFileSync(settingsFile, "utf8"));
    doc.setIn(["product", "name"], WANT.name);
    doc.setIn(["product", "colour"], WANT.colour);
    doc.setIn(["product", "logo"], WANT.logo);
    doc.setIn(["roles", "recruiter"], WANT.recruiter);
    doc.setIn(["roles", "lead"], WANT.lead);
    doc.setIn(["contact_rules", "days_between_contacts"], WANT.days);
    writeFileSync(settingsFile, String(doc));
    const now = parseDocument(readFileSync(settingsFile, "utf8")).toJS();
    expect(
      [
        now.product?.name,
        now.product?.colour,
        now.product?.logo,
        now.roles?.recruiter,
        now.roles?.lead,
        now.contact_rules?.days_between_contacts
      ],
      msg
    ).toEqual([WANT.name, WANT.colour, WANT.logo, WANT.recruiter, WANT.lead, WANT.days]);
    for (const part of ["stages", "contact_rules", "connectors", "ai_steps", "timer"])
      expect(now[part] !== undefined, msg).toBe(true);
    expect(Object.keys(now.connectors ?? {}).includes("sign-in"), msg).toBe(true);
    expect(readFileSync(settingsFile, "utf8"), msg).not.toMatch(/invented-key|sk-[A-Za-z0-9]{10,}|[A-Za-z0-9+/]{40,}/);
    // a second copy where one setting holds a key-shaped value: the settings check names that setting
    const second = repoCopy();
    const bad = parseDocument(readFileSync(path.join(second, "moonshine.settings.yaml"), "utf8"));
    bad.setIn(["product", "colour"], "invented-key-J5-0000-aaaaaaaaaaaaaaaaaaaa");
    writeFileSync(path.join(second, "moonshine.settings.yaml"), String(bad));
    // moonshine.settings.yaml line 4: "Check it: node server/settings/check.ts". Real output (server/settings/check.ts:11-14; run on a key-shaped colour: out/logs/cmd-settings-check-bad.log):
    // "product.colour: a secret does not go in the settings file: use the environment or Connections", exit 1; a good file prints "settings: ok", exit 0.
    const head =
      readFileSync(settingsFile, "utf8")
        .split("\n")
        .find(l => /check it:/i.test(l)) ?? "";
    const check = /check it:\s*(node [^\s]+)/i.exec(head);
    expect(check, msg).toBeTruthy();
    if (!check) throw new Error(msg);
    const r = spawnSync("bash", ["-c", check[1]], { cwd: second, encoding: "utf8" });
    expect(r.status, msg).not.toBe(0);
    expect(`${r.stdout}${r.stderr}`, msg).toMatch(/colour/);
  });

  await step("J5#3", async () => {
    const msg = "J5: expected: the agency's logo sits in the brand folder";
    expect(existsSync(path.join(copy, WANT.logo)), msg).toBe(false);
    mkdirSync(path.join(copy, "brand"), { recursive: true });
    writeFileSync(path.join(copy, WANT.logo), LOGO_SVG);
    expect(existsSync(path.join(copy, WANT.logo)), msg).toBe(true);
    const text = readFileSync(settingsFile, "utf8");
    expect(/^\s*logo:\s*["']?brand\/lumenhal-logo\.svg["']?\s*(#.*)?$/m.test(text), msg).toBe(true);
  });

  await step("J5#4", async () => {
    const msg =
      "J5: expected: git lists only the settings file and the brand files, 0 code files; the terminal prints the app's address";
    expect(typeof app.startCopy, `J5#4: needs the runner part L2: ${L2}`).toBe("function");
    // the secrets of the connectors go in the .env file, which git ignores
    writeFileSync(
      path.join(copy, ".env"),
      `# invented keys of the journey test J5\nINVENTED_J5_KEY=invented-key-J5-${String(ids.next()).slice(-4)}\n`
    );
    git(copy, ["add", "-N", "."]);
    const files = git(copy, ["diff", "--stat", "--name-only"]).stdout.split("\n").filter(Boolean);
    expect(files.length > 0 && files.every(f => f === "moonshine.settings.yaml" || f.startsWith("brand/")), msg).toBe(
      true
    );
    expect(
      files.some(f => /\.(mjs|js|ts|json)$/.test(f)),
      msg
    ).toBe(false);
    // brand/README.md "restart to apply" does not exist today (finding 17 of HANDOFF.md); the start command is package.json scripts.up (pnpm run up).
    const brandReadme = path.join(copy, "brand", "README.md");
    expect(existsSync(brandReadme), msg).toBe(true);
    const start = /restart to apply[^(\n]*\(([^)]+)\)/i.exec(readFileSync(brandReadme, "utf8"));
    expect(start, msg).toBeTruthy();
    // a copy with a wrong setting stops at the start and names the setting
    const second = repoCopy();
    const bad = parseDocument(readFileSync(path.join(second, "moonshine.settings.yaml"), "utf8"));
    bad.setIn(["product", "colour"], "invented-key-J5-0000-aaaaaaaaaaaaaaaaaaaa");
    writeFileSync(path.join(second, "moonshine.settings.yaml"), String(bad));
    const refused = await app.startCopy(second, { settings: path.join(second, "moonshine.settings.yaml") }).then(
      () => ({ output: "" }),
      e => ({ output: String(e?.message ?? e) })
    );
    expect(`${refused.output ?? ""}`, msg).toMatch(/colour/);
    st.started = await app.startCopy(copy, { settings: path.join(copy, "moonshine.settings.yaml") });
    expect(st.started.url ?? "", msg).toMatch(/http:\/\/127\.0\.0\.1:\d+/);
    st.db = plantFor(st.started.databaseUrl);
    // the server's start still writes the sample agency: taken out again, so the installation is empty and the sample comes from the choice
    await dbOf().sql("delete from app_state where updated_by = 'seed-sample'");
    await dbOf().sql("truncate crm_person, crm_company, crm_contact, crm_opportunity");
  });

  await step("J5#5", async () => {
    const msg = "J5: expected: Home opens with the agency's name, logo and colour";
    expect(typeof app.startCopy, `J5#5: needs the runner part L2: ${L2}`).toBe("function");
    await page.goto(st.started?.url ?? "");
    // WELCOME (public/app/welcome/welcome.ts): the brand of the settings in #pname and #mark; the fields name, email, password;
    // after "Create the first account" the state "Name your team" (field team, the two starts, button "Open <product>"), then Home opens.
    await expect(page.locator("#pname"), msg).toHaveText(WANT.name);
    await expect(page.locator("#mark img"), msg).toHaveAttribute("src", /lumenhal-logo\.svg/);
    await page.locator("input[name=name]").fill(account.name);
    await page.locator("input[name=email]").fill(account.email);
    await page.locator("input[name=password]").fill(password);
    await page.getByRole("button", { name: "Create the first account" }).click();
    await page.locator("input[name=team]").fill("Lumenhal Talent team");
    await page.getByRole("radio", { name: "A sample agency" }).check();
    await page.getByRole("button", { name: `Open ${WANT.name}` }).click();
    // HOME: the brand of the side menu (public/app/_kit/app.ts: img.logo and [data-brand-name]) and the person chip [data-me-menu]
    await expect(page.locator("[data-me-menu]"), msg).toBeVisible();
    await expect(page.locator("[data-brand-name]").first(), msg).toHaveText(WANT.name);
    await expect(page.locator("img.logo").first(), msg).toHaveAttribute("src", /lumenhal-logo\.svg/);
    const accent = () =>
      page.evaluate(() =>
        [...document.querySelectorAll("*")].some(e => {
          const s = getComputedStyle(e);
          return [s.backgroundColor, s.color, s.borderTopColor].includes("rgb(47, 111, 78)");
        })
      );
    await expect.poll(accent, { message: msg }).toBe(true);
    await page.reload();
    await expect(page.locator("[data-me-menu]"), msg).toBeVisible();
    // the account: the sign-in library's "user" row, the administrator; the password is never kept as typed
    // each read of what the clicks saved is repeated until it holds (expect.poll): the write may land a moment after the page moves on
    const usersOf = () => dbOf().sql('select administrator from "user" where email = $1', [account.email]);
    await expect.poll(async () => (await usersOf()).length, { message: msg }).toBe(1);
    await expect.poll(async () => (await usersOf())[0]?.administrator, { message: msg }).toBe(true);
    await expect
      .poll(
        async () => {
          const kept = await dbOf().sql(
            'select a.password from "account" a join "user" u on u.id = a."userId" where u.email = $1',
            [account.email]
          );
          return kept.length > 0 && kept.every(k => !String(k.password ?? "").includes(password));
        },
        { message: msg }
      )
      .toBe(true);
    // the start chosen on the page: the ten people of the sample agency
    const people = (
      await dbOf().sql("select jsonb_array_length(value->'d'->'people') as n from app_state where key = 'data'")
    )[0];
    expect(people?.n, "J5: expected: the sample agency chosen on the page is there").toBe(10);
  });

  await step("J5#6", async () => {
    const msg = "J5: expected: Team opens";
    expect(typeof app.startCopy, `J5#6: needs the runner part L2: ${L2}`).toBe("function");
    await expect(page.getByText(WANT.name).first(), msg).toBeVisible();
    await expect(page.locator("img").first(), msg).toHaveAttribute("src", /lumenhal-logo\.svg/);
    // side menu: group "Setup" > "Team": a[data-go="o01-team"]. Signed in, the Team screen draws one row [data-ta-row] per person of the team (public/app/ui/screen-team.ts, line()).
    await expect(page.locator("[data-ta-row]"), msg).toHaveCount(0);
    await page.locator('a[data-go="o01-team"]').click();
    await expect(page.locator("[data-ta-row]").first(), msg).toBeVisible();
  });

  await step("J5#7", async () => {
    const msg = "J5: expected: the rule cards hold the values of the settings";
    expect(typeof app.startCopy, `J5#7: needs the runner part L2: ${L2}`).toBe("function");
    // the person's row [data-ta-row] with its role word [data-ta-rolew] (screen-team.ts, line()); tab "Rules of contact" [data-s-tab="rules"] (:119); the rule card [data-rule="wait"] "Wait before a second contact" (:232) and the
    // line "Second contact after N days" (:186, :291) hold the days.
    const row = page.locator("[data-ta-row]").filter({ hasText: account.name });
    await expect(row, msg).toContainText(WANT.lead);
    await expect(page.locator('[data-rule="wait"]'), msg).toHaveCount(0);
    await page.locator('[data-s-tab="rules"]').first().click();
    await expect(page.locator('[data-rule="wait"]').first(), msg).toBeVisible();
    await expect(page.locator('[data-rule="wait"]').first(), msg).toContainText(new RegExp(`\\b${WANT.days}\\b`));
  });

  await step("J5#8", async () => {
    const msg = 'J5: expected: every card says "connected"; a saved key shows only its last 4 characters';
    expect(typeof app.startCopy, `J5#8: needs the runner part L2: ${L2}`).toBe("function");
    expect(typeof app.standIn?.service, `J5#8: needs the runner part L5: ${L5}`).toBe("function");
    const connectors = parseDocument(readFileSync(settingsFile, "utf8")).toJS().connectors ?? {};
    // a connector named "off" in the settings (e-mail, typing suggestions) does nothing: its tile says Off, never Connected
    const offKinds = Object.keys(connectors).filter(k => connectors[k] === "off");
    const kinds = Object.keys(connectors).filter(k => k !== "ai-steps" && !offKinds.includes(k));
    // side menu "Setup" > "Connections": a[data-go="o01-connections"] (routes.ts:14). The Connections screen (public/app/ui/screen-connections.ts):
    // one row per connector of the settings, [data-cx-tile="<kind>/<name>"] with aria-label "<name>: <state>"; its button [data-cx-open]
    // opens the connector's own window [data-ck-veil], where a key is typed and tested; an accepted key is kept on the server.
    await page.locator('.side a[data-go="o01-connections"]').click();
    await expect(page.locator("[data-cx-tile]").first(), msg).toBeVisible();
    const bodies: Promise<string>[] = [];
    page.on("response", r => {
      bodies.push(r.text().catch(() => ""));
    });
    // a service on invented data works from the start: its row says "Sample data"
    const READY = /: (Connected|Sample data)$/;
    const tileOf = kind => page.locator(`[data-cx-tile^="${kind}/"]`);
    const win = page.locator("[data-ck-veil]");
    const said = async kind => String(await tileOf(kind).getAttribute("aria-label"));
    for (const kind of kinds) {
      await expect(tileOf(kind), msg).toHaveCount(1);
      await expect(tileOf(kind), msg).toHaveAttribute("data-cx-tile", `${kind}/${connectors[kind]}`);
      if (READY.test(await said(kind))) continue;
      await page.locator(`[data-cx-open^="${kind}/"]`).click();
      if (await win.locator(".ck-key").count()) {
        const key = `invented-key-J5-${String(ids.next()).slice(-4)}`;
        st.typedKeys.push({ kind, key });
        await win.locator(".ck-key").fill(key);
      }
      await win.locator(".ck-test").click();
      await expect(win, msg).toHaveCount(0);
      await expect(tileOf(kind), msg).toHaveAttribute("aria-label", /: Connected$/);
    }
    for (const kind of kinds) await expect(tileOf(kind), msg).toHaveAttribute("aria-label", READY);
    for (const kind of offKinds) await expect(tileOf(kind), msg).toHaveAttribute("aria-label", /: Off$/);
    // a saved key shows only its last 4 characters: the window of each connector whose key was typed, opened again
    for (const { kind, key } of st.typedKeys) {
      await page.locator(`[data-cx-open^="${kind}/"]`).click();
      const shown = `${await win.textContent()} ${await win.locator(".ck-key").getAttribute("placeholder")}`;
      expect(shown.includes(key.slice(-4)) && !shown.includes("invented"), msg).toBe(true);
      await page.keyboard.press("Escape");
      await expect(win, msg).toHaveCount(0);
    }
    const all = await Promise.all(bodies);
    for (const { key } of st.typedKeys)
      expect(
        all.some(b => b.includes(key)),
        msg
      ).toBe(false);
    await page.reload();
    for (const kind of kinds) await expect(tileOf(kind), msg).toHaveAttribute("aria-label", READY);
    const keysText = async () =>
      JSON.stringify(
        (await dbOf().sql("select value from app_state where key = '@server/connector-keys'"))[0]?.value ?? {}
      );
    for (const { kind, key } of st.typedKeys)
      await expect
        .poll(
          async () => {
            const keys = await keysText();
            return keys.includes(kind) && !keys.includes(key);
          },
          { message: msg }
        )
        .toBe(true);
    // x.connections is the person's own document, one row per person (server/app/routes/v3/state.ts PERSONAL)
    const connsText = async () =>
      JSON.stringify(
        (await dbOf().sql("select value from app_state where key like 'own/%/x.connections'")).map(r => r.value)
      );
    for (const { kind } of st.typedKeys)
      await expect
        .poll(
          async () => {
            const conns = await connsText();
            return conns.includes(kind) && /connected/.test(conns);
          },
          { message: msg }
        )
        .toBe(true);
    await dbOf().close();
  });
});
