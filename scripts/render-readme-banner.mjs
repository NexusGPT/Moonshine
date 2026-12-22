#!/usr/bin/env node
/* node scripts/render-readme-banner.mjs [--out <file.png>]
   Renders docs/assets/readme/banner.html to docs/assets/readme/banner.png with the repository's own Playwright:
   headless Chromium, device scale 1, a page of exactly 1660 by 830.
   When the PNG is larger than 900 KB (900,000 bytes) it also writes banner.jpg (JPEG, quality 88) beside it.
   The browser: BANNER_CHROMIUM names one; else Playwright's own build; else the newest headless shell in the
   Playwright cache. Prints the file written, its size in bytes and its pixel size; exits 1 when a step fails. */

import { chromium } from "@playwright/test";
import { existsSync, readdirSync, statSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIR = path.join(ROOT, "docs", "assets", "readme");
const PAGE = path.join(DIR, "banner.html");
const WIDTH = 1660;
const HEIGHT = 830;
const LIMIT = 900_000;

const args = process.argv.slice(2);
const oi = args.indexOf("--out");
const OUT = oi >= 0 ? path.resolve(args[oi + 1]) : path.join(DIR, "banner.png");
const JPG = OUT.replace(/\.png$/i, ".jpg");

function cachedShell() {
  const cache = process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(os.homedir(), "Library", "Caches", "ms-playwright");
  if (!existsSync(cache)) return undefined;
  const shells = readdirSync(cache)
    .filter(d => d.startsWith("chromium_headless_shell-"))
    .sort()
    .reverse();
  for (const d of shells) {
    for (const arch of [
      "chrome-headless-shell-mac-arm64",
      "chrome-headless-shell-mac-x64",
      "chrome-headless-shell-linux",
      "chrome-headless-shell-linux64"
    ]) {
      const exe = path.join(cache, d, arch, "chrome-headless-shell");
      if (existsSync(exe)) return exe;
    }
  }
  return undefined;
}

/** Width and height of a PNG, read from its header. */
function pngSize(/** @type {string} */ file) {
  const b = readFileSync(file);
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

if (!existsSync(PAGE)) {
  console.log(`banner: no page at ${path.relative(ROOT, PAGE)}`);
  process.exit(1);
}

let browser;
try {
  const own = chromium.executablePath();
  const executablePath = process.env.BANNER_CHROMIUM || (existsSync(own) ? undefined : cachedShell());
  browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
} catch (e) {
  console.log(`banner: no browser could start: ${(e instanceof Error ? e.message : String(e)).split("\n")[0]}`);
  process.exit(1);
}

try {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(PAGE).href, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  const fontOk = await page.evaluate(() => document.fonts.check('650 20px "Inter"'));
  if (!fontOk) throw new Error("the font Inter did not load from docs/assets/readme/InterVariable.woff2");
  const photoOk = await page.evaluate(async () => {
    const img = new Image();
    img.src = "jar-stone.jpg";
    try {
      await img.decode();
      return img.naturalWidth > 0;
    } catch {
      return false;
    }
  });
  if (!photoOk) throw new Error("the photograph did not load from docs/assets/readme/jar-stone.jpg");
  await page.screenshot({ path: OUT, type: "png", clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT } });
  const { width, height } = pngSize(OUT);
  const bytes = statSync(OUT).size;
  console.log(`banner: wrote ${path.relative(ROOT, OUT)}, ${bytes} bytes, ${width} by ${height}`);
  if (width !== WIDTH || height !== HEIGHT)
    throw new Error(`the picture is ${width} by ${height}, not ${WIDTH} by ${HEIGHT}`);
  if (bytes > LIMIT) {
    await page.screenshot({ path: JPG, type: "jpeg", quality: 88, clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT } });
    console.log(
      `banner: the PNG is over ${LIMIT} bytes; wrote ${path.relative(ROOT, JPG)}, ${statSync(JPG).size} bytes, quality 88`
    );
  }
} catch (e) {
  console.log(`banner: ${e instanceof Error ? e.message : String(e)}`);
  await browser.close();
  process.exit(1);
}
await browser.close();
