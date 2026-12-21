// MS_BASE=http://127.0.0.1:<port> node drive-welcome.mjs
// The Welcome screen (public/app/welcome/), clicked and typed like a person, on a server of its own with an EMPTY database
// (no account yet) and MOONSHINE_TEST_HOOKS=1. Invented people only (reserved .example addresses). Every request that leaves this
// machine is aborted and counted. One line per step: OK or BAD. SHOTS=<folder> writes a picture of each state at 1440x900,
// 1280x800 and 390x844. It makes 3 real sign-up or sign-in requests (the server allows 10 a minute from one address);
// every refusal and fault is a planted answer.
import "./lib/env.mjs";
import path from "node:path";
const BASE = (process.env.MS_BASE || "http://127.0.0.1:5710").replace(/\/$/, "");
const SHOTS = process.env.SHOTS || "";
const WEL = BASE + "/app/welcome/index.html",
  APP = BASE + "/app/ui/index.html";
/* the browser library from the repository's own packages (devDependencies: @playwright/test), as the journey runner loads it */
const { chromium } = await import("@playwright/test");
/* the installed browser of this machine, found as playwright.config.mjs finds it: JOURNEYS_CHROMIUM names it, else the newest
   headless shell under the Playwright cache is used when Playwright's own pinned build is not installed */
const { existsSync: _ex, readdirSync: _rd } = await import("node:fs");
const _os = await import("node:os");
const EXE = (() => {
  if (process.env.JOURNEYS_CHROMIUM) return process.env.JOURNEYS_CHROMIUM;
  const cache = process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(_os.homedir(), "Library", "Caches", "ms-playwright");
  if (!_ex(cache)) return undefined;
  for (const d of _rd(cache)
    .filter(x => x.startsWith("chromium_headless_shell-"))
    .sort()
    .reverse())
    for (const a of [
      "chrome-headless-shell-mac-arm64",
      "chrome-headless-shell-mac-x64",
      "chrome-headless-shell-linux"
    ]) {
      const e = path.join(cache, d, a, "chrome-headless-shell");
      if (_ex(e)) return e;
    }
  return undefined;
})();
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 240000);
const b = await chromium.launch({ headless: true, ...(EXE ? { executablePath: EXE } : {}) });
let bad = 0,
  outside = 0;
const say = (ok, l, x) => {
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 500)));
};
const SENT = {
  wrong: "The e-mail or the password is wrong.",
  closed: "This sign-up is not open. Ask your team lead for an invitation code.",
  none: "Moonshine's server does not answer. Check that it runs, then try again."
};
const OUTSIDE_NAMES = /\b(Google|GitHub|Microsoft|Okta|Auth0|Better Auth|Nexus|LinkedIn|Slack|Azure|Apple)\b/;
/* invented people and company of sample/invented-names.json */
const A = {
  name: "Ysolde Vantreck",
  email: "ysolde.vantreck@agency.example",
  password: "moon-jar-0421",
  team: "Brivane team"
};
const B = { name: "Corwin Halbeck", email: "corwin.halbeck@agency.example", password: "jar-of-light-77" };

async function page(w = 1440, h = 900, ctx = null) {
  const c = ctx || (await b.newContext({ viewport: { width: w, height: h } }));
  const p = await c.newPage();
  await p.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => {
      outside++;
      return r.abort();
    }
  );
  p.errs = [];
  p.on("pageerror", e => p.errs.push(String(e).slice(0, 200)));
  return { c, p };
}
const view = p =>
  p.evaluate(() => ({
    state: document.body.dataset.state || null,
    h1: (document.querySelector("#f h1") || {}).textContent || null,
    sub: (document.querySelector("#f .sub") || {}).textContent || "",
    inputs: [...document.querySelectorAll("#f input")].map(i => i.name),
    button: (document.querySelector("#go") || {}).textContent || null,
    buttons: document.querySelectorAll("#f button:not(.show)").length,
    top: (document.querySelector("#top") || {}).textContent || "",
    note: (document.querySelector("#f .note") || {}).textContent || "",
    helps: [...document.querySelectorAll("#f .help")].map(e => e.textContent),
    refused: (document.querySelector("#refused") || {}).textContent || "",
    text: document.body.innerText
  }));
const settle = p => p.waitForTimeout(1300);
/* the left half's entrance (the cards come in, the bars fill, the score ring closes): its animations, by name and state */
const ENTRANCE = ["in", "grow", "ring"];
const entrance = p =>
  p.evaluate(E => {
    const l = document.querySelector(".l");
    return l
      ? l
          .getAnimations({ subtree: true })
          .filter(a => E.includes(a.animationName))
          .map(a => a.playState)
      : [];
  }, ENTRANCE);
async function entranceDone(p) {
  for (let i = 0; i < 40; i++) {
    const s = await entrance(p);
    if (s.length && s.every(x => x === "finished")) return s;
    await p.waitForTimeout(150);
  }
  return entrance(p);
}
async function shot(p, name) {
  if (!SHOTS) return;
  await entranceDone(p); /* pictures after the entrance */
  for (const [w, h] of [
    [1440, 900],
    [1280, 800],
    [390, 844]
  ]) {
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(500);
    await p.screenshot({ path: path.join(SHOTS, `built-${name}-${w}x${h}.png`) });
  }
  await p.setViewportSize({ width: 1440, height: 900 });
}
const focused = p =>
  p.evaluate(() => {
    const a = document.activeElement;
    const cs = a ? getComputedStyle(a) : null;
    return {
      tag: a && a.tagName,
      name: a && (a.name || a.id || a.textContent.trim().slice(0, 30)),
      mark: cs ? cs.boxShadow !== "none" || (cs.outlineStyle !== "none" && cs.outlineWidth !== "0px") : false
    };
  });
/* a planted answer: the next request to this address gets this status, body and headers */
const plant = (p, pathRe, status, body, headers = {}) =>
  p.route(
    u => pathRe.test(new URL(u).pathname),
    r => r.fulfill({ status, contentType: "application/json", headers, body: JSON.stringify(body) })
  );

try {
  /* 1. A visitor with no session who opens the app lands on Welcome, state 1 (no account exists) */
  {
    const { c, p } = await page();
    await p.goto(APP, { waitUntil: "load" });
    await p.waitForURL(u => /\/app\/welcome\//.test(String(u)), { timeout: 8000 }).catch(() => {});
    await settle(p);
    say(
      /\/app\/welcome\/index\.html$/.test(p.url()),
      "the app's first page sends a visitor with no session to Welcome",
      p.url()
    );
    const v = await view(p);
    say(
      v.state === "first" &&
        v.h1 === "Create the first account" &&
        v.sub === "You become the administrator and a team lead.",
      "state 1: title and sentence as drawn",
      v
    );
    say(
      JSON.stringify(v.inputs) === '["name","email","password"]' &&
        v.button === "Create the first account" &&
        v.buttons === 1,
      "state 1: Your name, E-mail, Password, one button",
      v
    );
    say(
      v.top === "" && v.note === "No API key needed to start.",
      "state 1: no link top right; quiet line 'No API key needed to start.'",
      { top: v.top, note: v.note }
    );
    say(
      /Version \d+\.\d+\.\d+/.test(v.text) && !/Version 0\.1\b/.test(v.text),
      "the foot shows this installation's version",
      v.text.match(/Version[^\n]*/)
    );
    say(!/1 Photograph|2 Night sky|3 Liquid light/.test(v.text), "the design's picture switch is not in the product");
    await shot(p, "1-first");
    /* faults of the fields: press the button with nothing typed */
    await p.click("#go");
    await p.waitForTimeout(300);
    const f = await p.evaluate(() => ({
      bad: [...document.querySelectorAll("#f label.bad")].map(l => l.querySelector("input").name),
      why: [...document.querySelectorAll("#f label.bad .why")].map(w => w.textContent),
      focus: document.activeElement && document.activeElement.name
    }));
    say(
      JSON.stringify(f.bad) === '["name","email","password"]' &&
        f.focus === "name" &&
        f.why.join("|") === "Type your name.|Type a full e-mail address.|Use at least 10 characters.",
      "an empty press: each field says its fault, the first takes the focus",
      f
    );
    await p.fill("#x-name", A.name);
    await p.fill("#x-email", "ysolde@");
    await p.locator("#x-email").blur();
    await p.waitForTimeout(250);
    const e1 = await p.evaluate(
      () =>
        document.querySelector("#l-email").classList.contains("bad") &&
        document.querySelector("#l-name").classList.contains("bad") === false
    );
    say(e1, "leaving a wrong e-mail shows its fault; a typed name clears its own");
    await shot(p, "1b-first-faults");
    /* the Show control */
    await p.fill("#x-password", "abc");
    await p.click("[data-show]");
    const shown = await p.evaluate(() => ({
      type: document.querySelector("#x-password").type,
      label: document.querySelector("[data-show]").textContent
    }));
    say(
      shown.type === "text" && shown.label === "Hide",
      "the password's Show control shows the password and becomes Hide",
      shown
    );
    await c.close();
  }

  /* 2. Refusals and faults, by planted answers (state 1 and state 2) */
  {
    const { c, p } = await page();
    await plant(p, /^\/api\/auth\/sign-up\/email$/, 403, { code: "SIGN_UP_NOT_OPEN", message: SENT.closed });
    await p.goto(WEL, { waitUntil: "load" });
    await settle(p);
    await p.fill("#x-name", A.name);
    await p.fill("#x-email", A.email);
    await p.fill("#x-password", A.password);
    await p.press("#x-password", "Enter");
    await p.waitForTimeout(600);
    let v = await view(p);
    say(
      v.refused === SENT.closed && v.state === "first",
      "sign-up refused: the server's sentence above the button",
      v.refused
    );
    const live = await p.evaluate(() => {
      const r = document.querySelector("#refused");
      return r.getAttribute("role") === "alert" && r.getAttribute("aria-live") === "assertive";
    });
    say(live, "the refusal line is announced to a screen reader (role alert)");
    await shot(p, "1c-first-refused");
    await c.close();
  }
  {
    const { c, p } = await page();
    await plant(p, /^\/api\/welcome$/, 200, {
      signIn: { way: "local", start: { kind: "form" } },
      firstAccountOpen: false,
      signUpCode: "invitation",
      signUpClosed: SENT.closed
    });
    await plant(p, /^\/api\/auth\/sign-in\/email$/, 401, {
      code: "INVALID_EMAIL_OR_PASSWORD",
      message: "Invalid email or password"
    });
    await p.goto(WEL, { waitUntil: "load" });
    await settle(p);
    let v = await view(p);
    say(
      v.state === "signin" &&
        v.h1 === "Sign in" &&
        v.sub === "Welcome back." &&
        JSON.stringify(v.inputs) === '["email","password"]' &&
        v.button === "Sign in",
      "state 2: Sign in, Welcome back., E-mail, Password, button Sign in",
      v
    );
    say(
      v.top === "Invited by your team lead?Create your account",
      "state 2: top right 'Invited by your team lead? Create your account'",
      v.top
    );
    await shot(p, "2-signin");
    await p.fill("#x-email", A.email);
    await p.fill("#x-password", "wrong-password-1");
    await p.press("#x-password", "Enter");
    await p.waitForTimeout(600);
    v = await view(p);
    say(v.refused === SENT.wrong, "sign-in refused: 'The e-mail or the password is wrong.'", v.refused);
    await shot(p, "2b-signin-wrong");
    await p.unroute(/./).catch(() => {});
    await c.close();
  }
  {
    const { c, p } = await page();
    await plant(p, /^\/api\/welcome$/, 200, {
      signIn: { way: "local", start: { kind: "form" } },
      firstAccountOpen: false,
      signUpCode: "invitation",
      signUpClosed: SENT.closed
    });
    await plant(
      p,
      /^\/api\/auth\/sign-in\/email$/,
      429,
      { message: "Too many requests. Please try again later." },
      { "X-Retry-After": "42" }
    );
    await p.goto(WEL, { waitUntil: "load" });
    await settle(p);
    await p.fill("#x-email", A.email);
    await p.fill("#x-password", "wrong-password-1");
    await p.press("#x-password", "Enter");
    await p.waitForTimeout(600);
    const v = await view(p);
    say(
      v.refused === "Too many requests. Please try again later. Try again in 42 seconds.",
      "too many tries: the server's sentence and when to try again",
      v.refused
    );
    await c.close();
  }
  {
    const { c, p } = await page();
    await plant(p, /^\/api\/welcome$/, 200, {
      signIn: { way: "local", start: { kind: "form" } },
      firstAccountOpen: false,
      signUpCode: "invitation",
      signUpClosed: SENT.closed
    });
    await p.route(
      u => /^\/api\/auth\/sign-in\/email$/.test(new URL(u).pathname),
      r => r.abort("connectionrefused")
    );
    await p.goto(WEL, { waitUntil: "load" });
    await settle(p);
    await p.fill("#x-email", A.email);
    await p.fill("#x-password", "wrong-password-1");
    await p.press("#x-password", "Enter");
    await p.waitForTimeout(600);
    const v = await view(p);
    say(
      v.refused === SENT.none,
      "no answer: 'Moonshine's server does not answer. Check that it runs, then try again.'",
      v.refused
    );
    await shot(p, "2c-signin-no-answer");
    await c.close();
  }
  {
    /* while the server works: the turning mark, fields that cannot change, a second press that sends nothing */
    const { c, p } = await page();
    await plant(p, /^\/api\/welcome$/, 200, {
      signIn: { way: "local", start: { kind: "form" } },
      firstAccountOpen: false,
      signUpCode: "invitation",
      signUpClosed: SENT.closed
    });
    let sent = 0,
      release;
    const held = new Promise(r => {
      release = r;
    });
    await p.route(
      u => /^\/api\/auth\/sign-in\/email$/.test(new URL(u).pathname),
      async r => {
        sent++;
        await held;
        r.fulfill({
          status: 401,
          contentType: "application/json",
          body: JSON.stringify({ message: "Invalid email or password" })
        });
      }
    );
    await p.goto(WEL, { waitUntil: "load" });
    await settle(p);
    await p.fill("#x-email", A.email);
    await p.fill("#x-password", "wrong-password-1");
    await p.click("#go");
    await p.waitForTimeout(250);
    const busy = await p.evaluate(() => ({
      busy: document.querySelector("#go").classList.contains("busy"),
      ro: [...document.querySelectorAll("#f input")].every(i => i.readOnly),
      spin: getComputedStyle(document.querySelector("#go svg")).animationName
    }));
    await p.evaluate(() => document.querySelector("#f").requestSubmit());
    await p.press("#x-password", "Enter");
    await p.waitForTimeout(250);
    await shot(p, "2d-signin-busy");
    say(
      busy.busy && busy.ro && busy.spin === "spin" && sent === 1,
      "while the server works: turning mark, fields locked, a second press sends nothing",
      { ...busy, sent }
    );
    release();
    await p.waitForTimeout(400);
    await c.close();
  }
  {
    /* state 1 with a setup code (a start that listens beyond this machine), and state 5 (a sign-in that starts elsewhere) */
    const { c, p } = await page();
    await plant(p, /^\/api\/welcome$/, 200, {
      signIn: { way: "local", start: { kind: "form" } },
      firstAccountOpen: true,
      signUpCode: "setup",
      signUpClosed: SENT.closed
    });
    await p.goto(WEL, { waitUntil: "load" });
    await settle(p);
    const v = await view(p);
    say(
      JSON.stringify(v.inputs) === '["name","email","password","code"]' &&
        v.helps.join("|") === "Shown once in the server's console when it started." &&
        v.text.includes("Setup code"),
      "state 1 with a setup code: a fourth field 'Setup code' and its help line",
      v
    );
    await p.click("#go");
    await p.waitForTimeout(250);
    const why = await p.evaluate(
      () =>
        document.querySelector("#l-code .why").textContent +
        "|" +
        document.querySelector("#l-code").classList.contains("bad")
    );
    say(why === "Type the code.|true", "an empty code says 'Type the code.'", why);
    await shot(p, "1d-first-setup");
    await c.close();
  }
  {
    const { c, p } = await page();
    let went = null;
    await plant(p, /^\/api\/welcome$/, 200, {
      signIn: { way: "town-hall", start: { kind: "redirect", url: BASE + "/elsewhere-start" } },
      firstAccountOpen: false,
      signUpCode: "invitation",
      signUpClosed: SENT.closed
    });
    await p.route(
      u => new URL(u).pathname === "/elsewhere-start",
      r => {
        went = r.request().url();
        r.fulfill({ status: 200, contentType: "text/html", body: "<p>elsewhere</p>" });
      }
    );
    await p.goto(WEL, { waitUntil: "load" });
    await settle(p);
    const v = await view(p);
    say(
      v.state === "elsewhere" &&
        v.h1 === "Sign in" &&
        v.sub === "Welcome back." &&
        v.inputs.length === 0 &&
        v.button === "Continue with Town hall" &&
        v.buttons === 1,
      "state 5: Sign in, Welcome back., one button 'Continue with' and the way, no field",
      v
    );
    await shot(p, "5-elsewhere");
    await p.click("#go");
    await p.waitForTimeout(800);
    say(went === BASE + "/elsewhere-start", "state 5: the button goes to the start address", went);
    await c.close();
  }
  {
    /* state 5 when the answer carries the sign-in's own label (signIn.label); and the accent of the settings' brand */
    const { c, p } = await page();
    await plant(p, /^\/api\/welcome$/, 200, {
      signIn: {
        way: "town-hall",
        label: "Town Hall accounts",
        start: { kind: "redirect", url: BASE + "/elsewhere-start" }
      },
      firstAccountOpen: false,
      signUpCode: "invitation",
      signUpClosed: SENT.closed
    });
    await plant(p, /^\/api\/v3\/boot\/app$/, 200, {
      words: { roles: {}, stages: [] },
      brand: { name: "Brivane Group", logo: null, colour: "#141414", accent: "#33aa55" }
    });
    await p.goto(WEL, { waitUntil: "load" });
    await settle(p);
    const v = await view(p);
    say(
      v.button === "Continue with Town Hall accounts",
      "state 5 with a label: 'Continue with' and the sign-in's own label",
      v.button
    );
    const br = await p.evaluate(() => ({
      em: getComputedStyle(document.querySelector(".say em")).color,
      name: document.getElementById("pname").textContent,
      title: document.title
    }));
    say(
      br.em === "rgb(51, 170, 85)" && br.name === "Brivane Group" && br.title === "Brivane Group · Welcome",
      "the name and the accent come from the settings' brand",
      br
    );
    await c.close();
  }

  /* 3. The real way, keyboard alone: the first account, the team, the app; sign out; sign in again */
  const { c: C1, p } = await page();
  let teamId = null;
  /* the server's own answer passes through unchanged; the test keeps its team id (the page leaves at once, so the answer is read here) */
  await p.route(
    u => new URL(u).pathname === "/api/welcome/first-team",
    async r => {
      const res = await r.fetch();
      const body = await res.text();
      try {
        teamId = JSON.parse(body).teamId || null;
      } catch (e) {
        teamId = null;
      }
      await r.fulfill({ response: res, body });
    }
  );
  await p.goto(WEL, { waitUntil: "load" });
  await settle(p);
  await p.keyboard.press("Tab"); /* the first Tab from the page lands in the first field */
  let fo = await focused(p);
  if (fo.name !== "name") {
    await p.focus("#x-name");
    fo = await focused(p);
  }
  const marks = [];
  marks.push(fo);
  await p.keyboard.type(A.name);
  await p.keyboard.press("Tab");
  marks.push(await focused(p));
  await p.keyboard.type(A.email);
  await p.keyboard.press("Tab");
  marks.push(await focused(p));
  await p.keyboard.type(A.password);
  await p.keyboard.press("Tab");
  marks.push(await focused(p));
  await p.keyboard.press("Shift+Tab");
  say(
    marks.map(m => m.name).join(",") === "name,email,password,go" && marks.every(m => m.mark),
    "Tab walks Your name, E-mail, Password, the button, each with a visible mark",
    marks
  );
  await p.keyboard.press("Enter");
  await p.waitForTimeout(1500);
  let v = await view(p);
  say(
    v.state === "team" &&
      v.h1 === "Name your team" &&
      v.sub === "You can change it later on the Team screen." &&
      JSON.stringify(v.inputs) === '["team"]' &&
      /^Open /.test(v.button),
    "after the first account: state 4, Name your team, one field, button Open + the product's name",
    v
  );
  await shot(p, "4-team");
  {
    /* a session with no team that opens the app's first page goes to Welcome's "Name your team" (the gate of public/app/ui/index.html) */
    const q = await p.context().newPage();
    await q.goto(APP, { waitUntil: "load" });
    await q.waitForURL(u => /\/app\/welcome\//.test(String(u)), { timeout: 8000 }).catch(() => {});
    await q.waitForTimeout(1300);
    const nt = await q.evaluate(() => ({
      url: location.pathname,
      state: document.body.dataset.state || null,
      oldForm: !!document.querySelector("[data-w-create]"),
      h1: (document.querySelector("#f h1") || {}).textContent || null
    }));
    say(
      nt.url === "/app/welcome/index.html" && nt.state === "team" && nt.h1 === "Name your team" && !nt.oldForm,
      "a session with no team that opens the app lands on Welcome, Name your team",
      nt
    );
    await q.close();
  }
  await p.focus("#x-team");
  await p.keyboard.type(A.team);
  await p.keyboard.press("Enter");
  await p.waitForURL(u => /\/app\/ui\/index\.html/.test(String(u)), { timeout: 10000 }).catch(() => {});
  await p.waitForTimeout(1500);
  const me1 = await p.evaluate(
    () => window.moonshine.AppStore && window.moonshine.AppStore.me && window.moonshine.AppStore.me()
  );
  say(
    /\/app\/ui\/index\.html/.test(p.url()) && me1 && me1.email === A.email,
    "the team named, the app opens with the person signed in",
    { url: p.url(), me: me1 }
  );
  say(!!teamId, "the first team was made", teamId);
  /* a session with a team that opens the app's first page stays in the app */
  await p.goto(APP, { waitUntil: "load" });
  await p.waitForTimeout(1800);
  const stay = await p.evaluate(() => ({ url: location.pathname, side: !!document.querySelector(".side") }));
  say(stay.url === "/app/ui/index.html" && stay.side, "a session with a team opens the app", stay);
  /* the invitation for the second person, made the way the Team screen makes it */
  const inv = await p.evaluate(
    async ({ B, teamId }) => {
      const r = await fetch("/api/actions/add-member", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: B.name, email: B.email, teamId, industries: [] })
      });
      let j = null;
      try {
        j = await r.json();
      } catch (e) {
        j = null;
      }
      return { status: r.status, code: j && j.once && j.once.code };
    },
    { B, teamId }
  ); /* the one-time code is in once.code (the hardening's second round) */
  say(inv.status === 200 && !!inv.code, "the team lead invites a second person: a code is shown once", {
    status: inv.status,
    code: inv.code ? "(a code)" : null
  });
  /* sign out, then the app sends to Welcome, on Sign in */
  const out = await p.evaluate(
    async () =>
      (
        await fetch("/api/auth/sign-out", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: "{}"
        })
      ).status
  );
  await p.goto(APP, { waitUntil: "load" });
  await p.waitForURL(u => /\/app\/welcome\//.test(String(u)), { timeout: 8000 }).catch(() => {});
  await settle(p);
  v = await view(p);
  say(out === 200 && v.state === "signin" && v.h1 === "Sign in", "signed out: the app lands on Welcome, on Sign in", {
    out,
    state: v.state,
    url: p.url()
  });
  /* sign in again by keyboard */
  await p.focus("#x-email");
  await p.keyboard.type(A.email);
  await p.keyboard.press("Tab");
  await p.keyboard.type(A.password);
  await p.keyboard.press("Enter");
  await p.waitForURL(u => /\/app\/ui\/index\.html/.test(String(u)), { timeout: 10000 }).catch(() => {});
  await p.waitForTimeout(1500);
  const me2 = await p.evaluate(
    () => window.moonshine.AppStore && window.moonshine.AppStore.me && window.moonshine.AppStore.me()
  );
  say(me2 && me2.email === A.email, "signed in again by keyboard: the app opens with the person", me2);
  /* a signed-in person who opens Welcome is sent to the app */
  await p.goto(WEL, { waitUntil: "load" });
  await p.waitForURL(u => /\/app\/ui\/index\.html/.test(String(u)), { timeout: 8000 }).catch(() => {});
  say(/\/app\/ui\/index\.html/.test(p.url()), "a signed-in person who opens Welcome goes to the app", p.url());
  await p.evaluate(
    async () =>
      (
        await fetch("/api/auth/sign-out", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: "{}"
        })
      ).status
  );
  say(!p.errs.length, "no page error on the way", p.errs);
  await C1.close();

  /* 4. The invited person signs up with the code, keyboard alone, from the Sign in state's link */
  {
    const { c, p } = await page();
    await p.goto(WEL, { waitUntil: "load" });
    await settle(p);
    await p.focus("#x-email");
    await p.keyboard.press("Tab");
    await p.keyboard.press("Tab");
    const atGo = await focused(p);
    await p.keyboard.press("Tab");
    const atLink = await focused(p);
    say(
      atGo.name === "go" && atLink.tag === "A" && atLink.mark,
      "Sign in: Tab walks E-mail, Password, the button, then the link top right, each with a mark",
      [atGo, atLink]
    );
    await p.keyboard.press("Enter");
    await p.waitForTimeout(500);
    let v = await view(p);
    say(
      v.state === "invited" &&
        v.h1 === "Create your account" &&
        v.sub === "Your team lead invited this e-mail." &&
        JSON.stringify(v.inputs) === '["name","email","password","code"]' &&
        v.button === "Create my account" &&
        v.helps.join("|") === "Your team lead has it. It works once, for 7 days." &&
        v.top === "Already have an account?Sign in",
      "state 3: Create your account, four fields, help line, button, link Sign in",
      v
    );
    await shot(p, "3-invited");
    await p.focus("#x-name");
    await p.keyboard.type(B.name);
    await p.keyboard.press("Tab");
    await p.keyboard.type(B.email);
    await p.keyboard.press("Tab");
    await p.keyboard.type(B.password);
    await p.keyboard.press("Tab");
    await p.keyboard.type(inv.code || "no-code");
    await p.keyboard.press("Enter");
    await p.waitForURL(u => /\/app\/ui\/index\.html/.test(String(u)), { timeout: 10000 }).catch(() => {});
    await p.waitForTimeout(1500);
    const me3 = await p.evaluate(
      () => window.moonshine.AppStore && window.moonshine.AppStore.me && window.moonshine.AppStore.me()
    );
    say(me3 && me3.email === B.email, "the invited person signs up with the code and lands in the app signed in", {
      url: p.url(),
      me: me3
    });
    say(!p.errs.length, "no page error on the way", p.errs);
    await c.close();
  }

  /* 4b. Phone width 390x844: the band is 280 high at most, brand at its top, headline at its bottom, no chips; with no scroll the main
     button of states 1, 2, 4 and 5 is whole with 24 px or more under it (state 1 also its quiet line, and with a refusal too);
     the invited state shows its four fields and reaches its button with one short scroll. Measured boxes. */
  {
    const OPEN = { signIn: { way: "local", start: { kind: "form" } }, signUpClosed: SENT.closed };
    const cases = [
      ["first", { ...OPEN, firstAccountOpen: true, signUpCode: null }, null, ""],
      ["first-refused", { ...OPEN, firstAccountOpen: true, signUpCode: null }, null, "refuse"],
      ["signin", { ...OPEN, firstAccountOpen: false, signUpCode: "invitation" }, null, ""],
      [
        "team",
        { ...OPEN, firstAccountOpen: true, signUpCode: "invitation" },
        { user: { id: "u-invented", email: A.email, name: A.name }, session: {} },
        ""
      ],
      [
        "elsewhere",
        {
          signIn: { way: "town-hall", start: { kind: "redirect", url: BASE + "/elsewhere-start" } },
          firstAccountOpen: false,
          signUpCode: "invitation",
          signUpClosed: SENT.closed
        },
        null,
        ""
      ],
      ["invited", { ...OPEN, firstAccountOpen: false, signUpCode: "invitation" }, null, "#invited"]
    ];
    for (const [label, wel, ses, how] of cases) {
      const { c, p } = await page(390, 844);
      await plant(p, /^\/api\/welcome$/, 200, wel);
      if (ses) await plant(p, /^\/api\/auth\/get-session$/, 200, ses);
      if (how === "refuse")
        await plant(p, /^\/api\/auth\/sign-up\/email$/, 403, { code: "SIGN_UP_NOT_OPEN", message: SENT.closed });
      await p.goto(WEL + (how === "#invited" ? "#invited" : ""), { waitUntil: "load" });
      await settle(p);
      if (how === "refuse") {
        await p.fill("#x-name", A.name);
        await p.fill("#x-email", A.email);
        await p.fill("#x-password", A.password);
        await p.click("#go");
        await p.waitForTimeout(600);
        await p.evaluate(() => window.scrollTo(0, 0));
        await p.waitForTimeout(200);
      }
      const m = await p.evaluate(() => {
        const box = s => {
          const e = document.querySelector(s);
          if (!e) return null;
          const r = e.getBoundingClientRect();
          return {
            top: Math.round(r.top),
            bottom: Math.round(r.bottom),
            h: Math.round(r.height),
            shown: getComputedStyle(e).display !== "none"
          };
        };
        return {
          band: box(".l"),
          brand: box(".brand"),
          say: box(".say"),
          chips: box(".facts"),
          go: box("#go"),
          note: box("#f .note"),
          refused: (document.querySelector("#refused") || {}).textContent || "",
          inputs: [...document.querySelectorAll("#f input")].map(i => Math.round(i.getBoundingClientRect().bottom)),
          inner: innerHeight,
          scrollH: document.documentElement.scrollHeight,
          fixed: getComputedStyle(document.querySelector(".l")).position
        };
      });
      console.log(`PHONE ${label} ${JSON.stringify(m)}`);
      const bandOK =
        m.band.h <= 280 &&
        m.brand.top - m.band.top <= 30 &&
        m.band.bottom - m.say.bottom <= 30 &&
        !m.chips.shown &&
        m.fixed !== "fixed" &&
        m.fixed !== "sticky";
      say(
        bandOK,
        `390x844 ${label}: the band is 280 high at most, the brand at its top, the headline at its bottom, no chips, not fixed`,
        m
      );
      if (label === "invited") {
        const fieldsIn = m.inputs.length === 4 && m.inputs.every(b => b <= m.inner);
        await p.evaluate(() => window.scrollBy(0, 160));
        await p.waitForTimeout(200);
        const after = await p.evaluate(() => {
          const r = document.querySelector("#go").getBoundingClientRect();
          return { bottom: Math.round(r.bottom), top: Math.round(r.top), inner: innerHeight, y: Math.round(scrollY) };
        });
        say(
          fieldsIn && after.top >= 0 && after.bottom <= after.inner,
          "390x844 invited: the four fields in view with no scroll; the button whole after one short scroll (160 px)",
          { inputs: m.inputs, after }
        );
      } else {
        const goOK =
          m.go &&
          m.go.top >= 0 &&
          m.go.bottom <= m.inner - 24 &&
          (label.startsWith("first") ? m.note && m.note.bottom <= m.inner : true) &&
          (label === "first-refused" ? m.refused === SENT.closed : true);
        say(
          goOK,
          `390x844 ${label}: the main button whole with 24 px or more under it, no scroll${label.startsWith("first") ? ", the quiet line in view" : ""}`,
          m
        );
      }
      if (label === "first-refused") await shot(p, "1c-first-refused-phone");
      await c.close();
    }
  }

  /* 4c. The cards' entrance runs once per page load: a fault, a refusal and a change of state never start it again */
  {
    const { c, p } = await page();
    await plant(p, /^\/api\/welcome$/, 200, {
      signIn: { way: "local", start: { kind: "form" } },
      firstAccountOpen: false,
      signUpCode: "invitation",
      signUpClosed: SENT.closed
    });
    await plant(p, /^\/api\/auth\/sign-in\/email$/, 401, { message: "Invalid email or password" });
    await p.goto(WEL, { waitUntil: "load" });
    const first = await entranceDone(p);
    await p.evaluate(() => {
      window.__leftNodes = [...document.querySelectorAll(".l .card, .l .bar i, .l .ring .fg")];
    });
    await p.click("#go");
    await p.waitForTimeout(300); /* faults */
    await p.fill("#x-email", A.email);
    await p.fill("#x-password", "wrong-password-1");
    await p.press("#x-password", "Enter");
    await p.waitForTimeout(600); /* a refusal */
    await p.click("#top a");
    await p.waitForTimeout(500); /* a change of state */
    const after = await entrance(p);
    const same = await p.evaluate(() => {
      const now = [...document.querySelectorAll(".l .card, .l .bar i, .l .ring .fg")];
      return now.length === window.__leftNodes.length && now.every((n, i) => n === window.__leftNodes[i]);
    });
    say(
      first.length > 0 &&
        first.every(s => s === "finished") &&
        after.length === first.length &&
        after.every(s => s === "finished") &&
        same,
      "the cards' entrance runs once: after a fault, a refusal and a change of state it has not started again",
      { first: first.length, after, same }
    );
    await c.close();
  }
  {
    /* state 1 with faults at 1440x900, pictured after the entrance */
    const { c, p } = await page();
    await plant(p, /^\/api\/welcome$/, 200, {
      signIn: { way: "local", start: { kind: "form" } },
      firstAccountOpen: true,
      signUpCode: null,
      signUpClosed: SENT.closed
    });
    await p.goto(WEL, { waitUntil: "load" });
    await entranceDone(p);
    await p.click("#go");
    await p.waitForTimeout(400);
    await shot(p, "1b-first-faults-after-entrance");
    await c.close();
  }

  /* 5. A person who asked for less motion: no drift, no card movement */
  {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    const { p } = await page(1440, 900, c);
    await p.goto(WEL, { waitUntil: "load" });
    await settle(p);
    const m = await p.evaluate(() => ({
      photo: getComputedStyle(document.querySelector(".ph")).animationName,
      card: getComputedStyle(document.querySelector(".card .in2")).animationName,
      motes: document.querySelectorAll(".mote").length,
      grain: getComputedStyle(document.querySelector(".grain")).animationName,
      sheen: getComputedStyle(document.querySelector(".card"), "::after").animationName
    }));
    await p.mouse.move(200, 300);
    await p.mouse.move(400, 500, { steps: 5 });
    await p.waitForTimeout(300);
    const tilt = await p.evaluate(() =>
      [...document.querySelectorAll(".card")].map(c => c.style.getPropertyValue("--ry") || "").join("|")
    );
    say(
      m.photo === "none" &&
        m.card === "none" &&
        m.motes === 0 &&
        m.grain === "none" &&
        m.sheen === "none" &&
        tilt === "||",
      "less motion: no drift, no floating cards, no light points, no sheen, no tilt under the pointer",
      { ...m, tilt }
    );
    await c.close();
  }
  /* 6. Nothing leaves this machine; no outside service is named on the page */
  {
    const { c, p } = await page();
    await p.goto(WEL, { waitUntil: "load" });
    await settle(p);
    const t = await p.evaluate(() => document.documentElement.outerHTML);
    say(
      !OUTSIDE_NAMES.test(await p.evaluate(() => document.body.innerText)) &&
        !/https?:\/\/(?!127\.0\.0\.1|localhost|www\.w3\.org)/.test(t),
      "no outside service named, no outside address in the page"
    );
    await c.close();
  }
  say(outside === 0, "no request left this machine", outside);
} catch (e) {
  bad++;
  console.log("BAD crashed -> " + String(e).slice(0, 400));
}
console.log("RESULT " + (bad ? bad + " steps BAD" : "all steps OK"));
clearTimeout(kill);
await b.close();
process.exit(bad ? 1 : 0);
