// APP_BASE sets the app address.
// node drive-connections.mjs   Clicks through the Connections screen of the Moonshine version like a user. One line per step: OK or BAD plus what is on screen.
// Set BREAK=1 to break one check on purpose.
import "./lib/env.mjs";
import path from "node:path";
const APP_BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html"; // v3 port: the app address
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, 120000);
const b = await chromium.launch({ headless: true });
const pg = await b.newPage({ viewport: { width: 1440, height: 800 } });
{ const __goto = pg.goto.bind(pg); pg.goto = async (u, o) => { const x = new globalThis.URL(u); x.searchParams.set("nostore", "1"); const r = await __goto(x.toString(), o); if (!globalThis.__shown) { globalThis.__shown = 1; console.log("ADDRESS " + x.toString() + " store-off=" + await pg.evaluate(() => !!(window.AppStore && window.AppStore.off))); } return r; }; } // v3 port: every address opened carries nostore=1
pg.setDefaultTimeout(5000);
const errs = [];
pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
pg.on("console", m => { if (m.type() === "error") errs.push(m.text().slice(0, 200)); });
let bad = 0;
const BASE = APP_BASE + "?view=o01-connections&chrome=0&state=";
const cnt = sel => pg.locator(sel).count();
const txt = sel => pg.locator(sel).first().innerText().catch(() => "");
const toast = () => pg.locator("#toast").innerText().catch(() => "");
async function step(name, act, check) {
  try { await act(); await pg.waitForTimeout(350); const r = await check(); const ok = r === true; if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + name + (ok ? "" : " -> " + JSON.stringify(r))); }
  catch (e) { bad++; console.log("BAD " + name + " -> " + String(e).slice(0, 160)); }
}
const open = async st => { await pg.goto(BASE + st, { waitUntil: "load" }); await pg.waitForTimeout(800); };

/* journey 1: connect my accounts and test them */
await open("connect");
await step("first use: LinkedIn and Outlook not connected, CRM linked by the firm", async () => {}, async () => await cnt(".o01cn-card.off") === 3 && await cnt('.o01cn-card[data-cn-acc="bd"].ok') === 1 && await cnt(".o01cn-sheet") === 1 || { off: await cnt(".o01cn-card.off"), sheet: await cnt(".o01cn-sheet") });
await step("Escape closes the sign-in window", () => pg.keyboard.press("Escape"), async () => await cnt(".o01cn-sheet") === 0 || await cnt(".o01cn-sheet"));
await step("Connect LinkedIn on its card opens LinkedIn's sign-in through Unipile: no drawn form, no code", () => pg.click('[data-cn-connect="li"]'), async () => (await txt(".o01cn-rh small")) === "Sign in" && await cnt(".o01cn-win .o01cn-form") === 0 && await cnt("[data-cn-code]") === 0 && await cnt("[data-cn-lic]") === 1 || { step: await txt(".o01cn-rh small"), form: await cnt(".o01cn-win .o01cn-form"), code: await cnt("[data-cn-code]") });
await step("the connect window holds no Step <n> of <m> text", async () => {}, async () => { const t = await pg.locator(".o01cn-sheet").innerText(); const m = t.match(/Step \d+ of \d+/); return !m || { found: m[0] }; });
await step("the connect window holds no pre-filled email, password or code", async () => {}, async () => { const t = await pg.locator(".o01cn-sheet").innerText(); const m = t.match(/@|\u2022|\b\d \d \d \d\b/); return !m || { found: m[0] }; });
await step("Open LinkedIn's sign-in with nostore makes no call and says Not connected", () => pg.click("[data-cn-lic]"), async () => (await txt(".o01cn-liline")).includes("LinkedIn not connected") || await txt(".o01cn-liline"));
await step("Done closes the window: LinkedIn stays Not connected, no fake success", () => pg.click("[data-cn-done]"), async () => await cnt(".o01cn-sheet") === 0 && await cnt('.o01cn-card[data-cn-acc="li"].off') === 2 && await cnt('.o01cn-card[data-cn-acc="li"].fresh') === 0 || { sheet: await cnt(".o01cn-sheet"), off: await cnt('.o01cn-card[data-cn-acc="li"].off') });
await step("Connect Outlook asks Microsoft's page, step 1 of 3", () => pg.click('[data-cn-connect="ol"]'), async () => (await txt(".o01cn-rh small")) === "Sign in" && (await txt(".o01cn-url")).includes("microsoftonline") || { step: await txt(".o01cn-rh small"), url: await txt(".o01cn-url") });
await step("I signed in shows what Moonshine may do: 3 permissions", () => pg.click(".o01cn-sheet footer [data-cn-next]"), async () => await cnt(".o01cn-perm > div") === 3 || await cnt(".o01cn-perm > div"));
await step("Continue, then Done: Outlook tested with 4 checks (sample), LinkedIn still not connected", async () => { await pg.click(".o01cn-sheet footer [data-cn-next]"); await pg.waitForTimeout(200); if (await cnt(".o01cn-pane .o01cn-res > div") !== 4) throw new Error("not 4 checks"); await pg.click("[data-cn-done]"); }, async () => await cnt(".o01cn-card.fresh") === 1 && await cnt(".o01cn-card.off") === 2 && await cnt(".o01cn-ban.first") === 0 || { fresh: await cnt(".o01cn-card.fresh"), off: await cnt(".o01cn-card.off") });
await step("What it gives Moonshine counts 0 of 3, 0 of 2, 3 of 3, 2 of 2: LinkedIn is not connected", async () => {}, async () => { const c = await pg.evaluate(() => [...document.querySelectorAll("[data-cc-count]")].map(e => e.textContent).join("|")); return c === (process.env.BREAK ? "3 of 3|2 of 2|3 of 3|2 of 2" : "0 of 3|0 of 2|3 of 3|2 of 2") || c; });
await step("key T runs the test of all accounts", () => pg.keyboard.press("t"), async () => await cnt(".o01cn-ban.run") === 1 && await cnt(".o01cn-tl") === 2 || { banner: await cnt(".o01cn-ban.run") });
await step("the test ends by itself: 7 checks passed on the 2 connected accounts, nothing sent", () => pg.waitForTimeout(4200), async () => await cnt(".o01cn-ban.run") === 0 && (await toast()).includes("7 of 7 checks passed") && (await txt(".o01cn-today .o01cn-evr b")).includes("Nothing was sent") || { banner: await cnt(".o01cn-ban.run"), toast: await toast() });

/* journey 2: watch every account and repair one */
await open("failing");
await step("LinkedIn down: banner, red card, 5 abilities wait", async () => {}, async () => await cnt(".o01cn-ban.bad") === 1 && await cnt('.o01cn-card[data-cn-acc="li"].down') === 2 && await cnt(".o01cn-w.dn") === 5 && (await pg.evaluate(() => [...document.querySelectorAll("[data-cc-count]")].map(e => e.textContent).join("|"))) === "0 of 3|0 of 2|3 of 3|2 of 2" || { ban: await cnt(".o01cn-ban.bad"), dn: await cnt(".o01cn-w.dn") });
await step("the card says what stops working", async () => {}, async () => await cnt(".o01cn-card.down .o01cn-w.dn") === 5 || await cnt(".o01cn-card.down .o01cn-w.dn"));
await step("Repair opens the repair window with the reason", () => pg.click(".o01cn-ban [data-cn-repair]"), async () => await cnt(".o01cn-sheet") === 1 && (await txt(".o01cn-why b")).includes("09:12") && (await txt(".o01cn-rh small")) === "Sign in again" || { sheet: await cnt(".o01cn-sheet") });
await step("I signed in runs the test by itself: 5 checks passed", () => pg.click(".o01cn-sheet footer [data-cn-next]"), async () => await cnt(".o01cn-pane .o01cn-res > div") === 5 && (await txt(".o01cn-sum span")).includes("by itself") || await cnt(".o01cn-pane .o01cn-res > div"));
await step("Continue shows the 3 kinds of work that run again", () => pg.click(".o01cn-sheet footer [data-cn-next]"), async () => await cnt(".o01cn-rs > div") === 3 || await cnt(".o01cn-rs > div"));
await step("Done: LinkedIn signed in again, nothing waits, today shows the new people", () => pg.click("[data-cn-done]"), async () => await cnt(".o01cn-sheet") === 0 && await cnt('.o01cn-card[data-cn-acc="li"].fixed') === 2 && await cnt(".o01cn-ban.bad") === 0 && await cnt(".o01cn-w.dn") === 0 && (await txt(".o01cn-today .o01cn-evr b")).includes("3 new people") || { fixed: await cnt(".o01cn-card.fixed"), dn: await cnt(".o01cn-w.dn") });
await step("History on the LinkedIn card opens the history of LinkedIn only", () => pg.click('[data-cn-hist="li"]'), async () => await cnt(".o01cn-heat .o01cn-hr:not(.ax)") === 1 && await cnt("[data-cn-ev]") === 6 || { rows: await cnt(".o01cn-heat .o01cn-hr:not(.ax)"), ev: await cnt("[data-cn-ev]") });
await step("All accounts shows 3 rows of hourly checks, 98 marks each", () => pg.click('[data-cn-af="all"]'), async () => { const n = await pg.evaluate(() => [...document.querySelectorAll(".o01cn-heat .o01cn-hr:not(.ax)")].map(r => r.querySelectorAll(".o01cn-day i").length)); return (n.length === 3 && n.every(x => x === 98)) || n; });
await step("Find an event keeps only the stop", () => pg.fill("[data-cn-find]", "ended the session"), async () => { const v = await pg.evaluate(() => [...document.querySelectorAll("[data-cn-ev]")].filter(r => !r.hidden).length); return (v === 1 && (await txt(".o01cn-evs .cntb")) === "1") || v; });
await step("a click on the event opens it beside the list", async () => { await pg.fill("[data-cn-find]", ""); await pg.click('[data-cn-ev]:has-text("Stopped")'); }, async () => await cnt("aside.o01cn-pn") === 1 && (await txt("aside.o01cn-pn .tt b")) === "Stopped" || await txt("aside.o01cn-pn .tt b"));
await step("Escape closes the event", () => pg.keyboard.press("Escape"), async () => await cnt("aside.o01cn-pn") === 0 || await cnt("aside.o01cn-pn"));
await step("tab Team: one line per member with 3 accounts each", () => pg.click('[data-cn-tab="team"]'), async () => await cnt(".o01cn-trw:not(.th)") === 5 && await cnt(".o01cn-trw:not(.th) .o01cn-tc") === 15 || { rows: await cnt(".o01cn-trw:not(.th)") });
await step("Needs attention keeps the 3 members with a problem", () => pg.click('[data-cn-tf="need"]'), async () => await cnt(".o01cn-trw:not(.th)") === 3 || await cnt(".o01cn-trw:not(.th)"));
await step("Remind to sign in is a dry run", () => pg.click("[data-cn-remind]"), async () => (await toast()).startsWith("Not sent: dry run") || await toast());
await step("Escape closes the member and the use columns come back", () => pg.keyboard.press("Escape"), async () => await cnt("aside.o01cn-pn") === 0 && await pg.locator(".o01cn-trw:not(.th) .o01cn-tu").first().isVisible() || await cnt("aside.o01cn-pn"));
await step("tab My accounts returns to the four cards", () => pg.click('[data-cn-tab="mine"]'), async () => await cnt(".o01cn-card") === 4 || await cnt(".o01cn-card"));
/*
   Own page, store on in a test scope (nopdl=1), the status route answered here (live), any other people-search route refused. */
{ const p2 = await b.newPage({ viewport: { width: 1440, height: 800 } }); p2.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
  await p2.route(u => /^\/api\/app\/v3\/people-search(\/|$)/.test(new URL(u).pathname), r => r.abort());
  await p2.route(u => new URL(u).pathname === "/api/v3/people-search/status", r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ source: "people-data-labs", live: true, switchedOn: true, hasKey: true, cap: null, page: 100 }) }));
  await p2.route(u => new URL(u).pathname === "/api/v3/people-search/usage", r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ month: "2026-12", calls: 0, profiles: 0, last: [] }) }));
  const SCOPE = "dcn-" + (Date.now() % 1000000);
  await step("the paid people search card: connected, a run takes every match, one credit a person, no cap", async () => { await p2.goto(APP_BASE + `?view=o01-connections&chrome=0&store=${SCOPE}&nopdl=1`, { waitUntil: "load" }); await p2.waitForTimeout(1500); }, async () => {
    const t = (await p2.locator('[data-cc-card="search"] [data-cc-ps]').first().innerText().catch(() => "")).replace(/\s+/g, " ");
    return (/Connected\. A run takes every person the search matches\./.test(t) && /each profile found is billed, one credit a person, and a run takes every match\./.test(t) && !/up to \d+ profiles|profiles at most/.test(t)) || t.slice(0, 400); });
  await p2.close(); }
console.log("ERRORS " + errs.length + (errs.length ? " " + JSON.stringify(errs.slice(0, 4)) : ""));
console.log("RESULT " + (bad ? bad + " steps BAD" : "all steps OK"));
clearTimeout(kill); await b.close(); process.exit(bad || errs.length ? 1 : 0);
