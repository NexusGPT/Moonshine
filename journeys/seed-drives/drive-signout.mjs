// MS_BASE=http://127.0.0.1:<port> node drive-signout.mjs
// The account menu of the person chip (kit me() and popUp(), ui/shell.js): a real sign-out from the app, on a server of its own with an
// EMPTY database and MOONSHINE_TEST_HOOKS=1. The test makes the first account and its team through the page's own addresses, then
// clicks and types like a person. Invented people of sample/invented-names.json, reserved .example addresses. Every request that leaves
// this machine is aborted and counted. One line per step: OK or BAD; BOX lines carry the chip's box for the before/after comparison.
// PICS=<folder> writes the pictures of the menu.
import path from "node:path";
const BASE = (process.env.MS_BASE || "http://127.0.0.1:5710").replace(/\/$/, "");
const PICS = process.env.PICS || "";
const APP = BASE + "/app/ui/index.html";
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
}, 280000);
const b = await chromium.launch({ headless: true, ...(EXE ? { executablePath: EXE } : {}) });
let bad = 0,
  outside = 0;
const say = (ok, l, x) => {
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 500)));
};
const P = {
  name: "Neliah Brustor",
  email: "neliah.brustor@agency.example",
  password: "brustor-moon-42",
  team: "Ibervane team"
};
const SIZES = [
  [1440, 900],
  [1280, 800],
  [390, 844]
];
const shot = async (p, n) => {
  if (PICS) await p.screenshot({ path: path.join(PICS, n + ".png") });
};

async function context(w, h) {
  const c = await b.newContext({ viewport: { width: w, height: h } });
  c.errs = [];
  await c.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => {
      outside++;
      return r.abort();
    }
  );
  return c;
}
const chipInfo = p =>
  p.evaluate(() => {
    const c = document.querySelector(".side .sfoot .me");
    if (!c) return null;
    const r = c.getBoundingClientRect(),
      cs = getComputedStyle(c);
    return {
      tag: c.tagName,
      name: c.getAttribute("aria-label"),
      haspopup: c.getAttribute("aria-haspopup"),
      expanded: c.getAttribute("aria-expanded"),
      box: [r.x, r.y, r.width, r.height].map(v => Math.round(v * 10) / 10),
      visible:
        r.width > 0 &&
        r.height > 0 &&
        cs.visibility !== "hidden" &&
        r.bottom <= innerHeight + 1 &&
        r.right <= innerWidth + 1
    };
  });
const menuInfo = p =>
  p.evaluate(() => {
    const pop = document.getElementById("pop"),
      m = pop && pop.querySelector(".me-menu"),
      c = document.querySelector(".side .sfoot .me");
    if (!pop || !pop.classList.contains("on") || !m) return { open: false };
    const r = pop.getBoundingClientRect(),
      cr = c.getBoundingClientRect();
    return {
      open: true,
      role: m.getAttribute("role"),
      items: [...m.querySelectorAll("[role=menuitem]")].map(e => e.textContent.trim()),
      name: (m.querySelector(".me-mh b") || {}).textContent,
      mail: (m.querySelector(".me-mh small") || {}).textContent,
      mailTip: (m.querySelector(".me-mh small") || {}).title,
      twoLines: (() => {
        const nb = m.querySelector(".me-mh b"),
          ms = m.querySelector(".me-mh small");
        return !!(nb && ms) && ms.getBoundingClientRect().top >= nb.getBoundingClientRect().bottom - 0.5;
      })(),
      inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
      above: Math.round(cr.top - r.bottom),
      left: Math.round(r.left - cr.left),
      width: Math.round(r.width),
      chipW: Math.round(cr.width),
      focus: document.activeElement && document.activeElement.textContent.trim()
    };
  });

try {
  /* the first account and its team, through the addresses the Welcome page uses */
  const c0 = await context(1440, 900),
    p0 = await c0.newPage();
  await p0.goto(BASE + "/app/welcome/index.html", { waitUntil: "load" });
  const made = await p0.evaluate(async P => {
    const j = (u, body) =>
      fetch(u, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(
        r => r.status
      );
    return [
      await j("/api/auth/sign-up/email", { name: P.name, email: P.email, password: P.password }),
      await j("/api/welcome/first-team", { teamName: P.team })
    ];
  }, P);
  say(made[0] === 200 && made[1] === 200, "the first account and its team are made", made);
  const state = await c0.storageState();
  await c0.close();

  for (const [w, h] of SIZES) {
    const c = await b.newContext({ viewport: { width: w, height: h }, storageState: state });
    await c.route(
      u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
      r => {
        outside++;
        return r.abort();
      }
    );
    const p = await c.newPage();
    const errs = [];
    p.on("pageerror", e => errs.push(String(e).slice(0, 200)));
    await p.goto(APP, { waitUntil: "load" });
    await p.waitForTimeout(1800);
    const ci = await chipInfo(p);
    console.log(`BOX ${w}x${h} chip ${JSON.stringify(ci && ci.box)} tag ${ci && ci.tag}`);
    if (!ci || !ci.visible) {
      say(w === 390, `${w}x${h}: the side bar's foot (the person chip) is not reachable here`, ci);
      await c.close();
      continue;
    }
    say(
      ci.tag === "BUTTON" && ci.name === "Account of " + P.name && ci.haspopup === "menu" && ci.expanded === "false",
      `${w}x${h}: the chip is a button 'Account of ${P.name}', aria-haspopup menu`,
      ci
    );
    await p.click(".side .sfoot .me");
    await p.waitForTimeout(400);
    let m = await menuInfo(p);
    say(
      m.open &&
        m.role === "menu" &&
        m.inside &&
        m.above === 6 &&
        m.left === 0 &&
        m.width === Math.max(220, m.chipW) &&
        m.name === P.name &&
        m.mail === P.email &&
        m.mailTip === P.email &&
        m.twoLines &&
        m.items.join("|") === "Sign out",
      `${w}x${h}: the menu opens above the chip, inside the window, with the name, the e-mail and one item 'Sign out'`,
      m
    );
    const ex = await chipInfo(p);
    say(ex.expanded === "true", `${w}x${h}: the chip says the menu is open (aria-expanded)`, ex.expanded);
    await shot(p, `menu-open-${w}x${h}`);
    await p.keyboard.press("Escape");
    await p.waitForTimeout(250);
    m = await menuInfo(p);
    const fc = await p.evaluate(() => document.activeElement && document.activeElement.matches("[data-me-menu]"));
    say(!m.open && fc, `${w}x${h}: Escape closes the menu, the focus is back on the chip`, { m, fc });
    /* the keyboard: Enter opens, the focus is on Sign out */
    await p.focus(".side .sfoot .me");
    await p.keyboard.press("Enter");
    await p.waitForTimeout(300);
    m = await menuInfo(p);
    say(m.open && m.focus === "Sign out", `${w}x${h}: Enter on the chip opens the menu with the focus on Sign out`, m);
    await p.keyboard.press("Escape");
    await p.waitForTimeout(200);
    /* a click outside closes it */
    await p.click(".side .sfoot .me");
    await p.waitForTimeout(250);
    await p.mouse.click(w - 20, Math.round(h / 2));
    await p.waitForTimeout(250);
    m = await menuInfo(p);
    const ex2 = await chipInfo(p);
    say(!m.open && ex2.expanded === "false", `${w}x${h}: a click outside closes the menu`, { m, ex2 });
    /* the collapsed side bar (wide sizes) */
    if (w >= 1280) {
      const col = await p.$('[data-act="collapse"]');
      if (col) {
        await col.click();
        await p.waitForTimeout(500);
        const cc = await chipInfo(p);
        console.log(`BOX ${w}x${h} collapsed chip ${JSON.stringify(cc && cc.box)} tag ${cc && cc.tag}`);
        await p.click(".side .sfoot .me");
        await p.waitForTimeout(400);
        m = await menuInfo(p);
        say(
          cc && cc.tag === "BUTTON" && m.open && m.inside && m.above === 6 && m.width === 220,
          `${w}x${h} collapsed: the avatar is the button, the menu opens above it, inside the window`,
          { cc, m }
        );
        await shot(p, `menu-collapsed-${w}x${h}`);
        await p.keyboard.press("Escape");
        await p.waitForTimeout(200);
        const back = await p.evaluate(() => document.activeElement && document.activeElement.matches("[data-me-menu]"));
        say(back, `${w}x${h} collapsed: Escape gives the focus back to the chip`);
      } else say(false, `${w}x${h}: no collapse control found`);
    }
    say(!errs.length, `${w}x${h}: no page error`, errs);
    await c.close();
  }

  /* a failing sign-out keeps the session and says the sentence; the "Signing out" state is drawn while the call is held */
  {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 }, storageState: state });
    await c.route(
      u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
      r => {
        outside++;
        return r.abort();
      }
    );
    const p = await c.newPage();
    let release;
    const held = new Promise(r => {
      release = r;
    });
    await p.route(
      u => new URL(u).pathname === "/api/auth/sign-out",
      async r => {
        await held;
        r.fulfill({ status: 500, contentType: "application/json", body: "{}" });
      }
    );
    await p.goto(APP, { waitUntil: "load" });
    await p.waitForTimeout(1800);
    await p.click(".side .sfoot .me");
    await p.waitForTimeout(300);
    await p.click("[data-me-out]");
    await p.waitForTimeout(500);
    const going = await p.evaluate(() => {
      const g = document.querySelector("#pop [data-me-going]");
      return g && g.textContent.trim();
    });
    say(going === "Signing out", "while the sign-out works: the item reads 'Signing out' with the turning mark", going);
    await shot(p, "signing-out-1440x900");
    release();
    await p.waitForTimeout(800);
    const t = await p.evaluate(() => ({
      toast: (document.getElementById("toast") || {}).textContent,
      open: document.getElementById("pop").classList.contains("on")
    }));
    await p.goto(APP, { waitUntil: "load" });
    await p.waitForTimeout(1500);
    const still = await p.evaluate(
      () => window.moonshine.AppStore && window.moonshine.AppStore.me() && window.moonshine.AppStore.me().email
    );
    say(
      /Sign-out did not work\. Try again\./.test(t.toast || "") &&
        !t.open &&
        still === P.email &&
        /\/app\/ui\/index\.html/.test(p.url()),
      "a failing sign-out: the menu closes, the toast says so, the session stays",
      { t, still, url: p.url() }
    );
    await c.close();
  }

  /* a held save: the two controls, and Stay loses nothing */
  {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 }, storageState: state });
    await c.route(
      u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
      r => {
        outside++;
        return r.abort();
      }
    );
    const p = await c.newPage();
    let release;
    const held = new Promise(r => {
      release = r;
    });
    let outs = 0;
    await p.goto(APP, { waitUntil: "load" });
    await p.waitForTimeout(1800);
    await p.route(
      u => /^\/api\/v3\/state\//.test(new URL(u).pathname),
      async r => {
        if (r.request().method() === "GET") return r.continue();
        await held;
        r.continue();
      }
    );
    await p.route(
      u => new URL(u).pathname === "/api/auth/sign-out",
      r => {
        outs++;
        r.continue();
      }
    );
    await p.evaluate(() => window.moonshine.AppStore.set("ui.signout-hold", { kept: "a change typed just before" }));
    await p.click(".side .sfoot .me");
    await p.waitForTimeout(300);
    await p.click("[data-me-out]");
    await p.waitForTimeout(5800);
    const ns = await p.evaluate(() => {
      const m = document.querySelector("#pop .me-menu");
      return (
        m && {
          text: m.querySelector(".ns") && m.querySelector(".ns").textContent,
          items: [...m.querySelectorAll("[role=menuitem]")].map(e => e.textContent.trim()),
          focus: document.activeElement && document.activeElement.textContent.trim()
        }
      );
    });
    say(
      ns &&
        ns.text === "A change is not saved yet." &&
        ns.items.join("|") === "Stay|Sign out anyway" &&
        ns.focus === "Stay" &&
        outs === 0,
      "a save still held after 5 s: 'A change is not saved yet.', Stay (focused) and Sign out anyway; nothing sent",
      { ns, outs }
    );
    await shot(p, "not-saved-1440x900");
    await p.keyboard.press("Enter");
    await p.waitForTimeout(300);
    release();
    await p.waitForTimeout(300);
    const kept = await p.evaluate(async () => {
      await window.moonshine.AppStore.flush();
      const r = await fetch("/api/v3/state/ui.signout-hold");
      const j = r.ok ? await r.json() : null;
      return {
        status: r.status,
        value: j && j.value,
        me: window.moonshine.AppStore.me() && window.moonshine.AppStore.me().email
      };
    });
    say(
      kept.status === 200 &&
        JSON.stringify(kept.value).includes("a change typed just before") &&
        kept.me === P.email &&
        outs === 0,
      "Stay: the menu closes, the change is saved after all, the session stays",
      kept
    );
    await c.close();
  }

  /* the menu stays above the chip in every state: in "Signing out" and in the not-saved state its bottom edge is 6 px above the chip,
     at the three sizes and with the side bar collapsed (measured boxes) */
  for (const [w, h, collapsed] of [
    [1440, 900, false],
    [1280, 800, false],
    [390, 844, false],
    [1440, 900, true]
  ]) {
    const c = await b.newContext({ viewport: { width: w, height: h }, storageState: state });
    await c.route(
      u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
      r => {
        outside++;
        return r.abort();
      }
    );
    const p = await c.newPage();
    let release;
    const held = new Promise(r => {
      release = r;
    });
    await p.goto(APP, { waitUntil: "load" });
    await p.waitForTimeout(1800);
    if (collapsed) {
      const col = await p.$('[data-act="collapse"]');
      if (col) {
        await col.click();
        await p.waitForTimeout(500);
      }
    }
    await p.route(
      u => /^\/api\/v3\/state\//.test(new URL(u).pathname),
      async r => {
        if (r.request().method() === "GET") return r.continue();
        await held;
        r.continue();
      }
    );
    await p.evaluate(() => window.moonshine.AppStore.set("ui.signout-place", { kept: "a held change" }));
    await p.click(".side .sfoot .me");
    await p.waitForTimeout(300);
    await p.click("[data-me-out]");
    await p.waitForTimeout(400);
    const gap = () =>
      p.evaluate(() => {
        const pop = document.getElementById("pop"),
          c = document.querySelector(".side .sfoot .me");
        const r = pop.getBoundingClientRect(),
          cr = c.getBoundingClientRect();
        return {
          gap: Math.round(cr.top - r.bottom),
          top: Math.round(r.top),
          bottom: Math.round(r.bottom),
          chipTop: Math.round(cr.top),
          inside: r.top >= 0 && r.bottom <= innerHeight,
          text: pop.textContent.replace(/\s+/g, " ").trim().slice(-40)
        };
      });
    const g1 = await gap();
    if (PICS && !collapsed) await shot(p, `signing-out-placed-${w}x${h}`);
    await p.waitForTimeout(5600);
    const g2 = await gap();
    if (PICS) await shot(p, `not-saved-placed-${w}x${h}${collapsed ? "-collapsed" : ""}`);
    say(
      g1.gap === 6 &&
        g1.inside &&
        /Signing out/.test(g1.text) &&
        g2.gap === 6 &&
        g2.inside &&
        /Sign out anyway/.test(g2.text),
      `${w}x${h}${collapsed ? " collapsed" : ""}: in 'Signing out' and in the not-saved state the menu's bottom edge is 6 px above the chip`,
      { g1, g2 }
    );
    await p.keyboard.press("Enter");
    release();
    await p.waitForTimeout(300);
    await c.close();
  }

  /* the real sign-out by keyboard: Welcome on Sign in; the app's address shows Welcome; Back shows Welcome too */
  {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 }, storageState: state });
    await c.route(
      u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
      r => {
        outside++;
        return r.abort();
      }
    );
    const p = await c.newPage();
    await p.goto(APP, { waitUntil: "load" });
    await p.waitForTimeout(1800);
    await p.focus(".side .sfoot .me");
    await p.keyboard.press("Enter");
    await p.waitForTimeout(300);
    await p.keyboard.press("Enter");
    await p.waitForURL(u => /\/app\/welcome\//.test(String(u)), { timeout: 12000 }).catch(() => {});
    await p.waitForTimeout(1200);
    const s1 = await p.evaluate(() => document.body.dataset.state);
    say(
      /\/app\/welcome\/index\.html/.test(p.url()) && s1 === "signin",
      "Enter on Sign out signs out: Welcome, the Sign in state",
      { url: p.url(), s1 }
    );
    await p.goto(APP, { waitUntil: "load" });
    await p.waitForURL(u => /\/app\/welcome\//.test(String(u)), { timeout: 8000 }).catch(() => {});
    await p.waitForTimeout(800);
    const rec = await p.evaluate(() => !!document.querySelector(".side, #app .ni"));
    say(
      /\/app\/welcome\/index\.html/.test(p.url()) && !rec,
      "then the app's address shows Welcome and draws no record",
      { url: p.url(), rec }
    );
    await p.goBack({ waitUntil: "load" }).catch(() => {});
    await p.waitForTimeout(1500);
    const s2 = await p.evaluate(() => ({
      url: location.href,
      side: !!document.querySelector(".side"),
      state: document.body.dataset.state || null
    }));
    say(/\/app\/welcome\//.test(s2.url) && !s2.side, "the browser's Back shows Welcome too", s2);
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
