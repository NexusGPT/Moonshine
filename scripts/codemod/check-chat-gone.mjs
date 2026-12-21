#!/usr/bin/env node
// check-chat-gone: the chat assistant left the screens and the server (todo functionality-chat-removal).
//
//   bash <lead-tools>/with-slot.sh node scripts/codemod/check-chat-gone.mjs
//
// Serves this repository's API router (no database) and its screen files (public/) on 127.0.0.1:5561, in this process.
// 1. GET /api/screens/chats answers 404.
// 2. Home at 1512x900: no element has the text "Ask AI" (any case).
// 3. mod+J on Home opens nothing: the number of dialogs, sheets and side panels is the same before and after, and no
//    element with "assistant" or "agent" in its id or class appears.
// Prints one line per check and "chat gone: N of 3 checks pass"; exit 1 below 3. Every outside address is aborted.
import http from "node:http";
import path from "node:path";
import { readFileSync, existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PUBLIC = path.join(ROOT, "public");
const PORT = 5561;
delete process.env.DATABASE_URL;
const { createDatabase } = await import(path.join(ROOT, "server/app/db/index.mjs"));
const { createAppRouter } = await import(path.join(ROOT, "server/app/router.mjs"));
const db = createDatabase({ connectionString: undefined });
const app = await createAppRouter({ db, twin: false });
const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2"
};
const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname.startsWith("/api/")) return app.handle(req, res, url);
  const fp = path.join(PUBLIC, decodeURIComponent(url.pathname));
  if (!fp.startsWith(PUBLIC + path.sep) || !existsSync(fp) || !statSync(fp).isFile()) {
    res.writeHead(404);
    return res.end("not found");
  }
  res.writeHead(200, {
    "content-type": TYPES[path.extname(fp)] || "application/octet-stream",
    "cache-control": "no-store"
  });
  res.end(readFileSync(fp));
});
await new Promise((ok, ko) => {
  server.once("error", ko);
  server.listen(PORT, "127.0.0.1", ok);
});

let pass = 0,
  browser;
const say = (ok, line) => {
  if (ok) pass++;
  console.log(`${ok ? "PASS" : "FAIL"} ${line}`);
};
try {
  const r = await fetch(`http://127.0.0.1:${PORT}/api/screens/chats`);
  say(r.status === 404, `GET /api/screens/chats answers ${r.status}`);

  const pw = await import(path.join(process.env.HOME, ".nexus-tools/node_modules/playwright/index.js"));
  const { chromium } = pw.default || pw;
  browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1512, height: 900 }, reducedMotion: "reduce" });
  const pg = await ctx.newPage();
  await pg.route(
    u => !/^(127\.0\.0\.1|localhost)$/.test(new URL(u).hostname),
    x => x.abort()
  );
  await pg.goto(`http://127.0.0.1:${PORT}/app/ui/index.html?view=o01-home`, { waitUntil: "load" });
  await pg.waitForTimeout(2500);
  const view = await pg.evaluate(() =>
    document.querySelector(".o01k .o01kp") ? "Home drawn, its figures shown" : "Home NOT drawn (no figure row)"
  );
  const ask = await pg.evaluate(
    () =>
      [...document.querySelectorAll("body *")].filter(e =>
        /ask ai/i.test(
          (e.childNodes.length
            ? [...e.childNodes]
                .filter(n => n.nodeType === 3)
                .map(n => n.textContent)
                .join(" ")
            : "") +
            " " +
            (e.getAttribute("aria-label") || "") +
            " " +
            (e.getAttribute("title") || "") +
            " " +
            (e.getAttribute("placeholder") || "")
        )
      ).length
  );
  say(ask === 0 && view.startsWith("Home drawn"), `${view}, 1512x900: elements with the text "Ask AI": ${ask}`);
  const shape = () =>
    pg.evaluate(() => ({
      open: document.querySelectorAll('dialog[open], [role="dialog"], .o01sheet, aside, .open').length,
      agent: [...document.querySelectorAll("[id],[class]")].filter(e =>
        /assistant|agent/i.test(`${e.id} ${typeof e.className === "string" ? e.className : ""}`)
      ).length
    }));
  const before = await shape();
  await pg.keyboard.press(process.platform === "darwin" ? "Meta+j" : "Control+j");
  await pg.waitForTimeout(800);
  const after = await shape();
  say(
    after.open === before.open && after.agent === 0,
    `mod+J on Home: open panels before ${before.open}, after ${after.open}; assistant or agent elements ${after.agent}`
  );
  await ctx.close();
} catch (e) {
  console.log(`FAIL stopped: ${String(e.message).slice(0, 200)}`);
} finally {
  if (browser) await browser.close().catch(() => {});
  await new Promise(ok => server.close(ok));
}
console.log(`chat gone: ${pass} of 3 checks pass`);
process.exit(pass === 3 ? 0 : 1);
