/* Builds the screens of public/ into dist/, which server/server.ts serves; `pnpm dev` serves them as they are edited. */
import { cpSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { defineConfig } from "vite";

const APP = process.env.MOONSHINE_URL ?? "http://127.0.0.1:4000";

/** Files the screens load by address while they run: copied as they are. */
const AS_IS = ["app/_vendor", "app/_kit/connect-kit.js", "app/_kit/connect-kit-answers.js"];

/** The icon set cut to the icons whose name stands anywhere in the screens: 1,737 are in the file, about 300 are used. */
function usedIcons() {
  const all: { lucide?: { icons: { [name: string]: unknown } } } = {};
  runInNewContext(readFileSync("public/app/_vendor/lucide.min.js", "utf8"), all);
  const words = new Set<string>();
  for (const f of readdirSync("public/app", { recursive: true, encoding: "utf8" }))
    if (/\.(ts|tsx|js|html)$/.test(f) && !f.includes("_vendor"))
      for (const [w] of readFileSync(`public/app/${f}`, "utf8").matchAll(/[a-z][a-z0-9]*(?:-[a-z0-9]+)*/g))
        words.add(w.replace(/(?:^|-)(\w)/g, (_, c: string) => c.toUpperCase()));
  const used = Object.entries(all.lucide?.icons ?? {}).filter(([name]) => words.has(name));
  return `/* lucide v0.460.0, ISC licence (lucide-LICENSE.txt) */\nwindow.lucide={icons:${JSON.stringify(Object.fromEntries(used))}};`;
}

export default defineConfig({
  root: "public",
  publicDir: false,
  build: {
    outDir: "../dist",
    emptyOutDir: true,
    manifest: true,
    target: "es2022",
    rolldownOptions: {
      /* Astryx marks its files "use client" for server-rendering frameworks; here every file runs in the browser */
      onLog: (level, log, print) => log.code !== "MODULE_LEVEL_DIRECTIVE" && print(level, log),
      input: ["ui", "welcome"].map(p => `${import.meta.dirname}/public/app/${p}/index.html`)
    }
  },
  server: { proxy: { "/api": APP, "/connectors": APP, "/brand": APP } },
  plugins: [
    {
      name: "copy-as-is",
      apply: "build",
      closeBundle() {
        for (const f of AS_IS) cpSync(`public/${f}`, `dist/${f}`, { recursive: true });
        writeFileSync("dist/app/_vendor/lucide.min.js", usedIcons());
      }
    }
  ]
});
