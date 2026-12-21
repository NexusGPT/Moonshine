// MS_BASE=http://127.0.0.1:<port> node drive-connections-c.mjs
// The Connections screen of the picked design (docs/surfaces/connections.md: "What needs you first", style "C With a map strip"),
// clicked and typed like a person, on a server of its own: the shipped settings (fixture connectors), an invented first account
// that is the server's admin (APP_ADMIN_USERS) and a keys secret made for the run. Every request that leaves this machine is
// aborted and counted. One line per step: OK or BAD. PICS=<folder> writes the pictures of each state at 1440x900 and 1280x800.
import path from "node:path";
const BASE = (process.env.MS_BASE || "http://127.0.0.1:5720").replace(/\/$/, "");
const PICS = process.env.PICS || "";
const APP = BASE + "/app/ui/index.html?view=o01-connections";
/* the browser library from the repository's own packages, with the installed browser found as playwright.config.mjs finds it */
const { chromium } = await import("@playwright/test");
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
const P = { email: "corwin.halbeck@agency.example", password: "halbeck-jar-2026" };
const KEY = "invented-crm-key-7319";
const VENDORS = /\b(LinkedIn|Unipile|Outlook|Microsoft|HubSpot|Salesforce|renidly|People Data Labs|Nexus|Google)\b/i;
const shot = async (p, n) => {
  if (!PICS) return;
  for (const [w, h] of [
    [1440, 900],
    [1280, 800]
  ]) {
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(400);
    await p.screenshot({ path: path.join(PICS, `built-${n}-${w}x${h}.png`) });
  }
  await p.setViewportSize({ width: 1440, height: 900 });
};
const view = p =>
  p.evaluate(() => {
    const crm = document.querySelector('[data-cx-card="crm/fixture"]');
    return {
      h3: (document.querySelector(".o01cx-head h3") || {}).textContent || null,
      sub: (document.querySelector(".o01cx-head p") || {}).textContent || "",
      tiles: document.querySelectorAll(".o01cx-st").length,
      attn: [...document.querySelectorAll(".o01cx-attn")].map(c => c.dataset.cxCard),
      crm: crm
        ? {
            chip: (crm.querySelector(".o01cx-chip") || {}).textContent,
            why: (crm.querySelector(".o01cx-why") || {}).textContent,
            ph: (crm.querySelector("[data-cx-key]") || {}).placeholder || null,
            msg: (crm.querySelector(".o01cx-msg") || {}).textContent || ""
          }
        : null,
      rows: document.querySelectorAll(".o01cx-row").length,
      text: document.body.innerText,
      html: document.documentElement.outerHTML
    };
  });

try {
  const c = await b.newContext({ viewport: { width: 1440, height: 900 } });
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
  await p.goto(BASE + "/app/welcome/index.html", { waitUntil: "load" });
  const si = await p.evaluate(
    async P =>
      (
        await fetch("/api/auth/sign-in/email", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(P)
        })
      ).status,
    P
  );
  say(si === 200, "the invented admin signs in", si);
  await p.goto(APP, { waitUntil: "load" });
  await p.waitForSelector(".o01cx-head", { timeout: 10000 }).catch(() => {});
  await p.waitForTimeout(800);
  let v = await view(p);
  say(
    v.h3 === "Connections" &&
      /^\d+ connectors?, as named in the settings file$/.test(v.sub) &&
      v.tiles === +v.sub.split(" ")[0] &&
      v.tiles >= 1,
    "the head and the strip: one tile per connector of the settings",
    { h3: v.h3, sub: v.sub, tiles: v.tiles }
  );
  say(
    v.crm && v.crm.chip === "Waits for its key" && v.attn.includes("crm/fixture") && v.crm.ph === "Paste the key",
    "a new CRM connector waits for its key, in Needs attention, with its key box",
    v.crm
  );
  await shot(p, "1-waits");
  /* a failing Test: the reason of the connector */
  await p.fill('[data-cx-key="crm/fixture"]', "wrong");
  await p.click('[data-cx-test="crm/fixture"]');
  await p.waitForTimeout(1200);
  v = await view(p);
  say(
    v.crm &&
      v.crm.chip === "Failed" &&
      /the key was refused/.test(v.crm.why) &&
      /Not connected: the key was refused/.test(v.crm.msg),
    "a failing Test reads Failed with the connector's reason",
    v.crm
  );
  await shot(p, "2-failed");
  /* the right key: connected, the box shows 4 characters, the key is nowhere in the page */
  await p.fill('[data-cx-key="crm/fixture"]', KEY);
  await p.press('[data-cx-key="crm/fixture"]', "Enter");
  await p.waitForTimeout(1400);
  v = await view(p);
  const crmOpen = await p.evaluate(() => {
    const b = document.querySelector('[data-cx-row="crm/fixture"]');
    if (b) b.click();
    return !!b;
  });
  await p.waitForTimeout(500);
  v = await view(p);
  say(
    crmOpen && v.crm && v.crm.chip === "Connected" && v.crm.ph === "•••• 7319" && !v.attn.includes("crm/fixture"),
    "after a key and Test the card reads Connected and the box shows only its last 4 characters",
    v.crm
  );
  say(!v.html.includes(KEY) && !v.text.includes(KEY), "the key typed is nowhere in the page after the Test");
  await shot(p, "3-connected");
  /* History: the event opens beside the list; Escape closes it */
  await p.click("[data-cx-history]");
  await p.waitForTimeout(200);
  const ev = await p.$("[data-cx-ev]");
  if (ev) {
    await ev.click();
    await p.waitForTimeout(300);
  }
  const evOpen = await p.evaluate(() => {
    const a = document.querySelector(".o01cx-evp"),
      h = document.querySelector(".o01cx-hist");
    if (!a) return null;
    const r = a.getBoundingClientRect(),
      hr = h.getBoundingClientRect();
    return { beside: r.right <= hr.left + 1 || r.top >= hr.top, text: a.textContent };
  });
  say(!!ev && evOpen && evOpen.beside, "a click on an event of History opens it beside the list", evOpen);
  await shot(p, "4-history-event");
  await p.keyboard.press("Escape");
  await p.waitForTimeout(300);
  say(!(await p.$(".o01cx-evp")), "Escape closes the event");
  /* the connector's own Connect window, in the kit's pop-up frame */
  await p.click('[data-cx-connect="crm/fixture"]').catch(() => {});
  await p.waitForSelector("[data-ck-veil]", { timeout: 5000 }).catch(() => {});
  await p.waitForTimeout(400);
  const win = await p.evaluate(() => {
    const v = document.querySelector("[data-ck-veil]");
    if (!v) return null;
    const d = v.querySelector("[role=dialog]");
    const cs = getComputedStyle(v);
    return {
      title: d && d.getAttribute("aria-label"),
      blur: cs.backdropFilter || cs.webkitBackdropFilter,
      box: !!v.querySelector(".ck-key"),
      ph: (v.querySelector(".ck-key") || {}).placeholder
    };
  });
  say(
    win && win.title === "Connect the CRM" && /blur/.test(win.blur || "") && win.box && win.ph === "•••• 7319",
    "Connect opens the connector's own window in the kit's frame (darkened and blurred), its key box shows only 4 characters",
    win
  );
  await shot(p, "5-window-open");
  await p.keyboard.press("Escape");
  await p.waitForTimeout(500);
  say(!(await p.$("[data-ck-veil]")), "Escape closes the Connect window");
  /* no outside service named; no request left the machine */
  v = await view(p);
  say(!VENDORS.test(v.text), "no outside service is named on the page", (v.text.match(VENDORS) || [])[0]);
  say(!errs.length, "no page error", errs);
  /* 390 wide */
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto(APP, { waitUntil: "load" });
  await p.waitForSelector(".o01cx-head", { timeout: 10000 }).catch(() => {});
  await p.waitForTimeout(800);
  const ph = await p.evaluate(() => {
    const t = document.querySelector("[data-cx-test]"),
      r = t && t.getBoundingClientRect();
    return {
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
      test: r ? { left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width) } : null
    };
  });
  console.log("PHONE " + JSON.stringify(ph));
  say(
    ph.sw === ph.cw && ph.test && ph.test.left >= 0 && ph.test.right <= ph.cw,
    "390 wide: no sideways scroll and the first Test button whole",
    ph
  );
  if (PICS) await p.screenshot({ path: path.join(PICS, "built-6-phone-390x844.png") });
  await c.close();
  say(outside === 0, "no request left this machine", outside);
} catch (e) {
  bad++;
  console.log("BAD crashed -> " + String(e).slice(0, 400));
}
console.log("RESULT " + (bad ? bad + " steps BAD" : "all steps OK"));
clearTimeout(kill);
await b.close();
process.exit(bad ? 1 : 0);
