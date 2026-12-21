// node save-check.mjs   Opens the product WITHOUT nostore, saves a value under "zz.check" with AppStore.set,
// waits for the save (AppStore.flush), reloads, reads it back with AppStore.get, then sets it to null.
// Exit 1 when the value is not read back (or the clean-up save fails). APP_BASE sets the app address.
import "./lib/env.mjs";
import path from "node:path";
const APP_BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("RESULT: save check timed out");
  process.exit(3);
}, 60000);
const b = await chromium.launch({ headless: true });
const pg = await b.newPage();
const url = APP_BASE + "?view=o01-home";
const value = "check-" + Date.now();
let ok = false,
  back = null,
  cleaned = false;
try {
  await pg.goto(url, { waitUntil: "load" });
  const off = await pg.evaluate(() => window.moonshine.AppStore.off);
  if (off) throw new Error("the store is off on this address");
  await pg.evaluate(async v => {
    window.moonshine.AppStore.set("zz.check", { value: v });
    await window.moonshine.AppStore.flush();
  }, value);
  await pg.reload({ waitUntil: "load" });
  back = await pg.evaluate(() => {
    const d = window.moonshine.AppStore.get("zz.check", null);
    return d && d.value;
  });
  ok = back === value;
  console.log(`saved ${value}, read back after reload: ${back}`);
  cleaned = await pg.evaluate(async () => {
    window.moonshine.AppStore.set("zz.check", null);
    await window.moonshine.AppStore.flush();
    return window.moonshine.AppStore.online();
  });
  console.log("set back to null: " + (cleaned ? "saved" : "NOT saved"));
} catch (e) {
  console.log("error: " + String(e).slice(0, 200));
}
clearTimeout(kill);
await b.close();
console.log(
  ok && cleaned ? "RESULT: the value was read back after a reload" : "RESULT: FAIL, the value was not read back"
);
process.exit(ok && cleaned ? 0 : 1);
