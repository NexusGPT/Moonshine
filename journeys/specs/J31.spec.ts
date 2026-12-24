/* J31: Welcome, sign in and sign out. The Welcome page (public/app/welcome/welcome.ts, its states are docs/surfaces/welcome.md)
   and the account menu of the person chip (public/app/ui/shell.ts accountMenu), on an app of its own with an EMPTY database
   (app.startCopy), clicked and typed like a person. It took over drive-welcome.mjs and drive-signout.mjs of journeys/seed-drives.
   Invented people of sample/invented-names.json at reserved .example addresses. Every refusal and fault is a planted answer
   (page.route); three requests are real (the first account, a sign-in again, the invited account). Every request that would leave
   this machine is aborted and counted. */

import { test, expect, step } from "../lib/journey.ts";
import path from "node:path";

const L2_WORDS =
  "start an app from a repoCopy() with that copy's settings file and its own empty scratch database (app.startCopy)";
const SENT = {
  wrong: "The e-mail or the password is wrong.",
  closed: "This sign-up is not open. Ask your team lead for an invitation code.",
  none: "Moonshine's server does not answer. Check that it runs, then try again.",
  busy: "The database is busy. Try again in a minute.",
  late: "The sample agency can no longer be added: this installation already holds records."
};
const A = {
  name: "Ysolde Vantreck",
  email: "ysolde.vantreck@agency.example",
  password: "moon-jar-0421",
  team: "Brivane team"
};
const B = { name: "Corwin Halbeck", email: "corwin.halbeck@agency.example", password: "jar-of-light-77" };
const SIGN_IN_ANSWER = {
  signIn: { way: "local", start: { kind: "form" } },
  firstAccountOpen: false,
  signUpCode: "invitation",
  signUpClosed: SENT.closed
};
const OUTSIDE_NAMES = /\b(Google|GitHub|Microsoft|Okta|Auth0|Better Auth|Nexus|LinkedIn|Slack|Azure|Apple)\b/;
// the left half's entrance: its animations, by name
const ENTRANCE = ["in"];
// Welcome's address, with the hash of a state (#team, #invited) or none
const ON_WELCOME = /\/app\/welcome\/index\.html(#[a-z]+)?$/;

export type Page = import("@playwright/test").Page;
export type Locator = import("@playwright/test").Locator;
export type StartCopy = (dir: string, o: { settings: string }) => Promise<{ url: string }>;

/** The runner's part L2, or null when the runner has none. The fixtures reach a test untyped, so the part is checked here. */
function partL2(app: unknown): StartCopy | null {
  if (!app || typeof app !== "object" || !("startCopy" in app) || typeof app.startCopy !== "function") return null;
  const start = app.startCopy;
  return async (dir, o) => ({ url: String((await start(dir, o))?.url ?? "") });
}

/** The names of the fields of Welcome's form, in order. */
const fieldNames = (p: Page) => p.locator("#f input").evaluateAll(es => es.map(e => e.getAttribute("name")));

/** The element has a visible focus mark (a ring or an outline). */
const marked = (l: Locator) =>
  l.evaluate(e => {
    const cs = getComputedStyle(e);
    return cs.boxShadow !== "none" || (cs.outlineStyle !== "none" && cs.outlineWidth !== "0px");
  });

/** The two starts of "Name your team", as a person finds them: by the group's name and each choice's own. */
const starts = (p: Page) => {
  const group = p.getByRole("radiogroup", { name: "Start with" });
  return {
    group,
    own: group.getByRole("radio", { name: "My own data" }),
    sample: group.getByRole("radio", { name: "A sample agency" })
  };
};

/** A planted answer: every request to a matching path gets this status, body and headers. */
const plantAnswer = (p: Page, re: RegExp, status: number, body: object, headers: { [name: string]: string } = {}) =>
  p.route(
    u => re.test(u.pathname),
    r => r.fulfill({ status, contentType: "application/json", headers, body: JSON.stringify(body) })
  );

/** The play states of the left half's entrance animations. */
const entrance = (p: Page) =>
  p.evaluate(
    names =>
      [...(document.querySelector(".l")?.getAnimations({ subtree: true }) ?? [])]
        .filter(a => a instanceof CSSAnimation && names.includes(a.animationName))
        .map(a => a.playState),
    ENTRANCE
  );

/** The fixtures this test uses. The runner's app and repoCopy reach a test untyped: partL2 and the first step check them. */
export type Fixtures = { page: Page; app?: unknown; repoCopy?: unknown };

test("J31: Welcome, sign in and sign out", async ({ page, app, repoCopy }: Fixtures) => {
  test.setTimeout(240_000);
  const L2 = partL2(app);
  const st = { base: "", teamId: "", code: "" };
  const WEL = () => `${st.base}/app/welcome/index.html`;
  const APP = () => `${st.base}/app/ui/index.html`;
  const chip = page.locator(".side [data-me-menu]"); // the person chip: public/app/_kit/app.ts me()
  const pop = page.locator("#pop"); // the kit's pop-up: public/app/_kit/app.ts
  let outside = 0;
  const errs: string[] = [];
  await page.context().route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname),
    r => {
      outside += 1;
      return r.abort();
    }
  );
  /** A page of its own in the same browser (the same session), its errors counted. */
  const another = async () => {
    const p = await page.context().newPage();
    p.on("pageerror", e => errs.push(String(e).slice(0, 200)));
    return p;
  };
  page.on("pageerror", e => errs.push(String(e).slice(0, 200)));
  const scripts = new Map<string, Set<string>>(); // a script's file -> the addresses it was asked under
  page.on("request", r => {
    if (r.resourceType() !== "script") return;
    const u = new URL(r.url());
    scripts.set(u.pathname, (scripts.get(u.pathname) ?? new Set()).add(u.search));
  });
  await page.setViewportSize({ width: 1440, height: 900 });

  await step("J31#1", async () => {
    const msg = "J31: expected: Welcome asks for the first account and says what each field lacks";
    expect(L2, `J31#1: needs the runner part L2: ${L2_WORDS}`).toBeTruthy();
    if (!L2 || typeof repoCopy !== "function") return;
    const copy = String(repoCopy());
    st.base = (await L2(copy, { settings: path.join(copy, "moonshine.settings.yaml") })).url;
    // a visitor with no session who opens the app lands on Welcome (the gate of public/app/ui/index.html)
    await page.goto(APP());
    await expect(page, msg).toHaveURL(ON_WELCOME);
    await expect(page.locator("body"), msg).toHaveAttribute("data-state", "first");
    await expect(page.locator("#f h1"), msg).toHaveText("Create the first account");
    await expect(page.locator("#f .sub"), msg).toHaveText("You become the administrator and a team lead.");
    expect(await fieldNames(page), msg).toEqual(["name", "email", "password"]);
    await expect(page.locator("#f button:not(.show)"), msg).toHaveCount(1);
    await expect(page.locator("#go"), msg).toHaveText("Create the first account");
    await expect(page.locator("#top"), msg).toHaveText("");
    await expect(page.locator("#f .note"), msg).toHaveText("No API key needed to start.");
    await expect(page.locator("#ver"), `${msg} (the foot shows this installation's version)`).toHaveText(
      /^Version \d+\.\d+\.\d+$/
    );
    await expect(page.getByText(/1 Photograph|2 Night sky|3 Liquid light/), msg).toHaveCount(0);
    // an empty press: each field says its fault, the first takes the focus
    await page.locator("#go").click();
    expect(
      await page.locator("#f label.bad").evaluateAll(ls => ls.map(l => l.querySelector("input")?.getAttribute("name"))),
      msg
    ).toEqual(["name", "email", "password"]);
    expect(await page.locator("#f label.bad .why").allTextContents(), msg).toEqual([
      "Type your name.",
      "Type a full e-mail address.",
      "Use at least 10 characters."
    ]);
    await expect(page.locator("#x-name"), msg).toBeFocused();
    // leaving a wrong e-mail shows its fault; a typed name clears its own
    await page.locator("#x-name").fill(A.name);
    await page.locator("#x-email").fill("ysolde@");
    await page.locator("#x-email").blur();
    await expect(page.locator("#l-email"), msg).toHaveClass(/\bbad\b/);
    await expect(page.locator("#l-name"), msg).not.toHaveClass(/\bbad\b/);
    // the password's Show control shows it and becomes Hide
    await page.locator("#x-password").fill("abc");
    await page.locator("[data-show]").click();
    await expect(page.locator("#x-password"), msg).toHaveAttribute("type", "text");
    await expect(page.locator("[data-show]"), msg).toHaveText("Hide");
  });

  await step("J31#2", async () => {
    const msg = "J31: expected: each refusal says the server's sentence above the button";
    // sign-up refused: the server's sentence, announced to a screen reader
    {
      const p = await another();
      await plantAnswer(p, /^\/api\/auth\/sign-up\/email$/, 403, { code: "SIGN_UP_NOT_OPEN", message: SENT.closed });
      await p.goto(WEL());
      await p.locator("#x-name").fill(A.name);
      await p.locator("#x-email").fill(A.email);
      await p.locator("#x-password").fill(A.password);
      await p.locator("#x-password").press("Enter");
      await expect(p.locator("#refused"), msg).toHaveText(SENT.closed);
      await expect(p.locator("body"), msg).toHaveAttribute("data-state", "first");
      await expect(p.locator("#refused"), msg).toHaveAttribute("role", "alert");
      await expect(p.locator("#refused"), msg).toHaveAttribute("aria-live", "assertive");
      await p.close();
    }
    // Sign in (an account exists): its words, then a wrong password
    {
      const p = await another();
      await plantAnswer(p, /^\/api\/welcome$/, 200, SIGN_IN_ANSWER);
      await plantAnswer(p, /^\/api\/auth\/sign-in\/email$/, 401, {
        code: "INVALID_EMAIL_OR_PASSWORD",
        message: "Invalid email or password"
      });
      await p.goto(WEL());
      await expect(p.locator("body"), msg).toHaveAttribute("data-state", "signin");
      await expect(p.locator("#f h1"), msg).toHaveText("Sign in");
      await expect(p.locator("#f .sub"), msg).toHaveText("Welcome back.");
      expect(await fieldNames(p), msg).toEqual(["email", "password"]);
      await expect(p.locator("#go"), msg).toHaveText("Sign in");
      await expect(p.locator("#top"), msg).toHaveText(/Invited by your team lead\?\s*Create your account/);
      await p.locator("#x-email").fill(A.email);
      await p.locator("#x-password").fill("wrong-password-1");
      await p.locator("#x-password").press("Enter");
      await expect(p.locator("#refused"), msg).toHaveText(SENT.wrong);
      await p.close();
    }
    // too many tries: the server's sentence and when to try again
    {
      const p = await another();
      await plantAnswer(p, /^\/api\/welcome$/, 200, SIGN_IN_ANSWER);
      await plantAnswer(
        p,
        /^\/api\/auth\/sign-in\/email$/,
        429,
        { message: "Too many requests. Please try again later." },
        { "X-Retry-After": "42" }
      );
      await p.goto(WEL());
      await p.locator("#x-email").fill(A.email);
      await p.locator("#x-password").fill("wrong-password-1");
      await p.locator("#x-password").press("Enter");
      await expect(p.locator("#refused"), msg).toHaveText(
        "Too many requests. Please try again later. Try again in 42 seconds."
      );
      await p.close();
    }
    // no answer at all
    {
      const p = await another();
      await plantAnswer(p, /^\/api\/welcome$/, 200, SIGN_IN_ANSWER);
      await p.route(
        u => u.pathname === "/api/auth/sign-in/email",
        r => r.abort("connectionrefused")
      );
      await p.goto(WEL());
      await p.locator("#x-email").fill(A.email);
      await p.locator("#x-password").fill("wrong-password-1");
      await p.locator("#x-password").press("Enter");
      await expect(p.locator("#refused"), msg).toHaveText(SENT.none);
      await p.close();
    }
    // while the server works: the turning mark, fields that cannot change, a second press that sends nothing
    {
      const p = await another();
      await plantAnswer(p, /^\/api\/welcome$/, 200, SIGN_IN_ANSWER);
      let sent = 0;
      let release = () => {};
      const held = new Promise(r => {
        release = () => r(null);
      });
      await p.route(
        u => u.pathname === "/api/auth/sign-in/email",
        async r => {
          sent += 1;
          await held;
          await r.fulfill({
            status: 401,
            contentType: "application/json",
            body: '{"message":"Invalid email or password"}'
          });
        }
      );
      await p.goto(WEL());
      await p.locator("#x-email").fill(A.email);
      await p.locator("#x-password").fill("wrong-password-1");
      await p.locator("#go").click();
      await expect(p.locator("#go"), msg).toHaveClass(/\bbusy\b/);
      await expect(p.locator("#x-email"), msg).toHaveJSProperty("readOnly", true);
      await expect(p.locator("#x-password"), msg).toHaveJSProperty("readOnly", true);
      await expect(p.locator("#go svg"), msg).toHaveCSS("animation-name", "spin");
      await p.evaluate(() =>
        document.querySelector("form#f")?.dispatchEvent(new Event("submit", { cancelable: true }))
      );
      await p.locator("#x-password").press("Enter");
      await p.waitForTimeout(250);
      expect(sent, `${msg} (a second press sends nothing)`).toBe(1);
      release();
      await expect(p.locator("#refused"), msg).toHaveText(SENT.wrong);
      await p.close();
    }
  });

  await step("J31#3", async () => {
    const msg =
      "J31: expected: a setup code asks for its field; a sign-in elsewhere is one button to the start address";
    // the first account with a setup code (a start that listens beyond this machine)
    {
      const p = await another();
      await plantAnswer(p, /^\/api\/welcome$/, 200, { ...SIGN_IN_ANSWER, firstAccountOpen: true, signUpCode: "setup" });
      await p.goto(WEL());
      await expect(p.locator("body"), msg).toHaveAttribute("data-state", "first");
      expect(await fieldNames(p), msg).toEqual(["name", "email", "password", "code"]);
      expect(await p.locator("#f .help").allTextContents(), msg).toEqual([
        "Shown once in the server's console when it started."
      ]);
      await expect(p.getByText("Setup code"), msg).toBeVisible();
      await p.locator("#go").click();
      await expect(p.locator("#l-code"), msg).toHaveClass(/\bbad\b/);
      await expect(p.locator("#l-code .why"), msg).toHaveText("Type the code.");
      await p.close();
    }
    // a sign-in that starts elsewhere: one button "Continue with" the way, no field; it goes to the start address
    {
      const p = await another();
      let went = "";
      await plantAnswer(p, /^\/api\/welcome$/, 200, {
        ...SIGN_IN_ANSWER,
        signIn: { way: "town-hall", start: { kind: "redirect", url: `${st.base}/elsewhere-start` } }
      });
      await p.route(
        u => u.pathname === "/elsewhere-start",
        r => {
          went = r.request().url();
          return r.fulfill({ status: 200, contentType: "text/html", body: "<p>elsewhere</p>" });
        }
      );
      await p.goto(WEL());
      await expect(p.locator("body"), msg).toHaveAttribute("data-state", "elsewhere");
      await expect(p.locator("#f h1"), msg).toHaveText("Sign in");
      await expect(p.locator("#f .sub"), msg).toHaveText("Welcome back.");
      await expect(p.locator("#f input"), msg).toHaveCount(0);
      await expect(p.locator("#f button:not(.show)"), msg).toHaveCount(1);
      await expect(p.locator("#go"), msg).toHaveText("Continue with Town hall");
      await p.locator("#go").click();
      await expect.poll(() => went, { message: msg }).toBe(`${st.base}/elsewhere-start`);
      await p.close();
    }
    // the sign-in's own label; the name and the accent of the settings' brand
    {
      const p = await another();
      await plantAnswer(p, /^\/api\/welcome$/, 200, {
        ...SIGN_IN_ANSWER,
        signIn: {
          way: "town-hall",
          label: "Town Hall accounts",
          start: { kind: "redirect", url: `${st.base}/elsewhere-start` }
        }
      });
      await plantAnswer(p, /^\/api\/v3\/boot\/app$/, 200, {
        words: { roles: {}, stages: [] },
        brand: { name: "Brivane Group", logo: null, colour: "#141414", accent: "#33aa55" }
      });
      await p.goto(WEL());
      await expect(p.locator("#go"), msg).toHaveText("Continue with Town Hall accounts");
      await expect(p.locator("#pname"), msg).toHaveText("Brivane Group");
      await expect(p, msg).toHaveTitle("Brivane Group · Welcome");
      await expect(p.locator("html"), msg).toHaveCSS("--moon", "#33aa55");
      await p.close();
    }
  });

  await step("J31#4", async () => {
    const msg = "J31: expected: the first account and its team by keyboard alone, then the app opens signed in";
    await page.goto(WEL());
    // Tab walks Your name, E-mail, Password, the button, each with a visible mark
    await page.locator("#x-name").focus();
    for (const [id, text] of [
      ["#x-name", A.name],
      ["#x-email", A.email],
      ["#x-password", A.password]
    ]) {
      await expect(page.locator(id), msg).toBeFocused();
      expect(await marked(page.locator(id)), `${msg} (${id} shows its focus)`).toBe(true);
      await page.keyboard.type(text);
      await page.keyboard.press("Tab");
    }
    await expect(page.locator("#go"), msg).toBeFocused();
    expect(await marked(page.locator("#go")), `${msg} (the button shows its focus)`).toBe(true);
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Enter");
    await expect(page.locator("body"), msg).toHaveAttribute("data-state", "team");
    await expect(page.locator("#f h1"), msg).toHaveText("Name your team");
    await expect(page.locator("#f .sub"), msg).toHaveCount(0);
    expect(await fieldNames(page), msg).toEqual(["team", "start", "start"]);
    await expect(page.locator("#go"), msg).toHaveText(/^Open /);
    const FIRST_TEAM = /\/api\/welcome\/first-team$/;
    // a session with no team that opens the app lands on Welcome's "Name your team", ready to type
    {
      const p = await another();
      await p.goto(APP());
      await expect(p, msg).toHaveURL(ON_WELCOME);
      await expect(p.locator("body"), msg).toHaveAttribute("data-state", "team");
      await expect(p.locator("#f h1"), msg).toHaveText("Name your team");
      await expect(p.locator("#x-team"), msg).toBeFocused();
      await p.close();
    }
    // a name that is missing or too long is refused in place; a refusal of the server keeps the name and the choice
    {
      const why = "J31: expected: a refused team name or start says why, and nothing typed or chosen is lost";
      const p = await another();
      const sent: unknown[] = [];
      let release = () => {};
      const held = new Promise(r => {
        release = () => r(null);
      });
      await p.route(FIRST_TEAM, async r => {
        sent.push(r.request().postDataJSON());
        if (sent.length > 1)
          return r.fulfill({
            status: 409,
            contentType: "application/json",
            body: JSON.stringify({ error: { code: "conflict", message: SENT.late, field: "start" } })
          });
        await held;
        return r.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ error: { code: "unavailable", message: SENT.busy, field: null } })
        });
      });
      await p.goto(APP());
      const name = p.locator("#x-team");
      const { own, sample } = starts(p);
      await expect(name, why).toBeFocused();
      await p.locator("#go").click();
      await expect(p.locator("#l-team"), why).toHaveClass(/\bbad\b/);
      await expect(p.locator("#l-team .why"), why).toHaveText("Type a team name.");
      await expect(name, why).toBeFocused();
      await name.fill("n".repeat(121));
      await name.press("Enter");
      await expect(p.locator("#l-team"), why).toHaveClass(/\bbad\b/);
      await expect(p.locator("#l-team .why"), why).toHaveText("Use at most 120 characters.");
      await expect(name, why).toBeFocused();
      expect(sent, `${why} (nothing sent)`).toEqual([]);
      await name.fill(A.team);
      await expect(p.locator("#l-team"), why).not.toHaveClass(/\bbad\b/);
      // while the team is made: the arrow turns, a second press sends nothing, the choice stays the one that was sent
      await p.getByText("A sample agency").click();
      await expect(sample, why).toBeChecked();
      await p.locator("#go").click();
      await expect(p.locator("#go"), why).toHaveClass(/\bbusy\b/);
      await expect(p.locator("#go svg"), why).toHaveCSS("animation-name", "spin");
      await name.press("Enter");
      await p.getByText("My own data").click();
      await sample.press("ArrowLeft");
      await expect(sample, why).toBeChecked();
      release();
      await expect(p.locator("#refused"), why).toHaveText(SENT.busy);
      await expect(name, why).toHaveValue(A.team);
      await expect(sample, why).toBeChecked();
      expect(sent, `${why} (sent once)`).toEqual([{ teamName: A.team, start: "sample" }]);
      // the button works again; a sample that can no longer be added leaves the person here, to choose their own data
      await p.locator("#go").click();
      await expect(p.locator("#refused"), why).toHaveText(SENT.late);
      await expect(p, why).toHaveURL(ON_WELCOME);
      await expect(name, why).toHaveValue(A.team);
      await expect(sample, why).toBeChecked();
      await own.check();
      await expect(own, why).toBeChecked();
      await p.close();
    }
    // on a phone the two starts stay side by side and nothing scrolls sideways
    {
      const phone = "J31: expected: at 390 px wide the two starts stay side by side";
      const p = await another();
      await p.setViewportSize({ width: 390, height: 844 });
      await p.goto(APP());
      const { group } = starts(p);
      await expect(group, phone).toBeVisible();
      const [own, sample] = await group.locator("label").evaluateAll(ls =>
        ls.map(l => {
          const { top, left, right } = l.getBoundingClientRect();
          return { top, left, right };
        })
      );
      expect(sample.top, phone).toBe(own.top);
      expect(sample.left, phone).toBeGreaterThan(own.right);
      const wide = await p.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
      expect(wide[0], phone).toBe(wide[1]);
      await p.close();
    }
    // settings that name another CRM: the sample is not offered, so nothing is asked
    {
      const p = await another();
      await plantAnswer(p, /^\/api\/welcome$/, 200, { ...SIGN_IN_ANSWER, firstAccountOpen: true, sample: false });
      await p.goto(`${WEL()}#team`);
      await expect(p.locator("body"), msg).toHaveAttribute("data-state", "team");
      expect(await fieldNames(p), `${msg} (no choice without the sample)`).toEqual(["team"]);
      await p.close();
    }
    // Tab walks the name, the choice, the button; the arrow keys switch the choice; one press makes the team
    const { own, sample } = starts(page);
    const cardShadow = () => own.locator("xpath=..").evaluate(e => getComputedStyle(e).boxShadow);
    await expect(own, msg).toBeChecked();
    await expect(page.locator("#x-team"), msg).toBeFocused();
    await page.keyboard.type(A.team);
    const before = await cardShadow();
    await page.keyboard.press("Tab");
    await expect(own, msg).toBeFocused();
    await expect.poll(cardShadow, { message: `${msg} (the choice shows its focus)` }).not.toBe(before);
    await page.keyboard.press("ArrowRight");
    await expect(sample, msg).toBeChecked();
    await page.keyboard.press("ArrowLeft");
    await expect(own, msg).toBeChecked();
    await page.keyboard.press("Tab");
    await expect(page.locator("#go"), msg).toBeFocused();
    // the server's own answer passes through unchanged; the test keeps its team id (the page leaves at once, so it is read here)
    const posted: unknown[] = [];
    await page.route(FIRST_TEAM, async r => {
      posted.push(r.request().postDataJSON());
      const res = await r.fetch();
      const body = await res.text();
      st.teamId = String(JSON.parse(body)?.teamId ?? "");
      await r.fulfill({ response: res, body });
    });
    await page.keyboard.press("Enter");
    await expect(page, msg).toHaveURL(/\/app\/ui\/index\.html/);
    await page.unroute(FIRST_TEAM);
    expect(posted, `${msg} (one press sends the name and the start)`).toEqual([{ teamName: A.team, start: "own" }]);
    expect(st.teamId, `${msg} (the first team was made)`).not.toBe("");
    await expect(chip, msg).toHaveAttribute("aria-label", `Account of ${A.name}`);
    // a session with a team that opens the app's first page stays in the app
    await page.goto(APP());
    await expect(page.locator(".side"), msg).toBeVisible();
    await expect(page, msg).toHaveURL(/\/app\/ui\/index\.html/);
  });

  await step("J31#5", async () => {
    const msg = "J31: expected: the account menu opens above the chip with the name, the e-mail and Sign out";
    const signOut = page.locator("#pop [data-me-out]");
    await expect(chip, msg).toHaveAttribute("aria-haspopup", "menu");
    await expect(chip, msg).toHaveAttribute("aria-expanded", "false");
    expect(await chip.evaluate(e => e.tagName), msg).toBe("BUTTON");
    await chip.click();
    await expect(pop.locator(".me-menu[role=menu]"), msg).toBeVisible();
    await expect(pop.locator(".me-mh b"), msg).toHaveText(A.name);
    await expect(pop.locator(".me-mh small"), msg).toHaveText(A.email);
    await expect(pop.locator(".me-mh small"), msg).toHaveAttribute("title", A.email);
    expect(await pop.locator("[role=menuitem]").allTextContents(), msg).toEqual(["Sign out"]);
    await expect(chip, msg).toHaveAttribute("aria-expanded", "true");
    // Escape closes it and gives the focus back to the chip
    await page.keyboard.press("Escape");
    await expect(pop, msg).not.toHaveClass(/\bon\b/);
    await expect(chip, msg).toBeFocused();
    // Enter on the chip opens it with the focus on Sign out
    await page.keyboard.press("Enter");
    await expect(signOut, msg).toBeFocused();
    await page.keyboard.press("Escape");
    // a click outside closes it, and the chip says so
    await chip.click();
    await expect(pop, msg).toHaveClass(/\bon\b/);
    await page.mouse.click(1420, 450);
    await expect(pop, msg).not.toHaveClass(/\bon\b/);
    await expect(chip, msg).toHaveAttribute("aria-expanded", "false");
    // the collapsed side bar: the avatar is the chip; Escape gives the focus back to it
    await page.locator('[data-act="collapse"]').click();
    await expect(page.locator("#app"), msg).toHaveClass(/\bcollapsed\b/);
    await chip.click();
    await expect(pop.locator(".me-menu[role=menu]"), msg).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(chip, msg).toBeFocused();
    await page.keyboard.press("[");
    await expect(page.locator("#app"), msg).not.toHaveClass(/\bcollapsed\b/);
  });

  await step("J31#6", async () => {
    // a failing sign-out: "Signing out" while it works, then the menu closes, a toast says so, the session stays
    {
      const msg = "J31: expected: a sign-out that fails says so and keeps the session";
      const p = await another();
      let release = () => {};
      const held = new Promise(r => {
        release = () => r(null);
      });
      await p.route(
        u => u.pathname === "/api/auth/sign-out",
        async r => {
          await held;
          await r.fulfill({ status: 500, contentType: "application/json", body: "{}" });
        }
      );
      await p.goto(APP());
      await p.locator(".side [data-me-menu]").click();
      await p.locator("#pop [data-me-out]").click();
      await expect(p.locator("#pop [data-me-going]"), msg).toHaveText("Signing out");
      release();
      await expect(p.locator("#toast"), msg).toContainText("Sign-out did not work. Try again.");
      await expect(p.locator("#pop"), msg).not.toHaveClass(/\bon\b/);
      await p.reload();
      await expect(p, msg).toHaveURL(/\/app\/ui\/index\.html/);
      await expect(p.locator(".side [data-me-menu]"), msg).toHaveAttribute("aria-label", `Account of ${A.name}`);
      await p.close();
    }
    // a save still held after 5 s: the menu says so, Stay (focused) or Sign out anyway; nothing is sent; Stay loses nothing
    {
      const msg = "J31: expected: a change not saved yet holds the sign-out; Stay keeps the change and the session";
      const p = await another();
      await p.goto(APP());
      await expect(p.locator(".side [data-me-menu]"), msg).toBeVisible();
      let release = () => {};
      const held = new Promise(r => {
        release = () => r(null);
      });
      let outs = 0;
      await p.route(
        u => u.pathname.startsWith("/api/v3/state/"),
        async r => {
          if (r.request().method() !== "GET") await held;
          await r.continue();
        }
      );
      await p.route(
        u => u.pathname === "/api/auth/sign-out",
        r => {
          outs += 1;
          return r.continue();
        }
      );
      await p.evaluate(() =>
        Reflect.get(window, "moonshine").AppStore.set("ui.signout-hold", { kept: "a change typed just before" })
      );
      await p.locator(".side [data-me-menu]").click();
      await p.locator("#pop [data-me-out]").click();
      await expect(p.locator("#pop .me-menu .ns"), msg).toHaveText("A change is not saved yet.", { timeout: 9000 });
      expect(await p.locator("#pop [role=menuitem]").allTextContents(), msg).toEqual(["Stay", "Sign out anyway"]);
      await expect(p.locator("#pop [data-me-stay]"), msg).toBeFocused();
      expect(outs, `${msg} (nothing sent)`).toBe(0);
      await p.keyboard.press("Enter");
      await expect(p.locator("#pop"), msg).not.toHaveClass(/\bon\b/);
      release();
      const kept = await p.evaluate(async () => {
        await Reflect.get(window, "moonshine").AppStore.flush();
        const r = await fetch("/api/v3/state/ui.signout-hold");
        return { status: r.status, text: r.ok ? await r.text() : "" };
      });
      expect(kept.status, msg).toBe(200);
      expect(kept.text, msg).toContain("a change typed just before");
      await expect(p.locator(".side [data-me-menu]"), msg).toHaveAttribute("aria-label", `Account of ${A.name}`);
      expect(outs, `${msg} (nothing sent)`).toBe(0);
      await p.close();
    }
  });

  await step("J31#7", async () => {
    const msg = "J31: expected: signed out, every address of the app shows Welcome on Sign in";
    // the invitation for the second person, made the way the Team screen makes it; its code is shown once
    const inv = await page.evaluate(
      async ({ B, teamId }) => {
        const r = await fetch("/api/actions/add-member", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: B.name, email: B.email, teamId, industries: [] })
        });
        const j = await r.json().catch(() => null);
        return { status: r.status, code: String(j?.once?.code ?? "") };
      },
      { B, teamId: st.teamId }
    );
    expect(inv.status, `${msg} (the lead invites a second person)`).toBe(200);
    expect(inv.code, `${msg} (the invitation's code is shown once)`).not.toBe("");
    st.code = inv.code;
    // Enter on the chip, Enter on Sign out
    await page.goto(APP());
    await chip.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#pop [data-me-out]"), msg).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page, msg).toHaveURL(ON_WELCOME, { timeout: 12_000 });
    await expect(page.locator("body"), msg).toHaveAttribute("data-state", "signin");
    // then the app's address shows Welcome and draws no record
    await page.goto(APP());
    await expect(page, msg).toHaveURL(ON_WELCOME);
    await expect(page.locator(".side, #app .ni"), msg).toHaveCount(0);
    // the browser's Back shows Welcome too
    await page.goBack();
    await expect(page, msg).toHaveURL(ON_WELCOME);
    await expect(page.locator(".side"), msg).toHaveCount(0);
  });

  await step("J31#8", async () => {
    const msg = "J31: expected: signed in again by keyboard, the app opens with the person";
    await page.goto(WEL());
    await expect(page.locator("body"), msg).toHaveAttribute("data-state", "signin");
    await page.locator("#x-email").focus();
    await page.keyboard.type(A.email);
    await page.keyboard.press("Tab");
    await page.keyboard.type(A.password);
    await page.keyboard.press("Enter");
    await expect(page, msg).toHaveURL(/\/app\/ui\/index\.html/);
    await expect(chip, msg).toHaveAttribute("aria-label", `Account of ${A.name}`);
    // a signed-in person who opens Welcome goes to the app
    await page.goto(WEL());
    await expect(page, msg).toHaveURL(/\/app\/ui\/index\.html/);
    // signed out once the app is drawn, so its own gate does not send it to Welcome under the next step's address
    await expect(chip, msg).toBeVisible();
    const out = await page.evaluate(
      async () =>
        (
          await fetch("/api/auth/sign-out", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: "{}"
          })
        ).status
    );
    expect(out, msg).toBe(200);
  });

  await step("J31#9", async () => {
    const msg = "J31: expected: the invited person creates an account with the code and lands in the app";
    await page.goto(WEL());
    await expect(page.locator("body"), msg).toHaveAttribute("data-state", "signin");
    // Sign in: Tab walks E-mail, Password, the button, then the link top right, each with a mark
    await page.locator("#x-email").focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(page.locator("#go"), msg).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.locator("#top a"), msg).toBeFocused();
    expect(await marked(page.locator("#top a")), `${msg} (the link shows its focus)`).toBe(true);
    await page.keyboard.press("Enter");
    await expect(page.locator("body"), msg).toHaveAttribute("data-state", "invited");
    await expect(page.locator("#f h1"), msg).toHaveText("Create your account");
    await expect(page.locator("#f .sub"), msg).toHaveText("Your team lead invited this e-mail.");
    expect(await fieldNames(page), msg).toEqual(["name", "email", "password", "code"]);
    await expect(page.locator("#go"), msg).toHaveText("Create my account");
    expect(await page.locator("#f .help").allTextContents(), msg).toEqual([
      "Your team lead has it. It works once, for 7 days."
    ]);
    await expect(page.locator("#top"), msg).toHaveText(/Already have an account\?\s*Sign in/);
    await page.locator("#x-name").focus();
    for (const text of [B.name, B.email, B.password]) {
      await page.keyboard.type(text);
      await page.keyboard.press("Tab");
    }
    await page.keyboard.type(st.code);
    await page.keyboard.press("Enter");
    await expect(page, msg).toHaveURL(/\/app\/ui\/index\.html/);
    await expect(chip, msg).toHaveAttribute("aria-label", `Account of ${B.name}`);
    await page.evaluate(() =>
      fetch("/api/auth/sign-out", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })
    );
  });

  await step("J31#10", async () => {
    // the left half's entrance runs once per page load: a fault, a refusal and a change of state never start it again
    {
      const msg = "J31: expected: the entrance of the left half runs once";
      const p = await another();
      await plantAnswer(p, /^\/api\/auth\/sign-in\/email$/, 401, { message: "Invalid email or password" });
      await p.goto(WEL());
      await expect
        .poll(async () => (await entrance(p)).join(","), { message: msg, timeout: 15_000 })
        .toMatch(/^finished(,finished)*$/);
      const first = (await entrance(p)).length;
      const LEFT = ".l .in";
      await p.locator(LEFT).evaluateAll(es => {
        for (const e of es) e.setAttribute("data-j31-seen", "");
      });
      await p.locator("#go").click();
      await p.locator("#x-email").fill(A.email);
      await p.locator("#x-password").fill("wrong-password-1");
      await p.locator("#x-password").press("Enter");
      await expect(p.locator("#refused"), msg).toHaveText(SENT.wrong);
      await p.locator("#top a").click();
      await expect(p.locator("body"), msg).toHaveAttribute("data-state", "invited");
      expect(await entrance(p), msg).toEqual(Array(first).fill("finished"));
      expect(
        await p.locator(LEFT).evaluateAll(es => es.length > 0 && es.every(e => e.hasAttribute("data-j31-seen"))),
        `${msg} (the same elements, not drawn again)`
      ).toBe(true);
      await p.close();
    }
    // a person who asked for less motion: no entrance, nothing that moves
    {
      const msg = "J31: expected: with less motion asked for, nothing on Welcome moves";
      const p = await another();
      await p.emulateMedia({ reducedMotion: "reduce" });
      await p.goto(WEL());
      await expect(p.locator("#f h1"), msg).toBeVisible();
      expect(await p.evaluate(() => document.getAnimations().length), msg).toBe(0);
      await p.close();
    }
  });

  await step("J31#11", async () => {
    const msg = "J31: expected: nothing left this machine and Welcome names no outside service";
    await page.goto(WEL());
    await expect(page.locator("#f h1"), msg).toBeVisible();
    expect(OUTSIDE_NAMES.exec(await page.locator("body").innerText())?.[0] ?? "", msg).toBe("");
    const html = await page.content();
    // the footer's links to this repository's own pages are opened by a person, never by the page
    const away = /https?:\/\/(?!127\.0\.0\.1|localhost|www\.w3\.org|github\.com\/NexusGPT\/moonshine\/blob\/)[^\s"')]*/;
    expect(away.exec(html)?.[0] ?? "", msg).toBe("");
    expect(outside, `${msg} (requests aborted)`).toBe(0);
    expect(
      [...scripts].filter(([, asked]) => asked.size > 1).map(([file]) => file),
      "J31: expected: no script is loaded under two addresses, which would run it twice"
    ).toEqual([]);
    expect(errs, `${msg} (page errors)`).toEqual([]);
  });
});
